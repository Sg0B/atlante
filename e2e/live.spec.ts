import { test, expect, type Page } from "@playwright/test";
async function start(page: Page, url = "/live") {
  const now = new Date("2026-03-01T10:00:00Z");
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  await page.goto(url);
  await expect(page.locator(".tile").first()).toBeVisible();
}
test("rotazione automatica, controlli, dialoghi e pausa", async ({ page }) => {
  await start(page);
  const bar = page.locator(".liveBand");
  await page.clock.fastForward(5000);
  await expect(bar).toBeVisible();
  await expect(page.locator("footer")).toBeHidden();
  await page.mouse.move(45, 34);
  await page.getByLabel("Pausa").click();
  await page.clock.fastForward(90000);
  await expect(page.locator(".tile").first()).toBeVisible();
  await page.keyboard.press("Tab");
  await page.getByLabel("Riprendi").click();
  await page.clock.fastForward(43000);
  await expect(page.locator("[data-feature=beer]")).toBeVisible();
  await page.clock.fastForward(12000);
  await expect(bar).toHaveAttribute("data-view", "packing");
  await page.mouse.move(15, 26);
  await page.getByLabel("Filtri", { exact: true }).click();
  await page.clock.fastForward(90000);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(bar).toHaveAttribute("data-view", "packing");
});
test("monitor verticale, intervallo configurato e movimento ridotto", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1080, height: 1920 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page, "/live?interval=10");
  const history = await page.evaluate(() => window.history.length);
  for (const [i, id] of [
    "treemap",
    "packing",
    "sunburst",
    "radial",
    "bubbles",
  ].entries()) {
    await page.clock.fastForward(8000);
    await expect(page.locator(".spot")).toHaveAttribute(
      "data-feature",
      i % 2 ? "brewery" : "beer",
    );
    await expect(page.locator(".liveBand")).toHaveAttribute("data-view", id);
    await expect(page.locator(".spot .pattern")).toHaveCSS(
      "animation-name",
      "none",
    );
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    await page.clock.fastForward(2000);
    await expect(page.locator(".spot")).toHaveCount(0);
  }
  await expect(page.locator(".liveBand")).toHaveAttribute(
    "data-view",
    "treemap",
  );
  expect(await page.evaluate(() => window.history.length)).toBe(history);
});
test("ritorno manuale al modulo iniziale senza cambiare URL", async ({
  page,
}) => {
  await start(page, "/live?view=treemap");
  await page.getByLabel("Prossima vista").click();
  const select = page.getByLabel("Visualizzazione");
  await expect(select).toHaveValue("packing");
  await select.selectOption("treemap");
  await expect(select).toHaveValue("treemap");
  await expect(page.locator(".tile").first()).toBeVisible();
});
