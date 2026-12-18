import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { listUsers, removeUser, setUser } from "./auth";
import { backupDatabase, restoreDatabase, verifyBackup } from "./backup";
import { importDataset } from "./catalog";
import { applyChangePlan } from "./changes";
import { readConfig } from "./config";
import { openDatabase, schemaVersion } from "./db";

const usage = `Uso: node build/server/cli.js <comando>
  migrate                     applica le migrazioni
  user:set <nome>             crea l'utente o cambia password (ATLANTE_PASSWORD o richiesta interattiva)
  user:remove <nome>          elimina l'utente e le sue sessioni
  user:list                   elenca gli utenti
  import <file.json|-> [--dry-run]  importa un archivio v1 o v2 in una transazione (- = stdin)
  changes <piano.json|-> [--apply] [--approve id,id]
                              modifiche puntuali per ID (DATA-03): senza --apply è un dry-run;
                              con --apply crea prima un backup in BACKUP_DIR
  backup                      crea un backup coerente in BACKUP_DIR
  verify <file>               controlla integrità e versione di un backup
  restore <file>              ripristina un backup (solo a server fermo)`;

async function stdin() {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

async function password() {
  if (process.env.ATLANTE_PASSWORD) return process.env.ATLANTE_PASSWORD;
  if (!process.stdin.isTTY) return (await stdin()).replace(/\r?\n$/, "");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const value = await rl.question("Password (min 12 caratteri, visibile): ");
  rl.close();
  return value;
}

const config = readConfig();
const [command, arg, flag] = process.argv.slice(2);
const open = () => openDatabase(config.DATABASE_PATH);

switch (command) {
  case "migrate": {
    const db = open();
    console.log("Schema alla versione", schemaVersion(db));
    db.close();
    break;
  }
  case "user:set": {
    if (!arg) throw Error(usage);
    const db = open();
    await setUser(db, arg, await password());
    console.log("Utente aggiornato:", arg);
    db.close();
    break;
  }
  case "user:remove": {
    if (!arg) throw Error(usage);
    const db = open();
    console.log(removeUser(db, arg) ? "Rimosso" : "Utente inesistente");
    db.close();
    break;
  }
  case "user:list": {
    const db = open();
    console.table(listUsers(db));
    db.close();
    break;
  }
  case "import": {
    if (!arg) throw Error(usage);
    const db = open();
    // "-" legge da stdin: utile con il container in sola lettura.
    const text = arg === "-" ? await stdin() : readFileSync(arg, "utf8");
    const report = importDataset(db, JSON.parse(text), {
      dryRun: flag === "--dry-run",
      expectedKind: config.DATASET_KIND,
    });
    console.log(JSON.stringify(report, null, 2));
    db.close();
    break;
  }
  case "changes": {
    if (!arg) throw Error(usage);
    const rest = process.argv.slice(4);
    const apply = rest.includes("--apply");
    const i = rest.indexOf("--approve");
    const approve =
      i >= 0 ? (rest[i + 1] ?? "").split(",").filter(Boolean) : [];
    const text = arg === "-" ? await stdin() : readFileSync(arg, "utf8");
    const db = open();
    // Backup coerente prima di ogni scrittura: il ripristino usa il comando restore.
    if (apply)
      console.error(
        "Backup:",
        await backupDatabase(db, config.BACKUP_DIR, "pre-changes"),
      );
    const report = applyChangePlan(db, JSON.parse(text), {
      dryRun: !apply,
      approve,
    });
    console.log(JSON.stringify(report, null, 2));
    db.close();
    break;
  }
  case "backup": {
    const db = open();
    console.log(await backupDatabase(db, config.BACKUP_DIR));
    db.close();
    break;
  }
  case "verify":
    if (!arg) throw Error(usage);
    console.log(verifyBackup(arg));
    break;
  case "restore":
    if (!arg) throw Error(usage);
    console.log(
      await restoreDatabase(arg, config.DATABASE_PATH, config.BACKUP_DIR),
    );
    break;
  default:
    console.log(usage);
    process.exitCode = command ? 1 : 0;
}
