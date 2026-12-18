import { treemap, treemapSquarify } from "d3";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ChevronRight } from "lucide-react";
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

/**
 * Cartiglio delle celle minuscole (VISUAL-02): al tocco una cella senza nome
 * visibile mostra nome e conteggio invece di aprirsi; un secondo tocco sulla
 * cella o sul cartiglio la apre. Mouse, penna e tastiera aprono subito.
 */
function usePeek(reset: unknown) {
  const [peek, setPeek] = useState<string | null>(null);
  const touch = useRef(false);
  useEffect(() => setPeek(null), [reset]);
  useEffect(() => {
    if (!peek) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("[data-peek]")) setPeek(null);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setPeek(null);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [peek]);
  return { peek, setPeek, touch };
}

/** Posizione del cartiglio: sopra la cella se c'è spazio, altrimenti sotto; sempre nella mappa. */
export function peekPlace(
  cell: { x0: number; y0: number; x1: number; y1: number },
  w: number,
  h: number,
  pw = Math.min(240, w - 8),
  ph = 76,
) {
  const left = Math.max(
    4,
    Math.min(w - pw - 4, (cell.x0 + cell.x1) / 2 - pw / 2),
  );
  const top =
    cell.y0 - ph - 6 >= 0
      ? cell.y0 - ph - 6
      : Math.min(h - ph - 4, cell.y1 + 6);
  return { left, top, width: pw };
}

export function Treemap({ node, open }: ViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const [[w, h], size] = useState([0, 0]);
  const { peek, setPeek, touch } = usePeek(node);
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
  const peeked = cells.find((c) => c.r.data.id === peek);
  const go = (c: (typeof cells)[number]) =>
    open(c.child, `${c.r.x0 + c.width / 2}px ${c.r.y0 + c.height / 2}px`);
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
          const tiny = label.mode === "count" || label.mode === "none";
          return (
            <button
              key={r.data.id}
              className={"tile " + label.mode}
              data-peek={tiny ? "" : undefined}
              aria-expanded={tiny && peek === r.data.id ? true : undefined}
              data-family={token.family ?? "neutral"}
              aria-label={
                name +
                (count
                  ? " · " + countLabel(child)
                  : beer?.producers.length
                    ? " · " + beer.producers.join(" × ")
                    : "")
              }
              onPointerDown={(e) => {
                touch.current = e.pointerType === "touch";
              }}
              onClick={() => {
                const c = cells.find((c) => c.r.data.id === r.data.id)!;
                if (tiny && touch.current && peek !== r.data.id) {
                  touch.current = false;
                  setPeek(r.data.id);
                  return;
                }
                go(c);
              }}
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
      {peeked && (
        <button
          className="peek"
          data-peek=""
          style={{ ...peeked.style, ...peekPlace(peeked.r, w, h) }}
          aria-label={"Apri " + peeked.r.data.name}
          onClick={() => go(peeked)}
        >
          <span>{peeked.r.data.name}</span>
          <small>
            {peeked.count
              ? countLabel(peeked.child)
              : peeked.beer?.producers.join(" × ")}
          </small>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
