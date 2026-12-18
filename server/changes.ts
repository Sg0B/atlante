import { z } from "zod";
import { parseDataset } from "../src/data/load";
import { readDataset, validateDataset } from "./catalog";
import { bumpRevision, type DB } from "./db";

/**
 * Piano di modifiche puntuali (DATA-03). Non è un archivio da importare:
 * ogni voce indica l'ID, i valori attesi nel database e le decisioni approvate.
 * Il database resta la fonte di verità: si cambia un campo solo se il valore
 * attuale coincide con quello atteso; se coincide già con il valore finale non
 * si fa nulla (idempotenza); altrimenti la voce intera viene saltata e segnalata.
 * Nessuna cancellazione, nessun cambio di disponibilità, utenti o sessioni.
 */

const status = z.enum(["identificata", "parziale", "da identificare"]);
type Status = z.infer<typeof status>;
const beverage = z.enum(["beer", "cider"]);
type Beverage = z.infer<typeof beverage>;
const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
const text = z.string().trim().min(1);

export const changePlanSchema = z.strictObject({
  kind: z.literal("atlante-change-plan"),
  version: z.literal(1),
  /** Nome del piano, ad esempio DATA-03. */
  id: text,
  /** Conteggi attesi del catalogo: una differenza viene segnalata, non corretta. */
  expectedTotals: z.strictObject({ beer: z.number(), cider: z.number() }),
  taxonomy: z.strictObject({
    /** Alias espliciti approvati (ad esempio "NZ IPA" → "New Zealand IPA"), usati prima delle creazioni. */
    aliases: z.strictObject({ alias: text, target: text }).array(),
    /** Nodi nuovi approvati: creati solo se assenti e solo se servono a una voce. */
    additions: z.strictObject({ id, name: text, parentId: id }).array(),
  }),
  /** Tag canonici: risolti per ID o per nome (alias) contro il database prima di crearli. */
  tags: z.strictObject({ id, name: text, aliases: text.array() }).array(),
  rules: z.strictObject({
    /** Assegna lo stile dichiarato quando corrisponde esattamente a un nodo o sinonimo. */
    refineDeclared: z.boolean(),
    /** Tag DDH se esplicito nel nome o nello stile dichiarato. */
    ddhTag: id.nullable(),
    /** Stato identificata quando nome, produttore e stile sono sufficienti. */
    promoteStatus: z.boolean(),
    /** Segnalazioni dell'audit che escludono le regole automatiche. */
    blockingFlags: text.array(),
  }),
  records: z
    .strictObject({
      id,
      expect: z.strictObject({
        name: text,
        producers: text.array(),
        beverageType: beverage,
        taxonomyId: id.nullable(),
        declaredStyle: z.string().nullable(),
        status,
      }),
      flags: text.array(),
      /** Proposta o nota dell'audit presente: niente promozione automatica dello stato. */
      reviewed: z.boolean(),
      decision: z
        .strictObject({
          style: text.nullable(),
          rename: text.nullable(),
          addTags: id.array(),
          /** Stato esplicito approvato; altrimenti identificata se c'è un produttore. */
          status: status.nullable(),
          /** Identità incerta: lo stato resta quello attuale. */
          keepStatus: z.boolean(),
          /** Approvazione non esplicita: si applica solo con --approve <id>. */
          requiresApproval: z.string().nullable(),
          note: z.string().nullable(),
        })
        .nullable(),
    })
    .array(),
});
export type ChangePlan = z.infer<typeof changePlanSchema>;

/** Confronto di nomi: maiuscole, apostrofi tipografici e spazi non contano. */
export const normalizeName = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\u2018\u2019\u02BC`´]/g, "'")
    .toLocaleLowerCase("it")
    .trim()
    .replace(/\s+/g, " ");

/** DDH esplicito: sigla isolata o forma estesa, senza dedurlo dallo stile. */
export const DDH =
  /(?<![\p{L}\p{N}])ddh(?![\p{L}\p{N}])|double[\s-]+dry[\s-]+hop(?:ped|ping|s)?\b/iu;

type Field = "name" | "taxonomyId" | "status";
interface Row {
  id: string;
  name: string;
  beverageType: Beverage;
  taxonomyId: string | null;
  declaredStyle: string | null;
  status: Status;
  classification: string;
  availability: number | null;
}
interface Node {
  id: string;
  name: string;
  parentId: string | null;
  beverageType: Beverage | null;
}

export interface ChangeReport {
  plan: string;
  dryRun: boolean;
  totals: {
    before: Record<Beverage, number>;
    after: Record<Beverage, number>;
    expected: Record<Beverage, number>;
    /** Voci nel database assenti dal piano (aggiunte successive allo snapshot): non toccate. */
    notInPlan: string[];
  };
  taxonomyAdded: { id: string; name: string; parentId: string }[];
  tagsAdded: { id: string; name: string }[];
  tagsResolved: { planId: string; dbId: string; name: string }[];
  changed: {
    id: string;
    name: string;
    origin: "decisione" | "automatica";
    fields: Partial<
      Record<Field | "classification", { before: unknown; after: unknown }>
    >;
    tagsAdded: string[];
  }[];
  unchanged: number;
  conflicts: {
    id: string;
    name: string;
    field: string;
    expected: unknown;
    actual: unknown;
    target?: unknown;
  }[];
  unmatched: string[];
  awaitingApproval: { id: string; name: string; reason: string }[];
  unresolvedStyles: {
    id: string;
    name: string;
    style: string;
    reason: string;
  }[];
  /** Voci con regole automatiche escluse per segnalazioni dell'audit o note di revisione. */
  heldForReview: { id: string; name: string; reasons: string[] }[];
}

class Rollback extends Error {
  constructor(readonly report: ChangeReport) {
    super("dry run");
  }
}

export class PlanConflictError extends Error {}

/**
 * Applica il piano in un'unica transazione. Con dryRun (predefinito per la CLI)
 * esegue esattamente le stesse operazioni e poi annulla tutto.
 */
export function applyChangePlan(
  db: DB,
  raw: unknown,
  options: { dryRun?: boolean; approve?: string[] } = {},
): ChangeReport {
  const plan = changePlanSchema.parse(raw);
  const approved = new Set(options.approve ?? []);
  const now = "strftime('%Y-%m-%dT%H:%M:%fZ')";

  const run = db.transaction((): ChangeReport => {
    const counts = (): Record<Beverage, number> => {
      const out = { beer: 0, cider: 0 };
      for (const r of db
        .prepare(
          "SELECT beverage_type AS t, count(*) AS n FROM drinks GROUP BY beverage_type",
        )
        .all() as { t: Beverage; n: number }[])
        out[r.t] = r.n;
      return out;
    };
    const before = counts();
    const report: ChangeReport = {
      plan: plan.id,
      dryRun: Boolean(options.dryRun),
      totals: {
        before,
        after: before,
        expected: plan.expectedTotals,
        notInPlan: [],
      },
      taxonomyAdded: [],
      tagsAdded: [],
      tagsResolved: [],
      changed: [],
      unchanged: 0,
      conflicts: [],
      unmatched: [],
      awaitingApproval: [],
      unresolvedStyles: [],
      heldForReview: [],
    };

    // Tassonomia attuale, letta dal database.
    const nodes = new Map<string, Node>();
    const loadNodes = () => {
      nodes.clear();
      for (const n of db
        .prepare(
          "SELECT id, name, parent_id AS parentId, beverage_type AS beverageType FROM taxonomy_nodes",
        )
        .all() as Node[])
        nodes.set(n.id, n);
    };
    loadNodes();
    const synonyms = db
      .prepare("SELECT alias, taxonomy_id AS taxonomyId FROM synonyms")
      .all() as { alias: string; taxonomyId: string }[];
    const ancestors = (nodeId: string | null) => {
      const out: string[] = [];
      for (let c = nodeId, i = 0; c && i < 4; i++) {
        out.push(c);
        c = nodes.get(c)?.parentId ?? null;
      }
      return out;
    };
    const rootType = (nodeId: string) => {
      const chain = ancestors(nodeId);
      return nodes.get(chain[chain.length - 1])?.beverageType ?? null;
    };
    const aliasOf = new Map(
      plan.taxonomy.aliases.map((a) => [normalizeName(a.alias), a.target]),
    );

    /** Nodi esistenti per nome o sinonimo, nella sola tassonomia della bevanda. */
    function existing(name: string, type: Beverage) {
      const n = normalizeName(name);
      const byName = [...nodes.values()].filter(
        (x) => normalizeName(x.name) === n && rootType(x.id) === type,
      );
      if (byName.length) return byName.map((x) => x.id);
      return [
        ...new Set(
          synonyms
            .filter(
              (s) =>
                normalizeName(s.alias) === n && rootType(s.taxonomyId) === type,
            )
            .map((s) => s.taxonomyId),
        ),
      ];
    }

    const insertNode = db.prepare(
      "INSERT INTO taxonomy_nodes (id, name, parent_id, beverage_type) VALUES (?, ?, ?, NULL)",
    );
    /** Stile approvato → nodo: esistente, poi alias, poi nodo nuovo approvato. */
    function resolveStyle(
      style: string,
      type: Beverage,
    ): { id?: string; reason?: string } {
      for (const candidate of [style, aliasOf.get(normalizeName(style))].filter(
        Boolean,
      ) as string[]) {
        const found = existing(candidate, type);
        if (found.length === 1) return { id: found[0] };
        if (found.length > 1)
          return { reason: "più nodi corrispondenti: " + found.join(", ") };
        if (nodes.has(candidate) && rootType(candidate) === type)
          return { id: candidate };
      }
      const add = plan.taxonomy.additions.find(
        (a) => normalizeName(a.name) === normalizeName(style),
      );
      if (!add)
        return {
          reason: "nessun nodo esistente e nessun nodo nuovo approvato",
        };
      const parent = nodes.get(add.parentId);
      if (!parent) return { reason: "genitore assente " + add.parentId };
      if (rootType(add.parentId) !== type)
        return { reason: `genitore ${add.parentId} in un'altra tassonomia` };
      if (ancestors(add.parentId).length >= 3)
        return { reason: "supererebbe i tre livelli" };
      if (nodes.has(add.id))
        return {
          reason: `ID ${add.id} già usato da "${nodes.get(add.id)!.name}"`,
        };
      insertNode.run(add.id, add.name, add.parentId);
      report.taxonomyAdded.push({
        id: add.id,
        name: add.name,
        parentId: add.parentId,
      });
      loadNodes();
      return { id: add.id };
    }

    // Tag: per ID o per nome, prima di crearne di nuovi.
    const dbTags = db.prepare("SELECT id, name FROM tags").all() as {
      id: string;
      name: string;
    }[];
    const tagIds = new Map<string, string | { reason: string }>();
    function resolveTag(planId: string): string | { reason: string } {
      if (tagIds.has(planId)) return tagIds.get(planId)!;
      const spec = plan.tags.find((t) => t.id === planId);
      let result: string | { reason: string };
      if (!spec) result = { reason: "tag non definito nel piano: " + planId };
      else {
        const names = new Set([spec.name, ...spec.aliases].map(normalizeName));
        const hits = dbTags.filter(
          (t) => t.id === spec.id || names.has(normalizeName(t.name)),
        );
        if (hits.length > 1)
          result = {
            reason:
              "più tag corrispondenti: " + hits.map((h) => h.id).join(", "),
          };
        else if (hits.length === 1) {
          result = hits[0].id;
          if (hits[0].id !== spec.id || hits[0].name !== spec.name)
            report.tagsResolved.push({
              planId,
              dbId: hits[0].id,
              name: hits[0].name,
            });
        } else {
          db.prepare("INSERT INTO tags (id, name) VALUES (?, ?)").run(
            spec.id,
            spec.name,
          );
          dbTags.push({ id: spec.id, name: spec.name });
          report.tagsAdded.push({ id: spec.id, name: spec.name });
          result = spec.id;
        }
      }
      tagIds.set(planId, result);
      return result;
    }

    const getRow = db.prepare(
      `SELECT id, name, beverage_type AS beverageType, taxonomy_id AS taxonomyId,
              declared_style AS declaredStyle, status, classification, availability
       FROM drinks WHERE id = ?`,
    );
    const getProducers = db.prepare(
      `SELECT p.name FROM drink_producers dp JOIN producers p ON p.id = dp.producer_id
       WHERE dp.drink_id = ? ORDER BY dp.position`,
    );
    const getTags = db.prepare(
      "SELECT tag_id AS id FROM drink_tags WHERE drink_id = ? ORDER BY position",
    );
    const linkTag = db.prepare(
      `INSERT INTO drink_tags (drink_id, tag_id, position)
       VALUES (?, ?, (SELECT coalesce(max(position), -1) + 1 FROM drink_tags WHERE drink_id = ?))`,
    );

    const planned = new Set(plan.records.map((r) => r.id));
    report.totals.notInPlan = (
      db.prepare("SELECT id FROM drinks ORDER BY rowid").all() as {
        id: string;
      }[]
    )
      .map((r) => r.id)
      .filter((x) => !planned.has(x));

    const sameSet = (a: string[], b: string[]) =>
      JSON.stringify(a.map(normalizeName).sort()) ===
      JSON.stringify(b.map(normalizeName).sort());

    for (const rec of plan.records) {
      const row = getRow.get(rec.id) as Row | undefined;
      if (!row) {
        report.unmatched.push(rec.id);
        continue;
      }
      const producers = (getProducers.all(rec.id) as { name: string }[]).map(
        (p) => p.name,
      );
      const conflict = (
        field: string,
        expected: unknown,
        actual: unknown,
        target?: unknown,
      ) =>
        report.conflicts.push({
          id: rec.id,
          name: row.name,
          field,
          expected,
          actual,
          target,
        });

      // Identità: nome normalizzato (o nome già rinominato), produttori, bevanda.
      const names = [rec.expect.name, rec.decision?.rename]
        .filter(Boolean)
        .map((n) => normalizeName(n!));
      if (!names.includes(normalizeName(row.name))) {
        conflict("name", rec.expect.name, row.name);
        continue;
      }
      if (!sameSet(producers, rec.expect.producers)) {
        conflict("producers", rec.expect.producers, producers);
        continue;
      }
      if (row.beverageType !== rec.expect.beverageType) {
        conflict("beverageType", rec.expect.beverageType, row.beverageType);
        continue;
      }

      const target: Partial<Record<Field, string | null>> = {};
      const wantTags: string[] = [];
      let origin: "decisione" | "automatica" = "automatica";
      const d = rec.decision;
      const blocking = rec.flags.filter((f) =>
        plan.rules.blockingFlags.includes(f),
      );

      if (d) {
        origin = "decisione";
        if (d.requiresApproval && !approved.has(rec.id)) {
          report.awaitingApproval.push({
            id: rec.id,
            name: row.name,
            reason: d.requiresApproval,
          });
          continue;
        }
        if (d.style) {
          const r = resolveStyle(d.style, row.beverageType);
          if (!r.id) {
            report.unresolvedStyles.push({
              id: rec.id,
              name: row.name,
              style: d.style,
              reason: r.reason!,
            });
            continue;
          }
          target.taxonomyId = r.id;
        }
        if (d.rename) target.name = d.rename;
        if (d.status) target.status = d.status;
        else if (
          !d.keepStatus &&
          producers.length &&
          (target.taxonomyId ?? row.taxonomyId)
        )
          target.status = "identificata";
        wantTags.push(...d.addTags);
      } else {
        // Regole automatiche: solo dichiarazioni esplicite e corrispondenze esatte.
        if (row.declaredStyle !== rec.expect.declaredStyle) {
          conflict(
            "declaredStyle",
            rec.expect.declaredStyle,
            row.declaredStyle,
          );
          continue;
        }
        if (blocking.length || rec.reviewed) {
          const reasons = [
            ...blocking,
            ...(rec.reviewed
              ? ["proposta o nota di revisione nell'audit"]
              : []),
          ];
          if (row.status !== "identificata" || blocking.length)
            report.heldForReview.push({ id: rec.id, name: row.name, reasons });
        }
        const declared = row.declaredStyle
          ? existing(row.declaredStyle, row.beverageType)
          : [];
        let node = row.taxonomyId;
        if (
          plan.rules.refineDeclared &&
          !blocking.length &&
          declared.length === 1
        ) {
          const exact = declared[0];
          // Mai retrocedere a un nodo più generico di quello assegnato.
          if (
            exact !== row.taxonomyId &&
            !ancestors(row.taxonomyId).includes(exact)
          ) {
            target.taxonomyId = exact;
            node = exact;
          }
        }
        if (
          plan.rules.promoteStatus &&
          !blocking.length &&
          !rec.reviewed &&
          row.status !== "identificata" &&
          producers.length &&
          // Un nome che ripete il produttore o lo stile non identifica la voce.
          ![...producers, row.declaredStyle ?? ""].some(
            (p) => normalizeName(p) === normalizeName(row.name),
          ) &&
          node &&
          declared.length === 1 &&
          declared[0] === node
        )
          target.status = "identificata";
      }
      if (
        plan.rules.ddhTag &&
        [row.name, row.declaredStyle ?? ""].some((s) => DDH.test(s))
      )
        wantTags.push(plan.rules.ddhTag);

      // Confronto campo per campo: uguale al finale = nulla, uguale all'atteso = modifica, altrimenti conflitto.
      const fields: ChangeReport["changed"][number]["fields"] = {};
      let skip = false;
      for (const f of Object.keys(target) as Field[]) {
        const want = target[f] ?? null;
        const actual = row[f];
        const expected = rec.expect[f];
        if (actual === want) continue;
        const matchesExpected =
          f === "name"
            ? normalizeName(String(actual)) === normalizeName(String(expected))
            : actual === expected;
        if (!matchesExpected) {
          conflict(f, expected, actual, want);
          skip = true;
          break;
        }
        fields[f] = { before: actual, after: want };
      }
      if (skip) continue;

      const tagsNow = new Set(
        (getTags.all(rec.id) as { id: string }[]).map((t) => t.id),
      );
      const addTags: string[] = [];
      for (const t of [...new Set(wantTags)]) {
        const resolved = resolveTag(t);
        if (typeof resolved !== "string") {
          conflict("tags", t, [...tagsNow], resolved.reason);
          skip = true;
          break;
        }
        if (!tagsNow.has(resolved) && !addTags.includes(resolved))
          addTags.push(resolved);
      }
      if (skip) continue;

      if (!Object.keys(fields).length && !addTags.length) {
        report.unchanged++;
        continue;
      }
      if (fields.taxonomyId) {
        const cls = origin === "decisione" ? "confermata" : "automatica";
        if (row.classification !== cls)
          fields.classification = { before: row.classification, after: cls };
      }
      const sets = Object.keys(fields).map(
        (f) =>
          ({
            name: "name",
            taxonomyId: "taxonomy_id",
            status: "status",
            classification: "classification",
          })[f as Field | "classification"],
      );
      if (sets.length)
        db.prepare(
          `UPDATE drinks SET ${sets.map((c) => `${c} = ?`).join(", ")}, updated_at = ${now} WHERE id = ?`,
        ).run(...Object.values(fields).map((v) => v!.after), rec.id);
      for (const t of addTags) linkTag.run(rec.id, t, rec.id);
      report.changed.push({
        id: rec.id,
        name: row.name,
        origin,
        fields,
        tagsAdded: addTags,
      });
    }

    // Integrità complessiva: stesso validatore del frontend, riferimenti, conteggi, nodi unici.
    const after = readDataset(db);
    validateDataset(after);
    parseDataset(after);
    const fk = db.pragma("foreign_key_check") as unknown[];
    if (fk.length)
      throw new PlanConflictError(
        "Riferimenti non validi: " + JSON.stringify(fk),
      );
    const siblings = new Set<string>();
    for (const n of after.taxonomy) {
      const key = JSON.stringify([n.parentId, normalizeName(n.name)]);
      if (siblings.has(key))
        throw new PlanConflictError("Nodo duplicato: " + n.name);
      siblings.add(key);
    }
    report.totals.after = counts();
    if (JSON.stringify(report.totals.after) !== JSON.stringify(before))
      throw new PlanConflictError(
        "I conteggi del catalogo sono cambiati: nessuna voce va creata o eliminata",
      );

    if (options.dryRun) throw new Rollback(report);
    if (
      report.changed.length ||
      report.taxonomyAdded.length ||
      report.tagsAdded.length
    ) {
      bumpRevision(db);
      db.prepare(
        "INSERT INTO import_runs (user_id, summary) VALUES (NULL, ?)",
      ).run(
        JSON.stringify({
          plan: plan.id,
          changed: report.changed.length,
          taxonomyAdded: report.taxonomyAdded.length,
          tagsAdded: report.tagsAdded.length,
          conflicts: report.conflicts.length,
        }),
      );
    }
    return report;
  });
  try {
    return run();
  } catch (e) {
    if (e instanceof Rollback) return e.report;
    throw e;
  }
}
