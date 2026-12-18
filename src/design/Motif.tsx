import { memo, useId } from "react";
import { motifOpacity, patterns, tileBox, type Token } from "./tokens";

/**
 * Motivi SVG di Marco come <pattern patternUnits="userSpaceOnUse">: geometria
 * locale statica (pattern-geometry.json), scalata in modo uniforme dal lato
 * maggiore (tileSize), ruotata con patternTransform e colorata con l'ink del token.
 * Nessun HTML dai dati, nessuna risorsa esterna.
 */
export interface MotifSpec {
  patternId: NonNullable<Token["patternId"]>;
  ink: string;
  tileSize: number;
  rotation: number;
}

export function specOf(token: Token, scale = 1): MotifSpec | null {
  if (!token.patternId || token.opacity <= 0) return null;
  return {
    patternId: token.patternId,
    ink: token.ink,
    // Arrotondato a 0.5 px: celle simili condividono la stessa definizione.
    tileSize: Math.round(token.tileSize * scale * 2) / 2,
    rotation: Math.round(token.rotation),
  };
}

export const specKey = (s: MotifSpec) =>
  `${s.patternId}-${s.ink.slice(1)}-${s.tileSize}-${s.rotation}`.replace(
    /[^\w-]/g,
    "_",
  );

/** Prefisso univoco per istanza della visualizzazione. */
export function usePrefix() {
  return "m" + useId().replace(/[^\w-]/g, "");
}

export const MotifPattern = memo(function MotifPattern({
  id,
  spec,
}: {
  id: string;
  spec: MotifSpec;
}) {
  const { width, height, scale } = tileBox(spec.patternId, spec.tileSize);
  return (
    <pattern
      id={id}
      patternUnits="userSpaceOnUse"
      width={width}
      height={height}
      patternTransform={spec.rotation ? `rotate(${spec.rotation})` : undefined}
    >
      <g transform={`scale(${scale})`} color={spec.ink}>
        {patterns[spec.patternId].paths.map((p, i) => (
          <path
            key={i}
            d={p.d}
            fill={p.fill === false ? "none" : "currentColor"}
            stroke={p.strokeWidth ? "currentColor" : undefined}
            strokeWidth={p.strokeWidth}
          />
        ))}
      </g>
    </pattern>
  );
});

/** Definizioni condivise, deduplicate per stile effettivo. */
export function MotifDefs({
  prefix,
  specs,
}: {
  prefix: string;
  specs: MotifSpec[];
}) {
  const unique = new Map(specs.map((s) => [specKey(s), s]));
  return (
    <svg className="motifDefs" aria-hidden="true" focusable="false">
      <defs>
        {[...unique].map(([key, spec]) => (
          <MotifPattern key={key} id={prefix + key} spec={spec} />
        ))}
      </defs>
    </svg>
  );
}

/** Strato motivo a tutta superficie, ritagliato dal contenitore. */
export function MotifLayer({
  href,
  opacity,
}: {
  href: string;
  opacity: number;
}) {
  return (
    <svg className="pattern motif" aria-hidden="true" focusable="false">
      <rect
        width="100%"
        height="100%"
        fill={`url(#${href})`}
        opacity={opacity}
      />
    </svg>
  );
}

/** Versione autonoma per schede e primi piani: definizione e strato insieme. */
export function MotifFill({
  token,
  width = Infinity,
  height = Infinity,
}: {
  token: Token;
  width?: number;
  height?: number;
}) {
  const prefix = usePrefix();
  const spec = specOf(token);
  if (!spec) return null;
  const id = prefix + specKey(spec);
  return (
    <svg className="pattern motif" aria-hidden="true" focusable="false">
      <defs>
        <MotifPattern id={id} spec={spec} />
      </defs>
      <rect
        width="100%"
        height="100%"
        fill={`url(#${id})`}
        opacity={motifOpacity(token, width, height)}
      />
    </svg>
  );
}
