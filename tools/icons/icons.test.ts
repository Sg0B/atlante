import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ICON,
  SAFE_RADIUS,
  asteriskPaths,
  asteriskReach,
  ico,
  iconSvg,
  manifest,
} from "./icons";

const pub = (f: string) => new URL("../../public/" + f, import.meta.url);
const png = (f: string) => {
  const b = readFileSync(pub(f));
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
};

describe("icona PWA-01", () => {
  it("usa solo token esistenti", () => {
    expect(ICON.background).toBe("#F5F0E7");
    expect(ICON.symbol).toBe("#38574C");
    expect(ICON.patternId).toBe("ale-1");
    expect(ICON.patternOpacity).toBeLessThanOrEqual(0.22);
  });

  it("riprende l'asterisco della testata (lucide Asterisk)", () => {
    expect(asteriskPaths()).toHaveLength(3);
    const svg = iconSvg();
    for (const d of asteriskPaths()) expect(svg).toContain(`d="${d}"`);
    expect(svg).toContain('stroke-width="4"');
  });

  it("niente testo, gradienti, ombre, filtri o angoli arrotondati", () => {
    const svg = iconSvg();
    for (const banned of ["<text", "Gradient", "filter", "<image", " rx="])
      expect(svg).not.toContain(banned);
  });

  it("l'asterisco maskable resta nella safe area (cerchio 80%)", () => {
    const reach = asteriskReach() * ICON.scale.maskable;
    expect(reach).toBeLessThan(SAFE_RADIUS * ICON.size);
    // Anche la variante piena rientra: nessun ritaglio con maschere circolari.
    expect(asteriskReach() * ICON.scale.any).toBeLessThan(
      SAFE_RADIUS * ICON.size,
    );
  });

  it("gli asset in public/ sono allineati al generatore", () => {
    expect(readFileSync(pub("icon.svg"), "utf8")).toBe(iconSvg());
    expect(readFileSync(pub("favicon.svg"), "utf8")).toBe(iconSvg());
    expect(
      JSON.parse(readFileSync(pub("manifest.webmanifest"), "utf8")),
    ).toEqual(manifest);
  });

  it("PNG nelle dimensioni dichiarate", () => {
    expect(png("icon-192.png")).toEqual({ width: 192, height: 192 });
    expect(png("icon-512.png")).toEqual({ width: 512, height: 512 });
    expect(png("icon-maskable-512.png")).toEqual({ width: 512, height: 512 });
    expect(png("apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
  });

  it("favicon.ico con 16, 32 e 48 px", () => {
    const b = readFileSync(pub("favicon.ico"));
    expect(b.readUInt16LE(2)).toBe(1);
    const n = b.readUInt16LE(4);
    expect([...Array(n)].map((_, i) => b[6 + 16 * i])).toEqual([16, 32, 48]);
    const built = ico([{ size: 16, png: new Uint8Array([1, 2, 3]) }]);
    expect(built.length).toBe(6 + 16 + 3);
  });
});

describe("manifest", () => {
  it("rispetta la configurazione richiesta", () => {
    expect(manifest).toMatchObject({
      name: "L’Atlante Birraio di Giacomo",
      short_name: "Atlante Birraio",
      display: "standalone",
      start_url: "/",
      scope: "/",
      theme_color: "#F5F0E7",
      background_color: "#F5F0E7",
      lang: "it",
      orientation: "any",
    });
    const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toEqual(
      expect.arrayContaining([
        "192x192:any",
        "512x512:any",
        "512x512:maskable",
      ]),
    );
  });

  it("index.html collega manifest e icone una sola volta", () => {
    const html = readFileSync(
      new URL("../../index.html", import.meta.url),
      "utf8",
    );
    for (const href of [
      "/manifest.webmanifest",
      "/favicon.ico",
      "/favicon.svg",
      "/apple-touch-icon.png",
    ])
      expect(html.split(`href="${href}"`)).toHaveLength(2);
    expect(html.match(/name="theme-color"/g)).toHaveLength(1);
    expect(html).not.toContain("serviceWorker");
  });
});
