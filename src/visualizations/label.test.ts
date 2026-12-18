import { expect, test } from "vitest";
import { estimate, fitLabel, splits } from "./label";

const names = [
  "Ale",
  "Birre di frumento",
  "Acide e selvagge",
  "Belgian Strong Golden Ale",
  "Flanders Red / Brown Ale",
  "Lichtenhainer",
  "Senza sottostile",
];
const sizes = [
  [12, 12],
  [30, 20],
  [44, 44],
  [60, 120],
  [70, 54],
  [96, 40],
  [140, 90],
  [200, 300],
  [320, 500],
  [418, 640],
  [900, 300],
];

test("nome e numero sempre dentro la cella, senza troncare", () => {
  for (const name of names)
    for (const [width, height] of sizes)
      for (const count of ["4", "29", "330", undefined]) {
        const l = fitLabel({ name, count, width, height });
        const aw = width - 2 * l.pad,
          ah = height - 2 * l.pad;
        if (l.lines.length) {
          expect(l.lines.join(" ")).toBe(name);
          for (const line of l.lines)
            expect(estimate(line, "display") * l.nameSize).toBeLessThanOrEqual(
              aw + 0.01,
            );
          expect(l.nameSize).toBeGreaterThanOrEqual(10);
        }
        if (count && l.countSize)
          expect(estimate(count, "display") * l.countSize).toBeLessThanOrEqual(
            aw + 0.01,
          );
        const used =
          l.lines.length * l.nameSize * 1.02 +
          (count && l.lines.length ? l.nameSize * 0.18 : 0) +
          (count ? l.countSize * 0.8 : 0);
        expect(used).toBeLessThanOrEqual(ah + 0.01);
        if (!count) expect(l.mode === "count").toBe(false);
      }
});

test("celle grandi: nome e numero impilati; minuscole: solo numero o niente", () => {
  expect(
    fitLabel({ name: "Ale", count: "330", width: 418, height: 640 }),
  ).toMatchObject({
    mode: "full",
    lines: ["Ale"],
  });
  expect(
    fitLabel({
      name: "Belgian Strong Golden Ale",
      count: "2",
      width: 40,
      height: 40,
    }).mode,
  ).toBe("count");
  expect(
    fitLabel({
      name: "Belgian Strong Golden Ale",
      count: "2",
      width: 12,
      height: 12,
    }).mode,
  ).toBe("none");
  expect(splits("Acide e selvagge", estimate)).toContainEqual([
    "Acide e",
    "selvagge",
  ]);
});
