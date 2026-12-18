import { test, expect } from "vitest";
import { demo } from "../data/demo";
import { createAtlas } from "../engine";
import { bubbles, circles, sectors, tree, tau } from "./geometry";
const { root } = createAtlas(demo);
test("le tre gerarchie conservano tutte le foglie e i pesi", () => {
  for (const layout of [circles(root, 330), tree(root, 130), sectors(root)]) {
    expect(layout.leaves().map((n) => n.data.id)).toEqual(
      root.leaves().map((n) => n.data.id),
    );
    expect(layout.value).toBe(50);
  }
  for (const s of sectors(root).children!)
    expect((s.x1 - s.x0) / tau).toBeCloseTo(s.value! / 50);
  expect(root).not.toHaveProperty("x");
});
test("bolle nel viewport con area proporzionale", () => {
  for (const [w, h] of [
    [304, 350],
    [910, 612],
  ]) {
    const points = bubbles(root, w, h);
    for (const p of points) {
      expect(p.r ** 2 / p.branch.value!).toBeCloseTo(points[0].r ** 2 / 18);
      expect(Math.min(p.x, p.y, w - p.x, h - p.y)).toBeGreaterThanOrEqual(p.r);
      for (const q of points)
        if (q !== p)
          expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(
            p.r + q.r,
          );
    }
  }
});
