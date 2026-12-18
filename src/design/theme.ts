import type { Branch } from "../engine";
export const themes = {
  bubbles: ["#D9F46C", "#284C39", "#284C39"],
  waves: ["#E9A43A", "#FFF0B7", "#202020"],
  lattice: ["#CE503C", "#FFC6B1", "#202020"],
  rings: ["#332A2C", "#F1DBCA", "#F1DBCA"],
  ellipses: ["#D5C9A2", "#73633B", "#202020"],
  cells: ["#435AC2", "#B6CBFF", "#EEEDE5"],
  // Sidri: territorio autonomo, pattern ispirato ai semi della frutta.
  seeds: ["#B8CB46", "#354C20", "#354C20"],
} as const;
export type Motif = keyof typeof themes;
const assignments = new Map<string, Motif>([
  ["Ale", "bubbles"],
  ["Pale Ale & IPA", "bubbles"],
  ["IPA", "bubbles"],
  ["Pale Ale", "bubbles"],
  ["Lager", "waves"],
  ["Ale belghe", "lattice"],
  ["Speciali", "lattice"],
  ["Stout", "rings"],
  ["Stout & Porter", "rings"],
  ["Frumento", "ellipses"],
  ["Acide", "cells"],
  ["Acide e miste", "cells"],
]);
export function appearance(n: Branch) {
  const ancestors = n.ancestors();
  const cider =
    n.data.beer?.beverageType === "cider" ||
    ancestors.some((a) => a.data.beverageType === "cider");
  const motif: Motif = cider
    ? "seeds"
    : (ancestors
        .filter((a) => !a.data.beer)
        .map((a) => assignments.get(a.data.name))
        .find(Boolean) ?? "rings");
  const [background, pattern, color] = themes[motif];
  return { motif, style: { background, color, "--pattern": pattern } };
}
