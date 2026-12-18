import { test, expect, type Page } from "@playwright/test";
async function check(p: Page) {
  await p.waitForSelector(".tile");
  await p.locator(".scene").evaluate(async (el) => {
    await Promise.all(
      el.getAnimations().map((animation) => animation.finished),
    );
  });
  expect(
    await p.evaluate(() => {
      const map = document.querySelector(".map")!.getBoundingClientRect();
      return [
        document.documentElement.scrollWidth <= innerWidth,
        document.documentElement.scrollHeight <= innerHeight,
        map.height > 100,
        Math.abs(
          map.bottom -
            document.querySelector("footer")!.getBoundingClientRect().top,
        ) < 1,
        Math.abs(map.width - document.querySelector("main")!.clientWidth) < 1,
      ];
    }),
  ).toEqual([true, true, true, true, true]);
}
for (const [width, height] of [
  [320, 568],
  [390, 844],
  [430, 932],
  [1440, 900],
]) {
  test(width + "x" + height, async ({ page: p }) => {
    await p.setViewportSize({ width, height });
    await p.goto("/?view=treemap");
    await check(p);
    await p.locator(".tile").first().click();
    await check(p);
    await p.setViewportSize({ width: height, height: width });
    await expect(p.locator("h1")).toHaveText("Ale");
    await check(p);
    await p.setViewportSize({ width, height });
    for (const name of ["IPA", "American IPA", "Bosco Alto"]) {
      await p.locator(".tile").first().click();
      await expect(p.locator("h1")).toHaveText(name);
      if (name !== "Bosco Alto") await check(p);
    }
    await p.goBack();
    await expect(p.locator("h1")).toHaveText("American IPA");
    await p.getByText("Indice").click();
    await expect(p.locator("h1")).toHaveText("Birre e sidri");
  });
}
test("elenco e link diretto con movimento ridotto", async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto("/?view=treemap");
  await p.getByLabel("Elenco", { exact: true }).first().click();
  await p.locator("dialog button").last().click();
  await p.reload();
  await expect(p.locator("h1")).toHaveText("Territori inesplorati");
  await expect(p.locator(".scene")).toHaveCSS("animation-name", "none");
});
test("admin protetto da accesso", async ({ page: p }) => {
  await p.goto("/admin");
  await expect(p.locator("h1")).toHaveText("Laboratorio Birraio");
  await expect(p.getByLabel("Password")).toBeVisible();
  await expect(p.getByText("Nuova voce")).toHaveCount(0);
});
test("live fullscreen", async ({ page: p }) => {
  await p.setViewportSize({ width: 1600, height: 900 });
  await p.goto("/live");
  await expect(p.locator('a[href="/admin"]')).toHaveCount(0);
  await p.getByLabel("Schermo intero").click();
  await expect
    .poll(() => p.evaluate(() => !!document.fullscreenElement))
    .toBe(true);
  await check(p);
  await p.getByLabel("Riduci").click();
});
test("pattern e testi entro le celle", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?view=treemap");
  await page.waitForSelector(".tile");
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page.evaluate(() => {
          const tiles = [...document.querySelectorAll(".tile")];
          return (
            tiles.length === 6 &&
            tiles.every((tile) => {
              const box = tile.getBoundingClientRect();
              // Territori inesplorati: fondo neutro, nessun motivo.
              const neutral = tile.getAttribute("data-family") === "neutral";
              const motif = tile.querySelector(".pattern");
              const svg = motif?.getBoundingClientRect() ?? box;
              if (neutral !== !motif) return false;
              return (
                box.right <= innerWidth &&
                box.bottom <= innerHeight &&
                box.width >= 44 &&
                box.height >= 44 &&
                svg.height > 0 &&
                [...tile.querySelectorAll("span,strong")].every((label) => {
                  const r = label.getBoundingClientRect();
                  return (
                    label.scrollWidth <= label.clientWidth + 1 &&
                    r.right <= box.right + 1 &&
                    r.bottom <= box.bottom + 1 &&
                    r.top >= box.top - 1
                  );
                })
              );
            })
          );
        }),
      )
      .toBe(true);
  }
});
