import { hierarchy, color, type HierarchyNode } from "d3";
export interface Beer {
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
export const palette: Record<string, string> = {
  Ale: "#98613D",
  Lager: "#C5A65B",
  "Acide e miste": "#718F65",
  Speciali: "#9784A3",
  [unknown]: "#777777",
};
export interface Entry {
  id: string;
  name: string;
  beer?: Beer;
  children?: Entry[];
}
export type Branch = HierarchyNode<Entry>;
const normalize = (s: string) => s.toLowerCase().trim().replace(/\s+/g, " ");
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
    const key = JSON.stringify([
      normalize(beer.name),
      [...new Set(beer.breweries.map(normalize))].sort(),
    ]);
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
export function appearance(n: Branch) {
  const family = n.ancestors().find((a) => a.depth === 1)?.data.name ?? unknown;
  const base = palette[family] ?? palette[unknown];
  const index = n.parent?.children?.indexOf(n) ?? 0;
  const shade =
    n.depth === 1
      ? base
      : color(base)!
          .darker((index % 5) * 0.11 + 0.08)
          .formatHex();
  return {
    shade,
    light: family === "Lager" && n.depth === 1,
    kind:
      family === "Lager"
        ? "lager"
        : family === "Ale"
          ? "ale"
          : family === unknown
            ? "scure"
            : family === "Speciali"
              ? "special"
              : "acide",
  };
}
