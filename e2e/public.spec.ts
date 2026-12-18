import { test, expect } from "@playwright/test";
test.use({ viewport: { width: 320, height: 568 }, reducedMotion: "reduce" });
test("ricerca, collaborazione, URL condivisibile e archivio completo", async ({
  page,
}) => {
  await page.goto("/?tag=DDH");
  await page.getByRole("button", { name: "Cerca", exact: true }).click();
  await page.getByRole("searchbox").fill("bosco");
  await page.locator(".hits button").first().click();
  await expect(page.locator("h1")).toHaveText("Bosco Alto");
  const link = await page.getByText("Cerca su Google").getAttribute("href");
  expect(new URL(link!).searchParams.get("q")).toBe(
    "Bosco Alto Officina delle Felci Orto di Carta",
  );
  await page.getByRole("button", { name: "Orto di Carta" }).click();
  await expect(page.locator(".brew button")).toHaveCount(11);
  await page.getByRole("button", { name: "Condividi" }).click();
  const url = new URL(await page.getByLabel("Link della pagina").inputValue());
  expect(url.searchParams.get("maker")).toBe("d1");
  expect(url.searchParams.get("view")).toBeTruthy();
  await page.goto(url.href);
  await expect(page.locator("h1")).toHaveText("Orto di Carta");
  await page.getByRole("button", { name: /Radura/ }).click();
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Radura");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
test("ricerca per famiglia, stile e birrificio", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Ale", "American IPA", "Orto di Carta"]) {
    await page.getByRole("button", { name: "Cerca", exact: true }).click();
    await page.getByRole("searchbox").fill(name);
    await page.locator(".hits button").first().click();
    await expect(page.locator("h1")).toHaveText(name);
  }
});
test("classificazione incompleta e identificatore sconosciuto", async ({
  page,
}) => {
  await page.goto("/?n=beer%2Fdemo-erbario");
  await expect(page.locator(".record h2")).toHaveText("Erbario");
  await expect(page.locator(".record .declared")).toHaveText(
    "Stile da identificare",
  );
  await expect(page.locator("dd").first()).toHaveText("Territori inesplorati");
  await page.goto("/?maker=assente");
  await expect(page.locator(".empty")).toBeVisible();
  await page.getByText("Torna all’atlante").click();
  await expect(page.locator("h1")).toHaveText("Birre e sidri");
});
test("oggi, selezione manuale e link fisso al cambio di data", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-06-07T21:59Z"));
  await page.goto("/");
  const select = page.getByLabel("Visualizzazione");
  await expect(select).toHaveValue("");
  const title = await select.getAttribute("title");
  await select.selectOption("sunburst");
  await page.clock.setFixedTime(new Date("2026-06-07T22:01Z"));
  await page.reload();
  await expect(select).toHaveValue("sunburst");
  await select.selectOption("");
  await expect(select).not.toHaveAttribute("title", title!);
});
