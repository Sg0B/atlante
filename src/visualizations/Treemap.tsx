import { treemap, treemapSquarify } from "d3";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { countLabel, type Branch } from "../engine";
import { GenerativePattern } from "../design/GenerativePattern";
import { appearance } from "../design/theme";
import type { ViewProps } from "./index";
export function layout(node: Branch, w: number, h: number) {
  return (
    treemap<Branch["data"]>()
      .size([w, h])
      .tile(treemapSquarify.ratio(w < 350 ? 1.62 : 1.15))
      .paddingInner(w < 500 ? 2 : 3)
      .round(true)(node.copy()).children ?? []
  );
}
export function Treemap({ node, open }: ViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const [[w, h], size] = useState([0, 0]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      size([e.contentRect.width, e.contentRect.height]),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="map" ref={box}>
      {w > 0 &&
        layout(node, w, h).map((r, i) => {
          const child = node.children![i];
          const { style, motif } = appearance(child);
          const width = r.x1 - r.x0,
            height = r.y1 - r.y0;
          const tiny = width < 44 || height < 44;
          const count = child.data.beer ? "" : String(child.value);
          const name = r.data.name;
          const pad = Math.min(
            24,
            Math.max(6, Math.min(width, height) * 0.062),
          );
          const lines = name.length > 10 && name.includes(" ") ? 2 : 1;
          const parts =
            lines === 2
              ? [
                  name.slice(0, name.lastIndexOf(" ")),
                  name.slice(name.lastIndexOf(" ") + 1),
                ]
              : [name];
          const chars = Math.max(...parts.map((s) => s.length));
          const arrow = width > 140 && height > 90;
          const font = Math.max(
            10,
            Math.min(
              64,
              (width - 2 * pad - (arrow ? width * 0.12 : 0)) / (chars * 0.81),
              (height * 0.33) / lines,
              width * 0.155,
            ),
          );
          // Celle strette (es. sei territori a 320 px): la parola più lunga va a capo invece di uscire.
          const squeeze =
            chars * 0.81 * font > width - 2 * pad - (arrow ? width * 0.12 : 0);
          const tall = height > width * 1.14;
          const numeral = !count
            ? 0
            : Math.min(
                height * 0.48,
                width *
                  (tall
                    ? count.length === 1
                      ? 0.86
                      : 0.56
                    : count.length === 1
                      ? 0.51
                      : 0.3),
                260,
              );
          const art = Math.min(
            height * 1.06,
            width * (!count ? 0.96 : count.length === 1 ? 0.71 : 0.58),
          );
          const top = pad + font * lines + pad * 0.65;
          return (
            <button
              key={r.data.id}
              className={tall ? "tile tall" : "tile"}
              disabled={tiny}
              aria-label={name + (count ? " " + countLabel(child) : "")}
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
                  padding: pad,
                  "--art": art + "px",
                  "--top": top + "px",
                  "--bottom": numeral * 0.76 + pad * 2 + "px",
                } as CSSProperties
              }
            >
              {!tiny && <GenerativePattern motif={motif} seed={r.data.id} />}
              {!tiny && (
                <>
                  <span
                    style={
                      squeeze
                        ? {
                            fontSize: font,
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                            hyphens: "auto",
                          }
                        : { fontSize: font }
                    }
                  >
                    {parts.join("\n")}
                  </span>
                  {arrow && (
                    <ArrowUpRight
                      size={Math.min(42, width * 0.095, height * 0.18)}
                      strokeWidth={2.2}
                    />
                  )}
                  {count && (
                    <strong style={{ fontSize: numeral }}>{count}</strong>
                  )}
                </>
              )}
            </button>
          );
        })}
    </div>
  );
}
