# DATA-01 · Estrazione archivio Leggimenu

Estrazione una tantum delle birre e dei sidri dal menu pubblico di Da Giacomo su Leggimenu (https://www.leggimenu.it/menu/dagiacomocraftbeer). Lo script produce file da revisionare: **non importa nulla nel database** e non assegna la disponibilità.

## Cosa si estrae

Solo i campi richiesti: nome originale della voce, nome della bevanda, produttore o produttori indicati, stile dichiarato, categoria originale, URL della fonte. Birre e sidri, contati sempre separatamente.

Non si raccolgono prezzi, immagini, dati personali né descrizioni commerciali integrali. Sotto il nome si conservano solo frammenti brevi (al massimo 90 caratteri e 14 parole) o i segmenti etichettati di una descrizione lunga (Stile:, Birrificio:, Prod. …). Le righe scartate sono solo contate.

Categorie: le regole sui nomi (tools/leggimenu/normalize.ts, `categoryScope`) includono le categorie di birre, Sidro e la categoria mista Birre e Sidri Analcolici. Escludono vini e bollicine, gastronomia, snack e bevande analcoliche. Ogni categoria esclusa compare nel report con il motivo. Una categoria nuova del menu viene valutata con le stesse regole e riportata.

## Accesso al sito

- robots.txt (verificato il 17/12/2026) vieta solo /wp-admin/; lo script lo rilegge a ogni esecuzione e salta i percorsi vietati.
- Richieste una alla volta, almeno 1 secondo di pausa (predefinito 3), User-Agent dichiarato, nessun cookie o sessione.
- Al primo 401, 403, 429, 503 o pagina di verifica anti-bot lo script si ferma con codice 3. Nessun nuovo tentativo, nessun browser automatico, nessun cambio di identità: le restrizioni non si aggirano.
- Da server cloud Cloudflare risponde 403. È probabile che blocchi anche il VPS Aruba, che usa IP di datacenter. Per questo esiste la modalità offline.

## Uso

Prerequisiti: Node.js 24 e `npm ci`, poi `npm run build`. Lo script compilato è build/server/leggimenu.js (incluso anche nell'immagine Docker).

### A. Pagine salvate dal browser (consigliato)

1. Aprire nel browser ciascuna categoria di birre e sidri, cioè `https://www.leggimenu.it/menu/dagiacomocraftbeer/<numero>`. Si possono salvare anche le categorie escluse: lo script le ignora.
2. Salvare con Ctrl+S (formato "Pagina web completa" o "solo HTML") nella cartella data/leggimenu-pages. Se possibile, rinominare il file con il numero della categoria (es. 163787.html). Altrimenti lo script ricava il numero dall'URL canonico o dal commento "saved from url" della pagina.
3. Eseguire:

```
npm run leggimenu -- extract --pages data/leggimenu-pages --out data
```

### B. Scaricamento automatico, dove consentito

```
npm run leggimenu -- run --pages data/leggimenu-pages --out data --delay 3000
```

Se il sito blocca, lo script termina con codice 3 senza scrivere i file di output. Si passa allora alla modalità A.

Dietro un proxy aziendale servono `NODE_USE_ENV_PROXY=1` (Node 24) e, se il proxy ispeziona TLS, `NODE_EXTRA_CA_CERTS`.

Opzione `--taxonomy FILE`: usa un'altra tassonomia (JSON con `taxonomy` e `synonyms` del contratto v2) al posto della proposta.

## File prodotti

Tutti sotto data/, cartella esclusa da git. Contengono materiale di terzi: non vanno committati nel repository pubblico senza autorizzazione. Anche data/leggimenu-pages contiene i prezzi del menu e resta locale.

| File | Contenuto |
| --- | --- |
| menu_raw.json | Categorie lette ed escluse, e le voci originali con categoria, URL e frammenti utili. |
| beers_candidates.json | Birre e sidri normalizzati, con `beverageType`, produttori, stile, classificazione, provenienza, prove e motivi di revisione. I conteggi sono separati in `counts.beer` e `counts.cider`. |
| breweries_candidates.json | Produttori individuati, `type` brewery o cidery, varianti di scrittura e modo in cui sono stati riconosciuti. |
| review_required.json | Voci ambigue o incomplete, con i motivi. `kind: "scartata"` indica righe escluse dai candidati, per esempio lotti, scadenze o bevande non determinabili. |
| classifications_uncertain.json | Voci con classificazione probabile, incerta o assente, con i nodi candidati. |
| import_report.json | Statistiche, categorie, duplicati uniti, possibili duplicati, motivi di revisione ed esito della validazione v2. |
| leggimenu-archive.proposal.json | Proposta di archivio v2 (`kind: catalog`), validata con lo stesso validatore del frontend. Da importare solo dopo la revisione e l'approvazione. |

## Normalizzazione

- **Nome**: testo della voce fino al primo confine, cioè un'etichetta, un formato (33 cl, lattina), la gradazione, un separatore o il primo termine di stile. Se non si separa, vale null e la voce va in revisione.
- **Produttore**:
  - Ha priorità quello etichettato (Birrificio:, Birr:, Prod., Sidreria:), ripulito da paese e colore.
  - In mancanza si usa il secondo segmento di "Nome | Produttore | 6%", la forma "Birrificio X" o un produttore già incontrato con etichetta in altre voci.
  - Ogni deduzione è marcata e mandata in revisione.
  - Le collaborazioni (coll., collab.) sono segnalate.
  - Se il produttore non è indicato, vale null e non viene inventato.
- **Stile**: quello etichettato (Stile:) o, in mancanza, la sequenza di termini di stile nel nome o nei dettagli, marcata come dedotta.
- **Bevanda**: la categoria Sidro dà cider; le categorie di birre danno beer. La categoria mista decide per parole chiave. Una voce non decidibile è scartata con motivo. Un sidro in una categoria di birre, o viceversa, è segnalato.
- **Classificazione**:
  - Usa src/data/classify.ts con la tassonomia proposta in tools/leggimenu/taxonomy.json.
  - Solo le corrispondenze certe assegnano `taxonomyId`. Probabile, incerta e assente restano null e finiscono nell'elenco delle classificazioni incerte.
  - Senza stile si prova la categoria, ma mai oltre il livello probabile.
- **Duplicati**:
  - La stessa bevanda (tipo, nome, produttori) in più categorie è unita, conservando tutte le categorie e le fonti.
  - Le voci con lo stesso nome e produttore diverso non si uniscono: sono segnalate.
  - Le varianti di scrittura dei produttori (Birrificio War, Birr. War) si confrontano senza le forme generiche.
- **Stato**: identificata con produttore e stile, parziale con uno dei due, da identificare senza nessuno. `availability` è sempre null.

## Tassonomia proposta

tools/leggimenu/taxonomy.json propone le famiglie Ale, Lager, Acide e selvagge, Speciali e, separata, Sidri. Sono indicati anche i sinonimi (NEIPA, DIPA, Imperial IPA, Weiss, Geuze, Cidre …). È una proposta da approvare: il catalogo reale non ha ancora una tassonomia definitiva. Sinonimi come Double e Triple sono stati esclusi di proposito, perché confonderebbero Dubbel e Tripel con Double IPA e Triple IPA.

## Revisione e importazione

1. Rivedere review_required.json e classifications_uncertain.json; correggere la proposta di archivio.
2. Verificare l'archivio con /admin/import, che non invia nulla, poi importarlo dal Laboratorio o con `node build/server/cli.js import <file> --dry-run`.
3. Solo dopo l'approvazione, importare senza --dry-run. Le voci con classificazione non certa restano senza nodo e si sistemano dalla coda Da rivedere.

## Limiti

- Il markup di Leggimenu non è documentato. Le voci si riconoscono dal pulsante "Aggiungi all'Ordine", risalendo al contenitore che ne ha uno solo, e in mancanza da classi come item o product. I test usano pagine sintetiche. Il controllo sulle pagine reali va fatto alla prima esecuzione: il report indica, per ogni categoria, le voci lette e la strategia usata.
- Il nome commerciale dei menu è irregolare. La separazione automatica di nome, produttore e stile è euristica, e una parte consistente delle voci andrà in revisione.
