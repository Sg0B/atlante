import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const rows = (n, make) => Array.from({ length: n }, (_, i) => make(i));
function fixture(n) {
  const families = ["Ale", "Lager", "Speciali", "Acide e miste", "Frumento"];
  return {
    version: 1,
    kind: "demo",
    breweries: rows(20, (i) => ({ id: "m" + i, name: "Test " + i })),
    taxonomy: [
      ...families.map((name, i) => ({ name, id: "f" + i, parentId: null })),
      ...rows(25, (i) => ({
        name: "Stile " + i,
        id: "s" + i,
        parentId: "f" + (i % 5),
      })),
      ...rows(100, (i) => ({
        name: "Tipo " + i,
        id: "t" + i,
        parentId: "s" + (i % 25),
      })),
    ],
    synonyms: [{ alias: "Test alias", taxonomyId: "f0" }],
    tags: [{ name: "Test", id: "tag" }],
    beers: rows(n, (i) => ({
      id: "synthetic-" + i,
      name: "Sintetica " + i,
      breweryIds:
        i % 41 === 0 ? [] : i % 7 === 0 ? ["m1", "m2"] : ["m" + (i % 20)],
      taxonomyId: i % 97 === 0 ? null : "t" + (i % 100),
      declaredStyle: i % 97 === 0 ? null : "Tipo " + (i % 100),
      tagIds: i % 2 ? ["tag"] : [],
      status: i % 97 === 0 ? "da identificare" : "parziale",
      availability: null,
      source: "Test sintetico",
    })),
  };
}
const outDir = await mkdtemp(join(tmpdir(), "atlante-scale-"));
const options = {
  logLevel: "error",
  build: { outDir },
  preview: { host: "127.0.0.1", port: 5193, strictPort: true },
  define: {
    "import.meta.env.VITE_DATASET_URL": '"/stress.json"',
    "import.meta.env.VITE_DATASET_KIND": '"demo"',
  },
};
let browser, server;
try {
  await build(options);
  server = await preview(options);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let json;
    await page.route("**/stress.json", (r) => r.fulfill({ json }));
    for (const n of [100, 500, 1000, 5000]) {
      json = fixture(n);
      const times = {};
      for (const view of [
        "treemap",
        "packing",
        "sunburst",
        "radial",
        "bubbles",
      ]) {
        const start = performance.now();
        await page.goto("http://127.0.0.1:5193/?view=" + view);
        const marks = page.locator(view === "treemap" ? ".tile" : ".mark");
        await marks.first().waitFor({ state: "attached", timeout: 20000 });
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve(true)),
              ),
            ),
        );
        times[view] = Math.round(performance.now() - start);
        assert.equal(
          await page
            .locator("main>section>div>p")
            .innerText()
            .then((s) => s.toLowerCase()),
          n + " birre",
        );
        assert.equal(
          await page.getByLabel("Visualizzazione").inputValue(),
          view,
        );
        assert.equal(
          await marks.count(),
          ["treemap", "bubbles"].includes(view)
            ? 6
            : n +
                31 +
                new Set(json.beers.map((b) => b.taxonomyId).filter(Boolean))
                  .size,
        );
        assert(
          await page.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth &&
              document.documentElement.scrollHeight <= innerHeight &&
              !document.querySelector('.scene [d*="NaN"]'),
          ),
        );
        await page
          .locator(view === "treemap" ? ".tile" : ".keyList button")
          .first()
          .click();
        await page.waitForFunction(
          () =>
            location.search.includes("n=") &&
            document.querySelector("h1")?.textContent !== "Famiglie birrarie",
        );
        await page.getByRole("button", { name: "Cerca", exact: true }).click();
        await page.getByRole("searchbox").fill("Sintetica " + (n - 1));
        await page.locator(".hits button").first().click();
        await page.locator(".record").waitFor();
        assert.equal(
          await page.locator("h1").textContent(),
          "Sintetica " + (n - 1),
        );
        assert.deepEqual(errors, []);
      }
      console.log(width, n, times);
    }
    await page.close();
  }
} finally {
  await browser?.close();
  server?.httpServer.close();
  await rm(outDir, { recursive: true, force: true });
}
