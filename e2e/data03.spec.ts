import { test, expect, type Page } from "@playwright/test";

// DATA-03 · fixture sintetica RC2 (nessun dato reale), alterata solo in memoria.
test.use({ baseURL: "http://localhost:5174" });

async function fixture(page: Page) {
  await page.route("**/e2e/fixtures/visual-rc2.json", async (route) => {
    const res = await route.fetch();
    const data = await res.json();
    data.tags.push(
      { id: "ddh", name: "DDH" },
      { id: "gluten-free", name: "Gluten Free" },
    );
    // Voce senza stile dichiarato, con identità confermata e classificazione specifica.
    Object.assign(
      data.drinks.find((d: { id: string }) => d.id === "v001"),
      {
        taxonomyId: "scotch-ale",
        declaredStyle: null,
        status: "identificata",
        tagIds: ["ddh", "gluten-free"],
      },
    );
    // Stesso trattamento con identità non confermata: lo stato non decide l'etichetta.
    Object.assign(
      data.drinks.find((d: { id: string }) => d.id === "v003"),
      {
        taxonomyId: "scotch-ale",
        declaredStyle: null,
        status: "da identificare",
        producerIds: [],
      },
    );
    // Nodo nuovo approvato: eredita l'identità grafica del genitore.
    data.taxonomy.push({
      id: "best-bitter",
      name: "Best Bitter",
      parentId: "bitter",
    });
    Object.assign(
      data.drinks.find((d: { id: string }) => d.id === "v002"),
      {
        taxonomyId: "best-bitter",
      },
    );
    await route.fulfill({ response: res, json: data });
  });
}

test("scheda senza stile dichiarato: etichetta del nodo, nessun dichiarato inventato, tag", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page);
  await page.goto("/?n=beer%2Fv001");
  const card = page.locator(".record");
  await expect(card.locator("h2")).toHaveText("Scheda 001");
  await expect(card.locator(".declared")).toHaveText("Scotch Ale");
  await expect(card.locator(".declared")).toHaveAttribute(
    "data-declared",
    "false",
  );
  await expect(card.locator("header small")).toContainText("identificata");
  await expect(card).not.toContainText("da identificare");
  await expect(
    card.locator("dt", { hasText: "Stile dichiarato" }),
  ).toBeVisible();
  await expect(card.locator("dd", { hasText: "Non indicato" })).toBeVisible();
  await expect(
    card.locator("dd", { hasText: "DDH · Gluten Free" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("gruppo residuale con il nome del nodo in treemap e viste radiali", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page);
  await page.goto("/?view=treemap&n=atlas%2FSidri");
  await page.waitForSelector(".tile");
  await expect(
    page.getByRole("button", { name: /^Sidri · \d+ sidr[oi]$/ }),
  ).toBeVisible();
  await expect(page.getByText("Senza sottostile")).toHaveCount(0);
  for (const view of ["sunburst", "radial", "bubbles"]) {
    await page.goto(`/?view=${view}&n=atlas%2FAle%2FIPA`);
    await expect(page.locator("h1")).toHaveText("IPA");
    await expect(page.getByText("Senza sottostile")).toHaveCount(0);
  }
  // Il nodo nuovo è raggiungibile e la sua voce resta contata una volta.
  await page.goto("/?view=treemap&n=atlas%2FAle%2FBitter");
  await expect(
    page.getByRole("button", { name: /^Best Bitter · 1 birra$/ }),
  ).toBeVisible();
});

test("etichetta dello stile e gruppo residuale indipendenti dallo stato", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page);
  await page.goto("/?n=beer%2Fv003");
  const card = page.locator(".record");
  await expect(card.locator("header small")).toContainText("da identificare");
  await expect(card.locator(".declared")).toHaveText("Scotch Ale");
  await expect(card.locator(".declared")).toHaveAttribute(
    "data-declared",
    "false",
  );
  await expect(card.locator("dd", { hasText: "Non indicato" })).toBeVisible();
  // Le due voci (identificata e da identificare) stanno nello stesso nodo, contate una volta.
  await page.goto("/?view=treemap&n=atlas%2FAle%2FScotch%2520Ale");
  await expect(page.locator("h1")).toHaveText("Scotch Ale");
  await expect(page.locator(".tile", { hasText: "Scheda 003" })).toHaveCount(1);
});
