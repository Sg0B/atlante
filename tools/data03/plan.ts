import type { ChangePlan } from "../../server/changes";

/**
 * DATA-03: converte le decisioni approvate e l'audit DATA-QA-01 in un piano di
 * modifiche puntuali per server/changes.ts. Non legge né scrive il database e non
 * contiene dati del catalogo: i file d'ingresso restano fuori dal repository.
 */

type Status = "identificata" | "parziale" | "da identificare";
export interface AuditRecord {
  id: string;
  name: string;
  producers: string[];
  beverageType: "beer" | "cider";
  taxonomyId: string | null;
  path: string[];
  declaredStyle: string | null;
  status: Status;
  flags: string[];
  proposal?: unknown;
  reviewNote?: string;
}
export interface Audit {
  snapshot: { drinks: number };
  records: AuditRecord[];
}
export interface Decision {
  id: string;
  name: string;
  producer: string;
  style: string | null;
  addTags: string[];
  rename: string | null;
  status?: string;
  note?: string;
  confirmation?: string;
  expected: AuditRecord;
}
export interface Decisions {
  matched: Decision[];
  unresolved: unknown[];
}

/** Nodi nuovi approvati in DATA-03-SPRINT.md, creati solo se assenti. */
export const additions: ChangePlan["taxonomy"]["additions"] = [
  { id: "sidro-mosto-uva", name: "Sidro al mosto d’uva", parentId: "sidri" },
  { id: "sidro-frutta", name: "Sidro alla frutta", parentId: "sidri" },
  { id: "sidro-secco", name: "Sidro secco", parentId: "sidri" },
  { id: "sidro-semisecco", name: "Sidro semisecco", parentId: "sidri" },
  { id: "sidro-dolce", name: "Sidro dolce", parentId: "sidri" },
  { id: "sidro-perry", name: "Perry", parentId: "sidri" },
  { id: "vollbier", name: "Vollbier", parentId: "lager" },
  { id: "czech-pale-lager", name: "Czech Pale Lager", parentId: "lager" },
  { id: "italian-grape-lager", name: "Italian Grape Lager", parentId: "lager" },
  { id: "heller-bock", name: "Heller Bock", parentId: "bock" },
  { id: "lambic-frutta", name: "Lambic alla frutta", parentId: "lambic" },
  { id: "faro", name: "Faro", parentId: "lambic" },
  { id: "imperial-sour-ale", name: "Imperial Sour Ale", parentId: "sour-ale" },
  { id: "fruited-sour", name: "Fruited Sour", parentId: "sour-ale" },
  { id: "catharina-sour", name: "Catharina Sour", parentId: "sour-ale" },
  { id: "vieille-saison", name: "Vieille Saison", parentId: "acide" },
  { id: "best-bitter", name: "Best Bitter", parentId: "bitter" },
  { id: "adambier", name: "Adambier", parentId: "speciali" },
];

/**
 * Alias espliciti per stili del manifest che non coincidono con un nome di nodo.
 * "Sidro" indica la radice dei sidri, non un nodo nuovo.
 */
export const aliases: ChangePlan["taxonomy"]["aliases"] = [
  { alias: "Sidro", target: "Sidri" },
  { alias: "NZ IPA", target: "New Zealand IPA" },
  { alias: "Hefeweizen", target: "Weizen" },
];

export const tags: ChangePlan["tags"] = [
  {
    id: "gluten-free",
    name: "Gluten Free",
    aliases: ["Gluten-Free", "Glutenfree", "Senza glutine", "Sans gluten"],
  },
  {
    id: "analcolico",
    name: "Analcolico",
    aliases: [
      "Analcolica",
      "Non alcolico",
      "Non alcolica",
      "Senza alcol",
      "Alcohol Free",
      "Alcohol-Free",
    ],
  },
  {
    id: "ddh",
    name: "DDH",
    aliases: [
      "DDH (Double Dry Hopping)",
      "Double Dry Hopping",
      "Double Dry Hopped",
    ],
  },
];
const tagOf: Record<string, string> = {
  "gluten-free": "gluten-free",
  analcolico: "analcolico",
  ddh: "ddh",
};

/** Valori di stato del manifest → enum del database (drinks.status). */
const statusOf: Record<string, Status> = {
  identificata: "identificata",
  parziale: "parziale",
  da_identificare: "da identificare",
  "da identificare": "da identificare",
};

export const blockingFlags = [
  "verifica_specifica",
  "stile_misto_o_mappatura_da_rivedere",
  "produttore_assente",
];

export function buildPlan(decisions: Decisions, audit: Audit): ChangePlan {
  if (decisions.unresolved.length)
    throw Error(
      `${decisions.unresolved.length} decisioni senza ID: risolverle prima`,
    );
  if (audit.records.length !== audit.snapshot.drinks)
    throw Error("Audit incompleto: record diversi dallo snapshot");
  const byId = new Map(audit.records.map((r) => [r.id, r]));
  const decided = new Map<string, Decision>();
  for (const d of decisions.matched) {
    const rec = byId.get(d.id);
    if (!rec) throw Error("Decisione con ID assente dall'audit: " + d.id);
    if (decided.has(d.id)) throw Error("Decisione duplicata: " + d.id);
    // L'istantanea nel manifest deve coincidere con l'audit: niente identità dedotte.
    for (const k of [
      "name",
      "producers",
      "beverageType",
      "taxonomyId",
      "declaredStyle",
      "status",
    ] as const)
      if (JSON.stringify(d.expected[k]) !== JSON.stringify(rec[k]))
        throw Error(`Decisione ${d.id}: ${k} diverso dall'audit`);
    for (const t of d.addTags)
      if (!tagOf[t.toLowerCase()])
        throw Error(`Decisione ${d.id}: tag sconosciuto ${t}`);
    if (d.status && !statusOf[d.status])
      throw Error(`Decisione ${d.id}: stato ${d.status}`);
    decided.set(d.id, d);
  }
  const totals = { beer: 0, cider: 0 };
  for (const r of audit.records) totals[r.beverageType]++;
  return {
    kind: "atlante-change-plan",
    version: 1,
    id: "DATA-03",
    expectedTotals: totals,
    taxonomy: { aliases, additions },
    tags,
    rules: {
      refineDeclared: true,
      ddhTag: "ddh",
      promoteStatus: true,
      blockingFlags,
    },
    records: audit.records.map((r) => {
      const d = decided.get(r.id);
      return {
        id: r.id,
        expect: {
          name: r.name,
          producers: r.producers,
          beverageType: r.beverageType,
          taxonomyId: r.taxonomyId,
          declaredStyle: r.declaredStyle,
          status: r.status,
        },
        flags: r.flags,
        reviewed: Boolean(r.proposal || r.reviewNote),
        decision: d
          ? {
              style: d.style,
              rename: d.rename && d.rename !== r.name ? d.rename : null,
              addTags: [
                ...new Set(d.addTags.map((t) => tagOf[t.toLowerCase()])),
              ],
              status: d.status ? statusOf[d.status] : null,
              keepStatus: Boolean(d.note),
              requiresApproval: d.confirmation ?? null,
              note: d.note ?? null,
            }
          : null,
      };
    }),
  };
}
