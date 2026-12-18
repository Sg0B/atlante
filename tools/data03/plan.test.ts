import { expect, test } from "vitest";
import { changePlanSchema } from "../../server/changes";
import { ownToken, resolveToken } from "../../src/design/tokens";
import { additions, buildPlan, type Audit, type Decisions } from "./plan";

// Voci fittizie: la forma riproduce DATA-03-DECISIONS.json e l'audit DATA-QA-01.
const record = (id: string, over: Partial<Audit["records"][number]> = {}) => ({
  id,
  name: "Voce " + id,
  producers: ["Produttore"],
  beverageType: "beer" as const,
  taxonomyId: "ipa",
  path: ["Ale", "IPA"],
  declaredStyle: null,
  status: "parziale" as const,
  flags: [],
  ...over,
});
const audit: Audit = {
  snapshot: { drinks: 3 },
  records: [
    record("a"),
    record("b", { proposal: { suggested: "x" } }),
    record("c", {
      beverageType: "cider",
      taxonomyId: "sidri",
      path: ["Sidri"],
    }),
  ],
};
const decisions = (
  over: Partial<Decisions["matched"][number]> = {},
): Decisions => ({
  matched: [
    {
      id: "a",
      name: "Voce a",
      producer: "Prod",
      style: "Scotch Ale",
      addTags: ["DDH", "gluten-free"],
      rename: null,
      status: "da_identificare",
      expected: audit.records[0],
      ...over,
    },
  ],
  unresolved: [],
});

test("piano valido: tutte le voci dell'audit, stato mappato sull'enum del DB", () => {
  const plan = buildPlan(decisions(), audit);
  expect(changePlanSchema.parse(plan)).toEqual(plan);
  expect(plan.records).toHaveLength(3);
  expect(plan.expectedTotals).toEqual({ beer: 2, cider: 1 });
  expect(plan.records[0].decision).toMatchObject({
    style: "Scotch Ale",
    status: "da identificare",
    addTags: ["ddh", "gluten-free"],
  });
  expect(plan.records[1]).toMatchObject({ decision: null, reviewed: true });
});

test("istantanea del manifest diversa dall'audit: errore, nessuna identità dedotta", () => {
  expect(() =>
    buildPlan(
      decisions({ expected: { ...audit.records[0], taxonomyId: "lager" } }),
      audit,
    ),
  ).toThrow(/taxonomyId/);
  expect(() => buildPlan(decisions({ id: "zzz" }), audit)).toThrow(/assente/);
  expect(() => buildPlan(decisions({ addTags: ["vegano"] }), audit)).toThrow(
    /tag/,
  );
});

test("approvazione implicita, identità incerta e rinomina invariata", () => {
  const p = buildPlan(
    decisions({
      confirmation: "implicit",
      note: "variante incerta",
      rename: "Voce a",
      status: undefined,
    }),
    audit,
  );
  expect(p.records[0].decision).toMatchObject({
    requiresApproval: "implicit",
    keepStatus: true,
    rename: null,
    status: null,
  });
});

test("nodi nuovi approvati: ID unici, mai radici", () => {
  expect(new Set(additions.map((a) => a.id)).size).toBe(additions.length);
  expect(additions.every((a) => a.parentId)).toBe(true);
});

test("nodi nuovi: identità grafica ereditata dal genitore, registry invariato", () => {
  const parent = new Map(additions.map((a) => [a.id, a.parentId]));
  for (const a of additions) {
    const token = resolveToken(a.id, (id) => parent.get(id) ?? null);
    expect(token, a.id).toBe(ownToken(a.id) ?? ownToken(a.parentId));
    expect(token.family, a.id).not.toBeNull();
  }
});
