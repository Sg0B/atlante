import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { appearance } from "../design/theme";
import type { Branch } from "../engine";
import type { ViewProps } from "./index";
export function Stage({
  node,
  open,
  children,
  round = true,
}: ViewProps & {
  children: (w: number, h: number) => ReactNode;
  round?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [[w, h], size] = useState([0, 0]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      size([e.contentRect.width, e.contentRect.height]),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const d = Math.min(w, h);
  return (
    <div className="stage">
      <div className="plot" ref={ref}>
        {d > 8 && (
          <svg
            width={round ? d : w}
            height={round ? d : h}
            aria-label={node.data.name}
          >
            {children(round ? d : w, round ? d : h)}
          </svg>
        )}
      </div>
      <div className="keyList">
        {node.children?.map((n) => (
          <button key={n.data.id} onClick={() => open(n)}>
            <i style={appearance(n).style} />
            <span>{n.data.name}</span>
            {!n.data.beer && <strong>{n.value}</strong>}
          </button>
        ))}
      </div>
    </div>
  );
}
export function Mark({
  branch,
  open,
  children,
}: Omit<ViewProps, "node"> & { branch: Branch; children: ReactNode }) {
  const name =
    branch.data.name + (branch.data.beer ? "" : " · " + branch.value);
  return (
    <g
      className="mark"
      role="button"
      aria-label={name}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open(branch);
        }
      }}
      onClick={(e) => {
        const rect = e.currentTarget.closest(".scene")!.getBoundingClientRect();
        open(branch, `${e.clientX - rect.left}px ${e.clientY - rect.top}px`);
      }}
    >
      <title>{name}</title>
      {children}
    </g>
  );
}
