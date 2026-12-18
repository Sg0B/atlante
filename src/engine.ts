import { hierarchy, type HierarchyNode } from "d3";
import type { BeverageType } from "./data/schema";
/** Voce dell'archivio: una birra o un sidro (beverageType). */
export interface Beer {
  keywords?: string[];
  beverageType: BeverageType;
  producerIds: string[];
  id: string;
  name: string;
  producers: string[];
  tags: string[];
  declaredStyle: string | null;
  family: string;
  /** Taxonomy ID dalla radice alla voce (fino a tre livelli), per l'identità grafica. */
  taxonomyPath?: string[];
  style: string;
  substyle: string;
  source: string;
  status: "identificata" | "parziale" | "da identificare";
  availability: boolean | null;
}
export const unknown = "Territori inesplorati";
/**
 * Gruppo residuale virtuale (DATA-03): voci assegnate direttamente a un nodo che ha
 * anche sottostili. Porta esattamente il nome del nodo (IPA, Lager, Sidri…), non
 * esiste nel DB e non è un nodo della tassonomia. Le voci senza classificazione
 * restano invece nei Territori inesplorati: le due condizioni non si confondono.
 */
export const residualSuffix = "/~senza-sottostile";
/** Etichetta pubblica dello stile: dichiarato, altrimenti il nodo assegnato. Mai un dichiarato inventato. */
export function styleLabel(beer: Beer) {
  if (beer.declaredStyle) return { text: beer.declaredStyle, declared: true };
  const assigned = beer.substyle || beer.style || beer.family;
  return assigned
    ? { text: assigned, declared: false }
    : { text: "Stile da identificare", declared: false };
}
export interface Entry {
  id: string;
  name: string;
  beer?: Beer;
  /** Taxonomy ID reale del nodo (assente su radice, Territori inesplorati e voci). */
  taxonomyId?: string;
  /** Vero solo per il gruppo residuale virtuale (stesso nome del nodo genitore). */
  group?: boolean;
  /** Solo sui territori (famiglie): bevanda della tassonomia autonoma. */
  beverageType?: BeverageType;
  children?: Entry[];
}
export const beverageLabel: Record<BeverageType, string> = {
  beer: "birra",
  cider: "sidro",
};
const plural: Record<BeverageType, [string, string]> = {
  beer: ["birra", "birre"],
  cider: ["sidro", "sidri"],
};
/** Conteggi separati per bevanda: il totale non va mai presentato come numero di birre. */
export function tally(node: Branch) {
  const counts: Record<BeverageType, number> = { beer: 0, cider: 0 };
  for (const leaf of node.leaves())
    if (leaf.data.beer) counts[leaf.data.beer.beverageType]++;
  return counts;
}
export const producerLabel = {
  brewery: "Birrificio",
  cidery: "Produttore di sidro",
} as const;
export function countLabel(node: Branch) {
  return countText(tally(node));
}
export function countText(counts: Record<BeverageType, number>) {
  const parts = (Object.keys(counts) as BeverageType[])
    .filter((t) => counts[t])
    .map((t) => `${counts[t]} ${plural[t][counts[t] === 1 ? 0 : 1]}`);
  return parts.join(" · ") || "0 birre";
}
export type Branch = HierarchyNode<Entry>;
const normalize = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
export function identity(
  beer: Pick<Beer, "name" | "producerIds" | "beverageType">,
) {
  return JSON.stringify([
    beer.beverageType,
    normalize(beer.name),
    [...new Set(beer.producerIds)].sort(),
  ]);
}
/**
 * Le voci assegnate direttamente a un nodo che ha anche sottostili vanno in un
 * gruppo residuale con il nome del nodo, che ne eredita l'identità: restano
 * raggiungibili e contate una volta sola. Le foglie mostrano direttamente le schede.
 */
function group(entry: Entry) {
  const children = entry.children ?? [];
  children.forEach(group);
  if (entry.id === "atlas") return;
  const direct = children.filter((c) => c.beer);
  if (!direct.length || direct.length === children.length) return;
  entry.children = [
    ...children.filter((c) => !c.beer),
    {
      // ID invariato rispetto a VISUAL-01: i collegamenti esistenti restano validi.
      id: entry.id + residualSuffix,
      name: entry.name,
      group: true,
      ...(entry.taxonomyId ? { taxonomyId: entry.taxonomyId } : {}),
      children: direct,
    },
  ];
}
export function createAtlas(
  records: Beer[],
  filter: (b: Beer) => boolean = () => true,
) {
  const data: Entry = { id: "atlas", name: "Atlante", children: [] };
  const seen = new Set<string>(),
    keys = new Set<string>(),
    review: Beer[] = [];
  for (const beer of records.filter(filter)) {
    if (seen.has(beer.id)) continue;
    seen.add(beer.id);
    const key = identity(beer);
    if (keys.has(key)) review.push(beer);
    keys.add(key);
    let parent = data;
    const names = beer.family
      ? [beer.family, beer.style, beer.substyle].filter(Boolean)
      : [unknown];
    for (const [level, name] of names.entries()) {
      const id = parent.id + "/" + encodeURIComponent(name);
      let next: Entry | undefined = parent.children!.find((n) => n.id === id);
      if (!next) {
        next = { name, id, children: [] };
        const taxonomyId = beer.family ? beer.taxonomyPath?.[level] : undefined;
        if (taxonomyId) next.taxonomyId = taxonomyId;
        if (parent === data && beer.family)
          next.beverageType = beer.beverageType;
        parent.children!.push(next);
      }
      parent = next;
    }
    parent.children!.push({ id: "beer/" + beer.id, name: beer.name, beer });
  }
  group(data);
  const root = hierarchy(data)
    .sum((d) => (d.beer ? 1 : 0))
    // I Territori inesplorati restano in coda a parità di conteggio.
    .sort(
      (a, b) =>
        b.value! - a.value! ||
        Number(a.data.name === unknown) - Number(b.data.name === unknown),
    );
  const index = new Map(root.descendants().map((n) => [n.data.id, n]));
  return {
    root,
    review,
    resolve: (id: string) => index.get(id) ?? root,
    path: (n: Branch) => n.ancestors().reverse(),
  };
}
