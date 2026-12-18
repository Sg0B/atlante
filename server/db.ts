import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { migrations, type Migration } from "./migrations";

export type DB = Database.Database;

export function openDatabase(path: string, list: Migration[] = migrations) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.pragma("synchronous = NORMAL");
  migrate(db, list);
  return db;
}

export function schemaVersion(db: DB): number {
  const row = db
    .prepare("SELECT max(version) AS v FROM schema_migrations")
    .get() as { v: number | null };
  return row.v ?? 0;
}

/** Applica in ordine le migrazioni mancanti, ognuna in una transazione. */
export function migrate(db: DB, list: Migration[] = migrations) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))
  ) STRICT`);
  const current = schemaVersion(db);
  const latest = Math.max(0, ...list.map((m) => m.version));
  if (current > latest)
    throw Error(
      `Database alla versione ${current}, più recente del codice (${latest})`,
    );
  const applied: number[] = [];
  for (const m of [...list].sort((a, b) => a.version - b.version)) {
    if (m.version <= current) continue;
    db.transaction(() => {
      db.exec(m.sql);
      db.prepare(
        "INSERT INTO schema_migrations (version, name) VALUES (?, ?)",
      ).run(m.version, m.name);
    })();
    applied.push(m.version);
  }
  return applied;
}

/** Contatore incrementato a ogni scrittura del catalogo, usato come ETag. */
export function revision(db: DB): number {
  const row = db
    .prepare("SELECT value FROM meta WHERE key = 'revision'")
    .get() as { value: string } | undefined;
  return row ? Number(row.value) : 0;
}

export function bumpRevision(db: DB) {
  db.prepare(
    `INSERT INTO meta (key, value) VALUES ('revision', '1')
     ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)`,
  ).run();
}
