import { fold } from "../../src/data/classify";
import type { ArchiveFile, BeverageType } from "../../src/data/schema";
import { check } from "../../src/data/validate";
import type { CategoryPage, MenuCategory } from "./parse";
import {
  anomalyOf,
  beverageOf,
  categoryScope,
  classifyCandidate,
  findStyle,
  learnProducers,
  producerKey,
  producerTypeFor,
  slug,
  splitName,
  uniqueId,
  type CategoryScope,
  type ClassificationResult,
} from "./normalize";

type Taxonomy = Pick<ArchiveFile, "taxonomy" | "synonyms">;

export const SOURCE_URL = "https://www.leggimenu.it/menu/dagiacomocraftbeer";
export const TOOL = "atlante DATA-01 leggimenu v1";

export interface RawRecord {
  rawId: string;
  categoryId: string;
  categoryName: string;
  sourceUrl: string;
  position: number;
  originalName: string;
  details: string[];
  omittedLines: number;
}

export interface CategoryReport extends MenuCategory {
  scope: CategoryScope;
  reason: string;
  read: boolean;
  strategy: CategoryPage["strategy"] | null;
  items: number;
}

export interface Candidate {
  id: string;
  name: string | null;
  beverageType: BeverageType;
  producerIds: string[];
  producerNames: string[];
  declaredStyle: string | null;
  taxonomyId: string | null;
  classification: Pick<ClassificationResult, "confidence" | "basis" | "candidates">;
  status: "identificata" | "parziale" | "da identificare";
  availability: null;
  source: string;
  evidence: {
    producer: string | null;
    style: string | null;
    collaboration: boolean;
  };
  provenance: {
    originalNames: string[];
    categories: string[];
    sourceUrls: string[];
    rawIds: string[];
  };
  review: { required: boolean; reasons: string[] };
}

export interface ProducerCandidate {
  id: string;
  name: string;
  type: "brewery" | "cidery";
  variants: string[];
  evidence: string[];
  drinks: { beer: number; cider: number };
}

export interface ReviewEntry {
  ref: string;
  kind: "candidata" | "scartata";
  originalName: string;
  categories: string[];
  sourceUrls: string[];
  reasons: string[];
  proposal: Pick<
    Candidate,
    "name" | "beverageType" | "producerNames" | "declaredStyle" | "taxonomyId"
  > | null;
}

export interface Extraction {
  raw: {
    source: string;
    tool: string;
    extractedAt: string;
    note: string;
    categories: CategoryReport[];
    records: RawRecord[];
  };
  candidates: {
    version: 2;
    tool: string;
    extractedAt: string;
    counts: { beer: number; cider: number };
    candidates: Candidate[];
  };
  producers: { tool: string; extractedAt: string; producers: ProducerCandidate[] };
  review: { tool: string; extractedAt: string; total: number; records: ReviewEntry[] };
  uncertain: {
    tool: string;
    extractedAt: string;
    total: number;
    records: {
      id: string;
      name: string | null;
      beverageType: BeverageType;
      declaredStyle: string | null;
      categories: string[];
      confidence: string;
      basis: string | null;
      proposedTaxonomyId: string | null;
      candidates: { id: string; path: string }[];
    }[];
  };
  archive: ArchiveFile;
  report: Record<string, unknown>;
}

const add = <T>(list: T[], v: T) => {
  if (!list.includes(v)) list.push(v);
};

/** Dalle pagine lette ai file di DATA-01. Funzione pura: nessun accesso a rete o disco. */
export function buildExtraction(input: {
  categories: MenuCategory[];
  pages: CategoryPage[];
  taxonomy: Taxonomy;
  extractedAt: string;
}): Extraction {
  const { taxonomy, extractedAt } = input;
  const date = extractedAt.slice(0, 10);
  const pagesById = new Map(
    input.pages.filter((p) => p.categoryId).map((p) => [p.categoryId!, p]),
  );
  const known = new Map(input.categories.map((c) => [c.id, c]));
  // Pagine salvate di categorie non elencate nella home: si valutano comunque per nome.
  for (const p of input.pages)
    if (p.categoryId && !known.has(p.categoryId))
      known.set(p.categoryId, {
        id: p.categoryId,
        name: p.categoryName ?? `Categoria ${p.categoryId}`,
        url: p.url ?? `${SOURCE_URL}/${p.categoryId}`,
      });

  const categories: CategoryReport[] = [...known.values()].map((c) => {
    const { scope, reason } = categoryScope(c.name);
    const page = pagesById.get(c.id);
    const read = scope !== "excluded" && !!page;
    return {
      ...c,
      scope,
      reason,
      read,
      strategy: read ? page!.strategy : null,
      items: read ? page!.items.length : 0,
    };
  });

  const records: RawRecord[] = [];
  for (const c of categories) {
    if (!c.read) continue;
    pagesById.get(c.id)!.items.forEach((item, i) => {
      records.push({
        rawId: `r${String(records.length + 1).padStart(4, "0")}`,
        categoryId: c.id,
        categoryName: c.name,
        sourceUrl: item.itemId ? `${c.url}#voce-${item.itemId}` : c.url,
        position: i + 1,
        originalName: item.originalName,
        details: item.details,
        omittedLines: item.omitted,
      });
    });
  }
  const scopeOf = new Map(categories.map((c) => [c.id, c.scope]));
  const knownProducers = learnProducers(records);

  /* Normalizzazione e unione dei duplicati */
  const review: ReviewEntry[] = [];
  const groups = new Map<string, Candidate>();
  const usedIds = new Set<string>();
  const producerIndex = new Map<string, ProducerCandidate>();
  const usedProducerIds = new Set<string>();
  let exactDuplicates = 0;
  const sameNameKeys = new Map<string, Set<string>>();

  for (const r of records) {
    const anomaly = anomalyOf(r.originalName);
    if (anomaly) {
      review.push({
        ref: r.rawId,
        kind: "scartata",
        originalName: r.originalName,
        categories: [r.categoryName],
        sourceUrls: [r.sourceUrl],
        reasons: [anomaly],
        proposal: null,
      });
      continue;
    }
    const s = splitName(r.originalName, r.details, knownProducers);
    const bev = beverageOf(
      scopeOf.get(r.categoryId)!,
      `${r.originalName} ${r.details.join(" ")}`,
    );
    if (!bev.beverageType) {
      review.push({
        ref: r.rawId,
        kind: "scartata",
        originalName: r.originalName,
        categories: [r.categoryName],
        sourceUrls: [r.sourceUrl],
        reasons: ["bevanda non determinabile tra birra e sidro"],
        proposal: null,
      });
      continue;
    }
    const beverageType = bev.beverageType;
    const pKeys = s.producers.map(producerKey).sort();
    const key = s.name
      ? `${beverageType}|${fold(s.name)}|${pKeys.join("+")}`
      : `${beverageType}|${r.rawId}`;
    if (s.name) {
      const nameKey = `${beverageType}|${fold(s.name)}`;
      if (!sameNameKeys.has(nameKey)) sameNameKeys.set(nameKey, new Set());
      sameNameKeys.get(nameKey)!.add(key);
    }

    const existing = groups.get(key);
    if (existing) {
      exactDuplicates++;
      add(existing.provenance.originalNames, r.originalName);
      add(existing.provenance.categories, r.categoryName);
      add(existing.provenance.sourceUrls, r.sourceUrl);
      existing.provenance.rawIds.push(r.rawId);
      if (!existing.declaredStyle && s.style) existing.declaredStyle = s.style;
      else if (
        s.style &&
        existing.declaredStyle &&
        fold(s.style) !== fold(existing.declaredStyle)
      )
        add(existing.review.reasons, `stili diversi tra le occorrenze: ${existing.declaredStyle} / ${s.style}`);
      if (bev.ambiguous) add(existing.review.reasons, "possibile sidro in una categoria birre, o viceversa");
      continue;
    }

    const producerIds: string[] = [];
    for (const p of s.producers) {
      const pk = producerKey(p);
      let prod = producerIndex.get(pk);
      if (!prod) {
        prod = {
          id: uniqueId(`lm-p-${slug(pk)}`, usedProducerIds),
          name: p,
          type: producerTypeFor(beverageType),
          variants: [],
          evidence: [],
          drinks: { beer: 0, cider: 0 },
        };
        producerIndex.set(pk, prod);
      }
      add(prod.variants, p);
      if (s.producerSource) add(prod.evidence, s.producerSource);
      prod.drinks[beverageType]++;
      producerIds.push(prod.id);
    }

    const reasons: string[] = [];
    if (!s.name) reasons.push("nome non separabile dalla voce originale");
    else if (/\d/.test(s.name) || s.name.split(" ").length > 6 || findStyle(s.name))
      reasons.push("nome forse con residui di formato o stile");
    if (!s.producers.length) reasons.push("produttore non indicato");
    else if (s.producerSource !== "etichetta")
      reasons.push(`produttore dedotto (${s.producerSource}), non etichettato`);
    else if (s.producers.some((p) => p.split(" ").length > 3 || /[/+]/.test(p)))
      reasons.push("produttore forse con residui o più produttori in un campo");
    if (s.collaboration) reasons.push("collaborazione: verificare tutti i produttori");
    if (!s.style) reasons.push("stile non indicato");
    else if (s.styleSource !== "etichetta")
      reasons.push(`stile dedotto dal testo (${s.styleSource})`);
    if (bev.ambiguous)
      reasons.push(
        scopeOf.get(r.categoryId) === "mixed"
          ? "categoria mista: birra presunta, nessun indizio nel testo"
          : "possibile sidro in una categoria birre, o viceversa",
      );

    const cls = classifyCandidate(s.style, r.categoryName, beverageType, taxonomy);
    if (cls.confidence !== "certa")
      reasons.push(
        cls.confidence === "nessuna"
          ? "classificazione assente"
          : `classificazione ${cls.confidence}${cls.basis === "categoria" ? " (dalla categoria)" : ""}`,
      );

    const name = s.name;
    const id = uniqueId(
      `lm-${slug(name ?? r.originalName)}${pKeys[0] ? `-${slug(pKeys[0])}` : ""}`.slice(0, 60),
      usedIds,
    );
    const status =
      s.producers.length && s.style
        ? "identificata"
        : s.producers.length || s.style
          ? "parziale"
          : "da identificare";
    groups.set(key, {
      id,
      name,
      beverageType,
      producerIds,
      producerNames: s.producers,
      declaredStyle: s.style,
      // Solo le classificazioni certe diventano proposta di nodo; le altre restano da rivedere.
      taxonomyId: cls.confidence === "certa" ? cls.taxonomyId : null,
      classification: {
        confidence: cls.confidence,
        basis: cls.basis,
        candidates: cls.candidates,
      },
      status,
      availability: null,
      source: `Leggimenu · menu pubblico Da Giacomo · estratto ${date}`,
      evidence: {
        producer: s.producerSource,
        style: s.styleSource,
        collaboration: s.collaboration,
      },
      provenance: {
        originalNames: [r.originalName],
        categories: [r.categoryName],
        sourceUrls: [r.sourceUrl],
        rawIds: [r.rawId],
      },
      review: { required: false, reasons },
    });
  }

  const candidates = [...groups.values()];
  // Stesso nome con produttori diversi: non si uniscono, si segnalano.
  const possibleDuplicates: { name: string; ids: string[] }[] = [];
  for (const [nameKey, keys] of sameNameKeys) {
    if (keys.size < 2) continue;
    const ids = [...keys].map((k) => groups.get(k)!.id);
    possibleDuplicates.push({ name: nameKey.split("|")[1], ids });
    for (const k of keys)
      add(groups.get(k)!.review.reasons, "stesso nome di un'altra voce con produttore diverso");
  }
  const producers = [...producerIndex.values()];
  for (const p of producers) {
    if (p.drinks.beer && p.drinks.cider) {
      p.type = "brewery";
      for (const c of candidates)
        if (c.producerIds.includes(p.id))
          add(c.review.reasons, "produttore con birre e sidri: verificare il tipo");
    }
  }
  for (const c of candidates) {
    c.review.required = c.review.reasons.length > 0;
    c.producerNames = c.producerIds.map((id) => producers.find((p) => p.id === id)!.name);
    if (c.review.required)
      review.push({
        ref: c.id,
        kind: "candidata",
        originalName: c.provenance.originalNames[0],
        categories: c.provenance.categories,
        sourceUrls: c.provenance.sourceUrls,
        reasons: c.review.reasons,
        proposal: {
          name: c.name,
          beverageType: c.beverageType,
          producerNames: c.producerNames,
          declaredStyle: c.declaredStyle,
          taxonomyId: c.taxonomyId,
        },
      });
  }

  const archive: ArchiveFile = {
    version: 2,
    kind: "catalog",
    producers: producers.map(({ id, name, type }) => ({ id, name, type })),
    tags: [],
    taxonomy: taxonomy.taxonomy,
    synonyms: taxonomy.synonyms,
    drinks: candidates
      .filter((c) => c.name)
      .map((c) => ({
        id: c.id,
        name: c.name!,
        beverageType: c.beverageType,
        producerIds: c.producerIds,
        tagIds: [],
        taxonomyId: c.taxonomyId,
        declaredStyle: c.declaredStyle,
        source: c.source,
        status: c.status,
        availability: null,
      })),
  };
  const valid = check(archive);

  const counts = {
    beer: candidates.filter((c) => c.beverageType === "beer").length,
    cider: candidates.filter((c) => c.beverageType === "cider").length,
  };
  const byReason: Record<string, number> = {};
  for (const e of review)
    for (const r of e.reasons) {
      const k = r.replace(/:.*$/, "");
      byReason[k] = (byReason[k] ?? 0) + 1;
    }
  const confidence: Record<string, number> = {};
  for (const c of candidates)
    confidence[c.classification.confidence] =
      (confidence[c.classification.confidence] ?? 0) + 1;

  const uncertain = candidates.filter((c) => c.classification.confidence !== "certa");
  const meta = { tool: TOOL, extractedAt };
  return {
    raw: {
      source: SOURCE_URL,
      ...meta,
      note: "Voci originali senza prezzi, immagini né descrizioni integrali. Dettagli ridotti a frammenti brevi o etichettati.",
      categories,
      records,
    },
    candidates: { version: 2, ...meta, counts, candidates },
    producers: { ...meta, producers },
    review: { ...meta, total: review.length, records: review },
    uncertain: {
      ...meta,
      total: uncertain.length,
      records: uncertain.map((c) => ({
        id: c.id,
        name: c.name,
        beverageType: c.beverageType,
        declaredStyle: c.declaredStyle,
        categories: c.provenance.categories,
        confidence: c.classification.confidence,
        basis: c.classification.basis,
        proposedTaxonomyId: c.classification.candidates[0]?.id ?? null,
        candidates: c.classification.candidates,
      })),
    },
    archive,
    report: {
      ...meta,
      source: SOURCE_URL,
      categories: {
        read: categories.filter((c) => c.read).map((c) => ({ id: c.id, name: c.name, scope: c.scope, items: c.items, strategy: c.strategy })),
        excluded: categories.filter((c) => c.scope === "excluded").map((c) => ({ id: c.id, name: c.name, reason: c.reason })),
        missingPages: categories.filter((c) => c.scope !== "excluded" && !c.read).map((c) => ({ id: c.id, name: c.name, url: c.url })),
      },
      records: {
        raw: records.length,
        omittedDetailLines: records.reduce((n, r) => n + r.omittedLines, 0),
        discarded: review.filter((e) => e.kind === "scartata").length,
        exactDuplicatesMerged: exactDuplicates,
      },
      candidates: {
        // Birre e sidri contati sempre separatamente.
        beer: counts.beer,
        cider: counts.cider,
        reviewRequired: {
          beer: candidates.filter((c) => c.review.required && c.beverageType === "beer").length,
          cider: candidates.filter((c) => c.review.required && c.beverageType === "cider").length,
        },
        status: {
          identificata: candidates.filter((c) => c.status === "identificata").length,
          parziale: candidates.filter((c) => c.status === "parziale").length,
          "da identificare": candidates.filter((c) => c.status === "da identificare").length,
        },
        classification: confidence,
      },
      producers: {
        brewery: producers.filter((p) => p.type === "brewery").length,
        cidery: producers.filter((p) => p.type === "cidery").length,
        withVariants: producers.filter((p) => p.variants.length > 1).map((p) => ({ id: p.id, variants: p.variants })),
      },
      possibleDuplicates,
      reviewReasons: byReason,
      archiveValidation: valid.success
        ? { valid: true, drinks: archive.drinks.length, withoutName: candidates.length - archive.drinks.length }
        : { valid: false, issues: valid.issues.slice(0, 50) },
      availability: "non assegnata: tutte le voci hanno availability null",
      imported: false,
    },
  };
}
