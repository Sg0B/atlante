import type { ComponentType } from "react";
import type { Branch } from "../engine";
import { Treemap } from "./Treemap";
export interface ViewProps {
  node: Branch;
  open: (n: Branch, origin?: string) => void;
}
interface Module {
  id: string;
  title: string;
  description: string;
  Component: ComponentType<ViewProps>;
  requires: string[];
  mobile: boolean;
  live: boolean;
}
export const registry: Record<string, Module> = {
  treemap: {
    id: "treemap",
    title: "Treemap",
    description: "Superfici proporzionali al numero di birre e sidri distinti",
    Component: Treemap,
    requires: ["hierarchy"],
    mobile: true,
    live: true,
  },
};
import { Packing, Sunburst, Dendrogram } from "./Radial";
import { Bubbles } from "./Bubbles";
function register(
  id: string,
  title: string,
  description: string,
  Component: Module["Component"],
) {
  registry[id] = {
    id,
    title,
    description,
    Component,
    requires: ["hierarchy"],
    mobile: true,
    live: true,
  };
}
register(
  "packing",
  "Circle Packing",
  "Ogni cerchio interno è una birra o un sidro",
  Packing,
);
register("sunburst", "Sunburst", "Ogni anello è un livello", Sunburst);
register(
  "radial",
  "Radial Dendrogram",
  "Ogni ramo termina in una birra o in un sidro",
  Dendrogram,
);
register(
  "bubbles",
  "Force-directed Bubbles",
  "Area proporzionale alle voci distinte",
  Bubbles,
);
