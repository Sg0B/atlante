import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  isBlockPage,
  parseCategoryPage,
  parseHome,
  type CategoryPage,
  type MenuCategory,
} from "./parse";
import { categoryScope } from "./normalize";
import { buildExtraction, SOURCE_URL } from "./pipeline";
import { proposedTaxonomy, type Taxonomy } from "./taxonomy";

const USAGE = `Estrazione una tantum del menu pubblico Leggimenu (DATA-01). Non importa nulla nel database.

Uso:
  node build/server/leggimenu.js fetch   [--pages DIR] [--delay MS]
  node build/server/leggimenu.js extract [--pages DIR] [--out DIR] [--taxonomy FILE]
  node build/server/leggimenu.js run     [opzioni di fetch ed extract]

  fetch    scarica la pagina iniziale e le categorie di birre e sidri, una richiesta alla volta.
           Si ferma al primo blocco (403, 429, verifica anti-bot): nessun tentativo di aggiramento.
  extract  legge le pagine HTML in --pages (scaricate o salvate dal browser) e scrive i file in --out.

Predefiniti: --pages data/leggimenu-pages  --out data  --delay 3000`;

const UA = "AtlanteBirraio-DATA01/1.0 (estrazione una tantum del menu pubblico)";

function option(args: string[], name: string, fallback: string) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Blocked extends Error {}

async function get(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, "Accept-Language": "it-IT,it;q=0.9" },
    redirect: "follow",
  });
  const body = await res.text();
  if ([401, 403, 429, 503].includes(res.status) || isBlockPage(body))
    throw new Blocked(
      `Accesso negato da ${new URL(url).host} (HTTP ${res.status}). Nessun nuovo tentativo: le restrizioni del sito non vanno aggirate.`,
    );
  if (!res.ok) throw new Error(`HTTP ${res.status} su ${url}`);
  return body;
}

/** robots.txt minimale: regole Disallow del gruppo User-agent: *. */
export function disallowed(robots: string, path: string): boolean {
  let applies = false;
  const rules: { allow: boolean; prefix: string }[] = [];
  for (const line of robots.split(/\r?\n/)) {
    const [k, ...v] = line.replace(/#.*/, "").split(":");
    const key = k.trim().toLowerCase();
    const value = v.join(":").trim();
    if (key === "user-agent") applies = value === "*";
    else if (applies && (key === "disallow" || key === "allow") && value)
      rules.push({ allow: key === "allow", prefix: value });
  }
  const match = rules
    .filter((r) => path.startsWith(r.prefix))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0];
  return !!match && !match.allow;
}

async function fetchPages(dir: string, delay: number) {
  await mkdir(dir, { recursive: true });
  const origin = new URL(SOURCE_URL).origin;
  const robots = await fetch(`${origin}/robots.txt`, { headers: { "User-Agent": UA } })
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");
  const path = new URL(SOURCE_URL).pathname;
  if (disallowed(robots, path)) throw new Blocked(`robots.txt vieta ${path}`);

  console.log(`Pagina iniziale: ${SOURCE_URL}`);
  const home = await get(SOURCE_URL);
  await writeFile(join(dir, "home.html"), home);
  const categories = parseHome(home, SOURCE_URL);
  if (!categories.length)
    throw new Error("Nessuna categoria trovata nella pagina iniziale: struttura cambiata?");
  for (const c of categories) {
    const { scope, reason } = categoryScope(c.name);
    if (scope === "excluded") {
      console.log(`  esclusa  ${c.id}  ${c.name} (${reason})`);
      continue;
    }
    if (disallowed(robots, new URL(c.url).pathname)) {
      console.log(`  vietata da robots.txt  ${c.url}`);
      continue;
    }
    await sleep(delay);
    console.log(`  lettura  ${c.id}  ${c.name}`);
    await writeFile(join(dir, `${c.id}.html`), await get(c.url));
  }
}

async function readPages(dir: string) {
  const files = (await readdir(dir)).filter((f) => /\.html?$/i.test(f)).sort();
  if (!files.length) throw new Error(`Nessun file .html in ${dir}`);
  const categories = new Map<string, MenuCategory>();
  const pages: CategoryPage[] = [];
  for (const f of files) {
    const html = await readFile(join(dir, f), "utf8");
    if (isBlockPage(html)) {
      console.warn(`  ${f}: pagina di blocco, ignorata`);
      continue;
    }
    for (const c of parseHome(html, SOURCE_URL)) {
      const prev = categories.get(c.id);
      if (!prev || c.name.length > prev.name.length) categories.set(c.id, c);
    }
    // Il numero nel nome del file vale come ID se la pagina salvata non riporta l'URL.
    const idFromName = /^(\d+)\.html?$/i.exec(f)?.[1];
    const page = parseCategoryPage(html, idFromName ? `${SOURCE_URL}/${idFromName}` : null);
    if (page.categoryId) {
      pages.push(page);
      console.log(`  ${f}: categoria ${page.categoryId}, ${page.items.length} voci (${page.strategy})`);
    }
  }
  return { categories: [...categories.values()], pages };
}

async function extract(dir: string, out: string, taxonomyFile: string | null) {
  const taxonomy = (taxonomyFile
    ? JSON.parse(await readFile(taxonomyFile, "utf8"))
    : proposedTaxonomy) as Taxonomy;
  const { categories, pages } = await readPages(dir);
  const result = buildExtraction({
    categories,
    pages,
    taxonomy,
    extractedAt: new Date().toISOString(),
  });
  await mkdir(out, { recursive: true });
  const files: [string, unknown][] = [
    ["menu_raw.json", result.raw],
    ["beers_candidates.json", result.candidates],
    ["breweries_candidates.json", result.producers],
    ["review_required.json", result.review],
    ["classifications_uncertain.json", result.uncertain],
    ["import_report.json", result.report],
    ["leggimenu-archive.proposal.json", result.archive],
  ];
  for (const [name, data] of files)
    await writeFile(join(out, name), `${JSON.stringify(data, null, 2)}\n`);
  const c = result.candidates.counts;
  console.log(
    `\nVoci lette: ${result.raw.records.length}. Candidate: ${c.beer} birre, ${c.cider} sidri. Da rivedere: ${result.review.total}. Classificazioni non certe: ${result.uncertain.total}.`,
  );
  const missing = (result.report.categories as { missingPages: unknown[] }).missingPages;
  if (missing.length) console.log(`Categorie di birre o sidri senza pagina: ${missing.length} (vedi import_report.json).`);
  console.log(`File scritti in ${resolve(out)}. Nessun dato è stato importato nel database.`);
}

async function main(args: string[]) {
  const [command] = args;
  const pages = option(args, "--pages", "data/leggimenu-pages");
  const out = option(args, "--out", "data");
  const taxonomy = option(args, "--taxonomy", "");
  const delay = Math.max(1000, Number(option(args, "--delay", "3000")) || 3000);
  if (command === "fetch") return fetchPages(pages, delay);
  if (command === "extract") return extract(pages, out, taxonomy || null);
  if (command === "run") {
    await fetchPages(pages, delay);
    return extract(pages, out, taxonomy || null);
  }
  console.log(USAGE);
  process.exitCode = command ? 2 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`)
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = e instanceof Blocked ? 3 : 1;
  });
