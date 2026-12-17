import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import demoJson from "../src/data/demo.json";
import { buildApp, SESSION_COOKIE } from "./app";
import { setUser } from "./auth";
import { backupDatabase, restoreDatabase, verifyBackup } from "./backup";
import { importDataset, readDataset, type DatasetJson } from "./catalog";
import { readConfig } from "./config";
import { migrate, openDatabase, schemaVersion, type DB } from "./db";

let dir: string;
let db: DB;
const raw = demoJson as DatasetJson;
const clone = () => structuredClone(raw);
const config = () =>
  readConfig({
    DATABASE_PATH: join(dir, "atlante.sqlite"),
    BACKUP_DIR: join(dir, "backups"),
    LOG_LEVEL: "silent",
    PUBLIC_ORIGIN: "https://atlante.sourlemon.cloud",
  });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "atlante-"));
  db = openDatabase(config().DATABASE_PATH);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

async function login(app: Awaited<ReturnType<typeof buildApp>>) {
  await setUser(db, "giacomo", "password-lunga-di-prova");
  const res = await app.inject({
    method: "POST",
    url: "/api/admin/login",
    payload: { username: "giacomo", password: "password-lunga-di-prova" },
  });
  expect(res.statusCode).toBe(200);
  const cookie = res.cookies.find((c) => c.name === SESSION_COOKIE)!;
  expect(cookie).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
  });
  return { cookie: `${SESSION_COOKIE}=${cookie.value}` };
}

test("migrazioni versionate e idempotenti", () => {
  expect(schemaVersion(db)).toBe(1);
  expect(migrate(db)).toEqual([]);
  expect(() => migrate(db, [])).toThrow(/più recente del codice/);
});

test("import della demo: round trip identico al contratto JSON", () => {
  const report = importDataset(db, raw);
  expect(report.counts.drinks).toEqual({
    created: 50,
    updated: 0,
    unchanged: 0,
  });
  expect(readDataset(db)).toEqual(raw);
});

test("import ripetibile senza duplicazioni e senza cancellazioni", () => {
  importDataset(db, raw);
  const again = importDataset(db, raw);
  expect(again.counts.drinks).toEqual({
    created: 0,
    updated: 0,
    unchanged: 50,
  });
  const partial = clone();
  partial.drinks = partial.drinks
    .slice(0, 1)
    .map((b) => ({ ...b, availability: false }));
  const report = importDataset(db, partial);
  expect(report.counts.drinks).toEqual({
    created: 0,
    updated: 1,
    unchanged: 0,
  });
  expect(readDataset(db).drinks).toHaveLength(50);
});

test("anteprima: nessuna scrittura", () => {
  const report = importDataset(db, raw, { dryRun: true });
  expect(report.dryRun).toBe(true);
  expect(report.counts.drinks.created).toBe(50);
  expect(readDataset(db).drinks).toHaveLength(0);
});

test("errori per riga e rollback completo", () => {
  importDataset(db, raw);
  const bad = clone();
  bad.drinks[0].name = "Rinominata";
  (bad.drinks[3] as { name: string }).name = " ";
  expect(() => importDataset(db, bad)).toThrow(
    expect.objectContaining({
      issues: [expect.objectContaining({ path: "drinks.3.name" })],
    }),
  );
  const missing = clone();
  missing.drinks[0].name = "Rinominata";
  missing.drinks[1].producerIds = ["assente"];
  expect(() => importDataset(db, missing)).toThrow(
    expect.objectContaining({
      issues: [expect.objectContaining({ path: "drinks.1.producerIds.0" })],
    }),
  );
  expect(readDataset(db)).toEqual(raw);
});

test("archivio unito non valido: rollback", () => {
  importDataset(db, raw);
  const root = raw.taxonomy.find((t) => t.parentId === null)!;
  const clash = {
    ...clone(),
    producers: [],
    tags: [],
    synonyms: [],
    drinks: [],
    taxonomy: [
      { id: "doppione", name: root.name, parentId: null, beverageType: "beer" },
    ],
  };
  expect(() => importDataset(db, clash)).toThrow(/unione/);
  expect(readDataset(db).taxonomy).toHaveLength(raw.taxonomy.length);
});

test("possibili doppioni segnalati e non fusi, associazioni ripetute contate una volta", () => {
  importDataset(db, raw);
  const original = raw.drinks[0];
  const dup = clone();
  dup.drinks = [
    {
      ...original,
      id: "nuovo-id",
      name: original.name.toUpperCase() + " ",
      producerIds: [...original.producerIds, ...original.producerIds],
    },
  ];
  const report = importDataset(db, dup);
  expect(report.possibleDuplicates).toEqual([
    { ids: [original.id, "nuovo-id"], name: original.name },
  ]);
  const stored = readDataset(db).drinks.find((b) => b.id === "nuovo-id")!;
  expect(stored.producerIds).toEqual(original.producerIds);
  expect(readDataset(db).drinks).toHaveLength(51);
});

test("demo e catalogo reale non si mescolano", () => {
  const catalog: DatasetJson = {
    ...clone(),
    kind: "catalog",
    drinks: raw.drinks.map((b) => ({ ...b, id: "c-" + b.id, source: "Menu" })),
  };
  importDataset(db, raw);
  expect(() => importDataset(db, catalog)).toThrow(
    expect.objectContaining({ status: 409 }),
  );
  expect(() => importDataset(db, catalog, { expectedKind: "demo" })).toThrow(
    /solo archivi demo/,
  );
  // Il validatore dello Sprint 05 vieta record di prova nel catalogo.
  expect(() => importDataset(db, { ...clone(), kind: "catalog" })).toThrow(
    expect.objectContaining({
      issues: expect.arrayContaining([
        expect.objectContaining({ path: "drinks.0.source" }),
      ]),
    }),
  );
});

test("API pubbliche: health e dataset con ETag", async () => {
  const app = await buildApp(db, config());
  importDataset(db, raw);
  const health = await app.inject("/api/health");
  expect(health.json()).toMatchObject({ status: "ok", schema: 1 });
  const res = await app.inject("/api/dataset");
  expect(res.json()).toEqual(raw);
  const etag = res.headers.etag as string;
  const cached = await app.inject({
    url: "/api/dataset",
    headers: { "if-none-match": etag },
  });
  expect(cached.statusCode).toBe(304);
});

test("scritture negate senza sessione valida", async () => {
  const app = await buildApp(db, config());
  for (const [method, url] of [
    ["POST", "/api/admin/import"],
    ["PATCH", "/api/admin/drinks/x"],
    ["POST", "/api/admin/backup"],
    ["GET", "/api/admin/session"],
  ] as const) {
    const res = await app.inject({
      method,
      url,
      payload: {},
      headers: { cookie: `${SESSION_COOKIE}=falso` },
    });
    expect(res.statusCode, url).toBe(401);
  }
  for (const method of ["POST", "PUT", "DELETE", "PATCH"] as const)
    expect((await app.inject({ method, url: "/api/dataset" })).statusCode).toBe(
      404,
    );
});

test("login, import, disponibilità, logout", async () => {
  const app = await buildApp(db, config());
  const headers = await login(app);
  expect(
    (await app.inject({ url: "/api/admin/session", headers })).json(),
  ).toEqual({ username: "giacomo" });
  const preview = await app.inject({
    method: "POST",
    url: "/api/admin/import?dryRun=true",
    headers,
    payload: raw,
  });
  expect(preview.json().dryRun).toBe(true);
  expect(readDataset(db).drinks).toHaveLength(0);
  await app.inject({
    method: "POST",
    url: "/api/admin/import",
    headers,
    payload: raw,
  });
  const before = (await app.inject("/api/dataset")).headers.etag;
  const id = raw.drinks[0].id;
  const patch = await app.inject({
    method: "PATCH",
    url: `/api/admin/drinks/${id}`,
    headers,
    payload: { availability: true },
  });
  expect(patch.statusCode).toBe(200);
  expect(readDataset(db).drinks[0].availability).toBe(true);
  expect((await app.inject("/api/dataset")).headers.etag).not.toBe(before);
  expect(
    (
      await app.inject({
        method: "PATCH",
        url: "/api/admin/drinks/assente",
        headers,
        payload: { availability: null },
      })
    ).statusCode,
  ).toBe(404);
  const invalid = await app.inject({
    method: "POST",
    url: "/api/admin/import",
    headers,
    payload: { version: 2 },
  });
  expect(invalid.statusCode).toBe(422);
  expect(invalid.json().issues.length).toBeGreaterThan(0);
  await app.inject({ method: "POST", url: "/api/admin/logout", headers });
  expect(
    (await app.inject({ url: "/api/admin/session", headers })).statusCode,
  ).toBe(401);
});

test("CSRF: origine estranea e corpo non JSON rifiutati", async () => {
  const app = await buildApp(db, config());
  const headers = await login(app);
  const foreign = await app.inject({
    method: "POST",
    url: "/api/admin/import",
    headers: { ...headers, origin: "https://evil.example" },
    payload: raw,
  });
  expect(foreign.statusCode).toBe(403);
  const form = await app.inject({
    method: "POST",
    url: "/api/admin/import",
    headers: { ...headers, "content-type": "text/plain" },
    payload: "{}",
  });
  expect(form.statusCode).toBe(415);
});

test("password errata, utente inesistente e limite tentativi", async () => {
  const app = await buildApp(db, { ...config(), LOGIN_RATE_LIMIT: 3 });
  await setUser(db, "marco", "un'altra-password-lunga");
  const attempt = (username: string) =>
    app.inject({
      method: "POST",
      url: "/api/admin/login",
      payload: { username, password: "sbagliata" },
    });
  expect((await attempt("marco")).statusCode).toBe(401);
  expect((await attempt("nessuno")).statusCode).toBe(401);
  expect((await attempt("marco")).statusCode).toBe(401);
  expect((await attempt("marco")).statusCode).toBe(429);
  await expect(setUser(db, "corto", "breve")).rejects.toThrow(/12 caratteri/);
});

test("cambio password invalida le sessioni", async () => {
  const app = await buildApp(db, config());
  const headers = await login(app);
  await setUser(db, "giacomo", "nuova-password-lunga");
  expect(
    (await app.inject({ url: "/api/admin/session", headers })).statusCode,
  ).toBe(401);
});

test("backup coerente e ripristino", async () => {
  importDataset(db, raw);
  const file = await backupDatabase(db, config().BACKUP_DIR);
  expect(verifyBackup(file)).toEqual({ version: 1, drinks: 50 });
  const extra = clone();
  extra.drinks = [
    { ...raw.drinks[0], id: "dopo-backup", name: "Dopo il backup" },
  ];
  importDataset(db, extra);
  db.close();
  const result = await restoreDatabase(
    file,
    config().DATABASE_PATH,
    config().BACKUP_DIR,
  );
  expect(result.previous).toMatch(/pre-restore/);
  db = openDatabase(config().DATABASE_PATH);
  expect(readDataset(db)).toEqual(raw);
  expect(verifyBackup(result.previous!).drinks).toBe(51);
});

test("sidri: tipo bevanda e produttore persistiti, v1 convertito", async () => {
  importDataset(db, raw);
  const stored = readDataset(db);
  expect(stored.drinks.filter((d) => d.beverageType === "cider")).toHaveLength(
    4,
  );
  expect(stored.producers.find((p) => p.id === "c0")?.type).toBe("cidery");
  const roots = stored.taxonomy.filter((t) => t.parentId === null);
  expect(roots.map((t) => t.beverageType)).toContain("cider");
  // Vincolo SQL: nessuna terza bevanda, nemmeno scrivendo direttamente.
  expect(() =>
    db
      .prepare("UPDATE drinks SET beverage_type = 'wine' WHERE id = ?")
      .run(raw.drinks[0].id),
  ).toThrow(/CHECK/);
  const app = await buildApp(db, config());
  const headers = await login(app);
  const v1 = {
    version: 1,
    kind: "demo",
    breweries: [{ id: "v1b", name: "Birrificio Storico" }],
    tags: [],
    taxonomy: [{ id: "v1t", name: "Bock", parentId: null }],
    synonyms: [],
    beers: [
      {
        id: "demo-v1",
        name: "Vecchia",
        breweryIds: ["v1b"],
        tagIds: [],
        taxonomyId: "v1t",
        declaredStyle: null,
        source: "Fixture sintetica v1",
        status: "parziale",
        availability: null,
      },
    ],
  };
  const res = await app.inject({
    method: "POST",
    url: "/api/admin/import",
    headers,
    payload: v1,
  });
  expect(res.json()).toMatchObject({
    upgraded: true,
    total: { beer: 47, cider: 4 },
  });
  expect(readDataset(db).drinks.at(-1)).toMatchObject({
    id: "demo-v1",
    beverageType: "beer",
    producerIds: ["v1b"],
  });
});

test("il backup è un file unico senza WAL", async () => {
  importDataset(db, raw);
  const file = await backupDatabase(db, config().BACKUP_DIR);
  const { readdirSync } = await import("node:fs");
  expect(readdirSync(config().BACKUP_DIR)).toEqual([file.split("/").pop()]);
});
