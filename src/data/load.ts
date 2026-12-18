import { beverageLabel, type Beer } from "../engine";
import { check } from "./validate";
function index<T extends { id: string }>(items: T[]) {
  const map = new Map(items.map((item) => [item.id, item]));

  return (id: string) => {
    const item = map.get(id);
    if (!item) throw Error("Riferimento assente " + id);
    return item;
  };
}
export function parseDataset(raw: unknown) {
  const checked = check(raw);
  if (!checked.success)
    throw Error(
      checked.issues
        .slice(0, 3)
        .map((i) => (i.path.join(".") || "Archivio") + " · " + i.message)
        .join("\n"),
    );
  const data = checked.data;
  const taxon = index(data.taxonomy),
    producer = index(data.producers),
    tag = index(data.tags);

  function path(id: string | null) {
    const result: string[] = [];
    while (id !== null) {
      if (result.length >= 3)
        throw Error("Gerarchia ciclica o troppo profonda");
      const n = taxon(id);
      result.unshift(n.name);
      id = n.parentId;
    }
    return result;
  }
  const aliases = new Map<string, string[]>();
  for (const s of data.synonyms) {
    taxon(s.taxonomyId);
    aliases.set(s.taxonomyId, [...(aliases.get(s.taxonomyId) ?? []), s.alias]);
  }
  const records: Beer[] = data.drinks.map(
    ({ producerIds, tagIds, taxonomyId, ...beer }) => {
      const [family = "", style = "", substyle = ""] = path(taxonomyId);
      const taxonomyPath: string[] = [];
      for (let id = taxonomyId; id !== null; id = taxon(id).parentId)
        taxonomyPath.unshift(id);
      const keywords: string[] = [];
      for (let id = taxonomyId; id !== null; id = taxon(id).parentId)
        keywords.push(...(aliases.get(id) ?? []));
      return {
        ...beer,
        family,
        style,
        substyle,
        taxonomyPath,
        keywords,
        producerIds: [...new Set(producerIds)],
        producers: [...new Set(producerIds)].map((id) => producer(id).name),
        tags: [...new Set(tagIds)].map((id) => tag(id).name),
      };
    },
  );
  return { kind: data.kind, records, producers: data.producers };
}
export type Dataset = ReturnType<typeof parseDataset>;
export async function loadDataset(
  url?: string,
  signal?: AbortSignal,
): Promise<Dataset> {
  if (!url) {
    if (import.meta.env.VITE_DATASET_KIND === "catalog")
      throw Error("URL del catalogo mancante");
    return parseDataset((await import("./demo.json")).default);
  }
  const response = await fetch(url, {
    credentials: "omit",
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  const result = parseDataset(await response.json());
  if (result.kind !== (import.meta.env.VITE_DATASET_KIND || "demo"))
    throw Error("Tipo di archivio inatteso");
  return result;
}
export function matches(b: Beer, q: URLSearchParams) {
  const search = q.get("q")?.trim().toLowerCase();
  return (
    (!q.get("tag") || b.tags.includes(q.get("tag")!)) &&
    (!q.get("type") || b.beverageType === q.get("type")) &&
    // Il parametro brewery resta per compatibilità dei link: filtra qualunque produttore.
    (!q.get("brewery") || b.producers.includes(q.get("brewery")!)) &&
    (!q.get("stock") || String(b.availability) === q.get("stock")) &&
    (!search ||
      [
        b.name,
        b.family,
        b.style,
        b.substyle,
        b.declaredStyle,
        ...b.tags,
        ...b.producers,
        beverageLabel[b.beverageType],
        ...(b.keywords ?? []),
      ].some((s) => s?.toLowerCase().includes(search)))
  );
}
