import { test, expect } from "vitest";
import { demo } from "../data/demo";
import { createAtlas } from "../engine";
import { bubbles, circles, ringRadii, sectors, tree, tau } from "./geometry";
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

test("Radiale: nodi senza sovrapposizioni, anche fra anelli (VISUAL-02)", () => {
  const nodes = [
    { id: "a", x: 0, y: 100 },
    { id: "b", x: 0.02, y: 100 },
    { id: "c", x: 0.05, y: 92 },
    { id: "d", x: 1, y: 100 },
    { id: "e", x: 3, y: 100 },
    { id: "f", x: 2, y: 20 },
  ];
  const radii = ringRadii(nodes, 13, 12);
  const xy = (n: (typeof nodes)[number]) => [
    n.y * Math.sin(n.x),
    -n.y * Math.cos(n.x),
  ];
  for (const a of nodes)
    for (const b of nodes)
      if (a !== b && radii.get(a.id)! > 1.5 && radii.get(b.id)! > 1.5) {
        const [ax, ay] = xy(a),
          [bx, by] = xy(b);
        expect(radii.get(a.id)! + radii.get(b.id)!).toBeLessThanOrEqual(
          Math.hypot(ax - bx, ay - by),
        );
      }
  expect(radii.get("e")).toBe(13);
  // Il cerchio centrale (12) limita il nodo vicino al centro.
  expect(radii.get("f")).toBeLessThanOrEqual(20 - 12);
});
