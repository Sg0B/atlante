# Atlante Birraio di Giacomo · Sprint 01.1 · Generative Museum

Prototipo frontend in italiano. Le 46 birre, i birrifici e le collaborazioni di `src/data/demo.ts` sono fittizi. La tassonomia è provvisoria. Le aree rappresentano birre distinte, senza indicazioni di vendita o disponibilità.

## Avvio locale

Usare Node.js 24 e npm dalla cartella che contiene package.json.

```sh
npm ci
npm run dev
```

Aprire http://localhost:5173/ o l'indirizzo stampato da Vite.

- Su `/` selezionare un territorio, stile ed eventuale sottostile fino alla birra. Tornare ai livelli precedenti tramite il percorso, il pulsante in basso o la cronologia. Il parametro n conserva la selezione. Elenco offre gli stessi nodi anche con celle piccole. Tab e Invio permettono la navigazione da tastiera.
- Su `/live` usare Schermo intero. Se il browser non lo consente viene ampliata l'area interna. Esc o Riduci per uscire. Nessun comando amministrativo.
- `/admin` mostra solo il segnaposto Laboratorio Birraio.

## Verifiche

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run e2e
npm run build
npm run preview
```

In alternativa all'installazione di Chromium usare `CHROMIUM_PATH=/usr/bin/chromium npm run e2e` su Linux con Chromium già installato. Playwright avvia Vite sulla porta 5173 o riutilizza il server locale. La build statica finisce in dist. L'anteprima locale di Vite gestisce le route dirette.

Verificati con Node 24 e Chromium headless in ambiente Linux. Lint, TypeScript, 8 test Vitest, 8 test Playwright e build completati. Test su viewport simulati 320×568, 390×844, 430×932 e 1440×900, con inversione di larghezza e altezza al livello Ale, controllo degli ingombri, approfondimento fino a Bosco Alto, cronologia e ritorno all'indice. Verificati anche elenco, link diretto, movimento ridotto, admin e fullscreen Live a 1600×900. Restano da provare dispositivi fisici e altri motori browser.

## Architettura e limiti

`src/engine.ts` filtra prima di aggregare e conta una volta ciascun ID. Nomi normalizzati e insiemi di birrifici uguali con ID diversi vengono segnalati in review e restano distinti. Le voci senza famiglia confluiscono nei Territori inesplorati. La palette è in `src/design/theme.ts`. Il componente `GenerativePattern` disegna sei motivi SVG con seed stabile. I test verificano ripetibilità, ereditarietà dei temi e ingombri delle celle. Vedere docs/DESIGN_SYSTEM.md.

`src/visualizations/index.tsx` registra i moduli. Treemap usa D3 su una copia del nodo, ResizeObserver per misurare la superficie e React per pulsanti e transizioni. La shell in `src/main.tsx` gestisce selezione, elenco, percorso, dettaglio minimo e fullscreen.

Nessun backend, accesso autenticato, endpoint di scrittura, archivio reale, import o deploy. Ricerca e schede complete sono previste per lo Sprint 02. La rotazione Live attende gli altri moduli dello Sprint 03. Vedere AGENTS.md e docs/ per requisiti e roadmap.
