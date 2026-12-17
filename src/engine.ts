import { hierarchy, type HierarchyNode } from "d3";
export interface Beer {
  keywords?: string[];
  breweryIds: string[];
  id: string;
  name: string;
  breweries: string[];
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
  children?: Entry[];
}
export type Branch = HierarchyNode<Entry>;
const normalize = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
export function identity(beer: Pick<Beer, "name" | "breweryIds">) {
  return JSON.stringify([
    normalize(beer.name),
    [...new Set(beer.breweryIds)].sort(),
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
        parent.children!.push(next);
      }
      parent = next;
    }
    parent.children!.push({ id: "beer/" + beer.id, name: beer.name, beer });
  }
  const root = hierarchy(data)
    .sum((d) => (d.beer ? 1 : 0))
    .sort((a, b) => b.value! - a.value!);
  const index = new Map(root.descendants().map((n) => [n.data.id, n]));
  return {
    root,
    review,
    resolve: (id: string) => index.get(id) ?? root,
    path: (n: Branch) => n.ancestors().reverse(),
  };
}
