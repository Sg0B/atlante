import { test, expect, type Page } from "@playwright/test";
import registry from "../src/design/visual-registry.json" with { type: "json" };

// VISUAL-01 · fixture sintetica con la tassonomia RC2 (nessun dato reale).
test.use({ baseURL: "http://localhost:5174" });

const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const token = (id: keyof typeof registry.nodes) => registry.nodes[id];

function watch(page: Page) {
  const errors: string[] = [];
  const external: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) &&
      url.protocol !== "data:"
    )
      external.push(r.url());
  });
  return { errors, external };
}

async function ready(page: Page) {
  await page.waitForSelector('.map[data-fonts="ready"] .tile');
  await page.evaluate(() => document.fonts.ready);
}

const tile = (page: Page, name: string) =>
  page
    .locator(".tile")
    .and(page.getByRole("button", { name: new RegExp(`^${name}( · |$)`) }));

/** Geometria: niente overflow orizzontale, celle nella mappa, testi nelle celle, gutter. */
async function inspect(page: Page) {
  return page.evaluate(() => {
    const map = document.querySelector(".map")!.getBoundingClientRect();
    const tiles = [...document.querySelectorAll<HTMLElement>(".tile")];
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth)
      problems.push("overflow orizzontale");
    const boxes = tiles.map((t) => t.getBoundingClientRect());
    tiles.forEach((t, i) => {
      const b = boxes[i];
      const name = t.getAttribute("aria-label");
      if (
        b.left < map.left - 0.5 ||
        b.right > map.right + 0.5 ||
        b.bottom > map.bottom + 0.5
      )
        problems.push("fuori mappa " + name);
      for (const label of t.querySelectorAll("span,strong,small")) {
        const r = label.getBoundingClientRect();
        if (
          r.left < b.left - 0.5 ||
          r.right > b.right + 0.5 ||
          r.top < b.top - 0.5 ||
          r.bottom > b.bottom + 0.5
        )
          problems.push("testo fuori cella " + name);
      }
      if (!name) problems.push("nome accessibile mancante");
      if (getComputedStyle(t).backgroundColor === "rgba(0, 0, 0, 0)")
        problems.push("fondo trasparente " + name);
      // Gutter: nessuna sovrapposizione fra celle.
      for (let j = i + 1; j < boxes.length; j++) {
        const o = boxes[j];
        const w = Math.min(b.right, o.right) - Math.max(b.left, o.left);
        const h = Math.min(b.bottom, o.bottom) - Math.max(b.top, o.top);
        if (w > 0.5 && h > 0.5) problems.push("sovrapposizione " + name);
      }
    });
    const ids = [...document.querySelectorAll(".motifDefs pattern")].map(
      (p) => p.id,
    );
    if (new Set(ids).size !== ids.length) problems.push("defs duplicate");
    for (const rect of document.querySelectorAll(".tile .motif rect")) {
      const id = rect.getAttribute("fill")!.slice(5, -1);
      if (!document.getElementById(id)) problems.push("pattern mancante " + id);
    }
    return {
      problems,
      tiles: tiles.length,
      defs: ids.length,
      nodes: document.querySelectorAll("*").length,
    };
  });
}

test("root → Ale → IPA → Double IPA → scheda → indietro, colori e motivi", async ({
  page,
}) => {
  const { errors, external } = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?view=treemap");
  await ready(page);
  await expect(page.locator("h1")).toHaveText("Birre e sidri");
  await expect(page.locator("main > section > div > p")).toHaveText(
    "474 birre · 23 sidri",
  );
  for (const [name, id] of [
    ["Ale", "ale"],
    ["Lager", "lager"],
    ["Sidri", "sidri"],
  ] as const) {
    await expect(tile(page, name)).toHaveCSS(
      "background-color",
      hex(token(id).background),
    );
    await expect(tile(page, name)).toHaveCSS("color", hex(token(id).text));
  }
  // Il motivo è un livello separato, a piena cella, con l'opacità del token.
  const motif = tile(page, "Ale").locator(".motif rect");
  await expect(motif).toHaveAttribute("opacity", String(token("ale").opacity));
  await tile(page, "Ale").click();
  await expect(page.locator("h1")).toHaveText("Ale");
  await ready(page);
  await tile(page, "IPA").click();
  await expect(page.locator("h1")).toHaveText("IPA");
  await ready(page);
  // Gruppo residuale: stesso nome del nodo, mai "Senza sottostile".
  await expect(page.getByText("Senza sottostile")).toHaveCount(0);
  await expect(tile(page, "IPA")).toHaveAttribute(
    "aria-label",
    "IPA · 29 birre",
  );
  await expect(tile(page, "IPA")).toHaveCSS(
    "background-color",
    hex(token("ipa").background),
  );
  await tile(page, "Double IPA").click();
  await expect(page.locator("h1")).toHaveText("Double IPA");
  await ready(page);
  expect((await inspect(page)).problems).toEqual([]);
  await page.locator(".tile").first().click();
  await expect(page.locator(".record")).toBeVisible();
  await expect(page.locator(".record")).toHaveCSS(
    "background-color",
    hex(token("double-ipa").background),
  );
  await page.goBack();
  await expect(page.locator("h1")).toHaveText("Double IPA");
  await page.goBack();
  await expect(page.locator("h1")).toHaveText("IPA");
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test("territori: Stout e Porter, Belghe, Lager, Acide, Speciali, Sidri", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, name, id, count] of [
    [["Ale"], "Stout e Porter", "stout-porter", "69"],
    [["Ale"], "Belghe e d'abbazia", "belghe", "36"],
    [[], "Lager", "lager", "42"],
    [[], "Acide e selvagge", "acide", "98"],
    [[], "Speciali", "speciali", "4"],
    [[], "Sidri", "sidri", "23"],
  ] as const) {
    await page.goto("/?view=treemap");
    await ready(page);
    for (const step of path) await tile(page, step).click();
    if (path.length) await ready(page);
    const target = page.getByRole("button", {
      name: new RegExp(`^${name} · `),
    });
    await expect(target).toHaveCSS(
      "background-color",
      hex(token(id).background),
    );
    await target.click();
    await expect(page.locator("h1")).toHaveText(name);
    await expect(page.locator("main > section > div > p")).toContainText(count);
    await ready(page);
    expect((await inspect(page)).problems).toEqual([]);
  }
  expect(errors).toEqual([]);
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1440, 900],
  [390, 480],
]) {
  test(`geometria ${width}x${height}`, async ({ page }) => {
    const { errors } = watch(page);
    await page.setViewportSize({ width, height });
    await page.goto("/?view=treemap");
    await ready(page);
    for (const step of ["", "Ale", "IPA"]) {
      if (step) {
        await tile(page, step).click();
        await expect(page.locator("h1")).toHaveText(step);
        await ready(page);
      }
      await expect.poll(async () => (await inspect(page)).problems).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test("cambio viewport, zoom ripetuto senza crescita del DOM", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?view=treemap");
  await ready(page);
  await tile(page, "Ale").click();
  await ready(page);
  const first = await inspect(page);
  for (let i = 0; i < 6; i++) {
    await tile(page, "IPA").click();
    await expect(page.locator("h1")).toHaveText("IPA");
    await page.getByRole("button", { name: "Torna a Ale" }).click();
    await expect(page.locator("h1")).toHaveText("Ale");
  }
  const again = await inspect(page);
  expect(again.defs).toBe(first.defs);
  expect(again.nodes).toBe(first.nodes);
  // Al massimo una definizione per stile effettivo, mai una per ridisegno.
  expect(again.defs).toBeLessThanOrEqual(again.tiles);
  for (const [w, h] of [
    [844, 390],
    [320, 568],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await expect(page.locator("h1")).toHaveText("Ale");
    await expect.poll(async () => (await inspect(page)).problems).toEqual([]);
  }
});

test("tastiera e tocco senza hover", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto("http://localhost:5174/?view=treemap");
  await ready(page);
  await tile(page, "Ale").tap();
  await expect(page.locator("h1")).toHaveText("Ale");
  await ready(page);
  const ipa = tile(page, "IPA");
  await page.keyboard.press("Shift");
  await ipa.focus();
  await expect(ipa).toHaveCSS("outline-style", "solid");
  // Il focus non cambia colore né opacità del testo.
  await expect(ipa).toHaveCSS("color", hex(token("ipa").text));
  await page.keyboard.press("Enter");
  await expect(page.locator("h1")).toHaveText("IPA");
  // Le celle minuscole restano raggiungibili dall'Elenco con bersagli ≥ 44 px.
  await page.getByLabel("Elenco", { exact: true }).first().tap();
  const rows = page.locator("dialog[open] > button");
  await expect(rows.filter({ hasText: "Black IPA" })).toBeVisible();
  for (const box of await rows.evaluateAll((b) =>
    b.map((e) => e.getBoundingClientRect().height),
  ))
    expect(box).toBeGreaterThanOrEqual(44);
  await context.close();
});

test("altre visualizzazioni: colori del ramo, nessun motivo", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const view of ["packing", "sunburst", "radial", "bubbles"]) {
    await page.goto(`/?view=${view}&n=atlas%2FAle`);
    await page.waitForSelector(".plot svg .mark");
    expect(await page.locator(".plot pattern, .plot .motif").count()).toBe(0);
    const fills = await page
      .locator(
        ".plot svg circle[fill^='#'], .plot svg path[fill^='#'], .plot svg path[stroke^='#']",
      )
      .evaluateAll((els) =>
        els.flatMap((e) => [e.getAttribute("fill"), e.getAttribute("stroke")]),
      );
    const palette = new Set(
      Object.values(registry.nodes).map((n) => n.chartColor),
    );
    expect(
      fills.filter((f) => f?.startsWith("#")).every((f) => palette.has(f!)),
    ).toBe(true);
    expect(fills).toContain(token("ipa").chartColor);
  }
  expect(errors).toEqual([]);
});

// VISUAL-02 · Christmas Polish.
test("celle minuscole: nome prima del numero e cartiglio al tocco", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto("http://localhost:5174/?view=treemap&n=atlas%2FAle%2FIPA");
  await ready(page);
  // Le celle piccole mostrano il nome, anche quando prima mostravano solo il numero.
  await expect(tile(page, "Black IPA").locator("span")).toHaveText(
    "Black\nIPA",
  );
  await expect(tile(page, "Double NEIPA").locator("span")).toBeVisible();
  const counts = await page.locator(".tile.count").count();
  expect(counts).toBeLessThanOrEqual(1);
  expect((await inspect(page)).problems).toEqual([]);
  // Cella senza nome visibile: il primo tocco la identifica, il secondo la apre.
  const tiny = page.locator(".tile.count, .tile.none").first();
  const name = (await tiny.getAttribute("aria-label"))!.split(" · ")[0];
  await tiny.tap();
  await expect(page.locator("h1")).toHaveText("IPA");
  await expect(page.locator(".peek")).toContainText(name);
  await expect(tiny).toHaveAttribute("aria-expanded", "true");
  const peek = await page.locator(".peek").boundingBox();
  expect(peek!.height).toBeGreaterThanOrEqual(44);
  expect(peek!.x).toBeGreaterThanOrEqual(0);
  expect(peek!.x + peek!.width).toBeLessThanOrEqual(390);
  // Un tocco altrove chiude il cartiglio senza navigare.
  await page.locator("main > section h1").tap();
  await expect(page.locator(".peek")).toHaveCount(0);
  await tiny.tap();
  await page.locator(".peek").tap();
  await expect(page.locator("h1")).toHaveText(name);
  await context.close();
});

test("celle minuscole: mouse e tastiera aprono subito", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?view=treemap&n=atlas%2FAle%2FIPA");
  await ready(page);
  const tiny = page.locator(".tile.count, .tile.none").first();
  const name = (await tiny.getAttribute("aria-label"))!.split(" · ")[0];
  await tiny.click();
  await expect(page.locator("h1")).toHaveText(name);
});

test("scheda: motivo a tutta superficie, nome protagonista, fonte discreta", async ({
  page,
}) => {
  const { errors } = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?view=treemap&n=atlas%2FAle%2FIPA");
  await ready(page);
  await tile(page, "Double IPA").click();
  await expect(page.locator("h1")).toHaveText("Double IPA");
  await ready(page);
  const name = (await page
    .locator(".tile")
    .first()
    .getAttribute("aria-label"))!.split(" · ")[0];
  await page.locator(".tile").first().click();
  const card = page.locator(".record");
  await expect(card.locator("h2")).toHaveText(name);
  // Un solo strato di motivo, esteso a tutta la scheda.
  const [sheet, motif] = await Promise.all([
    card.locator(".sheet").boundingBox(),
    card.locator(".sheet > .motif").boundingBox(),
  ]);
  expect(motif!.height).toBeCloseTo(sheet!.height, 0);
  expect(await card.locator(".print").count()).toBe(0);
  // Velo sulle informazioni, nome molto più grande di ogni altro testo.
  await expect(card.locator(".facts")).not.toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  const size = (s: string) =>
    card.locator(s).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(await size("h2")).toBeGreaterThanOrEqual(30);
  expect(await size("h2")).toBeGreaterThan((await size(".declared")) * 1.6);
  expect(await size(".source")).toBeLessThanOrEqual(12);
  await expect(card.locator(".source")).toContainText("Fonte");
  await expect(card.locator("dd").nth(1)).toHaveText("Non verificata");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(errors).toEqual([]);
});

test("identità dell'opera: nome completo e prima edizione", async ({
  page,
}) => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/?view=treemap");
    const brand = page.locator(".brand");
    await expect(brand).toContainText("L’Atlante Birraio di Giacomo");
    await expect(brand).toContainText("Prima edizione · 2026");
    const [b, n, head] = await Promise.all([
      brand.boundingBox(),
      page.locator("header nav").boundingBox(),
      page.locator("header").boundingBox(),
    ]);
    expect(b!.x + b!.width).toBeLessThanOrEqual(n!.x + 0.5);
    if (w < 680) expect(head!.height).toBeLessThanOrEqual(52);
  }
  await expect(page).toHaveTitle("L’Atlante Birraio di Giacomo");
});

test("Radiale senza nodi sovrapposti, legenda lunga scorrevole", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const n of ["", "&n=atlas%2FAle"]) {
    await page.goto("/?view=radial" + n);
    await page.waitForSelector(".plot svg .mark");
    const overlaps = await page.evaluate(() => {
      const dots = [
        ...document.querySelectorAll<SVGCircleElement>(".plot .mark g circle"),
      ]
        .map((c) => {
          // Centro dalla matrice dello schermo: il riquadro di un gruppo ruotato è più largo.
          const m = c.getScreenCTM()!;
          return { x: m.e, y: m.f, r: c.r.baseVal.value };
        })
        .filter((d) => d.r > 2);
      let bad = 0;
      for (let i = 0; i < dots.length; i++)
        for (let j = i + 1; j < dots.length; j++)
          if (
            Math.hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y) <
            dots[i].r + dots[j].r - 0.5
          )
            bad++;
      return bad;
    });
    expect(overlaps).toBe(0);
  }
  const legend = page.locator(".keyList");
  const { scrollHeight, clientHeight } = await legend.evaluate((e) => ({
    scrollHeight: e.scrollHeight,
    clientHeight: e.clientHeight,
  }));
  expect(scrollHeight).toBeGreaterThan(clientHeight);
  await legend.hover();
  await page.mouse.wheel(0, 2000);
  await expect
    .poll(() =>
      legend.evaluate(
        (e) => e.scrollTop + e.clientHeight >= e.scrollHeight - 1,
      ),
    )
    .toBe(true);
  // L'ultima voce è raggiungibile e la pagina non scorre.
  await expect(legend.locator("button").last()).toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  const footer = await page.locator("footer").boundingBox();
  const box = await legend.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(footer!.y + 0.5);
});
