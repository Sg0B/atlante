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
    description: "Superfici proporzionali al numero di birre distinte",
    Component: Treemap,
    requires: ["hierarchy"],
    mobile: true,
    live: true,
  },
};
