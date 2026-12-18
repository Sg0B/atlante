import registry from "./visual-registry.json";
import geometry from "./pattern-geometry.json";

/**
 * Identità grafica della tassonomia (Sprint VISUAL-01).
 * Fonte di verità: visual-registry.json, indicizzato per taxonomy ID reale.
 * Il modulo è indipendente dal dominio dati: riceve ID e una funzione parentOf.
 * I colori sono identità visiva, non misure (SRM, EBC, ABV, IBU…).
 */
export type Family = "ale" | "lager" | "acide" | "speciali" | "sidri";
export type PatternId = keyof typeof geometry;

export interface Token {
  family: Family | null;
  background: string;
  ink: string;
  text: string;
  patternId: PatternId | null;
  /** Lato maggiore del tile in CSS px. */
  tileSize: number;
  rotation: number;
  /** Opacità del solo strato motivo, mai della cella. */
  opacity: number;
  chartColor: string;
}

export interface Shape {
  d: string;
  fill?: false;
  strokeWidth?: number;
}
export interface Geometry {
  width: number;
  height: number;
  paths: Shape[];
}

export const globals = registry.globals;
export const patterns = geometry as Record<PatternId, Geometry>;
const raw = registry.nodes as Record<
  string,
  Omit<Token, "family"> & { family: Family }
>;

/** Fondo neutro per radici ignote o voci senza antenati con token. */
export const neutral: Token = {
  family: null,
  background: "#D8D2C7",
  ink: "#242C27",
  text: "#242C27",
  patternId: null,
  tileSize: 0,
  rotation: 0,
  opacity: 0,
  chartColor: "#D8D2C7",
};

/**
 * Salvaguardia: se il composto del motivo all'opacità del registry scende sotto
 * 4.5:1 (es. barley-wine 4.49 senza arrotondamenti), l'opacità del solo motivo
 * scende di 0.005 alla volta. Colori invariati, mai opacità più alte.
 */
function guarded(token: Token): Token {
  let opacity = Math.min(token.opacity, globals.maxPatternOpacity);
  while (opacity > 0 && worstContrast({ ...token, opacity }) < 4.5)
    opacity = Math.max(0, Math.round((opacity - 0.005) * 1000) / 1000);
  return opacity === token.opacity ? token : { ...token, opacity };
}
const nodes: Record<string, Token> = Object.fromEntries(
  Object.entries(raw).map(([id, t]) => [
    id,
    guarded({
      family: t.family,
      background: t.background,
      ink: t.ink,
      text: t.text,
      patternId: t.patternId,
      tileSize: t.tileSize,
      rotation: t.rotation,
      opacity: t.opacity,
      chartColor: t.chartColor,
    }),
  ]),
);

export const tokenIds = Object.keys(nodes);

/** Token esplicito del registry, senza ereditarietà. */
export function ownToken(id: string | null | undefined): Token | undefined {
  return id && Object.hasOwn(nodes, id) ? nodes[id] : undefined;
}

/**
 * Risolve il token di un taxonomy ID: il proprio, altrimenti quello
 * dell'antenato più vicino che ne ha uno, altrimenti il neutro.
 * Protetto dai cicli. Non classifica nulla: segue solo la tassonomia reale.
 */
export function resolveToken(
  id: string | null | undefined,
  parentOf: (id: string) => string | null | undefined,
): Token {
  const seen = new Set<string>();
  for (let current = id; current && !seen.has(current);) {
    seen.add(current);
    const token = ownToken(current);
    if (token) return token;
    current = parentOf(current);
  }
  return neutral;
}

/** FNV-1a 32 bit, senza segno. */
export function fnv1a(text: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

/**
 * Variazione stabile di una singola scheda: scala 0.88–1.12, rotazione ±8°,
 * opacità ×0.85. Colori invariati. Deterministica sull'ID stabile della voce.
 */
export function variation(token: Token, drinkId: string): Token {
  if (!token.patternId) return token;
  const { tileSizeFactor, rotationDelta, opacityFactor } =
    globals.beerVariation;
  const hash = fnv1a(drinkId);
  const a = (hash & 0xffff) / 0xffff,
    b = (hash >>> 16) / 0xffff;
  return {
    ...token,
    tileSize: token.tileSize * (1 - tileSizeFactor + 2 * tileSizeFactor * a),
    rotation: token.rotation + Math.round((2 * b - 1) * rotationDelta),
    opacity: token.opacity * opacityFactor,
  };
}

/** Opacità del motivo in una cella: ridotta nelle celle piccole. */
export function motifOpacity(token: Token, width: number, height: number) {
  const max = Math.min(token.opacity, globals.maxPatternOpacity);
  return width < globals.smallCellMinWidth ||
    height < globals.smallCellMinHeight
    ? Math.min(max, globals.smallCellPatternOpacity)
    : max;
}

/** Dimensioni del tile: tileSize è il lato maggiore, il rapporto resta quello dell'SVG. */
export function tileBox(id: PatternId, size: number) {
  const { width, height } = patterns[id];
  const k = size / Math.max(width, height);
  return { width: width * k, height: height * k, scale: k };
}

// Contrasto WCAG 2.x.
function channel(c: number) {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Colore risultante del motivo sopra il fondo all'opacità indicata. */
export function blend(background: string, ink: string, opacity: number) {
  const b = rgb(background),
    i = rgb(ink);
  return (
    "#" +
    b
      .map((c, k) => Math.round(c + (i[k] - c) * opacity))
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
  );
}
/** Caso peggiore: testo contro fondo pieno e contro il composto del motivo. */
export function worstContrast(
  token: Pick<Token, "text" | "background" | "ink" | "opacity">,
) {
  const b = rgb(token.background),
    i = rgb(token.ink);
  // Composto senza arrotondamenti: il caso peggiore reale.
  const mixed = b.map((c, k) => c + (i[k] - c) * token.opacity);
  const lum = (c: number[]) =>
    0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
  const ratio = (x: number, y: number) =>
    (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  const text = luminance(token.text);
  return Math.min(
    ratio(text, luminance(token.background)),
    ratio(text, lum(mixed)),
  );
}
