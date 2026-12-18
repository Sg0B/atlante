import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test } from "@playwright/test";

// PWA-01: manifest, icone e installabilità secondo Chromium.
test.describe("PWA-01 · identità dell'app", () => {
  test("manifest e icone raggiungibili dai link di index.html", async ({
    page,
    request,
  }) => {
    await page.goto("/");
    const href = (sel: string) =>
      page.locator(sel).first().getAttribute("href");
    expect(await href('link[rel="manifest"]')).toBe("/manifest.webmanifest");
    expect(await href('link[rel="apple-touch-icon"]')).toBe(
      "/apple-touch-icon.png",
    );
    await expect(page.locator('link[rel="icon"]')).toHaveCount(2);

    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest.name).toBe("L’Atlante Birraio di Giacomo");
    const paths = [
      ...manifest.icons.map((i: { src: string }) => i.src),
      "/apple-touch-icon.png",
      "/favicon.svg",
      "/favicon.ico",
    ];
    for (const path of paths) {
      const icon = await request.get(path);
      expect(icon.ok(), path).toBe(true);
      expect(icon.headers()["content-type"], path).toMatch(/^image\//);
    }
  });

  test("Chromium non segnala errori di installabilità", async () => {
    // Il contesto di prova è in incognito, dove Chromium non installa mai:
    // serve un profilo persistente usa e getta.
    const dir = await mkdtemp(join(tmpdir(), "atlante-pwa-"));
    const context = await chromium.launchPersistentContext(dir, {
      executablePath: process.env.CHROMIUM_PATH,
    });
    try {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto("http://localhost:5173/");
      await expect(page.locator("header .brand")).toBeVisible();
      const cdp = await context.newCDPSession(page);
      const app = await cdp.send("Page.getAppManifest");
      expect(app.errors).toEqual([]);
      expect(app.url).toMatch(/\/manifest\.webmanifest$/);
      const { installabilityErrors } = await cdp.send(
        "Page.getInstallabilityErrors",
      );
      expect(installabilityErrors).toEqual([]);
    } finally {
      await context.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("nessun service worker registrato", async ({ page }) => {
    await page.goto("/");
    const count = await page.evaluate(
      async () => (await navigator.serviceWorker.getRegistrations()).length,
    );
    expect(count).toBe(0);
  });
});
