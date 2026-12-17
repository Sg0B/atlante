/**
 * Migrazioni versionate. Non modificare una migrazione già rilasciata:
 * aggiungerne una nuova con versione successiva.
 */
export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: "catalogo birre e sidri, utenti e sessioni",
    sql: `
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

-- Produttori generici: birrifici e produttori di sidro.
CREATE TABLE producers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  producer_type TEXT NOT NULL CHECK (producer_type IN ('brewery', 'cidery')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))
) STRICT;

CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))
) STRICT;

CREATE TABLE taxonomy_nodes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES taxonomy_nodes(id) DEFERRABLE INITIALLY DEFERRED,
  -- Obbligatorio sulle radici, NULL sui discendenti: tassonomie autonome per birre e sidri.
  beverage_type TEXT CHECK (beverage_type IN ('beer', 'cider')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  CHECK ((parent_id IS NULL) = (beverage_type IS NOT NULL))
) STRICT;

CREATE TABLE synonyms (
  alias TEXT NOT NULL,
  taxonomy_id TEXT NOT NULL REFERENCES taxonomy_nodes(id) DEFERRABLE INITIALLY DEFERRED,
  PRIMARY KEY (alias, taxonomy_id)
) STRICT;

-- Voci dell'archivio. Solo birre e sidri: nessun'altra bevanda.
CREATE TABLE drinks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  beverage_type TEXT NOT NULL CHECK (beverage_type IN ('beer', 'cider')),
  taxonomy_id TEXT REFERENCES taxonomy_nodes(id) DEFERRABLE INITIALLY DEFERRED,
  declared_style TEXT,
  source TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('identificata', 'parziale', 'da identificare')),
  availability INTEGER CHECK (availability IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))
) STRICT;

CREATE INDEX drinks_type ON drinks(beverage_type);

CREATE TABLE drink_producers (
  drink_id TEXT NOT NULL REFERENCES drinks(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  producer_id TEXT NOT NULL REFERENCES producers(id) DEFERRABLE INITIALLY DEFERRED,
  position INTEGER NOT NULL,
  PRIMARY KEY (drink_id, producer_id)
) STRICT;

CREATE TABLE drink_tags (
  drink_id TEXT NOT NULL REFERENCES drinks(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  tag_id TEXT NOT NULL REFERENCES tags(id) DEFERRABLE INITIALLY DEFERRED,
  position INTEGER NOT NULL,
  PRIMARY KEY (drink_id, tag_id)
) STRICT;

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))
) STRICT;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE import_runs (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ')),
  summary TEXT NOT NULL
) STRICT;
`,
  },
  {
    version: 2,
    name: "laboratorio: stato della classificazione",
    sql: `
-- automatica: dizionario con corrispondenza certa. confermata: scelta umana o import.
-- da_rivedere: classificazione incerta o assente, in coda di revisione manuale.
ALTER TABLE drinks ADD COLUMN classification TEXT NOT NULL DEFAULT 'confermata'
  CHECK (classification IN ('automatica', 'confermata', 'da_rivedere'));
CREATE INDEX drinks_review ON drinks(classification) WHERE classification = 'da_rivedere';
`,
  },
];
