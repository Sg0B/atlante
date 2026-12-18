import { hierarchy, type HierarchyNode } from "d3";
import type { BeverageType } from "./data/schema";
/** Voce dell'archivio: una birra o un sidro (beverageType). */
export interface Beer {
  keywords?: string[];
  beverageType: BeverageType;
  producerIds: string[];
  id: string;
  name: string;
  producers: string[];
  tags: string[];
  declaredStyle: string | null;
  family: string;
  style: string;
  substyle: string;
  source: string;
  status: "identificata" | "parziale" | "da identificare";
  availability: boolean | null;
}
export const unknown = "Territori inesplorati";
export interface Entry {
  id: string;
  name: string;
  beer?: Beer;
  /** Solo sui territori (famiglie): bevanda della tassonomia autonoma. */
  beverageType?: BeverageType;
  children?: Entry[];
}
export const beverageLabel: Record<BeverageType, string> = {
  beer: "birra",
  cider: "sidro",
};
const plural: Record<BeverageType, [string, string]> = {
  beer: ["birra", "birre"],
  cider: ["sidro", "sidri"],
};
/** Conteggi separati per bevanda: il totale non va mai presentato come numero di birre. */
export function tally(node: Branch) {
  const counts: Record<BeverageType, number> = { beer: 0, cider: 0 };
  for (const leaf of node.leaves())
    if (leaf.data.beer) counts[leaf.data.beer.beverageType]++;
  return counts;
}
export const producerLabel = {
  brewery: "Birrificio",
  cidery: "Produttore di sidro",
} as const;
export function countLabel(node: Branch) {
  return countText(tally(node));
}
export function countText(counts: Record<BeverageType, number>) {
  const parts = (Object.keys(counts) as BeverageType[])
    .filter((t) => counts[t])
    .map((t) => `${counts[t]} ${plural[t][counts[t] === 1 ? 0 : 1]}`);
  return parts.join(" · ") || "0 birre";
}
export type Branch = HierarchyNode<Entry>;
const normalize = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
export function identity(
  beer: Pick<Beer, "name" | "producerIds" | "beverageType">,
) {
  return JSON.stringify([
    beer.beverageType,
    normalize(beer.name),
    [...new Set(beer.producerIds)].sort(),
  ]);
}
export function createAtlas(
  records: Beer[],
  filter: (b: Beer) => boolean = () => true,
) {
  const data: Entry = { id: "atlas", name: "Atlante", children: [] };
  const seen = new Set<string>(),
    keys = new Set<string>(),
    review: Beer[] = [];
  for (const beer of records.filter(filter)) {
    if (seen.has(beer.id)) continue;
    seen.add(beer.id);
    const key = identity(beer);
    if (keys.has(key)) review.push(beer);
    keys.add(key);
    let parent = data;
    for (const name of beer.family
      ? [beer.family, beer.style, beer.substyle].filter(Boolean)
      : [unknown]) {
      const id = parent.id + "/" + encodeURIComponent(name);
      let next: Entry | undefined = parent.children!.find((n) => n.id === id);
      if (!next) {
        next = { name, id, children: [] };
        if (parent === data && beer.family)
          next.beverageType = beer.beverageType;
        parent.children!.push(next);
      }
      parent = next;
    }
    parent.children!.push({ id: "beer/" + beer.id, name: beer.name, beer });
  }
  const root = hierarchy(data)
    .sum((d) => (d.beer ? 1 : 0))
    // I Territori inesplorati restano in coda a parità di conteggio.
    .sort(
      (a, b) =>
        b.value! - a.value! ||
        Number(a.data.name === unknown) - Number(b.data.name === unknown),
    );
  const index = new Map(root.descendants().map((n) => [n.data.id, n]));
  return {
    root,
    review,
    resolve: (id: string) => index.get(id) ?? root,
    path: (n: Branch) => n.ancestors().reverse(),
  };
}
