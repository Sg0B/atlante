import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";

/** Categoria del menu pubblico, come appare nella pagina iniziale. */
export interface MenuCategory {
  id: string;
  name: string;
  url: string;
}

/** Voce del menu così come è stata letta, senza prezzi né descrizioni integrali. */
export interface PageItem {
  /** ID della voce nella pagina (id="voce-…"), se presente. */
  itemId: string | null;
  originalName: string;
  /** Frammenti brevi o etichettati (Stile:, Birrificio: ...) del testo sotto il nome. */
  details: string[];
  /** Righe scartate perché prezzi, prosa commerciale o pulsanti. Solo conteggio. */
  omitted: number;
}

export interface CategoryPage {
  url: string | null;
  categoryId: string | null;
  categoryName: string | null;
  /** Strategia di riconoscimento usata, per la diagnosi. */
  strategy: "card-voce" | "pulsante-ordine" | "classi-voce" | "nessuna";
  items: PageItem[];
}

const MENU_LINK = /\/menu\/([^/?#]+)\/(\d+)\/?(?:[?#].*)?$/;
const ORDER = /aggiungi\s+all['’]?\s*ordine/i;
const PRICE =
  /(?:€\s*\d+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?\s*(?:€|euro\b))/gi;
const ONLY_PRICE = /^\s*(?:€\s*)?\d+(?:[.,]\d{1,2})?\s*(?:€|euro)?\s*$/i;
const BLOCK = new Set(
  "address article aside blockquote dd div dl dt figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p section table tbody td th thead tr ul".split(
    " ",
  ),
);
/** Etichette che introducono un dato utile all'interno di una descrizione lunga. */
const USEFUL_LABEL =
  /(?:\b(?:stile|birrificio|produttore|sidreria|brewery)\s*:|\b(?:birr|prod|coll|collab)\.\s*:?)\s*[^.;,|\n]{2,60}/gi;

export const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** Testo di un nodo diviso in righe secondo gli elementi di blocco. */
export function textLines($: cheerio.CheerioAPI, node: AnyNode): string[] {
  const out: string[] = [];
  let current = "";
  const flush = () => {
    const line = squash(current);
    if (line) out.push(line);
    current = "";
  };
  const walk = (n: AnyNode) => {
    if (n.type === "text") {
      current += (n as unknown as { data: string }).data;
      return;
    }
    if (n.type !== "tag") return;
    const el = n as Element;
    if (["script", "style", "noscript", "svg", "img", "button"].includes(el.name))
      return;
    const block = BLOCK.has(el.name);
    if (block) flush();
    for (const c of el.children) walk(c);
    if (block) flush();
  };
  walk(node);
  flush();
  return out;
}

/** URL della pagina salvata: canonical, og:url o il commento "saved from url" dei browser. */
export function pageUrl(html: string, $: cheerio.CheerioAPI): string | null {
  const canonical = $('link[rel="canonical"]').attr("href");
  const og = $('meta[property="og:url"]').attr("content");
  const saved = /<!--\s*saved from url=\(\d+\)(\S+?)\s*-->/i.exec(html)?.[1];
  for (const u of [canonical, og, saved])
    if (u && MENU_LINK.test(u)) return u;
  return canonical ?? og ?? saved ?? null;
}

export function categoryIdOf(url: string | null | undefined): string | null {
  return url ? (MENU_LINK.exec(url)?.[2] ?? null) : null;
}

/** Categorie elencate nella pagina iniziale del menu, una per ID, con il testo più completo. */
export function parseHome(html: string, base: string): MenuCategory[] {
  const $ = cheerio.load(html);
  const found = new Map<string, MenuCategory>();
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href")!;
    let url: string;
    try {
      url = new URL(href, base).toString();
    } catch {
      return;
    }
    const id = categoryIdOf(url);
    const name = squash($(a).text());
    if (!id || !name) return;
    const prev = found.get(id);
    if (!prev || name.length > prev.name.length)
      found.set(id, { id, name, url: url.replace(/[?#].*$/, "") });
  });
  return [...found.values()];
}

/** Riduce le righe sotto il nome: niente prezzi, niente prosa lunga, solo frammenti utili. */
export function sanitizeDetails(lines: string[]): {
  details: string[];
  omitted: number;
} {
  const details: string[] = [];
  let omitted = 0;
  for (const raw of lines) {
    if (ORDER.test(raw) || ONLY_PRICE.test(raw)) {
      omitted++;
      continue;
    }
    const line = squash(raw.replace(PRICE, " "));
    if (!line) {
      omitted++;
      continue;
    }
    const words = line.split(" ").length;
    if (line.length <= 90 && words <= 14) {
      details.push(line);
      continue;
    }
    // Prosa commerciale: si conservano solo i segmenti etichettati, mai il testo integrale.
    const labelled = line.match(USEFUL_LABEL) ?? [];
    for (const l of labelled) details.push(squash(l));
    omitted++;
  }
  return { details, omitted };
}

function itemFrom($: cheerio.CheerioAPI, container: Element): PageItem | null {
  const box = $(container).clone();
  box.find("script, style, noscript, svg, img, button, input, select").remove();
  box
    .find("*")
    .filter((_, el) => ORDER.test($(el).text()) && $(el).children().length === 0)
    .remove();
  const heading = box
    .find(
      'h1, h2, h3, h4, h5, h6, [class*="title"], [class*="titolo"], [class*="nome"], [class*="name"]',
    )
    .filter((_, el) => squash($(el).text()).length > 0)
    .first();
  const lines = textLines($, box[0]);
  let originalName: string | null = heading.length
    ? squash(heading.text())
    : null;
  let rest = lines;
  if (originalName) {
    const at = lines.indexOf(originalName);
    rest = at >= 0 ? [...lines.slice(0, at), ...lines.slice(at + 1)] : lines;
  } else {
    originalName = lines.find((l) => !ONLY_PRICE.test(l)) ?? null;
    rest = lines.filter((l) => l !== originalName);
  }
  if (!originalName) return null;
  originalName = squash(originalName.replace(PRICE, " "));
  if (!originalName) return null;
  const itemId = /^voce-(\d+)$/.exec(container.attribs.id ?? "")?.[1] ?? null;
  return { itemId, originalName, ...sanitizeDetails(rest) };
}

/**
 * Voci di una pagina di categoria. Il markup di Leggimenu non è documentato: si cerca il
 * pulsante "Aggiungi all'Ordine" di ogni voce e si risale al contenitore che ne ha uno solo.
 * In mancanza, si usano classi come item, prodotto o product.
 */
export function parseCategoryPage(
  html: string,
  fallbackUrl: string | null = null,
): CategoryPage {
  const $ = cheerio.load(html);
  const url = pageUrl(html, $) ?? fallbackUrl;
  const categoryId = categoryIdOf(url) ?? categoryIdOf(fallbackUrl);
  const heading =
    (categoryId && squash($(`#cat-${categoryId}`).first().text())) ||
    squash($("h1").first().text()) ||
    null;

  // Markup osservato il 17/12/2026: <div class="card" id="voce-N"> con titolo in h2.
  const cards = $('[id^="voce-"]')
    .filter((_, el) => /^voce-\d+$/.test(el.attribs.id ?? ""))
    .toArray();
  if (cards.length)
    return {
      url,
      categoryId,
      categoryName: heading,
      strategy: "card-voce",
      items: cards.map((c) => itemFrom($, c)).filter((i): i is PageItem => i !== null),
    };

  const markers = $("body *")
    .filter((_, el) => {
      const own = $(el)
        .contents()
        .filter((__, c) => c.type === "text")
        .text();
      return ORDER.test(own) || (el.name === "button" && ORDER.test($(el).text()));
    })
    .toArray();
  const count = (el: Element) =>
    markers.filter((m) => m !== el && $(el).has(m).length > 0).length +
    (markers.includes(el) ? 1 : 0);

  const containers: Element[] = [];
  for (const m of markers) {
    let node: Element = m;
    while (node.parent && node.parent.type === "tag") {
      const parent = node.parent as Element;
      if (["body", "main", "html"].includes(parent.name)) break;
      if (count(parent) > 1) break;
      if (parent.attribs.id?.startsWith("cat-")) break;
      node = parent;
    }
    if (!containers.includes(node)) containers.push(node);
  }
  let strategy: CategoryPage["strategy"] = "pulsante-ordine";
  if (!containers.length) {
    strategy = "classi-voce";
    $('[class*="item"], [class*="prodott"], [class*="product"]').each((_, el) => {
      const inner = $(el).find(
        '[class*="item"], [class*="prodott"], [class*="product"]',
      );
      if (!inner.length && squash($(el).text())) containers.push(el);
    });
    if (!containers.length) strategy = "nessuna";
  }
  const items = containers
    .map((c) => itemFrom($, c))
    .filter((i): i is PageItem => i !== null);
  return {
    url,
    categoryId,
    categoryName: heading,
    strategy,
    items,
  };
}

/** Riconosce le pagine di blocco o verifica anti-bot, che non vanno elaborate né aggirate. */
export function isBlockPage(html: string): boolean {
  return /cf-error-details|Attention Required!|Just a moment\.\.\.|cf-challenge|challenge-platform/i.test(
    html,
  );
}
