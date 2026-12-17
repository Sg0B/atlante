import type { ArchiveFile, BeverageType } from "./schema";

/** Esito della classificazione automatica di uno stile dichiarato. */
export interface Classification {
  /** certa: corrispondenza esatta e univoca. probabile: parola o frase contenuta. incerta: più candidati. nessuna: niente. */
  confidence: "certa" | "probabile" | "incerta" | "nessuna";
  taxonomyId: string | null;
  candidates: { id: string; path: string }[];
}

/** Minuscole, senza accenti né punteggiatura, spazi singoli. */
export const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

type Archive = Pick<ArchiveFile, "taxonomy" | "synonyms">;

/** Percorso leggibile e radice di ogni nodo. */
export function taxonomyIndex(archive: Archive) {
  const byId = new Map(archive.taxonomy.map((t) => [t.id, t]));
  const info = new Map<
    string,
    { path: string; depth: number; beverageType?: BeverageType }
  >();
  for (const t of archive.taxonomy) {
    const names: string[] = [];
    let node: (typeof archive.taxonomy)[number] | undefined = t;
    let root = t;
    for (let i = 0; node && i < 4; i++) {
      names.unshift(node.name);
      root = node;
      node = node.parentId ? byId.get(node.parentId) : undefined;
    }
    info.set(t.id, {
      path: names.join(" / "),
      depth: names.length,
      beverageType: root.beverageType,
    });
  }
  return info;
}

/**
 * Classificazione tramite tassonomia e dizionario dei sinonimi, solo nei rami della stessa bevanda.
 * Nessun servizio esterno. Non sostituisce la revisione: probabile e incerta vanno confermate.
 */
export function classify(
  declaredStyle: string | null,
  beverageType: BeverageType,
  archive: Archive,
): Classification {
  const none: Classification = {
    confidence: "nessuna",
    taxonomyId: null,
    candidates: [],
  };
  const text = fold(declaredStyle ?? "");
  if (!text) return none;
  const info = taxonomyIndex(archive);
  const terms: { id: string; term: string }[] = [];
  for (const t of archive.taxonomy)
    if (info.get(t.id)?.beverageType === beverageType)
      terms.push({ id: t.id, term: fold(t.name) });
  for (const s of archive.synonyms)
    if (info.get(s.taxonomyId)?.beverageType === beverageType)
      terms.push({ id: s.taxonomyId, term: fold(s.alias) });
  const candidate = (id: string) => ({ id, path: info.get(id)!.path });
  const unique = (ids: string[]) => [...new Set(ids)];

  const exact = unique(terms.filter((t) => t.term === text).map((t) => t.id));
  if (exact.length === 1)
    return {
      confidence: "certa",
      taxonomyId: exact[0],
      candidates: [candidate(exact[0])],
    };
  if (exact.length > 1)
    return {
      confidence: "incerta",
      taxonomyId: null,
      candidates: exact.map(candidate),
    };

  // Termini contenuti come parole intere: vince il più lungo, poi il più profondo.
  const padded = ` ${text} `;
  const hits = terms.filter((t) => t.term && padded.includes(` ${t.term} `));
  if (!hits.length) return none;
  const best = Math.max(...hits.map((h) => h.term.length));
  const longest = unique(
    hits.filter((h) => h.term.length === best).map((h) => h.id),
  );
  const ranked = unique(
    [...hits]
      .sort(
        (a, b) =>
          b.term.length - a.term.length ||
          info.get(b.id)!.depth - info.get(a.id)!.depth,
      )
      .map((h) => h.id),
  ).slice(0, 5);
  if (longest.length === 1)
    return {
      confidence: "probabile",
      taxonomyId: longest[0],
      candidates: ranked.map(candidate),
    };
  return {
    confidence: "incerta",
    taxonomyId: null,
    candidates: ranked.map(candidate),
  };
}
