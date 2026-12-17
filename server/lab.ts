import { z } from "zod";
import { classify, fold } from "../src/data/classify";
import { beverageType } from "../src/data/schema";
import { identity } from "../src/engine";
import {
  ImportError,
  readDataset,
  validateDataset,
  type DatasetJson,
} from "./catalog";
import { bumpRevision, type DB } from "./db";

export const classifications = [
  "automatica",
  "confermata",
  "da_rivedere",
] as const;
export type ClassificationState = (typeof classifications)[number];

const text = z.string().trim().min(1).max(200);
/** Inserimento rapido e modifica: tre campi più bevanda, classificazione e disponibilità. */
export const drinkInput = z.strictObject({
  beverageType,
  name: text,
  /** Nomi dei produttori: se non esistono vengono creati (birrificio o produttore di sidro). */
  producers: text.array().max(10).default([]),
  declaredStyle: z
    .string()
    .max(200)
    .nullable()
    .default(null)
    .transform((s) => (s && /\S/.test(s) ? s : null)),
  taxonomyId: z.string().nullable().default(null),
  classification: z.enum(classifications).default("da_rivedere"),
  availability: z.boolean().nullable().default(null),
  status: z.enum(["identificata", "parziale", "da identificare"]).optional(),
  /** Conferma esplicita di salvare nonostante un possibile duplicato. */
  force: z.boolean().default(false),
});
export type DrinkInput = z.infer<typeof drinkInput>;

/** Archivio completo con lo stato di classificazione, riservato all'area admin. */
export function labCatalog(db: DB, kind: DatasetJson["kind"]) {
  const states = db.prepare("SELECT id, classification FROM drinks").all() as {
    id: string;
    classification: ClassificationState;
  }[];
  return {
    archive: readDataset(db, kind),
    classification: Object.fromEntries(
      states.map((s) => [s.id, s.classification]),
    ),
  };
}

function slug(name: string) {
  return (
    fold(name)
      .replace(/ /g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .slice(0, 48)
      .replace(/-+$/, "") || "voce"
  );
}
function uniqueId(base: string, taken: Set<string>) {
  // I prefissi demo- e synthetic- sono riservati alle fixture di prova.
  const clean = /^(demo|synthetic)-/.test(base) ? "x-" + base : base;
  let id = clean;
  for (let i = 2; taken.has(id); i++) id = `${clean}-${i}`;
  taken.add(id);
  return id;
}

function resolveProducers(db: DB, archive: DatasetJson, input: DrinkInput) {
  const known = new Map(archive.producers.map((p) => [fold(p.name), p.id]));
  const taken = new Set(archive.producers.map((p) => p.id));
  const insert = db.prepare(
    "INSERT INTO producers (id, name, producer_type) VALUES (?, ?, ?)",
  );
  const ids: string[] = [];
  for (const name of input.producers) {
    let id = known.get(fold(name));
    if (!id) {
      id = uniqueId(slug(name), taken);
      insert.run(
        id,
        name.trim(),
        input.beverageType === "cider" ? "cidery" : "brewery",
      );
      known.set(fold(name), id);
    }
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Una classificazione dichiarata automatica deve coincidere con un esito certo del dizionario. */
function checkedState(archive: DatasetJson, input: DrinkInput) {
  if (input.classification !== "automatica") return input.classification;
  const result = classify(input.declaredStyle, input.beverageType, archive);
  return result.confidence === "certa" && result.taxonomyId === input.taxonomyId
    ? "automatica"
    : "da_rivedere";
}

function assertValid(db: DB, kind: DatasetJson["kind"]) {
  validateDataset(readDataset(db, kind));
  const fk = db.pragma("foreign_key_check") as unknown[];
  if (fk.length)
    throw new ImportError("Riferimenti non validi", [
      { path: "", message: JSON.stringify(fk) },
    ]);
}

function duplicatesOf(
  archive: DatasetJson,
  id: string | null,
  candidate: Parameters<typeof identity>[0],
) {
  const key = identity(candidate);
  return archive.drinks
    .filter((d) => d.id !== id && identity(d) === key)
    .map((d) => ({ id: d.id, name: d.name }));
}

export class DuplicateError extends ImportError {
  constructor(readonly duplicates: { id: string; name: string }[]) {
    super("Possibile duplicato", [], 409);
  }
}

/** Inserimento rapido. Crea i produttori mancanti; rifiuta i duplicati senza conferma. */
export function createDrink(
  db: DB,
  raw: unknown,
  kind: DatasetJson["kind"],
  source = "Inserimento manuale · Laboratorio Birraio",
) {
  const input = drinkInput.parse(raw);
  return db.transaction(() => {
    const archive = readDataset(db, kind);
    const producerIds = resolveProducers(db, archive, input);
    const duplicates = duplicatesOf(archive, null, {
      ...input,
      producerIds,
    });
    if (duplicates.length && !input.force) throw new DuplicateError(duplicates);
    const id = uniqueId(
      slug(input.name),
      new Set(archive.drinks.map((d) => d.id)),
    );
    const status =
      input.status ??
      (producerIds.length && input.declaredStyle ? "identificata" : "parziale");
    db.prepare(
      `INSERT INTO drinks (id, name, beverage_type, taxonomy_id, declared_style, source,
         status, availability, classification)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.name,
      input.beverageType,
      input.taxonomyId,
      input.declaredStyle,
      `${source} · ${new Date().toISOString().slice(0, 10)}`,
      status,
      input.availability === null ? null : Number(input.availability),
      checkedState(archive, input),
    );
    const link = db.prepare(
      "INSERT INTO drink_producers (drink_id, producer_id, position) VALUES (?, ?, ?)",
    );
    producerIds.forEach((p, i) => link.run(id, p, i));
    db.prepare(
      "INSERT OR IGNORE INTO meta (key, value) VALUES ('kind', ?)",
    ).run(kind);
    assertValid(db, kind);
    bumpRevision(db);
    return { id, duplicates };
  })();
}

/** Modifica di una voce esistente. I tag restano invariati; nulla viene eliminato. */
export function updateDrink(
  db: DB,
  id: string,
  raw: unknown,
  kind: DatasetJson["kind"],
) {
  const input = drinkInput.parse(raw);
  return db.transaction(() => {
    const archive = readDataset(db, kind);
    const current = archive.drinks.find((d) => d.id === id);
    if (!current) return null;
    const producerIds = resolveProducers(db, archive, input);
    const duplicates = duplicatesOf(archive, id, { ...input, producerIds });
    if (duplicates.length && !input.force) throw new DuplicateError(duplicates);
    db.prepare(
      `UPDATE drinks SET name = ?, beverage_type = ?, taxonomy_id = ?, declared_style = ?,
         status = ?, availability = ?, classification = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ')
       WHERE id = ?`,
    ).run(
      input.name,
      input.beverageType,
      input.taxonomyId,
      input.declaredStyle,
      input.status ?? current.status,
      input.availability === null ? null : Number(input.availability),
      checkedState(archive, input),
      id,
    );
    db.prepare("DELETE FROM drink_producers WHERE drink_id = ?").run(id);
    const link = db.prepare(
      "INSERT INTO drink_producers (drink_id, producer_id, position) VALUES (?, ?, ?)",
    );
    producerIds.forEach((p, i) => link.run(id, p, i));
    assertValid(db, kind);
    bumpRevision(db);
    return { id, duplicates };
  })();
}

/** Storico degli import confermati, dal più recente. */
export function importHistory(db: DB, limit = 100) {
  const rows = db
    .prepare(
      `SELECT r.id, r.created_at AS createdAt, u.username, r.summary
       FROM import_runs r LEFT JOIN users u ON u.id = r.user_id
       ORDER BY r.id DESC LIMIT ?`,
    )
    .all(limit) as {
    id: number;
    createdAt: string;
    username: string | null;
    summary: string;
  }[];
  return rows.map(({ summary, ...r }) => {
    const s = JSON.parse(summary);
    return {
      ...r,
      kind: s.kind,
      upgraded: Boolean(s.upgraded),
      counts: s.counts,
      total: s.total,
      possibleDuplicates: s.possibleDuplicates?.length ?? 0,
    };
  });
}
