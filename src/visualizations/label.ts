/**
 * Impaginazione del testo di una cella Treemap: nome e numero impilati,
 * ridotti fino a stare nella cella senza troncare. Se non ci stanno si passa
 * a nome su una riga + numero, poi al solo numero, poi a nessuna etichetta
 * (nome e numero restano nell'Elenco e nel nome accessibile).
 */
export type Measure = (text: string, family: "display" | "body") => number;

export interface CellLabel {
  mode: "full" | "compact" | "count" | "none";
  pad: number;
  lines: string[];
  nameSize: number;
  countSize: number;
  producerSize: number;
}

const NAME_MIN = 10,
  COUNT_MIN = 11,
  PRODUCER_MIN = 10,
  LINE = 1.02,
  DIGITS = 0.8,
  // Margine sulle misure: kerning e arrotondamenti del browser.
  SAFE = 1.06;

/** Stima senza canvas (test, SSR): Archivo Black è larga. */
export const estimate: Measure = (text, family) =>
  text.length * (family === "display" ? 0.7 : 0.56);

/** Divisioni del nome in 1-3 righe sugli spazi, la più bilanciata per numero di righe. */
export function splits(name: string, measure: Measure) {
  const words = name.split(/\s+/).filter(Boolean);
  const result: string[][] = [[words.join(" ")]];
  const width = (s: string) => measure(s, "display");
  for (let lines = 2; lines <= Math.min(3, words.length); lines++) {
    let best: string[] | null = null,
      score = Infinity;
    const walk = (start: number, acc: string[]) => {
      if (acc.length === lines - 1) {
        const all = [...acc, words.slice(start).join(" ")];
        const s = Math.max(...all.map(width));
        if (s < score) [score, best] = [s, all];
        return;
      }
      for (let i = start + 1; i <= words.length - (lines - acc.length - 1); i++)
        walk(i, [...acc, words.slice(start, i).join(" ")]);
    };
    walk(0, []);
    if (best) result.push(best);
  }
  return result;
}

export function fitLabel(
  {
    name,
    count,
    producer,
    width,
    height,
  }: {
    name: string;
    count?: string;
    producer?: string;
    width: number;
    height: number;
  },
  measure: Measure = estimate,
): CellLabel {
  const pad = Math.max(4, Math.min(18, Math.min(width, height) * 0.065));
  const aw = width - 2 * pad,
    ah = height - 2 * pad;
  const none: CellLabel = {
    mode: "none",
    pad,
    lines: [],
    nameSize: 0,
    countSize: 0,
    producerSize: 0,
  };
  if (aw <= 4 || ah <= 6) return none;
  const em = (s: string, f: "display" | "body" = "display") =>
    measure(s, f) * SAFE;
  const countEm = count ? em(count) : 0;
  let best: CellLabel = none;
  for (const lines of splits(name, measure)) {
    const lineEm = Math.max(...lines.map((l) => em(l)));
    let countSize = count ? Math.min(aw / countEm, ah * 0.56, 168) : 0;
    let nameSize = Math.min(
      aw / lineEm,
      count ? Math.max(14, countSize * 0.4) : 44,
      56,
    );
    const pEm = producer ? em(producer, "body") : 0;
    let producerSize = producer
      ? Math.min(aw / pEm, Math.max(11, nameSize * 0.42), 16)
      : 0;
    if (producerSize < PRODUCER_MIN) producerSize = 0;
    const total = () =>
      lines.length * nameSize * LINE +
      (count ? nameSize * 0.18 + countSize * DIGITS : 0) +
      (producerSize ? producerSize * 1.6 : 0);
    if (total() > ah) {
      // Riduce prima il numero fino a 1,6 volte il nome, poi tutto in proporzione.
      if (count) {
        const room =
          ah -
          lines.length * nameSize * LINE -
          nameSize * 0.18 -
          (producerSize ? producerSize * 1.6 : 0);
        countSize = Math.max(
          Math.min(countSize, room / DIGITS),
          nameSize * 1.6,
        );
        countSize = Math.min(countSize, aw / countEm);
      }
      const k = Math.min(1, ah / total());
      nameSize *= k;
      countSize *= k;
      producerSize *= k;
      if (producerSize && producerSize < PRODUCER_MIN) {
        producerSize = 0;
      }
    }
    if (nameSize < NAME_MIN || (count && countSize < COUNT_MIN)) continue;
    const candidate: CellLabel = {
      mode: lines.length === 1 && count && nameSize < 14 ? "compact" : "full",
      pad,
      lines,
      nameSize,
      countSize,
      producerSize,
    };
    // Preferisce il nome più grande; a parità (±8%) meno righe.
    if (best.mode === "none" || nameSize > best.nameSize * 1.08)
      best = candidate;
  }
  if (best.mode !== "none") return best;
  if (count) {
    const countSize = Math.min(aw / countEm, ah / DIGITS, 26);
    if (countSize >= COUNT_MIN) return { ...none, mode: "count", countSize };
  }
  return none;
}

let context: CanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();
/** Misura reale con canvas e i font locali; senza canvas usa la stima. */
export const canvasMeasure: Measure = (text, family) => {
  const key = family + "\u0000" + text;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (context === undefined)
    context =
      typeof document === "undefined"
        ? null
        : document.createElement("canvas").getContext("2d");
  if (!context) return estimate(text, family);
  context.font = family === "display" ? "400 100px Archivo" : "600 100px Space";
  const value = context.measureText(text).width / 100;
  cache.set(key, value);
  return value;
};
export function resetMeasures() {
  cache.clear();
}
