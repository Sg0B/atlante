import { expect, test } from "vitest";
import registry from "./visual-registry.json";
import fixture from "../../e2e/fixtures/visual-rc2.json";
import { parseDataset } from "../data/load";
import { createAtlas, tally, ungrouped, type Branch } from "../engine";
import { appearance, tokenOf } from "./theme";
import {
  blend,
  contrast,
  fnv1a,
  motifOpacity,
  neutral,
  ownToken,
  patterns,
  resolveToken,
  tileBox,
  tokenIds,
  variation,
  worstContrast,
} from "./tokens";

const taxonomy = fixture.taxonomy;
const parent = new Map(taxonomy.map((t) => [t.id, t.parentId]));
const rootOf = (id: string) => {
  while (parent.get(id)) id = parent.get(id)!;
  return id;
};

test("tutti i 98 ID della tassonomia RC2 hanno un token esplicito", () => {
  expect(tokenIds).toHaveLength(98);
  expect(new Set(taxonomy.map((t) => t.id))).toEqual(new Set(tokenIds));
  for (const id of tokenIds) {
    const token = ownToken(id)!;
    expect(token.background).toMatch(/^#[0-9A-F]{6}$/i);
    expect(token.ink).toMatch(/^#[0-9A-F]{6}$/i);
    expect(token.text).toMatch(/^#[0-9A-F]{6}$/i);
    expect(token.chartColor).toMatch(/^#[0-9A-F]{6}$/i);
    expect(patterns[token.patternId!]).toBeDefined();
  }
});

test("famiglia e pattern principale seguono la radice reale", () => {
  const primary = registry.families;
  for (const id of tokenIds) {
    const family = ownToken(rootOf(id))!.family!;
    expect(ownToken(id)!.family).toBe(family);
    expect(ownToken(id)!.patternId).toBe(primary[family].primaryPattern);
  }
  expect(
    Object.fromEntries(
      ["ale", "lager", "acide", "speciali", "sidri"].map((id) => [
        id,
        [ownToken(id)!.background, ownToken(id)!.ink, ownToken(id)!.patternId],
      ]),
    ),
  ).toEqual({
    ale: ["#B1A18C", "#38574C", "ale-1"],
    lager: ["#DFC28B", "#92662F", "lager-4"],
    acide: ["#C9B6C5", "#68455E", "acide-2"],
    speciali: ["#D6A18A", "#8C4436", "speciali-1"],
    sidri: ["#CED4A1", "#67783B", "sidri-2"],
  });
});

test("contrasto ≥ 4.5:1 su fondo pieno e sul composto del motivo", () => {
  for (const id of tokenIds) {
    const token = ownToken(id)!;
    expect(worstContrast(token)).toBeGreaterThanOrEqual(4.5);
    // Anche con la variazione delle singole schede e nelle celle piccole.
    const beer = variation(token, "beer-" + id);
    expect(worstContrast(beer)).toBeGreaterThanOrEqual(4.5);
    expect(token.opacity).toBeLessThanOrEqual(
      registry.globals.maxPatternOpacity,
    );
  }
  expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21);
  expect(blend("#000000", "#FFFFFF", 0.5)).toBe("#808080");
  expect(contrast(neutral.text, neutral.background)).toBeGreaterThanOrEqual(
    4.5,
  );
});

test("ID nuovi: antenato più vicino, cicli protetti, radice ignota neutra", () => {
  const extra = new Map<string, string | null>([
    ["hazy-dipa-nuova", "double-ipa"],
    ["sottostile-nuovo", "hazy-dipa-nuova"],
    ["radice-ignota", null],
    ["figlio-ignoto", "radice-ignota"],
    ["ciclo-a", "ciclo-b"],
    ["ciclo-b", "ciclo-a"],
  ]);
  const parentOf = (id: string) => extra.get(id) ?? parent.get(id);
  expect(resolveToken("sottostile-nuovo", parentOf)).toBe(
    ownToken("double-ipa"),
  );
  expect(resolveToken("figlio-ignoto", parentOf)).toBe(neutral);
  expect(resolveToken("ciclo-a", parentOf)).toBe(neutral);
  expect(resolveToken(null, parentOf)).toBe(neutral);
  expect(resolveToken("__proto__", parentOf)).toBe(neutral);
  expect(neutral).toMatchObject({
    background: "#D8D2C7",
    text: "#242C27",
    patternId: null,
  });
});

test("FNV-1a 32 bit stabile e variazione entro i limiti", () => {
  expect(fnv1a("")).toBe(0x811c9dc5);
  expect(fnv1a("a")).toBe(0xe40c292c);
  expect(fnv1a("foobar")).toBe(0xbf9cf968);
  const base = ownToken("ipa")!;
  for (let i = 0; i < 300; i++) {
    const v = variation(base, "v" + i);
    expect(v).toEqual(variation(base, "v" + i));
    expect(v.tileSize / base.tileSize).toBeGreaterThanOrEqual(0.88 - 1e-9);
    expect(v.tileSize / base.tileSize).toBeLessThanOrEqual(1.12 + 1e-9);
    expect(Math.abs(v.rotation - base.rotation)).toBeLessThanOrEqual(8);
    expect(v.opacity).toBeCloseTo(base.opacity * 0.85);
    expect([v.background, v.ink, v.text]).toEqual([
      base.background,
      base.ink,
      base.text,
    ]);
  }
});

test("tile: lato maggiore, proporzioni conservate; celle piccole attenuate", () => {
  const box = tileBox("lager-4", 65);
  expect(box.height).toBeCloseTo(65);
  expect(box.width).toBeCloseTo(36.13, 2);
  const ipa = ownToken("ipa")!;
  expect(motifOpacity(ipa, 300, 300)).toBe(0.22);
  expect(motifOpacity(ipa, 69, 300)).toBe(0.08);
  expect(motifOpacity(ipa, 300, 53)).toBe(0.08);
});

test("geometria locale: solo tracciati, niente script o risorse esterne", () => {
  const text = JSON.stringify(patterns);
  expect(text).not.toMatch(/script|href|url\(|https?:|<|on\w+=/i);
  for (const g of Object.values(patterns)) {
    expect(g.width).toBeGreaterThan(0);
    for (const p of g.paths)
      expect(p.d).toMatch(/^[MmZzLlHhVvCcSsQqTtAa0-9.,\s+-eE]+$/);
  }
});

test("fixture RC2: conteggi per famiglia e gruppo Senza sottostile", () => {
  const { records } = parseDataset(fixture);
  const { root } = createAtlas(records);
  const counts = (n: Branch) =>
    Object.fromEntries(n.children!.map((c) => [c.data.name, c.value]));
  expect(root.value).toBe(497);
  expect(tally(root)).toEqual({ beer: 474, cider: 23 });
  expect(counts(root)).toEqual({
    Ale: 330,
    "Acide e selvagge": 98,
    Lager: 42,
    Sidri: 23,
    Speciali: 4,
  });
  const ale = root.children!.find((n) => n.data.name === "Ale")!;
  expect(counts(ale)).toMatchObject({
    IPA: 128,
    "Stout e Porter": 69,
    "Belghe e d'abbazia": 36,
    "Birre di frumento": 28,
    [ungrouped]: 5,
  });
  const ipa = ale.children!.find((n) => n.data.name === "IPA")!;
  expect(counts(ipa)).toMatchObject({
    "Double IPA": 30,
    NEIPA: 30,
    [ungrouped]: 29,
  });
  // Ogni scheda una sola volta.
  const ids = root.leaves().map((n) => n.data.id);
  expect(new Set(ids).size).toBe(497);
  // Il gruppo eredita il token del nodo; nessun nodo noto resta neutro.
  const group = ipa.children!.find((n) => n.data.group)!;
  expect(tokenOf(group)).toBe(tokenOf(ipa));
  for (const n of root.descendants().slice(1))
    expect(tokenOf(n).family).not.toBeNull();
  const leaf = group.children![0];
  expect(appearance(leaf).style.background).toBe(ownToken("ipa")!.background);
});
