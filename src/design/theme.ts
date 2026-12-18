import type { CSSProperties } from "react";
import type { Branch } from "../engine";
import { neutral, resolveToken, variation, type Token } from "./tokens";

/**
 * Token di un nodo dell'Atlante. Usa i taxonomy ID reali della catena di
 * antenati (mai il nome o la posizione). Le singole schede ricevono la
 * variazione stabile del motivo dello stile assegnato. Root, Territori
 * inesplorati e radici ignote restano neutri.
 */
export function tokenOf(n: Branch): Token {
  const ids = n
    .ancestors()
    .map((a) => a.data.taxonomyId)
    .filter((id): id is string => !!id);
  const parent = new Map(ids.map((id, i) => [id, ids[i + 1] ?? null]));
  const token = ids.length
    ? resolveToken(ids[0], (id) => parent.get(id))
    : neutral;
  return n.data.beer ? variation(token, n.data.beer.id) : token;
}

export function appearance(n: Branch) {
  const token = tokenOf(n);
  const style = {
    background: token.background,
    color: token.text,
    "--pattern": token.ink,
  } as CSSProperties & { background: string; color: string };
  return { token, style, chart: token.chartColor };
}
