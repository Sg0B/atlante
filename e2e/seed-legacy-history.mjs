// HOTFIX-01: righe dello storico con la forma scritta in produzione prima della correzione.
// Solo per il database usa e getta della suite E2E (.e2e-data), mai per altri database.
import Database from "better-sqlite3";

const path = process.env.DATABASE_PATH;
if (!path?.startsWith(".e2e-data/")) throw Error("Solo il database E2E");
const db = new Database(path);
const insert = db.prepare(
  "INSERT INTO import_runs (user_id, summary) VALUES (NULL, ?)",
);
// Piano DATA-03 applicato con `changes --apply` prima di HOTFIX-01: nessun counts, nessun totale.
insert.run(
  JSON.stringify({
    plan: "DATA-03",
    changed: 57,
    taxonomyAdded: 13,
    tagsAdded: 1,
    conflicts: 0,
  }),
);
// Riepilogo incompleto: la riga deve restare visibile senza far cadere lo Storico.
insert.run(JSON.stringify({ counts: {} }));
db.close();
