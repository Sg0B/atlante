import { test, expect } from "@playwright/test";
for (const view of ["packing", "sunburst", "radial", "bubbles"]) {
  test(view + " · livelli, rotazione e dettaglio", async ({ browser }) => {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    await page.goto("/");
    await page.getByLabel("Visualizzazione").selectOption(view);
    await expect(page.locator(".mark").first()).toBeVisible();
    await expect(page.locator(".plot")).toBeInViewport();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    await page.locator(".keyList button").first().tap();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator("h1")).toHaveText("Ale");
    await page.locator('.mark[aria-label^="IPA ·"]').press("Enter");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator(".keyList button").first().click();
    await page.locator('.mark[aria-label="Bosco Alto"]').press("Enter");
    await expect(page.locator("h1")).toHaveText("Bosco Alto");
    await page.goBack();
    await expect(page.locator("h1")).toHaveText("American IPA");
    await expect(page.getByLabel("Visualizzazione")).toHaveValue(view);
    await page.close();
  });
}
test("filtri, continuità di selezione e stato vuoto", async ({ page }) => {
  await page.goto("/live");
  await page.locator(".tile").first().click();
  await page.getByLabel("Filtri", { exact: true }).click();
  await page.getByLabel("Tag", { exact: true }).selectOption("DDH");
  await page.getByText("Applica").click();
  await page.getByLabel("Visualizzazione").selectOption("packing");
  await expect(page.locator("h1")).toHaveText("Ale");
  await expect(page.locator(".keyList button")).toHaveCount(1);
  await page.reload();
  await page.getByLabel("Filtri", { exact: true }).click();
  await page.getByLabel("Disponibilità").selectOption("true");
  await page.getByText("Applica").click();
  await expect(page.locator(".empty")).toBeVisible();
  await page.getByText("Azzera filtri").click();
  await expect(page.locator(".keyList button")).toHaveCount(6);
});
