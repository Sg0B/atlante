import { treemap } from "d3";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight } from "lucide-react";
import { appearance, type Branch } from "../engine";
import { Flora } from "../Flora";
import type { ViewProps } from "./index";
export function layout(node: Branch, w: number, h: number) {
  return (
    treemap<Branch["data"]>()
      .size([w, h])
      .paddingInner(w < 500 ? 4 : 6)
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
          const child = node.children![i],
            { shade, light, kind } = appearance(child);
          const width = r.x1 - r.x0,
            height = r.y1 - r.y0;
          const tiny = width < 44 || height < 44;
          const count = child.data.beer
            ? ""
            : child.value + (child.value === 1 ? " birra" : " birre");
          const longest = Math.max(
            ...r.data.name.split(" ").map((s) => s.length),
          );
          const font = Math.min(
            48,
            (width * 1.48) / longest,
            width * 0.18,
            height / (count ? 4 : 3),
          );
          return (
            <button
              key={r.data.id}
              className={"tile " + (light ? "gold" : "")}
              disabled={tiny}
              aria-label={r.data.name + " " + count}
              onClick={() =>
                open(child, `${r.x0 + width / 2}px ${r.y0 + height / 2}px`)
              }
              style={
                {
                  left: r.x0,
                  top: r.y0,
                  width,
                  height,
                  "--base": shade,
                  "--art": Math.min(width * 0.76, height * 1.15) + "px",
                  fontSize: Math.max(12, font) + "px",
                } as CSSProperties
              }
            >
              <Flora kind={kind} />
              {!tiny && (
                <>
                  <span>{r.data.name}</span>
                  {count && height > 72 && <small>{count}</small>}
                  {height > 110 && <ArrowUpRight size={19} />}
                </>
              )}
            </button>
          );
        })}
    </div>
  );
}
