import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import demoJson from "../src/data/demo.json";
import { preview } from "../src/data/import";
import { buildApp, SESSION_COOKIE } from "./app";
import { setUser } from "./auth";
import { importDataset, readDataset, type DatasetJson } from "./catalog";
import { readConfig } from "./config";
import { openDatabase, schemaVersion, type DB } from "./db";

const raw = demoJson as DatasetJson;
let dir: string;
let db: DB;
let app: Awaited<ReturnType<typeof buildApp>>;
let headers: { cookie: string };
const tax = (name: string) => raw.taxonomy.find((t) => t.name === name)!.id;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "atlante-lab-"));
  const config = readConfig({
    DATABASE_PATH: join(dir, "a.sqlite"),
    BACKUP_DIR: join(dir, "b"),
    LOG_LEVEL: "silent",
  });
  db = openDatabase(config.DATABASE_PATH);
  importDataset(db, raw);
  app = await buildApp(db, config);
  await setUser(db, "giacomo", "password-lunga-di-prova");
  const res = await app.inject({
    method: "POST",
    url: "/api/admin/login",
    payload: { username: "giacomo", password: "password-lunga-di-prova" },
  });
  headers = { cookie: `${SESSION_COOKIE}=${res.cookies[0].value}` };
});
afterEach(async () => {
  await app.close();
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const post = (payload: Record<string, unknown>) =>
  app.inject({ method: "POST", url: "/api/admin/drinks", headers, payload });
const catalog = async () =>
  (await app.inject({ url: "/api/admin/catalog", headers })).json();

test("migrazione 2 e catalogo admin con stato di classificazione", async () => {
  expect(schemaVersion(db)).toBe(2);
  const c = await catalog();
  expect(c.archive.drinks).toHaveLength(50);
  expect(new Set(Object.values(c.classification))).toEqual(
    new Set(["confermata"]),
  );
});

test("inserimento rapido: produttore esistente riusato, automatica verificata", async () => {
  const res = await post({
    beverageType: "beer",
    name: "Nuova Pils",
    producers: ["orto di carta"],
    declaredStyle: "Pils",
    taxonomyId: tax("Pils"),
    classification: "automatica",
  });
  expect(res.statusCode).toBe(201);
  const { id } = res.json();
  const c = await catalog();
  const d = c.archive.drinks.find((x: { id: string }) => x.id === id);
  expect(d).toMatchObject({
    producerIds: ["d1"],
    status: "identificata",
    availability: null,
  });
  expect(d.source).toMatch(
    /^Inserimento manuale · Laboratorio Birraio · \d{4}/,
  );
  expect(c.classification[id]).toBe("automatica");
  expect(c.archive.producers).toHaveLength(raw.producers.length);
});

test("sidro con nuovo produttore di sidro; automatica non certa va in revisione", async () => {
  const res = await post({
    beverageType: "cider",
    name: "Mela Rugginosa",
    producers: ["Sidreria del Lago"],
    declaredStyle: "Sidro brut",
    taxonomyId: tax("Sidri"),
    classification: "automatica",
    availability: true,
  });
  const { id } = res.json();
  const c = await catalog();
  expect(c.classification[id]).toBe("da_rivedere");
  expect(c.archive.producers.at(-1)).toEqual({
    id: "sidreria-del-lago",
    name: "Sidreria del Lago",
    type: "cidery",
  });
  expect(c.archive.drinks.at(-1).availability).toBe(true);
});

test("duplicati: 409 senza conferma, salvataggio con force", async () => {
  const bosco = raw.drinks[0];
  const input = {
    beverageType: "beer",
    name: " bosco ALTO",
    producers: ["Officina delle Felci", "Orto di Carta"],
    declaredStyle: null,
  };
  const res = await post(input);
  expect(res.statusCode).toBe(409);
  expect(res.json().duplicates).toEqual([{ id: bosco.id, name: bosco.name }]);
  expect(readDataset(db).drinks).toHaveLength(50);
  const forced = await post({ ...input, force: true });
  expect(forced.statusCode).toBe(201);
  expect(forced.json().id).toBe("bosco-alto");
});

test("tassonomia della bevanda sbagliata o inesistente: rifiuto e rollback", async () => {
  const wrong = await post({
    beverageType: "cider",
    name: "Errore",
    producers: ["Produttore Nuovo"],
    declaredStyle: "IPA",
    taxonomyId: tax("IPA"),
    classification: "confermata",
  });
  expect(wrong.statusCode).toBe(422);
  expect(readDataset(db).producers).toHaveLength(raw.producers.length);
  const wine = await post({ beverageType: "wine", name: "Rosso" });
  expect(wine.statusCode).toBe(400);
});

test("modifica, revisione e disponibilità; nessuna cancellazione", async () => {
  const id = raw.drinks[1].id;
  const res = await app.inject({
    method: "PUT",
    url: `/api/admin/drinks/${id}`,
    headers,
    payload: {
      beverageType: "beer",
      name: "Selce Riserva",
      producers: ["Officina delle Felci", "Birrificio Nuovo"],
      declaredStyle: "American IPA",
      taxonomyId: tax("American IPA"),
      classification: "confermata",
      availability: false,
    },
  });
  expect(res.statusCode).toBe(200);
  const d = readDataset(db).drinks.find((x) => x.id === id)!;
  expect(d).toMatchObject({
    name: "Selce Riserva",
    availability: false,
    source: raw.drinks[1].source,
  });
  expect(d.producerIds).toHaveLength(2);
  const missing = await app.inject({
    method: "PUT",
    url: "/api/admin/drinks/assente",
    headers,
    payload: { beverageType: "beer", name: "X" },
  });
  expect(missing.statusCode).toBe(404);
  const del = await app.inject({
    method: "DELETE",
    url: `/api/admin/drinks/${id}`,
    headers,
  });
  expect(del.statusCode).toBe(404);
  expect(readDataset(db).drinks).toHaveLength(50);
});

test("storico import ed esportazione JSON e CSV", async () => {
  const extra = structuredClone(raw);
  extra.drinks = [{ ...raw.drinks[0], id: "demo-extra", name: "Extra" }];
  await app.inject({
    method: "POST",
    url: "/api/admin/import",
    headers,
    payload: extra,
  });
  const history = (
    await app.inject({ url: "/api/admin/imports", headers })
  ).json();
  expect(history).toHaveLength(2);
  expect(history[0]).toMatchObject({
    username: "giacomo",
    counts: { drinks: { created: 1 } },
    total: { beer: 47, cider: 4 },
  });
  expect(history[1].username).toBeNull();
  const json = await app.inject({ url: "/api/admin/export", headers });
  expect(json.headers["content-disposition"]).toMatch(
    /atlante-demo-v2-.*\.json/,
  );
  expect(json.json()).toEqual(readDataset(db));
  const csv = await app.inject({
    url: "/api/admin/export?format=csv",
    headers,
  });
  const back = preview(csv.body, "csv");
  expect(back.errors).toEqual([]);
  expect(back.file).toEqual(readDataset(db));
});

test("nuove API negate senza sessione", async () => {
  for (const [method, url] of [
    ["GET", "/api/admin/catalog"],
    ["POST", "/api/admin/drinks"],
    ["PUT", "/api/admin/drinks/x"],
    ["GET", "/api/admin/imports"],
    ["GET", "/api/admin/export"],
  ] as const)
    expect(
      (
        await app.inject({
          method,
          url,
          payload: method === "GET" ? undefined : {},
        })
      ).statusCode,
      url,
    ).toBe(401);
});
