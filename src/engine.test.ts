import { expect, test } from "vitest";
import { createAtlas, unknown } from "./engine";
import { demo } from "./data/demo";
import { layout } from "./visualizations/Treemap";
const { root, path, resolve } = createAtlas(demo);
test("conteggi distinti e gerarchia", () => {
  expect(root.value).toBe(46);
  expect(root.children?.map((n) => n.value)).toEqual([18, 12, 7, 5, 4]);
  expect(root.leaves().every((n) => n.value === 1)).toBe(true);
  expect(root.children?.at(-1)?.data.name).toBe(unknown);
});
test("collaborazioni, tag e righe ripetute non moltiplicano le birre", () => {
  expect(createAtlas([demo[0], demo[0]]).root.value).toBe(1);
});
test("identità ambigua da rivedere senza fusione automatica", () => {
  const b = demo[0];
  const a = createAtlas([
    b,
    {
      ...b,
      name: "  BOSCO  ALTO",
      breweries: [...b.breweries].reverse(),
      id: "v2",
    },
  ]);
  expect(a.review).toHaveLength(1);
  expect(a.root.value).toBe(2);
});
test("filtri prima del conteggio", () => {
  expect(createAtlas(demo, (b) => b.tags.includes("DDH")).root.value).toBe(1);
  expect(createAtlas([]).root.value).toBe(0);
});
test("percorso e fallback", () => {
  expect(path(resolve("beer/demo-bosco-alto")).map((n) => n.data.name)).toEqual(
    ["Atlante", "Ale", "IPA", "American IPA", "Bosco Alto"],
  );
  expect(resolve("errato")).toBe(root);
});
test("layout proporzionale senza modificare il nodo originale", () => {
  const cells = layout(root, 360, 600);
  expect(cells.map((c) => c.value)).toEqual([18, 12, 7, 5, 4]);
  for (const c of cells)
    expect(((c.x1 - c.x0) * (c.y1 - c.y0)) / 216000).toBeCloseTo(
      c.value! / 46,
      1,
    );
  expect(root).not.toHaveProperty("x0");
});
