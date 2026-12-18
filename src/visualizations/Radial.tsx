import { arc, linkRadial, type HierarchyPointNode } from "d3";
import { appearance } from "../design/theme";
import type { Branch, Entry } from "../engine";
import { circles, ringRadii, sectors, tree, tau } from "./geometry";
import { Stage, Mark } from "./Stage";
import type { ViewProps } from "./index";
// D3 mutates a copy. Selection always resolves to the original shared hierarchy.
function originals(node: Branch) {
  const map = new Map(node.descendants().map((n) => [n.data.id, n]));
  return (n: Branch) => map.get(n.data.id)!;
}
export function Packing(props: ViewProps) {
  const { node, open } = props,
    original = originals(node);
  return (
    <Stage {...props}>
      {(d) =>
        circles(node, d)
          .descendants()
          .slice(1)
          .map((n) => {
            const b = original(n),
              { style, chart } = appearance(b);
            return (
              <Mark key={b.data.id} branch={b} open={open}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={n.r}
                  fill={chart}
                  stroke="var(--ink)"
                  strokeWidth={n.depth === 1 ? 2 : 1}
                  fillOpacity={n.children ? 0.34 : 1}
                />
                {!n.children && n.r > 13 && (
                  <text
                    x={n.x}
                    y={n.y}
                    fill={style.color}
                    fontSize={Math.min(
                      n.r * 0.65,
                      (n.r * 2.35) / n.data.name.length,
                    )}
                  >
                    {n.data.name}
                  </text>
                )}
              </Mark>
            );
          })
      }
    </Stage>
  );
}
export function Sunburst(props: ViewProps) {
  const { node, open } = props,
    original = originals(node);
  return (
    <Stage {...props}>
      {(d) => {
        const r = d / 2,
          step = r / (node.height + 1);
        return (
          <g transform={`translate(${r} ${r})`}>
            {sectors(node)
              .descendants()
              .slice(1)
              .map((n) => {
                const b = original(n),
                  { style, chart } = appearance(b);
                const shape = arc();
                const sector = {
                  startAngle: n.x0,
                  endAngle: n.x1,
                  innerRadius: step * n.y0,
                  outerRadius: step * n.y1,
                };
                const [x, y] = shape.centroid(sector);
                const label =
                  n.depth === 1
                    ? b.data.beer
                      ? b.data.name
                      : String(b.value)
                    : "";
                const font = Math.min(
                  step * 0.48,
                  (step * 1.35) / label.length,
                  (step * (n.x1 - n.x0) * 1.5) / label.length,
                );
                return (
                  <Mark key={b.data.id} branch={b} open={open}>
                    <path
                      d={shape(sector)!}
                      fill={chart}
                      stroke="var(--paper)"
                      strokeWidth={2}
                    />
                    {label && font >= 10 && (
                      <text x={x} y={y} fontSize={font} fill={style.color}>
                        {label}
                      </text>
                    )}
                  </Mark>
                );
              })}
            <text fontSize={step * 0.84}>{node.value}</text>
          </g>
        );
      }}
    </Stage>
  );
}
type Point = HierarchyPointNode<Entry>;
const curve = linkRadial<{ source: Point; target: Point }, Point>()
  .angle((n) => n.x)
  .radius((n) => n.y);
export function Dendrogram(props: ViewProps) {
  const { node, open } = props,
    original = originals(node);
  return (
    <Stage {...props}>
      {(d) => {
        const radius = d * 0.385;
        const root = tree(node, radius);
        const font = Math.min(16, ((tau * radius) / (node.value! + 1)) * 0.76);
        const hub = Math.min(24, d * 0.055);
        const radii = ringRadii(
          root
            .descendants()
            .filter((n) => n.depth > 0 && n.children)
            .map((n) => ({ id: n.data.id, x: n.x, y: n.y })),
          Math.min(13, d * 0.025),
          hub,
        );
        return (
          <g transform={`translate(${d / 2} ${d / 2})`}>
            {root.links().map((link) => (
              <path
                key={link.target.data.id}
                d={curve(link)!}
                stroke={appearance(original(link.target)).chart}
                strokeWidth={link.target.depth === 1 ? 5 : 2}
                fill="none"
              />
            ))}
            {root
              .descendants()
              .slice(1)
              .map((n) => {
                const b = original(n),
                  flip = n.x > Math.PI;
                return (
                  <Mark key={b.data.id} branch={b} open={open}>
                    <g
                      transform={`rotate(${(n.x * 180) / Math.PI - 90}) translate(${n.y} 0)`}
                    >
                      <circle
                        r={
                          n.children
                            ? radii.get(n.data.id)
                            : Math.min(6, font * 0.4)
                        }
                        stroke="var(--ink)"
                        fill={appearance(b).chart}
                      />
                      {!n.children && font >= 9 && (
                        <text
                          transform={flip ? "rotate(180)" : undefined}
                          x={flip ? -8 : 8}
                          style={{
                            textAnchor: flip ? "end" : "start",
                            fontFamily: "Space",
                          }}
                          fontSize={Math.min(
                            font,
                            ((d * 0.11 - 8) * 1.65) / b.data.name.length,
                          )}
                        >
                          {b.data.name}
                        </text>
                      )}
                    </g>
                  </Mark>
                );
              })}
            <circle r={hub} fill="var(--ink)" />
            <text fill="var(--paper)" fontSize={Math.min(21, d * 0.045)}>
              {node.value}
            </text>
          </g>
        );
      }}
    </Stage>
  );
}
