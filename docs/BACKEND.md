# Backend · Sprint 06 · Persistent Data Layer

Node.js 24, TypeScript, Fastify 5 e SQLite (better-sqlite3) in un unico processo che serve anche il frontend statico. Nessun servizio esterno, nessun Supabase, nessun PostgreSQL. Il codice è in [server/](../server).

| File | Ruolo |
| --- | --- |
| server/config.ts | Variabili d'ambiente validate con Zod |
| server/migrations.ts | Migrazioni versionate, una transazione ciascuna |
| server/db.ts | Apertura del database (WAL, foreign keys, busy timeout), migrazione, revisione |
| server/catalog.ts | Lettura nel contratto JSON v2, import transazionale, disponibilità |
| server/auth.ts | Utenti, hash scrypt, sessioni |
| server/backup.ts | Backup a caldo, verifica, ripristino |
| server/app.ts | Route Fastify, sicurezza, file statici |
| server/cli.ts | Comandi amministrativi da terminale |

## Modello dati

Schema versione 2: migrazione 1 `catalogo birre e sidri, utenti e sessioni`, migrazione 2 `laboratorio: stato della classificazione`. Tabelle `STRICT` con vincoli `CHECK`.

- `producers` con `producer_type` brewery oppure cidery. Un produttore può comparire su birre e sidri.
- `taxonomy_nodes` con `beverage_type` obbligatorio sulle radici e nullo sui discendenti. Birre e sidri hanno tassonomie autonome.
- `drinks` con `beverage_type` beer oppure cider. Nessun'altra bevanda è accettata, nemmeno con scritture SQL dirette.
- `drink_producers` e `drink_tags` conservano l'ordine (`position`). `synonyms`, `tags`.
- `drinks.classification` (migrazione 2): automatica, confermata o da_rivedere. Resta nell'area admin e non entra nel contratto pubblico.
- `users`, `sessions` (solo hash SHA-256 del token), `import_runs` (resoconto di ogni import), `meta` (tipo di archivio e revisione), `schema_migrations`.

Le migrazioni già rilasciate non si modificano: aggiungere una nuova voce con versione successiva in server/migrations.ts. Un database più recente del codice blocca l'avvio.

## API

Pubbliche, sola lettura:

| Metodo e percorso | Risposta |
| --- | --- |
| GET /api/health | 200 con versione schema e revisione, 503 se il database non risponde |
| GET /api/dataset | Archivio completo nel [contratto v2](DATASETS.md). ETag sulla revisione, 304 se invariato |

Amministrative, tutte sotto /api/admin e protette da sessione lato server:

| Metodo e percorso | Uso |
| --- | --- |
| POST /api/admin/login | username e password. Imposta il cookie di sessione. Limite tentativi per IP |
| GET /api/admin/session | Utente collegato |
| POST /api/admin/logout | Elimina la sessione |
| POST /api/admin/import?dryRun=true | Simulazione: stesso codice dell'import, poi rollback |
| POST /api/admin/import | Import transazionale di un archivio v1 o v2 |
| PATCH /api/admin/drinks/:id | Disponibilità manuale true, false o null |
| POST /api/admin/backup | Backup coerente nel volume |
| GET /api/admin/catalog | Archivio v2 più lo stato di classificazione di ogni voce (Sprint 07) |
| POST /api/admin/drinks | Inserimento rapido. 409 con l'elenco dei possibili duplicati, salvo `force: true` |
| PUT /api/admin/drinks/:id | Modifica di una voce esistente. Nessuna route DELETE |
| GET /api/admin/imports | Storico degli import confermati |
| GET /api/admin/export?format=json\|csv | Esportazione completa nel contratto v2, come allegato |

Qualunque scrittura senza sessione valida riceve 401. Le scritture accettano solo `application/json` e rifiutano un'intestazione Origin diversa da PUBLIC_ORIGIN (403). Il cookie `atlante_session` è HttpOnly, SameSite=Strict, Secure in produzione e limitato a /api/admin. Le risposte amministrative non vanno in cache. Password e cookie sono esclusi dai log.

## Utenti

Nessuna registrazione pubblica e nessuna credenziale predefinita. Gli utenti si creano da terminale con una password di almeno 12 caratteri, conservata come hash scrypt. Cambiare password invalida le sessioni aperte.

```sh
npm run admin -- user:set giacomo        # chiede la password
npm run admin -- user:list
npm run admin -- user:remove giacomo
```

## Import

Il file passa dallo stesso validatore del frontend (src/data/validate.ts). Un archivio v1 viene convertito in v2: ogni voce diventa una birra e ogni produttore un birrificio. Poi, in un'unica transazione:

1. Rifiuto se il tipo (demo o catalog) differisce da DATASET_KIND o dall'archivio già presente (409).
2. Unione per ID: voci nuove create, modificate aggiornate, identiche lasciate intatte. Le associazioni di una voce presente nel file vengono sostituite da quelle del file. Nulla di assente dal file viene eliminato.
3. L'archivio risultante viene rivalidato nel suo insieme (percorsi, cicli, riferimenti, tassonomia coerente con la bevanda). Al primo errore tutto viene annullato.
4. Il resoconto riporta conteggi per collezione, totali separati di birre e sidri e possibili duplicati (stessa bevanda, nome normalizzato e produttori, ID diversi) da revisionare. Nessuna fusione automatica.

Ripetere lo stesso import non produce modifiche e non cambia la revisione. Il Laboratorio Birraio (/admin/import) verifica il file nel browser e lo invia al server solo dopo accesso, simulazione e conferma.

## Backup e ripristino

`backup` usa la Backup API di SQLite: snapshot coerente anche con scritture in corso. Il file risultante è unico (journal DELETE) e viene verificato con `integrity_check` e versione dello schema.

```sh
npm run admin -- backup
npm run admin -- verify data/backups/atlante-AAAAMMGGThhmmssZ.sqlite
npm run admin -- restore data/backups/atlante-AAAAMMGGThhmmssZ.sqlite   # solo a server fermo
```

Il ripristino verifica il file, salva lo stato corrente come `pre-restore-…`, sostituisce il database in modo atomico e rimuove WAL e SHM residui. Per Docker vedere [installazione](DEPLOY.md).

## Configurazione

| Variabile | Predefinito | Uso |
| --- | --- | --- |
| DATASET_KIND | demo | demo o catalog. Deve coincidere con VITE_DATASET_KIND della build |
| HOST, PORT | 0.0.0.0, 3000 | Ascolto HTTP |
| DATABASE_PATH | data/atlante.sqlite | File SQLite |
| BACKUP_DIR | data/backups | Cartella dei backup |
| STATIC_DIR | assente | Cartella dist da servire, con fallback alle route del frontend |
| PUBLIC_ORIGIN | assente | Origine pubblica per il controllo CSRF |
| COOKIE_SECURE | true | false solo in sviluppo su http |
| SESSION_TTL_HOURS | 12 | Durata della sessione |
| TRUST_PROXY | false | true dietro Caddy |
| LOGIN_RATE_LIMIT | 5 | Tentativi di accesso al minuto per IP |
| LOG_LEVEL | info | Livello dei log |

Nessuna variabile contiene segreti. Il file .env resta fuori dal repository.

## Sviluppo locale

```sh
npm ci
npm run build:server
COOKIE_SECURE=false npm run dev:server     # API su http://127.0.0.1:3000, database in data/
npm run admin -- import src/data/demo.json
VITE_DATASET_URL=/api/dataset npm run dev  # Vite inoltra /api al server
```

`npm test` include i test del server: migrazioni, round trip del contratto, idempotenza, rollback, duplicati, separazione demo e catalogo, scritture anonime negate, CSRF, limite tentativi, sessioni, backup e ripristino, sidri.

## Laboratorio Birraio · Sprint 07

La classificazione automatica (src/data/classify.ts) usa solo tassonomia e sinonimi della stessa bevanda, senza servizi esterni. Normalizza accenti, maiuscole e punteggiatura. Una corrispondenza esatta e univoca è certa. Un termine contenuto come parole intere è probabile: vince il più lungo, poi il più profondo. Più nodi equivalenti sono incerti. Il server accetta `automatica` solo se il dizionario dà lo stesso esito certo, altrimenti salva `da_rivedere`. Una scelta umana o un import salvano `confermata`.

L'inserimento rapido riceve bevanda, nome, nomi dei produttori e stile dichiarato. Un produttore viene riconosciuto per nome normalizzato oppure creato come birrificio o produttore di sidro secondo la bevanda. ID generati dal nome, unici, mai con i prefissi riservati demo- e synthetic-. La fonte registrata è `Inserimento manuale · Laboratorio Birraio · data`, senza nome utente perché è pubblica. Lo stato è identificata con produttore e stile, altrimenti parziale. Ogni scrittura rivalida l'intero archivio nella stessa transazione.

I test e2e del Laboratorio (e2e/lab.spec.ts) usano un backend reale avviato da playwright.config.ts sulla porta 3100 con database usa e getta in .e2e-data e un utente di prova. In sviluppo il proxy di Vite mantiene l'Host del browser: ATLANTE_API cambia il server di destinazione.
