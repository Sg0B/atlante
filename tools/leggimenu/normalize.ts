import { classify, fold, type Classification } from "../../src/data/classify";
import type {
  ArchiveFile,
  BeverageType,
  ProducerType,
} from "../../src/data/schema";
import { squash } from "./parse";

type Taxonomy = Pick<ArchiveFile, "taxonomy" | "synonyms">;

/* ---------- Selezione delle categorie ---------- */

export type CategoryScope = "beer" | "cider" | "mixed" | "excluded";

/**
 * Categorie da leggere. Birre e sidri sì; vini, alimenti e altre bevande no.
 * Le regole sono sui nomi, così una categoria nuova del menu viene valutata e riportata.
 */
export function categoryScope(name: string): {
  scope: CategoryScope;
  reason: string;
} {
  const f = fold(name);
  const has = (re: RegExp) => re.test(f);
  if (has(/\b(vin[oi]|bollicine|prosecco|spumant\w*|champagne)\b/))
    return { scope: "excluded", reason: "vino" };
  if (has(/\b(gastronomi\w*|snack|cucina|panin\w*|taglier\w*|dolc[ei]|piatti|fritt\w*)\b/))
    return { scope: "excluded", reason: "alimenti" };
  if (has(/\b(sidr[oi]|cider|cidre)\b/) && has(/\bbirr[ae]\b/))
    return { scope: "mixed", reason: "birre e sidri" };
  if (has(/\b(sidr[oi]|cider|cidre)\b/)) return { scope: "cider", reason: "sidri" };
  if (has(/\b(bevande|bibite|soft drink|caffe|amari|distillat\w*|cocktail|liquor\w*)\b/))
    return { scope: "excluded", reason: "altre bevande" };
  if (
    has(
      /\b(birr[ae]|lager|pils|ipa|ale|stout|porter|bock|lambic|geuze|gueuze|sour|weiss|blanche|gose|tripel|dubbel|quadrupel|barley|season|saison|keller)\b/,
    )
  )
    return { scope: "beer", reason: "birre" };
  return { scope: "excluded", reason: "non riconosciuta come birre o sidri" };
}

/* ---------- Scomposizione del nome ---------- */

const PRODUCER_LABEL =
  /(?:^|[\s(|,])(birrificio\s*:|birr\.?\s*:|birr\.\s+|prod\.?\s*:|prod\.\s*|produttore\s*:|sidreria\s*:|brewery\s*:)\s*/gi;
const STYLE_LABEL = /(?:^|[\s(|,])(stile\s*:?|tip\.\s+)\s*/gi;
const COLLAB = /\b(?:coll\.|collab\b\.?|collaborazione\b|feat\.)\s*(?:con\s+)?/i;
/** Etichette o formati che chiudono un valore e non vanno mai nel nome. */
const NOISE =
  /(?:\b(?:paese|gusto|colore|col|alc(?:ol)?|grado alcolico|gradi|vol|cont|tipologia|best before|b\.\s*b\.|t\.?m\.?c\.?|lotto|scad\w*|ibu|lattina|latt\.?|bottiglia|bott\.?|fusto|spina|alla spina|cl\.?|ml|lt)\b|\d+(?:[.,]\d+)?\s*(?:%|°|cl\b|ml\b|lt\b)|\(\s*\)|\|| - | – )/i;

const STYLE_HEADS = new Set(
  "ipa neipa dipa apa ale lager pils pilsner pilsener keller kellerbier helles bock doppelbock stout porter weiss weizen weissbier hefeweizen blanche witbier gose lambic gueuze geuze sour saison tripel dubbel quadrupel barleywine wine iga marzen sidro sidra cider cidre".split(
    " ",
  ),
);
const STYLE_WORDS = new Set([
  ...STYLE_HEADS,
  ..."imperial double triple ddh tdh hazy juicy west coast new england session american english black white red amber golden belgian strong scotch russian italian grape pale india oatmeal milk pastry fruit modern australian zealand pacific mountain rye smoked berliner wild sour table brut dry secco dolce rifermentato barley birra".split(
    " ",
  ),
]);

/** Paesi e colori che seguono spesso il produttore e non ne fanno parte. */
const PRODUCER_STOP =
  /\s(?:italia|estonia|svezia|francia|slovenia|bulgaria|stati uniti|usa|belgio|germania|inghilterra|regno unito|scozia|irlanda|spagna|olanda|paesi bassi|danimarca|norvegia|finlandia|austria|repubblica ceca|polonia|lettonia|lituania|giappone|irlanda|nazione|naz\.|stato|paese|bionda|ambrata|scura|chiara|dorat[ao]|rossa)(?:\b|\s|$).*$/i;
/** Valori che non sono mai un produttore. */
const NOT_PRODUCER =
  /^(?:italia|estonia|svezia|francia|belgio|germania|inghilterra|irlanda|scozia|danimarca|usa|stati uniti|paese|nazione|stato)$/i;

export function cleanProducer(p: string) {
  const v = squash(
    ` ${p}`
      .replace(/\s*\(.*$/, "")
      .replace(PRODUCER_STOP, "")
      .replace(/\s+:.*$/, "")
      .replace(/\s*:\s*$/, ""),
  );
  return NOT_PRODUCER.test(v) ? "" : v;
}

export interface Split {
  name: string | null;
  producers: string[];
  producerSource: "etichetta" | "separatore" | "dizionario" | null;
  collaboration: boolean;
  style: string | null;
  styleSource: "etichetta" | "nome" | "dettagli" | null;
}

/** Testo del valore di un'etichetta, fino alla prossima etichetta o al prossimo formato. */
function valueAfter(text: string, from: number): string {
  const rest = text.slice(from);
  const stop = [
    rest.search(NOISE),
    rest.search(/\s(?:birrificio|birr\.|prod\.|stile|tip\.)\s*:?/i),
    rest.search(/[;\n]/),
  ].filter((i) => i > 0);
  const end = stop.length ? Math.min(...stop) : rest.length;
  return squash(rest.slice(0, end).replace(/^[\s:.(]+|[\s:.,)\-–|]+$/g, ""));
}

function labelled(text: string, re: RegExp): { value: string; at: number }[] {
  const out: { value: string; at: number }[] = [];
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const value = valueAfter(text, m.index + m[0].length);
    if (value) out.push({ value, at: m.index });
  }
  return out;
}

/** Sequenza più lunga di parole di stile che contiene almeno una parola principale. */
export function findStyle(text: string): { style: string; at: number } | null {
  const words = [...text.matchAll(/[\p{L}\p{N}'’-]+/gu)];
  let best: { style: string; at: number; len: number } | null = null;
  for (let i = 0; i < words.length; i++) {
    let j = i;
    let head = false;
    while (j < words.length) {
      if (j > i) {
        const prev = words[j - 1];
        const gap = text.slice(prev.index! + prev[0].length, words[j].index!);
        if (!/^[\s\-/]*$/.test(gap)) break;
      }
      const parts = fold(words[j][0]).split(" ");
      if (!parts.every((p) => STYLE_WORDS.has(p))) break;
      if (parts.some((p) => STYLE_HEADS.has(p))) head = true;
      j++;
    }
    if (head && j > i) {
      // Toglie "birra" iniziale: è un nome comune, non uno stile.
      let start = i;
      while (start < j && fold(words[start][0]) === "birra") start++;
      while (j > start && fold(words[j - 1][0]) === "birra") j--;
      const from = words[start].index!;
      const last = words[j - 1];
      const style = text.slice(from, last.index! + last[0].length);
      const len = j - start;
      if (len > 0 && (!best || len > best.len)) best = { style, at: from, len };
    }
    if (j > i) i = j - 1;
  }
  return best && { style: best.style, at: best.at };
}

/** Posizione della prima parola di stile principale preceduta solo da modificatori di stile. */
function firstStyleAt(text: string): number {
  const words = [...text.matchAll(/[\p{L}\p{N}'’-]+/gu)];
  for (let i = 0; i < words.length; i++) {
    const parts = fold(words[i][0]).split(" ");
    if (!parts.some((p) => STYLE_HEADS.has(p))) continue;
    let start = i;
    while (
      start > 0 &&
      fold(words[start - 1][0])
        .split(" ")
        .every((p) => STYLE_WORDS.has(p) && p !== "birra")
    )
      start--;
    return words[start].index!;
  }
  return -1;
}

const cleanStyle = (s: string) =>
  squash(s.replace(/[()]/g, " ").replace(/\s*-\s*/g, "-").replace(/-$/, "")) ||
  null;

/** Separa nome, produttori e stile dichiarato. Nessun valore viene inventato: assente vale null. */
export function splitName(
  originalName: string,
  details: string[],
  knownProducers: Map<string, string> = new Map(),
): Split {
  const text = squash(originalName.replace(/–/g, " - "));
  const info = squash(details.join(" ; "));
  const result: Split = {
    name: null,
    producers: [],
    producerSource: null,
    collaboration: COLLAB.test(text) || COLLAB.test(info),
    style: null,
    styleSource: null,
  };

  // Etichette esplicite nel nome, poi nei dettagli.
  const prodInName = labelled(text, PRODUCER_LABEL);
  const prodInfo = labelled(info, PRODUCER_LABEL);
  const prod = prodInName.length ? prodInName : prodInfo;
  if (prod.length) {
    result.producers = prod.map((p) => cleanProducer(p.value)).filter(Boolean);
    result.producerSource = result.producers.length ? "etichetta" : null;
  }
  const styleInName = labelled(text, STYLE_LABEL).filter(
    (s) => !/^(lattina|bottiglia|fusto)$/i.test(s.value),
  );
  const styleInfo = labelled(info, STYLE_LABEL);
  if (styleInName.length) {
    result.style = cleanStyle(styleInName[0].value);
    result.styleSource = "etichetta";
  } else if (styleInfo.length) {
    result.style = cleanStyle(styleInfo[0].value);
    result.styleSource = "etichetta";
  }

  // Il nome finisce al primo confine: etichetta, formato, gradazione, separatore o stile.
  const bounds = [
    text.search(NOISE),
    ...prodInName.map((p) => p.at),
    ...labelled(text, STYLE_LABEL).map((s) => s.at),
    text.search(COLLAB),
    text.search(/\sBirrificio\s/),
  ].filter((i) => i >= 0);
  const first = firstStyleAt(text);
  if (first > 0) bounds.push(first);
  const end = bounds.length ? Math.min(...bounds) : text.length;
  const name = squash(text.slice(0, end).replace(/[\s:.,(\-|]+$/g, ""));
  result.name = /\p{L}/u.test(name) ? name : null;

  const tail = squash(text.slice(end));
  if (!result.style) {
    const inTail = findStyle(tail) ?? findStyle(info);
    if (inTail) {
      result.style = cleanStyle(inTail.style);
      result.styleSource = findStyle(tail) ? "nome" : "dettagli";
    }
  }

  // "Nome | Birrificio | 6%": il secondo segmento, se non è stile né formato.
  if (!result.producers.length) {
    const parts = text.split("|").map(squash);
    const second = parts[1];
    if (
      parts.length > 2 &&
      second &&
      !NOISE.test(` ${parts[0]} `) &&
      !NOISE.test(` ${second} `) &&
      !findStyle(second) &&
      /\p{L}/u.test(second)
    ) {
      result.producers = [second];
      result.producerSource = "separatore";
    }
  }
  // "... Birrificio Italiano": la parola Birrificio seguita da un nome proprio.
  if (!result.producers.length) {
    const m = /\bBirrificio\s+((?:[A-Z][\p{L}'’]*\s?){1,3})/u.exec(text);
    if (m) {
      result.producers = [squash(m[0])];
      result.producerSource = "dizionario";
    }
  }
  // Produttori già incontrati con etichetta in altre voci, citati senza etichetta.
  if (!result.producers.length && knownProducers.size) {
    const hay = ` ${fold(`${tail} ${info}`)} `;
    const hits = [...knownProducers.entries()]
      .map(([, display]) => [fold(display).replace(/\b(birrificio|birr|br)\b/g, "").trim(), display] as const)
      .filter(([term]) => term.length >= 3 && hay.includes(` ${term} `))
      .sort((a, b) => b[0].length - a[0].length);
    if (hits.length) {
      result.producers = [hits[0][1]];
      result.producerSource = "dizionario";
    }
  }
  return result;
}

/* ---------- Produttori ---------- */

const GENERIC =
  /\b(birrificio|birr|brewery|brewing|brew|bw|br|beer|beers|company|co|craft|sidreria|cidery|the|italy)\b/g;

/** Chiave di confronto dei produttori: senza forme generiche come Birrificio o Brewing. */
export const producerKey = (name: string) =>
  (squash(fold(name).replace(GENERIC, " ")) || fold(name)).replace(/ /g, "");

/** Dizionario dei produttori indicati con etichetta, per riconoscerli dove manca. */
export function learnProducers(items: { originalName: string; details: string[] }[]) {
  const known = new Map<string, string>();
  for (const i of items) {
    const s = splitName(i.originalName, i.details);
    if (s.producerSource !== "etichetta") continue;
    for (const p of s.producers) {
      const key = producerKey(p);
      if (key.length >= 3 && !known.has(key)) known.set(key, p);
    }
  }
  return known;
}

/* ---------- Tipo di bevanda ---------- */

export function beverageOf(
  scope: CategoryScope,
  text: string,
): { beverageType: BeverageType | null; ambiguous: boolean } {
  const f = fold(text);
  const ciderWords = /\b(sidr[oi]|sidra|cider|cidre|apfelwein|sagardo|poire|perry)\b/gi;
  const cider = new RegExp(ciderWords.source, "i").test(f);
  const beer =
    /\b(birra|beer|bier|brewery|brewing|birrificio)\b/.test(f) ||
    findStyle(text.replace(ciderWords, " ")) !== null;
  if (scope === "cider") return { beverageType: "cider", ambiguous: beer && !cider };
  if (scope === "beer") return { beverageType: "beer", ambiguous: cider };
  // Categoria mista "Birre e Sidri": sidro solo con una parola chiave, altrimenti birra.
  if (cider && !beer) return { beverageType: "cider", ambiguous: false };
  if (cider && beer) return { beverageType: null, ambiguous: true };
  return { beverageType: "beer", ambiguous: !beer };
}

/** Voci che non sono bevande: lotti, scadenze, righe vuote, vini finiti in una categoria birre. */
export function anomalyOf(originalName: string): string | null {
  const f = fold(originalName);
  if (!/\p{L}{2,}/u.test(originalName)) return "voce senza nome";
  if (/^(lotto|t m c|tmc|scad\w*|best before|allergeni|formato)\b/.test(f))
    return "riga tecnica (lotto o scadenza), non una bevanda";
  // Rosso e bianco sono anche colori di birra: contano solo i nomi dei vini, senza stile birrario.
  if (
    /\b(vino|prosecco|spumante|champagne|franciacorta)\b/.test(f) &&
    !/\b(birra|beer|ale|ipa|lambic|iga|grape)\b/.test(f) &&
    !findStyle(originalName)
  )
    return "probabile vino";
  if (/\b(idromele|mead|kombucha|liquore|grappa|whisky|gin|rum|vodka)\b/.test(f))
    return "bevanda esclusa (né birra né sidro)";
  return null;
}

/* ---------- Classificazione ---------- */

export interface ClassificationResult extends Classification {
  basis: "stile" | "categoria" | null;
}

/** Classifica lo stile dichiarato; senza stile usa la categoria, mai oltre il livello probabile. */
export function classifyCandidate(
  style: string | null,
  category: string,
  beverageType: BeverageType,
  taxonomy: Taxonomy,
): ClassificationResult {
  if (style) {
    const c = classify(style, beverageType, taxonomy);
    if (c.confidence !== "nessuna") return { ...c, basis: "stile" };
  }
  const fromCategory = classify(category, beverageType, taxonomy);
  if (fromCategory.confidence === "nessuna")
    return { ...fromCategory, basis: null };
  return {
    ...fromCategory,
    confidence: fromCategory.confidence === "certa" ? "probabile" : fromCategory.confidence,
    basis: "categoria",
  };
}

/* ---------- Identificativi ---------- */

export const slug = (s: string) =>
  fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 48).replace(/-+$/, "") || "voce";

export function uniqueId(base: string, used: Set<string>) {
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
}

export const producerTypeFor = (b: BeverageType): ProducerType =>
  b === "cider" ? "cidery" : "brewery";
