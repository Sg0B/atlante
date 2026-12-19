import { test, expect, type Page } from "@playwright/test";
// Usa il backend reale avviato da playwright.config.ts con la demo e l'utente e2e.
test.describe.configure({ mode: "serial" });

async function enter(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  await page.getByLabel("Utente").fill("e2e");
  await page.getByLabel("Password").fill("sbagliata-ma-lunga");
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page.getByText("Credenziali non valide.")).toBeVisible();
  await page.getByLabel("Password").fill("password-e2e-di-prova");
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page.getByRole("heading", { name: "Nuova voce" })).toBeVisible();
}
const noOverflow = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);

test("inserimento rapido, classificazione e revisione", async ({ page }) => {
  await enter(page);
  // Corrispondenza esatta: classificazione automatica.
  await page.getByLabel("Nome birra").fill("Pils di Prova");
  await page.getByLabel("Birrificio").fill("Orto di Carta");
  await page.getByLabel("Stile dichiarato").fill("pils");
  await expect(page.locator(".classification")).toContainText(
    "Classificazione automatica",
  );
  await page.getByRole("button", { name: "Disponibile", exact: true }).click();
  await page.getByRole("button", { name: "Aggiungi birra" }).click();
  await expect(page.getByText("Salvata: Pils di Prova")).toBeVisible();
  await noOverflow(page);

  // Sidro con produttore nuovo e stile non riconosciuto: da rivedere.
  await page.getByRole("button", { name: "Sidro", exact: true }).click();
  await page.getByLabel("Nome sidro").fill("Mela Grigia");
  await page.getByLabel("Produttore di sidro").fill("Sidreria Collaudo");
  await expect(page.getByText("Nuovo: verrà creato")).toBeVisible();
  await page.getByLabel("Stile dichiarato").fill("Brut di montagna");
  await expect(page.locator(".classification")).toContainText(
    "Nessuna corrispondenza",
  );
  await page.getByRole("button", { name: "Aggiungi sidro" }).click();
  await expect(page.getByText("Salvata: Mela Grigia")).toBeVisible();

  // Revisione manuale: scelta della classificazione e conferma.
  await page.getByRole("button", { name: "Da rivedere · 1" }).click();
  await page.getByRole("button", { name: /Mela Grigia/ }).click();
  await page
    .getByLabel("Classificazione")
    .selectOption({ label: "Sidri / Sidro secco" });
  await page.getByRole("button", { name: "Salva modifiche" }).click();
  await expect(
    page.getByRole("button", { name: "Da rivedere", exact: true }),
  ).toBeVisible();

  // Il pubblico vede il nuovo sidro con conteggi separati.
  const data = await (await page.request.get("/api/dataset")).json();
  expect(
    data.drinks.find((d: { name: string }) => d.name === "Mela Grigia"),
  ).toMatchObject({ beverageType: "cider", availability: null });
});

test("duplicati, modifica, archivio ed esportazione", async ({ page }) => {
  await enter(page);
  await page.getByLabel("Nome birra").fill("selce");
  await page.getByLabel("Birrificio").fill("officina delle felci");
  await expect(page.locator(".warning")).toContainText("Possibile duplicato");
  await page.getByRole("button", { name: "Aggiungi birra" }).click();
  await expect(
    page.getByRole("button", { name: "Salva comunque come voce distinta" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Archivio" }).click();
  await expect(page.getByText(/47 birre · 5 sidri/)).toBeVisible();
  await page.getByLabel("Cerca").fill("bosco");
  await page.getByRole("button", { name: /Bosco Alto/ }).click();
  await page.getByRole("button", { name: "Non disponibile" }).click();
  await page.getByRole("button", { name: "Salva modifiche" }).click();
  await expect(page.getByRole("heading", { name: "Archivio" })).toBeVisible();
  const data = await (await page.request.get("/api/dataset")).json();
  expect(
    data.drinks.find((d: { id: string }) => d.id === "demo-bosco-alto")
      .availability,
  ).toBe(false);

  const pending = page.waitForEvent("download");
  await page.getByText("Esporta CSV").click();
  expect((await pending).suggestedFilename()).toMatch(
    /^atlante-demo-v2-.*\.csv$/,
  );
  await noOverflow(page);
});

test("storico: import iniziale, piani applicati e dati incompleti", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await enter(page);
  await page.getByRole("button", { name: "Storico" }).click();
  const rows = page.locator("article.row");
  // Dal più recente: riga incompleta, DATA-03 pre-correzione, piano E2E, import iniziale.
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("riepilogo incompleto");
  await expect(rows.nth(1)).toContainText(
    "Piano di modifiche DATA-03 · 57 schede aggiornate, 13 nuovi nodi, 1 nuovo tag, 0 conflitti",
  );
  await expect(rows.nth(1)).not.toContainText("Dopo le modifiche");
  await expect(rows.nth(2)).toContainText(
    "Piano di modifiche E2E-STORICO · 1 scheda aggiornata, 0 nuovi nodi, 0 nuovi tag, 0 conflitti",
  );
  await expect(rows.nth(2)).toContainText(
    "Dopo le modifiche: 46 birre · 4 sidri",
  );
  await expect(rows.nth(3)).toContainText("terminale");
  await expect(rows.nth(3)).toContainText("Dopo l’import: 46 birre · 4 sidri");
  await noOverflow(page);
  // Le altre sezioni restano utilizzabili dopo lo Storico.
  await page.getByRole("button", { name: "Importa" }).click();
  await expect(page.locator("input[type=file]")).toBeVisible();
  await page.getByRole("button", { name: "Archivio" }).click();
  await page.getByRole("button", { name: /Da rivedere/ }).click();
  await page.getByRole("button", { name: "Inserisci" }).click();
  await expect(page.getByRole("heading", { name: "Nuova voce" })).toBeVisible();
  await page.getByRole("button", { name: "Storico" }).click();
  await expect(rows).toHaveCount(4);
  expect(errors).toEqual([]);
});

test("storico non raggiungibile: messaggio, nessuna schermata bianca", async ({
  page,
}) => {
  await enter(page);
  await page.route("**/api/admin/imports", (route) =>
    route.fulfill({ status: 500, json: { error: "prova" } }),
  );
  await page.getByRole("button", { name: "Storico" }).click();
  await expect(page.getByText("Storico non disponibile")).toBeVisible();
  await expect(page.getByText("Nessuna importazione registrata")).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("heading", { name: "Laboratorio Birraio" }),
  ).toBeVisible();
});
