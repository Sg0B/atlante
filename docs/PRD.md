# L’Atlante Birraio di Giacomo — PRD v1.2

## Visione
Archivio culturale delle birre e dei sidri passati dal chiosco, esplorabile come atlante naturalistico e data art. Non è un gestionale di magazzino, un menu commerciale o un sistema di recensioni.

## Esperienze
- `/`: atlante pubblico, senza login, treemap gerarchica, ricerca, filtri, schede birra e birrificio, link condivisibili e visualizzazione del giorno.
- `/admin`: Laboratorio Birraio, accesso autenticato per Giacomo e Marco; inserimento, correzione, import CSV/JSON, disponibilità manuale. Nessuna registrazione pubblica.
- `/live`: installazione fullscreen pubblica, rotazione configurabile delle visualizzazioni (default 60 secondi), senza comandi amministrativi; adattamento a monitor 16:9.

## Dati
Bevande ammesse: birre e sidri. Esclusi vini, distillati, cocktail e altre bevande; nessuna ulteriore categoria in questa fase. SQLite su volume Docker persistente: drinks (id, name, beverage_type beer|cider, declared_style, taxonomy_id nullable, source, status, availability nullable boolean, created_at, updated_at), producers (id, name, producer_type brewery|cidery), drink_producers (molti-a-molti ordinata), taxonomy_nodes (id, parent_id, name, beverage_type sulle radici), synonyms, tags, drink_tags, import_runs, users, sessions. Il sidro ha una tassonomia autonoma e non è mai una famiglia birraria; nell’interfaccia è un territorio distinto, navigabile come gli altri. Conteggi di birre e sidri sempre separati: il totale non si presenta come numero di birre. Da pianificare: source_records (fonte, identificativo, testo originale, data acquisizione, stato verifica); oggi la fonte è un testo per voce. Identificativi stabili; data acquisizione non equivale a prima vendita. Conservare provenienza e diciture originali. Stati: identificata, parziale, da identificare. Le birre non classificate rimangono nei Territori inesplorati. Deduplicazione per tipo di bevanda, nome normalizzato e insieme dei produttori, con revisione delle ambiguità; non fondere automaticamente ricette/versioni diverse. Una voce vale una unità nelle aggregazioni anche se ha più produttori o tag. Tassonomia provvisoria da validare con BJCP e Brewers Association; DDH, gluten free, natalizia ecc. sono tag trasversali quando appropriato. Nessuna invenzione di dati mancanti.

## Flussi
Inserimento con quattro campi: bevanda (birra o sidro), nome, produttore, stile dichiarato. Classificazione mediante dizionario e sinonimi; se ambigua, revisione manuale. AI esterna non necessaria per MVP. Scheda birra o sidro: dati disponibili e ricerca Google con query nome + produttore. Scheda produttore (birrificio o produttore di sidro): elenco delle voci con conteggi separati e ricerca Google. Import CSV/JSON con anteprima, errori per riga, duplicati e conferma; import ripetibile senza duplicazioni. Prima fonte: https://www.leggimenu.it/menu/dagiacomocraftbeer ; estrazione completa ancora da svolgere. Futuro: CSV cassa e sincronizzazione menu autorizzata. Mai cancellare automaticamente una birra scomparsa dal menu. Disponibilità sconosciuta distinta da non disponibile; nessuna inferenza automatica dal menu.

## Architettura proposta
React + Vite + TypeScript, D3.js, API Node.js/TypeScript con Fastify, SQLite (better-sqlite3) su volume Docker, Docker Compose, reverse proxy Caddy esistente su VPS Aruba. Nessun Supabase né altri servizi esterni; PostgreSQL abbandonato. Repository pubblico Sg0B/atlante; dominio atlante.sourlemon.cloud. API pubbliche GET limitate ai dati pubblicabili; scritture protette lato server, sessioni sicure, rate limiting, validazione input. Segreti solo sul server, .env.example senza valori reali. DB non esposto a Internet. Nessun CSV di cassa o descrizione di terzi pubblicata senza verifica dei diritti. Licenza MIT proposta per il codice, da confermare; non estesa automaticamente ai dati. Deploy su VPS Aruba con Docker e Caddy (vedere docs/DEPLOY.md); eventuale automazione GitHub Actions in sprint successivo, con utenza dedicata e privilegi minimi.

## MVP e accettazione
Treemap zoomabile, breadcrumb, ricerca, schede, filtri archivio/disponibili, layout mobile e desktop, dataset reale importabile. Demo separata e chiaramente etichettata, mai mescolata al catalogo reale. Admin protetto prima di pubblicare qualsiasi endpoint di scrittura. Live e visualizzazione del giorno possono iniziare con i moduli già disponibili. Build e test riproducibili; navigazione diretta alle route; nessun segreto nel repo. Non pubblicare un catalogo dimostrativo come archivio reale.

## Fuori ambito
Prezzi, incassi, stock, voti, foto, ABV, utenti pubblici, multi-tenant, sincronizzazione automatica, cronologia vendite e macchina del tempo (future, solo con dati verificati).

## Requisito vincolante mobile-first
La route pubblica / privilegia smartphone in verticale: la visualizzazione occupa tutta la larghezza e altezza utile del viewport, al netto di header, navigazione e safe area. Su desktop e monitor si adatta al formato orizzontale. Nessuno scroll orizzontale, nessuna dipendenza da hover. Ogni approfondimento riempie nuovamente la superficie disponibile. Le schede e le alternative testuali possono scorrere verticalmente.
