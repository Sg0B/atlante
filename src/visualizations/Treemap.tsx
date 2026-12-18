import { treemap, treemapSquarify } from "d3";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { countLabel, type Branch } from "../engine";
import { appearance } from "../design/theme";
import { globals, motifOpacity } from "../design/tokens";
import {
  MotifDefs,
  MotifLayer,
  specKey,
  specOf,
  usePrefix,
} from "../design/Motif";
import { canvasMeasure, fitLabel, resetMeasures } from "./label";
import type { ViewProps } from "./index";

export function layout(node: Branch, w: number, h: number) {
  return (
    treemap<Branch["data"]>()
      .size([w, h])
      .tile(treemapSquarify.ratio(w < 350 ? 1.62 : 1.15))
      .paddingInner(globals.gapPx)
      .round(true)(node.copy()).children ?? []
  );
}

/** Più ampia la cella, più grande il motivo: tre gradini stabili. */
export function motifScale(w: number, h: number) {
  const side = Math.min(w, h);
  return side < 120 ? 0.85 : side < 280 ? 1 : 1.15;
}

/** Misura i testi solo con i font locali caricati: il canvas non li richiede da sé. */
const fontFaces = ["400 16px Archivo", "600 16px Space"];
function useFonts() {
  const [ready, set] = useState(
    () =>
      typeof document === "undefined" ||
      !document.fonts ||
      fontFaces.every((f) => document.fonts.check(f)),
  );
  useEffect(() => {
    if (ready) return;
    let live = true;
    void Promise.all(fontFaces.map((f) => document.fonts.load(f)))
      .catch(() => undefined)
      .then(() => {
        resetMeasures();
        if (live) set(true);
      });
    return () => {
      live = false;
    };
  }, [ready]);
  return ready;
}

export function Treemap({ node, open }: ViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const [[w, h], size] = useState([0, 0]);
  const prefix = usePrefix();
  const fonts = useFonts();
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      size([e.contentRect.width, e.contentRect.height]),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const cells =
    w > 0
      ? layout(node, Math.floor(w), Math.floor(h)).map((r, i) => {
          const child = node.children![i];
          const width = r.x1 - r.x0,
            height = r.y1 - r.y0;
          const { token, style } = appearance(child);
          const spec = specOf(token, motifScale(width, height));
          const beer = child.data.beer;
          const count = beer ? undefined : String(child.value);
          const label = fitLabel(
            {
              name: r.data.name,
              count,
              producer: beer?.producers.join(" × ") || undefined,
              width,
              height,
            },
            canvasMeasure,
          );
          return {
            r,
            child,
            width,
            height,
            token,
            style,
            spec,
            beer,
            count,
            label,
          };
        })
      : [];
  return (
    <div className="map" ref={box} data-fonts={fonts ? "ready" : "loading"}>
      <MotifDefs
        prefix={prefix}
        specs={cells.flatMap((c) => (c.spec ? [c.spec] : []))}
      />
      {cells.map(
        ({
          r,
          child,
          width,
          height,
          token,
          style,
          spec,
          beer,
          count,
          label,
        }) => {
          const name = r.data.name;
          return (
            <button
              key={r.data.id}
              className={"tile " + label.mode}
              data-family={token.family ?? "neutral"}
              aria-label={
                name +
                (count
                  ? " · " + countLabel(child)
                  : beer?.producers.length
                    ? " · " + beer.producers.join(" × ")
                    : "")
              }
              onClick={() =>
                open(child, `${r.x0 + width / 2}px ${r.y0 + height / 2}px`)
              }
              style={
                {
                  ...style,
                  left: r.x0,
                  top: r.y0,
                  width,
                  height,
                  padding: label.mode === "none" ? 0 : label.pad,
                } as CSSProperties
              }
            >
              {spec && (
                <MotifLayer
                  href={prefix + specKey(spec)}
                  opacity={motifOpacity(token, width, height)}
                />
              )}
              {label.lines.length > 0 && (
                <span style={{ fontSize: label.nameSize }}>
                  {label.lines.join("\n")}
                </span>
              )}
              {beer && label.producerSize > 0 && (
                <small style={{ fontSize: label.producerSize }}>
                  {beer.producers.join(" × ")}
                </small>
              )}
              {count && label.countSize > 0 && (
                <strong
                  style={{
                    fontSize: label.countSize,
                    marginTop: label.lines.length ? label.nameSize * 0.18 : 0,
                  }}
                >
                  {count}
                </strong>
              )}
            </button>
          );
        },
      )}
    </div>
  );
}
