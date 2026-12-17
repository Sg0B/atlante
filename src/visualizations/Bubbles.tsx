import { Stage, Mark } from "./Stage";
import { bubbles } from "./geometry";
import { appearance } from "../design/theme";
import { GenerativePattern } from "../design/GenerativePattern";
import type { ViewProps } from "./index";
export function Bubbles(props: ViewProps) {
  return (
    <Stage {...props} round={false}>
      {(w, h) =>
        bubbles(props.node, w, h).map(({ branch: b, x, y, r }) => {
          const { style, motif } = appearance(b);
          return (
            <Mark key={b.data.id} branch={b} open={props.open}>
              <circle cx={x} cy={y} r={r} fill={style.background} />
              <svg
                x={x - r * 0.36}
                y={y - r * 0.84}
                width={r * 0.72}
                height={r * 0.49}
                color={style["--pattern"]}
              >
                <GenerativePattern seed={b.data.id} motif={motif} />
              </svg>
              <text
                x={x}
                y={y}
                fill={style.color}
                fontSize={Math.min(r * 0.32, (2.38 * r) / b.data.name.length)}
              >
                {b.data.name}
              </text>
              {!b.data.beer && (
                <text
                  x={x}
                  y={y + r * 0.48}
                  fill={style.color}
                  fontSize={r * 0.53}
                >
                  {b.value}
                </text>
              )}
            </Mark>
          );
        })
      }
    </Stage>
  );
}
