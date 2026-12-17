import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { GenerativePattern } from "./GenerativePattern";
import { themes, type Motif, appearance } from "./theme";
import { createAtlas } from "../engine";
import { demo } from "../data/demo";
const render = (motif: Motif, seed: string) =>
  renderToStaticMarkup(<GenerativePattern motif={motif} seed={seed} />);
test("sette composizioni SVG riproducibili", () => {
  const patterns = (Object.keys(themes) as Motif[]).map((m) => {
    const svg = render(m, "demo");
    expect(render(m, "demo")).toEqual(svg);
    expect(render(m, "altro")).not.toEqual(svg);
    expect(svg).not.toMatch(/NaN|Infinity|<image/);
    return svg;
  });
  expect(new Set(patterns).size).toBe(7);
});
test("tema ereditato dallo stile più specifico", () => {
  const { root } = createAtlas(demo);
  expect(root.children!.map((n) => appearance(n).motif)).toEqual([
    "bubbles",
    "waves",
    "cells",
    "lattice",
    "seeds",
    "rings",
  ]);
  expect(
    appearance(root.leaves().find((n) => n.data.name === "Basalto")!).motif,
  ).toBe("rings");
});
