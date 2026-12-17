import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("anteprima privata, errori, conferma e annullamento", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/admin/import");
  const input = page.locator("input[type=file]");
  await expect(input).toBeVisible();
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await input.setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByText(/Errori bloccanti/)).toBeVisible();
  await expect(page.getByText("Conferma e scarica JSON")).toHaveCount(0);
  await input.setInputFiles("docs/demo-import.csv");
  await expect(page.getByText("Bosco Alto")).toBeVisible();
  const pending = page.waitForEvent("download");
  await page.getByText("Conferma e scarica JSON").click();
  const download = await pending;
  const file = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(file.kind).toBe("demo");
  expect(file.version).toBe(2);
  expect(file.drinks[0].producerIds).toEqual(["d0", "d1"]);
  await page.getByText("Annulla").click();
  await input.setInputFiles("src/data/demo.json");
  await expect(page.getByText(/46 birre/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  expect(
    requests.filter((s) => !s.endsWith(".woff2") && !s.startsWith("blob:")),
  ).toEqual([]);
});
