import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { setUser } from "./auth";
import { backupDatabase } from "./backup";
import { importDataset, readDataset, type DatasetJson } from "./catalog";
import { applyChangePlan, DDH, type ChangePlan } from "./changes";
import { openDatabase, revision, type DB } from "./db";

// Dati interamente fittizi: nessuna voce del catalogo reale.
const archive: DatasetJson = {
  version: 2,
  kind: "catalog",
  producers: [
    { id: "p-uno", name: "Birrificio Uno", type: "brewery" },
    { id: "p-due", name: "Due Pomi", type: "cidery" },
  ],
  tags: [{ id: "senza-glutine", name: "Senza glutine" }],
  taxonomy: [
    { id: "ale", name: "Ale", parentId: null, beverageType: "beer" },
    { id: "ipa", name: "IPA", parentId: "ale" },
    { id: "double-ipa", name: "Double IPA", parentId: "ipa" },
    { id: "porter", name: "Porter", parentId: "ale" },
    { id: "baltic", name: "Baltic Porter", parentId: "ale" },
    { id: "bitter", name: "Bitter", parentId: "ale" },
    { id: "sidri", name: "Sidri", parentId: null, beverageType: "cider" },
    { id: "sidro-secco", name: "Sidro secco", parentId: "sidri" },
  ],
  synonyms: [{ alias: "DIPA", taxonomyId: "double-ipa" }],
  drinks: [],
};
const drink = (
  id: string,
  name: string,
  over: Partial<DatasetJson["drinks"][number]> = {},
): DatasetJson["drinks"][number] => ({
  id,
  name,
  beverageType: "beer",
  producerIds: ["p-uno"],
  tagIds: [],
  taxonomyId: "ipa",
  declaredStyle: null,
  source: "prova",
  status: "parziale",
  availability: true,
  ...over,
});
archive.drinks = [
  drink("d-alfa", "ALFA", { tagIds: ["senza-glutine"] }),
  drink("d-beta", "Beta", { declaredStyle: "DIPA" }),
  drink("d-gamma", "Gamma DDH", { declaredStyle: "IPA", status: "parziale" }),
  drink("d-delta", "Delta", {
    taxonomyId: "porter",
    declaredStyle: "Baltic Porter",
  }),
  drink("d-eps", "Eps", { taxonomyId: "double-ipa", declaredStyle: "IPA" }),
  drink("d-zeta", "Birrificio Uno", { declaredStyle: "IPA" }),
  drink("d-mela", "Mela", {
    beverageType: "cider",
    producerIds: ["p-due"],
    taxonomyId: "sidri",
    availability: false,
  }),
  drink("d-eta", "Eta", { taxonomyId: "bitter" }),
];

type Rec = ChangePlan["records"][number];
const expectOf = (d: DatasetJson["drinks"][number]): Rec["expect"] => ({
  name: d.name,
  producers: d.producerIds.map(
    (p) => archive.producers.find((x) => x.id === p)!.name,
  ),
  beverageType: d.beverageType,
  taxonomyId: d.taxonomyId,
  declaredStyle: d.declaredStyle,
  status: d.status,
});
const decision = (
  over: Partial<NonNullable<Rec["decision"]>> = {},
): Rec["decision"] => ({
  style: null,
  rename: null,
  addTags: [],
  status: null,
  requiresApproval: null,
  note: null,
  ...over,
});
function makePlan(decisions: Record<string, Rec["decision"]> = {}): ChangePlan {
  return {
    kind: "atlante-change-plan",
    version: 1,
    id: "PROVA",
    expectedTotals: { beer: 7, cider: 1 },
    taxonomy: {
      aliases: [
        { alias: "Sidro", target: "Sidri" },
        { alias: "Doppia", target: "Double IPA" },
      ],
      additions: [
        { id: "best-bitter", name: "Best Bitter", parentId: "bitter" },
        { id: "sidro-frutta", name: "Sidro alla frutta", parentId: "sidri" },
        { id: "troppo", name: "Troppo profondo", parentId: "double-ipa" },
        { id: "mai-usato", name: "Mai usato", parentId: "ale" },
      ],
    },
    tags: [
      { id: "gluten-free", name: "Gluten Free", aliases: ["Senza glutine"] },
      { id: "ddh", name: "DDH", aliases: [] },
    ],
    rules: {
      refineDeclared: true,
      ddhTag: "ddh",
      blockingFlags: ["verifica_specifica"],
    },
    records: archive.drinks.map((d) => ({
      id: d.id,
      expect: expectOf(d),
      flags: [],
      reviewed: false,
      decision: decisions[d.id] ?? null,
    })),
  };
}

let dir: string;
let db: DB;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "atlante-changes-"));
  db = openDatabase(join(dir, "atlante.sqlite"));
  importDataset(db, archive);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});
const row = (id: string) => readDataset(db).drinks.find((d) => d.id === id)!;
const decisionsAll = () => ({
  "d-alfa": decision({
    style: "Doppia",
    rename: "Alfa Doppia",
    addTags: ["gluten-free"],
  }),
  "d-eta": decision({ style: "Best Bitter" }),
  "d-mela": decision({ style: "Sidro alla frutta" }),
});

test("dry-run: stesso report dell'applicazione e nessuna scrittura", () => {
  const before = JSON.stringify(readDataset(db));
  const rev = revision(db);
  const dry = applyChangePlan(db, makePlan(decisionsAll()), { dryRun: true });
  expect(JSON.stringify(readDataset(db))).toBe(before);
  expect(revision(db)).toBe(rev);
  const applied = applyChangePlan(db, makePlan(decisionsAll()));
  expect({ ...applied, dryRun: true }).toEqual(dry);
  expect(revision(db)).toBe(rev + 1);
});

test("idempotente: la seconda applicazione non cambia nulla", () => {
  const first = applyChangePlan(db, makePlan(decisionsAll()));
  expect(first.changed.length).toBeGreaterThan(0);
  const snapshot = JSON.stringify(readDataset(db));
  const rev = revision(db);
  const second = applyChangePlan(db, makePlan(decisionsAll()));
  expect(second.changed).toEqual([]);
  expect(second.taxonomyAdded).toEqual([]);
  expect(second.tagsAdded).toEqual([]);
  expect(second.conflicts).toEqual([]);
  expect(second.unchanged).toBe(archive.drinks.length);
  expect(JSON.stringify(readDataset(db))).toBe(snapshot);
  expect(revision(db)).toBe(rev);
});

test("decisioni: alias, rinomina, nodi nuovi solo se servono, tag risolti per nome", () => {
  const r = applyChangePlan(db, makePlan(decisionsAll()));
  expect(row("d-alfa")).toMatchObject({
    name: "Alfa Doppia",
    taxonomyId: "double-ipa",
    // Approvare lo stile non conferma l'identità: lo stato resta.
    status: "parziale",
    // Il tag esistente "Senza glutine" è lo stesso Gluten Free: nessun doppione.
    tagIds: ["senza-glutine"],
    availability: true,
  });
  expect(r.tagsResolved).toEqual([
    { planId: "gluten-free", dbId: "senza-glutine", name: "Senza glutine" },
  ]);
  expect(row("d-eta").taxonomyId).toBe("best-bitter");
  expect(row("d-mela")).toMatchObject({
    taxonomyId: "sidro-frutta",
    availability: false,
  });
  expect(r.taxonomyAdded.map((t) => t.id).sort()).toEqual([
    "best-bitter",
    "sidro-frutta",
  ]);
  const tax = readDataset(db).taxonomy;
  expect(tax.find((t) => t.id === "mai-usato")).toBeUndefined();
  // I nodi nuovi non hanno beverageType: lo ereditano dalla radice.
  expect(tax.find((t) => t.id === "sidro-frutta")).toEqual({
    id: "sidro-frutta",
    name: "Sidro alla frutta",
    parentId: "sidri",
  });
  expect(r.totals.after).toEqual({ beer: 7, cider: 1 });
});

test("conflitto su un campo: la voce intera è saltata, le altre applicate", () => {
  db.prepare(
    "UPDATE drinks SET taxonomy_id = 'porter' WHERE id = 'd-alfa'",
  ).run();
  const r = applyChangePlan(db, makePlan(decisionsAll()));
  expect(r.conflicts).toEqual([
    expect.objectContaining({
      id: "d-alfa",
      field: "taxonomyId",
      expected: "ipa",
      actual: "porter",
    }),
  ]);
  expect(row("d-alfa")).toMatchObject({ name: "ALFA", taxonomyId: "porter" });
  expect(row("d-eta").taxonomyId).toBe("best-bitter");
});

test("identità diversa, ID assente e voci nuove nel database: segnalati, non toccati", () => {
  db.prepare("UPDATE drinks SET name = 'Altro nome' WHERE id = 'd-eta'").run();
  importDataset(db, {
    ...archive,
    drinks: [drink("d-nuova", "Aggiunta dal Laboratorio")],
  });
  const plan = makePlan(decisionsAll());
  plan.records.push({ ...plan.records[0], id: "d-fantasma" });
  const r = applyChangePlan(db, plan);
  expect(r.unmatched).toEqual(["d-fantasma"]);
  expect(r.conflicts).toContainEqual(
    expect.objectContaining({ id: "d-eta", field: "name" }),
  );
  expect(r.totals.notInPlan).toEqual(["d-nuova"]);
  expect(row("d-nuova")).toMatchObject({
    taxonomyId: "ipa",
    status: "parziale",
  });
});

test("stile non approvato, altra tassonomia o oltre tre livelli: non risolto", () => {
  const r = applyChangePlan(
    db,
    makePlan({
      "d-alfa": decision({ style: "Stile inventato" }),
      "d-beta": decision({ style: "Sidro secco" }),
      "d-eta": decision({ style: "Troppo profondo" }),
    }),
  );
  expect(r.unresolvedStyles.map((u) => u.id).sort()).toEqual([
    "d-alfa",
    "d-beta",
    "d-eta",
  ]);
  expect(r.taxonomyAdded).toEqual([]);
  expect(row("d-beta").taxonomyId).toBe("ipa");
});

test("approvazione implicita: applicata solo con --approve", () => {
  const plan = makePlan({
    "d-eta": decision({ style: "Best Bitter", requiresApproval: "implicita" }),
  });
  const r = applyChangePlan(db, plan, { dryRun: true });
  expect(r.awaitingApproval).toEqual([
    { id: "d-eta", name: "Eta", reason: "implicita" },
  ]);
  expect(
    applyChangePlan(db, plan, { approve: ["d-eta"] }).awaitingApproval,
  ).toEqual([]);
  expect(row("d-eta").taxonomyId).toBe("best-bitter");
});

test("stato: cambia solo con una decisione esplicita", () => {
  db.prepare(
    "UPDATE drinks SET status = 'da identificare' WHERE id = 'd-gamma'",
  ).run();
  const plan = makePlan({
    "d-alfa": decision({ style: "IPA", status: "da identificare" }),
    "d-eta": decision({ style: "Best Bitter" }),
    "d-mela": decision({ style: "Sidro alla frutta", status: "identificata" }),
  });
  plan.records.find((r) => r.id === "d-gamma")!.expect.status =
    "da identificare";
  const r = applyChangePlan(db, plan);
  expect(row("d-alfa").status).toBe("da identificare");
  // Stile approvato, identità non confermata: stato precedente.
  expect(row("d-eta")).toMatchObject({
    taxonomyId: "best-bitter",
    status: "parziale",
  });
  expect(row("d-mela")).toMatchObject({
    taxonomyId: "sidro-frutta",
    status: "identificata",
  });
  // Nessuna promozione automatica, nemmeno con nome, produttore e stile coincidenti.
  expect(row("d-gamma").status).toBe("da identificare");
  const statusChanges = r.changed.filter((c) => c.fields.status);
  expect(statusChanges.map((c) => [c.id, c.origin])).toEqual([
    ["d-alfa", "decisione"],
    ["d-mela", "decisione"],
  ]);
});

test("regole automatiche: dichiarato esatto, nessuna retrocessione, DDH, stato invariato", () => {
  const plan = makePlan();
  plan.records.find((r) => r.id === "d-eta")!.flags = ["verifica_specifica"];
  const r = applyChangePlan(db, plan);
  // Sinonimo esatto DIPA → Double IPA; lo stato non cambia.
  expect(row("d-beta")).toMatchObject({
    taxonomyId: "double-ipa",
    status: "parziale",
  });
  expect(
    db
      .prepare("SELECT classification FROM drinks WHERE id = 'd-beta'")
      .pluck()
      .get(),
  ).toBe("automatica");
  // Nodo fratello indicato esattamente dallo stile dichiarato.
  expect(row("d-delta").taxonomyId).toBe("baltic");
  // Dichiarato più generico del nodo: resta il nodo più preciso.
  expect(row("d-eps").taxonomyId).toBe("double-ipa");
  // DDH dal nome, stato invariato.
  expect(row("d-gamma")).toMatchObject({ tagIds: ["ddh"], status: "parziale" });
  expect(r.changed.every((c) => !c.fields.status)).toBe(true);
  expect(r.heldForReview).toEqual([
    { id: "d-eta", name: "Eta", reasons: ["verifica_specifica"] },
  ]);
});

test("DDH solo esplicito", () => {
  for (const s of [
    "DDH IPA",
    "ddh dipa",
    "IPA (DDH)",
    "Double Dry Hopped",
    "double-dry-hopping",
  ])
    expect(DDH.test(s), s).toBe(true);
  for (const s of ["Oddhop", "DDHX", "Double IPA", "Dry Hopped", "Hazy IPA"])
    expect(DDH.test(s), s).toBe(false);
});

test("utenti, sessioni e disponibilità non vengono toccati", async () => {
  await setUser(db, "giacomo", "password-lunga-di-prova");
  const users = JSON.stringify(db.prepare("SELECT * FROM users").all());
  const availability = JSON.stringify(
    db.prepare("SELECT id, availability FROM drinks ORDER BY id").all(),
  );
  applyChangePlan(db, makePlan(decisionsAll()));
  expect(JSON.stringify(db.prepare("SELECT * FROM users").all())).toBe(users);
  expect(
    JSON.stringify(
      db.prepare("SELECT id, availability FROM drinks ORDER BY id").all(),
    ),
  ).toBe(availability);
});

test("piano non valido: rifiutato prima di qualunque scrittura", () => {
  expect(() =>
    applyChangePlan(db, { ...makePlan(), kind: "catalog" }),
  ).toThrow();
});

test("due backup nello stesso secondo non si sovrascrivono", async () => {
  const a = await backupDatabase(db, join(dir, "backups"), "pre-changes");
  const b = await backupDatabase(db, join(dir, "backups"), "pre-changes");
  expect(a).not.toBe(b);
  expect(existsSync(a) && existsSync(b)).toBe(true);
});

test("HOTFIX-01: lo storico legge import iniziale e piano applicato", async () => {
  const { importHistory } = await import("./lab");
  applyChangePlan(db, makePlan(decisionsAll()));
  // Righe scritte prima di HOTFIX-01, senza `operation`: devono restare leggibili.
  db.prepare("INSERT INTO import_runs (user_id, summary) VALUES (NULL, ?)").run(
    JSON.stringify({
      plan: "DATA-03",
      changed: 57,
      taxonomyAdded: 13,
      tagsAdded: 1,
      conflicts: 0,
    }),
  );
  db.prepare("INSERT INTO import_runs (user_id, summary) VALUES (NULL, ?)").run(
    "{riepilogo rovinato",
  );
  const [broken, legacy, applied, imported] = importHistory(db);
  expect(broken).toMatchObject({ operation: "unknown" });
  expect(legacy).toMatchObject({
    operation: "changes",
    plan: "DATA-03",
    changed: 57,
    total: null,
  });
  expect(applied).toMatchObject({
    operation: "changes",
    plan: "PROVA",
    conflicts: 0,
    total: { beer: 7, cider: 1 },
  });
  expect(applied).toHaveProperty("changed", expect.any(Number));
  expect(imported).toMatchObject({
    operation: "import",
    counts: { drinks: { created: archive.drinks.length } },
    total: { beer: 7, cider: 1 },
  });
  // Un piano già applicato non aggiunge righe allo storico.
  applyChangePlan(db, makePlan(decisionsAll()));
  expect(importHistory(db)).toHaveLength(4);
});
