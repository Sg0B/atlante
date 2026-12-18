import { expect, test } from "vitest";
import {
  countLabel,
  createAtlas,
  residualSuffix,
  styleLabel,
  tally,
  unknown,
} from "./engine";
import { demo } from "./data/demo";
import { layout } from "./visualizations/Treemap";
const { root, path, resolve } = createAtlas(demo);
test("conteggi distinti e gerarchia", () => {
  expect(root.value).toBe(50);
  expect(root.children?.map((n) => n.value)).toEqual([18, 12, 7, 5, 4, 4]);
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
      producers: [...b.producers].reverse(),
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
  expect(cells.map((c) => c.value)).toEqual([18, 12, 7, 5, 4, 4]);
  for (const c of cells)
    expect(((c.x1 - c.x0) * (c.y1 - c.y0)) / 216000).toBeCloseTo(
      c.value! / 50,
      1,
    );
  expect(root).not.toHaveProperty("x0");
});

test("birre e sidri: territorio autonomo e conteggi separati", () => {
  const { root, resolve } = createAtlas(demo);
  const sidri = root.children!.find((n) => n.data.name === "Sidri")!;
  expect(sidri.data.beverageType).toBe("cider");
  expect(tally(sidri)).toEqual({ beer: 0, cider: 4 });
  expect(countLabel(root)).toBe("46 birre · 4 sidri");
  expect(countLabel(sidri)).toBe("4 sidri");
  expect(countLabel(resolve("beer/demo-sidro-miele"))).toBe("1 sidro");
  expect(
    root.children!.filter((n) => n.data.beverageType === "beer").length,
  ).toBe(4);
});

test("DATA-03: gruppo residuale con il nome esatto del nodo, distinto dai non classificati", () => {
  const base = demo[0];
  const make = (id: string, over: Partial<typeof base>) => ({
    ...base,
    id,
    name: id,
    producerIds: [id],
    ...over,
  });
  const records = [
    make("a", {
      family: "Ale",
      style: "IPA",
      substyle: "",
      taxonomyPath: ["ale", "ipa"],
    }),
    make("b", {
      family: "Ale",
      style: "IPA",
      substyle: "Double IPA",
      taxonomyPath: ["ale", "ipa", "double-ipa"],
    }),
    make("c", { family: "", style: "", substyle: "", taxonomyPath: [] }),
  ];
  const { root, resolve } = createAtlas(records);
  const ipa = resolve("atlas/Ale/IPA");
  const residual = ipa.children!.find((n) => n.data.group)!;
  expect(residual.data.name).toBe("IPA");
  expect(residual.data.taxonomyId).toBe("ipa");
  expect(residual.data.id).toBe("atlas/Ale/IPA" + residualSuffix);
  expect(residual.leaves().map((n) => n.data.beer!.id)).toEqual(["a"]);
  // Chi non ha classificazione resta nei Territori inesplorati, non nel residuale.
  const lost = root.children!.find((n) => n.data.name === unknown)!;
  expect(lost.data.group).toBeUndefined();
  expect(root.value).toBe(3);
});

test("DATA-03: stile pubblico dichiarato, altrimenti il nodo assegnato", () => {
  const base = { ...demo[0], family: "Ale", style: "Scotch Ale", substyle: "" };
  expect(styleLabel({ ...base, declaredStyle: "Wee Heavy" })).toEqual({
    text: "Wee Heavy",
    declared: true,
  });
  expect(styleLabel({ ...base, declaredStyle: null })).toEqual({
    text: "Scotch Ale",
    declared: false,
  });
  expect(
    styleLabel({ ...base, declaredStyle: null, family: "", style: "" }),
  ).toEqual({ text: "Stile da identificare", declared: false });
});
