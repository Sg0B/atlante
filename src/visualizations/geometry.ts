import {
  forceSimulation,
  forceX,
  forceY,
  forceCollide,
  pack,
  partition,
  cluster,
  type SimulationNodeDatum,
} from "d3";
import type { Branch } from "../engine";
export const tau = Math.PI * 2;
export function circles(node: Branch, size: number) {
  return pack<Branch["data"]>().size([size, size]).padding(4)(node.copy());
}
export function sectors(node: Branch) {
  return partition<Branch["data"]>().size([tau, node.height + 1])(node.copy());
}
export function tree(node: Branch, radius: number) {
  return cluster<Branch["data"]>().size([tau, radius])(node.copy());
}
interface Bubble extends SimulationNodeDatum {
  branch: Branch;
  r: number;
  x: number;
  y: number;
}
export function bubbles(node: Branch, w: number, h: number) {
  const children = node.children ?? [];
  const scale = Math.min(
    Math.sqrt((w * h * 0.55) / Math.PI / (node.value || 1)),
    (Math.min(w, h) * 0.47) / Math.sqrt(children[0]?.value || 1),
  );
  const points: Bubble[] = children.map((branch, i) => ({
    branch,
    r: Math.sqrt(branch.value!) * scale,
    x: Math.cos(i * 2.4) * w * 0.28,
    y: Math.sin(i * 2.4) * h * 0.28,
  }));
  const sim = forceSimulation(points)
    .stop()
    .force("x", forceX(0).strength(0.08))
    .force("y", forceY(0).strength(0.08))
    .force("collision", forceCollide<Bubble>((p) => p.r + 2).iterations(3));
  sim.tick(105).alpha(0).velocityDecay(0.8).tick(20);
  if (!points.length) return [];
  const bounds = (axis: "x" | "y") => {
    const start = Math.min(...points.map((p) => p[axis] - p.r)),
      end = Math.max(...points.map((p) => p[axis] + p.r));
    return { center: (start + end) / 2, length: end - start };
  };
  const x = bounds("x"),
    y = bounds("y"),
    fit = Math.min((w - 4) / x.length, (h - 4) / y.length);
  return points.map((p) => ({
    branch: p.branch,
    x: w / 2 + (p.x - x.center) * fit,
    y: h / 2 + (p.y - y.center) * fit,
    r: p.r * fit,
  }));
}

/**
 * Raggi dei nodi interni del Radiale (VISUAL-02): nessun nodo si sovrappone
 * a un altro né al cerchio centrale. Coordinate polari del cluster (x angolo,
 * y distanza). Ogni raggio è al massimo `max` e al più metà della distanza dal
 * vicino più prossimo, meno 0,5 px; mai sotto `min`.
 */
export function ringRadii(
  nodes: { id: string; x: number; y: number }[],
  max: number,
  hub = 0,
  min = 1.5,
) {
  const points = nodes.map((n) => ({
    id: n.id,
    y: n.y,
    px: n.y * Math.sin(n.x),
    py: -n.y * Math.cos(n.x),
  }));
  const radii = new Map<string, number>();
  for (const a of points) {
    let r = Math.min(max, a.y - hub - 1);
    for (const b of points)
      if (b !== a)
        r = Math.min(r, Math.hypot(a.px - b.px, a.py - b.py) / 2 - 0.5);
    radii.set(a.id, Math.max(min, r));
  }
  return radii;
}
