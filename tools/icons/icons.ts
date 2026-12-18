/**
 * PWA-01 · Identità dell'app.
 *
 * L'icona è composta solo da elementi già presenti nell'Atlante:
 * - carta #F5F0E7 (globals.canvas del registry);
 * - motivo botanico originale della famiglia Ale (pattern ALE.svg, ale-1) con
 *   tileSize, rotazione e opacità del token "ale", in verde salvia (ink del token
 *   "farmhouse-ale", Ale);
 * - l'asterisco della testata: lo stesso componente lucide-react, con lo stesso
 *   strokeWidth 4, in #38574C (ink originale del motivo Ale).
 *
 * Nessun testo, bordo, ombra o gradiente; quadrato a spigolo vivo.
 * Rigenerare gli asset in public/ con: npm run icons
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Asterisk } from "lucide-react";
import { pathToFileURL } from "node:url";
import geometry from "../../src/design/pattern-geometry.json" with { type: "json" };
import registry from "../../src/design/visual-registry.json" with { type: "json" };

export const ICON = {
  /** Lato del viewBox sorgente. */
  size: 512,
  background: registry.globals.canvas,
  /** Verde salvia: ink di un token Ale esistente. */
  patternInk: registry.nodes["farmhouse-ale"].ink,
  patternId: registry.families.ale.primaryPattern as "ale-1",
  tileSize: registry.nodes.ale.tileSize,
  rotation: registry.nodes.ale.rotation,
  /** Attenuazione: l'opacità massima dei motivi nell'Atlante. */
  patternOpacity: registry.globals.maxPatternOpacity,
  /** Verde scuro dell'asterisco: ink originale del motivo Ale. */
  symbol: registry.nodes.ale.ink,
  /** Stesso spessore dell'asterisco nella testata (main.tsx). */
  strokeWidth: 4,
  /** Fattore di scala del glifo 24×24: pieno e maskable (safe area). */
  scale: { any: 17.5, maskable: 15 },
} as const;

/** Raggio della safe area maskable: cerchio con diametro pari all'80% del lato. */
export const SAFE_RADIUS = 0.4;

/** Percorsi dell'asterisco, letti dal componente usato nella testata. */
export function asteriskPaths(): string[] {
  const markup = renderToStaticMarkup(
    createElement(Asterisk, { strokeWidth: ICON.strokeWidth }),
  );
  return [...markup.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
}

/**
 * Distanza massima dal centro del glifo (in unità del viewBox 24), tratto
 * compreso: estremi dei segmenti più metà dello spessore (terminazioni tonde).
 */
export function asteriskReach(): number {
  // I segmenti lucide sono centrati su (12, 12): 5→19 in verticale,
  // (5.94, 8.504)→(18.065, 15.504) e simmetrico in diagonale.
  const ends = [
    [12, 5],
    [12, 19],
    [18.065, 8.496],
    [5.94, 15.496],
    [5.94, 8.504],
    [18.065, 15.504],
  ];
  return (
    Math.max(...ends.map(([x, y]) => Math.hypot(x - 12, y - 12))) +
    ICON.strokeWidth / 2
  );
}

export type Variant = keyof typeof ICON.scale;

export function iconSvg(variant: Variant = "any"): string {
  const { size, tileSize, rotation } = ICON;
  const tile = geometry[ICON.patternId];
  const k = tileSize / Math.max(tile.width, tile.height);
  const s = ICON.scale[variant];
  const offset = size / 2 - 12 * s;
  const motif = tile.paths.map((p) => `<path d="${p.d}"/>`).join("");
  const symbol = asteriskPaths()
    .map((d) => `<path d="${d}"/>`)
    .join("");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`,
    `<defs><pattern id="ale" patternUnits="userSpaceOnUse" width="${tile.width * k}" height="${tile.height * k}" patternTransform="rotate(${rotation} ${size / 2} ${size / 2})">`,
    `<g transform="scale(${k})" fill="${ICON.patternInk}">${motif}</g>`,
    `</pattern></defs>`,
    `<rect width="${size}" height="${size}" fill="${ICON.background}"/>`,
    `<rect width="${size}" height="${size}" fill="url(#ale)" opacity="${ICON.patternOpacity}"/>`,
    `<g transform="translate(${offset} ${offset}) scale(${s})" fill="none" stroke="${ICON.symbol}" stroke-width="${ICON.strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${symbol}</g>`,
    `</svg>`,
    "",
  ].join("\n");
}

export const manifest = {
  id: "/",
  name: "L’Atlante Birraio di Giacomo",
  short_name: "Atlante Birraio",
  lang: "it",
  dir: "ltr",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "any",
  theme_color: "#F5F0E7",
  background_color: "#F5F0E7",
  icons: [
    { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    {
      src: "/icon-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
};

/** File ICO con immagini PNG incorporate (formato supportato da Vista in poi). */
export function ico(images: { size: number; png: Uint8Array }[]): Uint8Array {
  const header = 6 + 16 * images.length;
  const total = header + images.reduce((n, i) => n + i.png.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, images.length, true);
  let offset = header;
  images.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i;
    out[e] = size % 256;
    out[e + 1] = size % 256;
    view.setUint16(e + 4, 1, true);
    view.setUint16(e + 6, 32, true);
    view.setUint32(e + 8, png.length, true);
    view.setUint32(e + 12, offset, true);
    out.set(png, offset);
    offset += png.length;
  });
  return out;
}

async function main() {
  const { writeFile } = await import("node:fs/promises");
  const { chromium } = await import("@playwright/test");
  const out = new URL("../../public/", import.meta.url);
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  const page = await browser.newPage();
  const render = async (svg: string, px: number) => {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(
      `<style>html,body{margin:0}svg{display:block;width:${px}px;height:${px}px}</style>${svg}`,
    );
    return new Uint8Array(await page.screenshot({ type: "png" }));
  };
  const any = iconSvg("any");
  const files: [string, string | Uint8Array][] = [
    ["icon.svg", any],
    ["favicon.svg", any],
    ["icon-192.png", await render(any, 192)],
    ["icon-512.png", await render(any, 512)],
    ["icon-maskable-512.png", await render(iconSvg("maskable"), 512)],
    ["apple-touch-icon.png", await render(any, 180)],
    [
      "favicon.ico",
      ico([
        { size: 16, png: await render(any, 16) },
        { size: 32, png: await render(any, 32) },
        { size: 48, png: await render(any, 48) },
      ]),
    ],
    ["manifest.webmanifest", JSON.stringify(manifest, null, 2) + "\n"],
  ];
  await browser.close();
  for (const [name, data] of files) await writeFile(new URL(name, out), data);
  console.log(files.map(([n]) => "public/" + n).join("\n"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
