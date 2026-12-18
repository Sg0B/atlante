# VISUAL-01 · Identità grafica della tassonomia

Solo frontend. Nessuna modifica a database, migrazioni, API, backend, import o dati del catalogo.

## Fonti

- `src/design/visual-registry.json`: fonte di verità grafica (98 taxonomy ID RC2, 5 famiglie, 12 pattern, impostazioni globali). Non è un dataset.
- `src/design/pattern-geometry.json`: geometria dei 12 tile normalizzati, convertita in soli tracciati (`d`, riempimento o tratto `currentColor`). Forma canonica unica usata a runtime.
- `docs/visual/originals/`: SVG originali di Marco, archiviati e non alterati, non caricati dall'applicazione.

## Risoluzione dei token

`src/design/tokens.ts` è indipendente dal dominio dati: riceve un taxonomy ID e una funzione `parentOf`.

1. Token esplicito dell'ID reale (mai il nome o la posizione).
2. Altrimenti l'antenato più vicino con token, con protezione dai cicli: eredita famiglia, colori, pattern, scala e angolo.
3. Altrimenti neutro `#D8D2C7`, testo `#242C27`, nessun motivo (radici ignote, Territori inesplorati, root).

`src/design/theme.ts` collega i token alla gerarchia: `createAtlas` conserva il taxonomy ID di ogni nodo (`Entry.taxonomyId`), il caricatore il percorso di ID di ogni voce (`Beer.taxonomyPath`). Le singole schede usano il token dello stile assegnato con variazione FNV-1a 32 bit sull'ID stabile: scala 0,88–1,12, rotazione ±8°, opacità ×0,85, colori invariati.

Salvaguardia contrasto: se il composto del motivo all'opacità massima scende sotto 4,5:1 senza arrotondamenti, l'opacità del solo motivo scende a passi di 0,005. Oggi riguarda `milk-stout` (0,12 → 0,115) e `barley-wine` (0,22 → 0,215, 4,49:1 non arrotondato).

## Treemap

- Cella: fondo pieno del token, motivo `<pattern patternUnits="userSpaceOnUse">` ripetuto a piena superficie in un SVG `inset: 0`, testo opaco, focus e hover sul perimetro.
- `tileSize` è il lato maggiore del tile; tre gradini di scala stabili secondo il lato minore della cella (0,85 · 1 · 1,15).
- Celle con lato < 70 × 54 px: motivo a opacità ≤ 0,08.
- Definizioni `<pattern>` condivise per istanza (prefisso `useId`), deduplicate per stile effettivo, ricreate da React a ogni livello.
- Gutter 2 px carta `#F5F0E7` e hairline interna sottile. Nessuna ombra, nessun angolo arrotondato.
- Testo (`src/visualizations/label.ts`): nome e numero impilati, misurati con canvas sui font locali caricati; il nome va a capo su 1–3 righe e si riduce invece di essere troncato. Poi nome su una riga, poi solo numero, poi nessuna etichetta. Nome e numero restano nel nome accessibile e nell'Elenco (righe ≥ 44 px).
- Gruppo residuale virtuale (da DATA-03 porta il nome esatto del nodo, ad esempio **IPA** dentro IPA; prima era "Senza sottostile"): voci assegnate direttamente a un nodo che ha anche sottostili. Eredita il token del nodo, non esiste nel DB, ogni voce è contata una volta.
- La superficie resta il numero di schede nel filtro corrente.

## Altre visualizzazioni

Cerchi, Sunburst, Radiale, Bolle e legende usano `chartColor` del ramo specifico; nessun motivo SVG. Le schede birra e il primo piano Live riprendono il motivo del proprio stile.

## Verifica

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run e2e`.
- `e2e/visual.spec.ts` usa `e2e/fixtures/visual-rc2.json`: tassonomia RC2 (98 nodi) con 497 voci **sintetiche** (474 birre, 23 sidri, 119 produttori fittizi) distribuite come l'archivio Natale. Servita da un dev server separato sulla porta 5174, nessun backend né import.

## Deploy e rollback (solo dopo approvazione)

Il deploy ricostruisce solo l'immagine; il volume SQLite non va toccato.

1. Backup preventivo: `docker compose exec atlante node build/server/cli.js backup` e copia fuori dal VPS (`docker compose cp atlante:/data/backups ./backups-locali`).
2. `git pull` del commit approvato, poi `docker compose up -d --build`. Niente `down -v`, reset del volume, `import` o `restore`.
3. Verificare `/api/health`, la Treemap da telefono e `/admin`.
4. Rollback: `git checkout <commit precedente>` e `docker compose up -d --build`. I dati restano nel volume; il ripristino SQLite non serve perché lo sprint non tocca il database.
