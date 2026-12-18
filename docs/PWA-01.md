# PWA-01 · Identità dell'app

L'Atlante si installa come app (browser Chromium come Chrome ed Edge su Android e desktop, "Aggiungi a Home" su iPhone) con manifest e icone in `public/`.

## Icona

Sorgente unica: `tools/icons/icons.ts`, che compone l'SVG solo da elementi esistenti:

- carta `globals.canvas` (#F5F0E7);
- motivo originale Ale (`ale-1`, da `pattern ALE.svg`) con tileSize e rotazione del token `ale`, opacità `globals.maxPatternOpacity`, in verde salvia (ink del token `farmhouse-ale`, #697B63);
- l'asterisco della testata: lo stesso componente `lucide-react` `Asterisk`, `strokeWidth` 4, in #38574C (ink originale del motivo Ale).

Nessun testo, bordo, ombra o gradiente; quadrato a spigolo vivo (le maschere arrotondate le applica il sistema). Nella variante maskable l'asterisco è più piccolo e resta nel cerchio di sicurezza (80% del lato); anche la variante piena vi rientra.

Rigenerare dopo ogni modifica: `CHROMIUM_PATH=/usr/bin/google-chrome npm run icons` (scrive `icon.svg`, `favicon.svg`, `favicon.ico` 16/32/48, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` 180, `manifest.webmanifest`). Il test unitario fallisce se gli asset non coincidono con il generatore.

## Installabilità e aggiornamenti

Nessun service worker: Chromium non lo richiede più per l'installazione (verificato in E2E con `Page.getInstallabilityErrors`) e iOS non lo usa per "Aggiungi a Home". Senza service worker non c'è cache dell'app, quindi gli aggiornamenti arrivano come per il sito: `index.html` è servito `no-cache`, i bundle hanno nomi con hash. Nessuna risposta API o dato amministrativo viene memorizzato.
