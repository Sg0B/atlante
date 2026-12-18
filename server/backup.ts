import Database from "better-sqlite3";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { basename, join } from "node:path";
import type { DB } from "./db";
import { migrations } from "./migrations";

const stamp = (d = new Date()) =>
  d.toISOString().replace(/[-:]/g, "").replace(/\..*/, "Z");

/**
 * Backup coerente a caldo tramite la Backup API di SQLite:
 * copia uno snapshot consistente anche con WAL e scritture concorrenti.
 */
export async function backupDatabase(db: DB, dir: string, label = "atlante") {
  mkdirSync(dir, { recursive: true });
  // Due backup nello stesso secondo non si sovrascrivono: il secondo prende un suffisso.
  const base = join(dir, `${label}-${stamp()}`);
  let target = base + ".sqlite";
  for (let i = 2; existsSync(target); i++) target = `${base}-${i}.sqlite`;
  await db.backup(target);
  // Il backup diventa un file unico e autosufficiente, senza -wal/-shm accanto.
  const copy = new Database(target, { fileMustExist: true });
  try {
    copy.pragma("journal_mode = DELETE");
  } finally {
    copy.close();
  }
  verifyBackup(target);
  return target;
}

/** Controlla integrità e versione dello schema di un file di backup. */
export function verifyBackup(file: string) {
  if (!existsSync(file)) throw Error("Backup inesistente: " + file);
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const check = db.pragma("integrity_check", { simple: true });
    if (check !== "ok")
      throw Error("Integrità non verificata: " + String(check));
    const version = (
      db.prepare("SELECT max(version) AS v FROM schema_migrations").get() as {
        v: number | null;
      }
    ).v;
    const latest = Math.max(...migrations.map((m) => m.version));
    if (!version || version > latest)
      throw Error(
        `Versione schema ${version} non compatibile (codice ${latest})`,
      );
    const drinks = (
      db.prepare("SELECT count(*) AS n FROM drinks").get() as { n: number }
    ).n;
    return { version, drinks };
  } finally {
    db.close();
  }
}

/**
 * Ripristino a server fermo: verifica il backup, salva una copia dello stato attuale,
 * poi sostituisce il file del database in modo atomico rimuovendo WAL e SHM residui.
 */
export async function restoreDatabase(
  file: string,
  databasePath: string,
  backupDir: string,
) {
  const info = verifyBackup(file);
  let previous: string | undefined;
  if (existsSync(databasePath)) {
    const current = new Database(databasePath, { fileMustExist: true });
    try {
      previous = await backupDatabase(current, backupDir, "pre-restore");
    } finally {
      current.close();
    }
  }
  const staging = databasePath + ".restore";
  copyFileSync(file, staging);
  for (const suffix of ["-wal", "-shm"])
    rmSync(databasePath + suffix, { force: true });
  renameSync(staging, databasePath);
  return { ...info, restored: basename(file), previous };
}
