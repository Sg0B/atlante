# Atlante Birraio di Giacomo · Sprint 05 · Integrazione archivio

Prototipo frontend in italiano. Le 46 birre, i birrifici e le collaborazioni di `src/data/demo.json` sono fittizi. La tassonomia è provvisoria. Le aree rappresentano birre distinte, senza indicazioni di vendita o disponibilità.

## Verificare un archivio

Usare `/admin/import` per controllare un file sul dispositivo, revisionare avvisi e scaricare il JSON v1. [Formato e procedura](docs/DATASETS.md) · [Schema JSON](docs/dataset.schema.json) · [CSV demo](docs/demo-import.csv) · [Prove di scala](docs/SCALE.md). Nessun archivio reale è incluso.

## Avvio locale

Usare Node.js 24 e npm dalla cartella che contiene package.json.

```sh
npm ci
npm run dev
```

Aprire http://localhost:5173/ o l'indirizzo stampato da Vite.

- Su `/` selezionare un territorio, stile ed eventuale sottostile fino alla birra. Tornare ai livelli precedenti tramite il percorso, il pulsante in basso o la cronologia. Il parametro n conserva la selezione. Elenco offre gli stessi nodi anche con celle piccole. Tab e Invio permettono la navigazione da tastiera.
- Su `/live` la presentazione automatica cambia grafico ogni 60 secondi. Vedere [guida Live](docs/LIVE.md) per intervalli, comandi e prove di durata. Per nascondere la cornice del browser usare Schermo intero. Se il browser non lo consente viene ampliata l'area interna. Esc o Riduci per uscire. Nessun comando amministrativo.
- `/admin` rimanda al verificatore locale del Laboratorio Birraio.

## Verifiche

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run e2e
npm run test:scale
npm run build
npm run preview
```

In alternativa all'installazione di Chromium usare `CHROMIUM_PATH=/usr/bin/chromium npm run e2e` su Linux con Chromium già installato. Playwright avvia Vite sulla porta 5173 o riutilizza il server locale. La build statica finisce in dist. L'anteprima locale di Vite gestisce le route dirette.

## Consultazione pubblica

Su `/` l’Atlante del giorno propone la stessa vista a tutti secondo la data di Roma. Il selettore permette di scegliere una delle cinque viste oppure tornare a Oggi. Su `/live` la vista iniziale rimane Treemap.

La lente cerca nell’intero archivio e raggruppa birrifici, famiglie e stili, birre. Aprendo una voce esclusa dai filtri, la ricerca li azzera. Nella scheda birra si può aprire ciascun birrificio coinvolto. Le schede birrificio elencano sempre tutte le birre associate, incluse le collaborazioni. Il collegamento Google apre una nuova scheda e invia i nomi solo al clic.

Condividi prepara un URL con la vista corrente fissata anche per i giorni successivi. Se la copia automatica è bloccata dal browser, selezionare e copiare il testo. Esempi per il dataset demo

- `/?n=beer%2Fdemo-bosco-alto&view=sunburst` apre la scheda Bosco Alto.
- `/?maker=d1` apre il birrificio Orto di Carta tramite ID.
- `/?view=packing&tag=DDH` mostra i cerchi con il filtro DDH.

## Esplorazione

In basso, Visualizzazione cambia grafico senza perdere il nodo corrente. Filtri combina una ricerca per testo o sinonimo con birrificio, tag e disponibilità. I filtri agiscono sull’intero archivio. Se escludono il nodo selezionato si torna alla radice. Azzera ripristina tutti i record. Il link conserva view, n, q, brewery, tag e stock. Le query sono visibili nella cronologia del browser.

Le cinque viste sono disponibili anche su /live. Vedere [visualizzazioni](docs/VISUALIZATIONS.md), [design](docs/DESIGN_SYSTEM.md) e [contratto JSON](docs/DATASETS.md). Il catalogo esterno richiede VITE_DATASET_KIND=catalog e VITE_DATASET_URL in fase di avvio o build. Senza configurazione si carica la demo. Nessun backend, autenticazione, scrittura o modifica infrastrutturale.

## Verifiche e limiti

Node 24 e Chromium headless su Linux. Treemap a 320×568, 390×844, 430×932 e 1440×900, rotazione e fullscreen. Per i quattro nuovi grafici test a 320×568, 844×390 e 1440×900 con tocco simulato, tastiera, selezione fino a Bosco Alto e cronologia. Filtri e stato vuoto verificati anche in Live. Servono ancora prove su dispositivi fisici e con cataloghi reali di grandi dimensioni.
