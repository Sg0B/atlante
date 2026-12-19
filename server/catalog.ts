import { identity } from "../src/engine";
import { parseDataset } from "../src/data/load";
import type { ArchiveFile } from "../src/data/schema";
import { check } from "../src/data/validate";
import { bumpRevision, type DB } from "./db";

export type DatasetJson = ArchiveFile;
type Drink = DatasetJson["drinks"][number];
type Collection = "producers" | "tags" | "taxonomy" | "synonyms" | "drinks";
const collections: Collection[] = [
  "producers",
  "tags",
  "taxonomy",
  "synonyms",
  "drinks",
];

/** Legge l'intero catalogo nel contratto JSON v2 consumato dal frontend. */
export function readDataset(
  db: DB,
  fallbackKind: DatasetJson["kind"] = "catalog",
): DatasetJson {
  const kind =
    (
      db.prepare("SELECT value FROM meta WHERE key = 'kind'").get() as
        { value: DatasetJson["kind"] } | undefined
    )?.value ?? fallbackKind;
  const links = (table: "drink_producers" | "drink_tags", column: string) => {
    const map = new Map<string, string[]>();
    for (const r of db
      .prepare(
        `SELECT drink_id AS drink, ${column} AS ref FROM ${table} ORDER BY drink_id, position`,
      )
      .all() as { drink: string; ref: string }[])
      map.set(r.drink, [...(map.get(r.drink) ?? []), r.ref]);
    return map;
  };
  const producerLinks = links("drink_producers", "producer_id");
  const tagLinks = links("drink_tags", "tag_id");
  const drinks = db
    .prepare(
      `SELECT id, name, beverage_type AS beverageType, taxonomy_id AS taxonomyId,
              declared_style AS declaredStyle, source, status, availability
       FROM drinks ORDER BY rowid`,
    )
    .all() as (Omit<Drink, "availability" | "producerIds" | "tagIds"> & {
    availability: 0 | 1 | null;
  })[];
  const taxonomy = db
    .prepare(
      `SELECT id, name, parent_id AS parentId, beverage_type AS beverageType
       FROM taxonomy_nodes ORDER BY rowid`,
    )
    .all() as (Omit<DatasetJson["taxonomy"][number], "beverageType"> & {
    beverageType: Drink["beverageType"] | null;
  })[];
  return {
    version: 2,
    kind,
    producers: db
      .prepare(
        "SELECT id, name, producer_type AS type FROM producers ORDER BY rowid",
      )
      .all() as DatasetJson["producers"],
    tags: db
      .prepare("SELECT id, name FROM tags ORDER BY rowid")
      .all() as DatasetJson["tags"],
    taxonomy: taxonomy.map(({ beverageType, ...t }) =>
      beverageType ? { ...t, beverageType } : t,
    ),
    synonyms: db
      .prepare(
        "SELECT alias, taxonomy_id AS taxonomyId FROM synonyms ORDER BY rowid",
      )
      .all() as DatasetJson["synonyms"],
    drinks: drinks.map(({ availability, ...b }) => ({
      id: b.id,
      name: b.name,
      beverageType: b.beverageType,
      producerIds: producerLinks.get(b.id) ?? [],
      tagIds: tagLinks.get(b.id) ?? [],
      taxonomyId: b.taxonomyId,
      declaredStyle: b.declaredStyle,
      source: b.source,
      status: b.status,
      availability: availability === null ? null : availability === 1,
    })),
  };
}

export interface ImportIssue {
  path: string;
  message: string;
}
export class ImportError extends Error {
  constructor(
    message: string,
    readonly issues: ImportIssue[] = [],
    readonly status = 422,
  ) {
    super(message);
  }
}

export interface ImportReport {
  dryRun: boolean;
  kind: DatasetJson["kind"];
  counts: Record<
    Collection,
    { created: number; updated: number; unchanged: number }
  >;
  /** Voci con bevanda, nome normalizzato e produttori uguali ma ID diversi: revisione manuale. */
  possibleDuplicates: { ids: string[]; name: string }[];
  /** Conteggi separati: il totale non va presentato come numero di birre. */
  total: { beer: number; cider: number };
  /** true se il file era nel formato v1 ed è stato convertito. */
  upgraded: boolean;
}

/**
 * Valida il file con le stesse regole del frontend (Sprint 05) e restituisce gli errori per percorso.
 * Accetta v2 e v1; un v1 viene convertito esplicitamente (tutte birre, tutti birrifici).
 */
export function validateDataset(raw: unknown) {
  const result = check(raw);
  if (!result.success)
    throw new ImportError(
      "Dataset non valido",
      result.issues.map((i) => ({
        path: i.path.map(String).join("."),
        message: i.message,
      })),
    );
  const unique = <T>(a: T[]) => [...new Set(a)];
  const data: DatasetJson = {
    ...result.data,
    drinks: result.data.drinks.map((b) => ({
      ...b,
      producerIds: unique(b.producerIds),
      tagIds: unique(b.tagIds),
    })),
  };
  return { data, upgraded: result.upgraded };
}

class Rollback extends Error {
  constructor(readonly report: ImportReport) {
    super("dry run");
  }
}

const keyOf: Record<Collection, (item: never) => string> = {
  producers: (i: { id: string }) => i.id,
  tags: (i: { id: string }) => i.id,
  taxonomy: (i: { id: string }) => i.id,
  drinks: (i: { id: string }) => i.id,
  synonyms: (i: { alias: string; taxonomyId: string }) =>
    JSON.stringify([i.alias, i.taxonomyId]),
};

/**
 * Importa un dataset in un'unica transazione.
 * Unione per ID: crea o aggiorna, non elimina mai birre o altre voci assenti dal file.
 * Le associazioni di una birra presente nel file vengono sostituite da quelle del file.
 * Ripetere lo stesso import non produce modifiche. Con dryRun tutto viene annullato.
 */
export function importDataset(
  db: DB,
  raw: unknown,
  options: {
    dryRun?: boolean;
    userId?: number | null;
    /** Tipo di archivio previsto dal deploy (DATASET_KIND). */
    expectedKind?: DatasetJson["kind"];
  } = {},
): ImportReport {
  const { data, upgraded } = validateDataset(raw);
  if (options.expectedKind && data.kind !== options.expectedKind)
    throw new ImportError(
      `Questo server accetta solo archivi ${options.expectedKind}, ricevuto ${data.kind}`,
      [{ path: "kind", message: "Tipo di archivio non previsto" }],
      409,
    );
  const run = db.transaction((): ImportReport => {
    const before = readDataset(db);
    const empty = collections.every((c) => before[c].length === 0);
    const storedKind = db
      .prepare("SELECT value FROM meta WHERE key = 'kind'")
      .get() as { value: string } | undefined;
    if (!empty && storedKind && storedKind.value !== data.kind)
      throw new ImportError(
        `Il database contiene un archivio ${storedKind.value}: impossibile unire dati ${data.kind}`,
        [],
        409,
      );
    db.prepare(
      "INSERT INTO meta (key, value) VALUES ('kind', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).run(data.kind);

    const counts = {} as ImportReport["counts"];
    const changed: Record<Collection, unknown[]> = {
      producers: [],
      tags: [],
      taxonomy: [],
      synonyms: [],
      drinks: [],
    };
    for (const c of collections) {
      const key = keyOf[c] as (i: unknown) => string;
      const existing = new Map(
        (before[c] as unknown[]).map((i) => [key(i), JSON.stringify(i)]),
      );
      counts[c] = { created: 0, updated: 0, unchanged: 0 };
      for (const item of data[c] as unknown[]) {
        const old = existing.get(key(item));
        if (old === undefined) counts[c].created++;
        else if (old !== JSON.stringify(item)) counts[c].updated++;
        else {
          counts[c].unchanged++;
          continue;
        }
        changed[c].push(item);
      }
    }

    const now = "strftime('%Y-%m-%dT%H:%M:%fZ')";
    const producer = db.prepare(
      `INSERT INTO producers (id, name, producer_type) VALUES (@id, @name, @type)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name,
         producer_type = excluded.producer_type, updated_at = ${now}`,
    );
    const tag = db.prepare(
      `INSERT INTO tags (id, name) VALUES (@id, @name)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = ${now}`,
    );
    for (const p of changed.producers as DatasetJson["producers"])
      producer.run(p);
    for (const t of changed.tags as DatasetJson["tags"]) tag.run(t);
    const taxon = db.prepare(
      `INSERT INTO taxonomy_nodes (id, name, parent_id, beverage_type)
       VALUES (@id, @name, @parentId, @beverageType)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, parent_id = excluded.parent_id,
         beverage_type = excluded.beverage_type, updated_at = ${now}`,
    );
    for (const t of changed.taxonomy as DatasetJson["taxonomy"])
      taxon.run({ beverageType: null, ...t });
    const synonym = db.prepare(
      "INSERT OR IGNORE INTO synonyms (alias, taxonomy_id) VALUES (@alias, @taxonomyId)",
    );
    for (const s of changed.synonyms as DatasetJson["synonyms"]) synonym.run(s);
    const drink = db.prepare(
      `INSERT INTO drinks (id, name, beverage_type, taxonomy_id, declared_style, source, status, availability)
       VALUES (@id, @name, @beverageType, @taxonomyId, @declaredStyle, @source, @status, @availability)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, beverage_type = excluded.beverage_type,
         taxonomy_id = excluded.taxonomy_id,
         declared_style = excluded.declared_style, source = excluded.source,
         status = excluded.status, availability = excluded.availability,
         classification = 'confermata', updated_at = ${now}`,
    );
    const clearProducers = db.prepare(
      "DELETE FROM drink_producers WHERE drink_id = ?",
    );
    const clearTags = db.prepare("DELETE FROM drink_tags WHERE drink_id = ?");
    const linkProducer = db.prepare(
      "INSERT INTO drink_producers (drink_id, producer_id, position) VALUES (?, ?, ?)",
    );
    const linkTag = db.prepare(
      "INSERT INTO drink_tags (drink_id, tag_id, position) VALUES (?, ?, ?)",
    );
    for (const b of changed.drinks as Drink[]) {
      drink.run({
        ...b,
        availability: b.availability === null ? null : Number(b.availability),
      });
      clearProducers.run(b.id);
      clearTags.run(b.id);
      b.producerIds.forEach((id, i) => linkProducer.run(b.id, id, i));
      b.tagIds.forEach((id, i) => linkTag.run(b.id, id, i));
    }

    // L'archivio risultante deve restare valido nel suo insieme (percorsi, cicli, riferimenti).
    const after = readDataset(db);
    try {
      validateDataset(after);
      parseDataset(after);
    } catch (e) {
      throw new ImportError(
        "L'unione con l'archivio esistente non è valida",
        e instanceof ImportError
          ? e.issues
          : [{ path: "", message: (e as Error).message }],
      );
    }
    const fk = db.pragma("foreign_key_check") as unknown[];
    if (fk.length)
      throw new ImportError("Riferimenti non validi dopo l'import", [
        { path: "", message: JSON.stringify(fk) },
      ]);

    const imported = new Set(data.drinks.map((b) => b.id));
    const groups = new Map<string, { ids: string[]; name: string }>();
    for (const r of after.drinks) {
      const k = identity(r);
      const g = groups.get(k) ?? { ids: [], name: r.name };
      g.ids.push(r.id);
      groups.set(k, g);
    }
    const report: ImportReport = {
      dryRun: Boolean(options.dryRun),
      kind: data.kind,
      counts,
      possibleDuplicates: [...groups.values()].filter(
        (g) => g.ids.length > 1 && g.ids.some((id) => imported.has(id)),
      ),
      total: {
        beer: after.drinks.filter((d) => d.beverageType === "beer").length,
        cider: after.drinks.filter((d) => d.beverageType === "cider").length,
      },
      upgraded,
    };
    if (options.dryRun) throw new Rollback(report);
    const anyChange = collections.some(
      (c) => counts[c].created + counts[c].updated > 0,
    );
    if (anyChange || storedKind?.value !== data.kind) bumpRevision(db);
    db.prepare("INSERT INTO import_runs (user_id, summary) VALUES (?, ?)").run(
      options.userId ?? null,
      JSON.stringify({ operation: "import", ...report }),
    );
    return report;
  });
  try {
    return run();
  } catch (e) {
    if (e instanceof Rollback) return e.report;
    throw e;
  }
}

/** Disponibilità manuale: true, false o null (sconosciuta). */
export function setAvailability(
  db: DB,
  id: string,
  availability: boolean | null,
) {
  return db.transaction(() => {
    const result = db
      .prepare(
        `UPDATE drinks SET availability = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ')
         WHERE id = ? AND availability IS NOT ?`,
      )
      .run(
        availability === null ? null : Number(availability),
        id,
        availability === null ? null : Number(availability),
      );
    const exists = db.prepare("SELECT 1 FROM drinks WHERE id = ?").get(id);
    if (!exists) return false;
    if (result.changes) bumpRevision(db);
    return true;
  })();
}
