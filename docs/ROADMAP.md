# Roadmap
## Sprint 01 — oggi, prototipo
Scaffold React/Vite/TS, D3, route / /admin /live, registry grafici, motore gerarchico, fixture demo separata, treemap zoomabile, breadcrumb, layout responsive, test conteggi e build. Admin solo placeholder non operativo. Nessuna scrittura pubblica. Live usa treemap con modalità fullscreen. README con comandi locali e limiti. Nessun deploy automatico o modifica VPS.
## Sprint 01.1 — Generative Museum
Revisione del frontend con Archivo Black e Space Grotesk, sei temi SVG deterministici, numeri monumentali, griglia a piena superficie e Live coordinato. Conservati i dati e i cinque territori demo. Verificare pattern, rotazione, ingombri e navigazione. Animazione procedurale continua e associazioni definitive alla futura tassonomia rimangono fuori da questo sprint.

## Sprint 02 — Generative Visualization Engine
Cinque viste gerarchiche, selettore accessibile, ricerca e filtri comuni, caricamento JSON validato e documentato. Dataset reale ancora da verificare. Nessuna scrittura o API.

## Sprint 03 — Public Atlas Experience
Ricerca globale, schede di birra e birrificio, collaborazioni, collegamenti Google, percorso e link condivisibili. Selezione giornaliera deterministica e manuale. Stati vuoti, riferimenti assenti e dati parziali.

Restano da pianificare prove con grandi archivi e verifiche su dispositivi fisici.

## Backend
Realizzato nello Sprint 06 con Node/TS, Fastify e SQLite (PostgreSQL abbandonato, nessun Supabase). Restano CRUD puntuale, tassonomia e dataset reale verificati.

## Sprint 04 — Atlante Live
Playlist dal registry, primi piani di birre e birrifici, pausa, comandi a scomparsa, pattern animati, aggiornamento dati e prova accelerata. Vedere [guida Live](LIVE.md).

## Infrastruttura — pianificazione da confermare
Dockerfile, Compose e guida di installazione pronti dallo Sprint 06 per VPS Aruba con Caddy e dominio atlante.sourlemon.cloud. Restano DNS verificato, backup programmati fuori dal VPS, eventuale deploy GitHub Actions con utente dedicato. Possibile anticipare pubblicazione di un prototipo statico esplicitamente demo dopo approvazione. Nessuna credenziale nel repo.
## Futuro
Import cassa, sincronizzazione menu autorizzata, nuove visualizzazioni. Cronologia solo se supportata da dati reali.

## Mobile-first
Criteri Sprint 01 aggiuntivi: verificare viewport 320x568, 390x844, 430x932 e desktop 1440x900; nessuno overflow orizzontale, zoom gerarchico a piena area utile, rotazione senza perdita del nodo selezionato. Documentare verifiche realmente eseguite.

## Sprint 05 — Real Data Integration

Contratto v1 stabilizzato, validazione strutturale e relazionale, revisione duplicati e anteprima locale JSON e CSV. Separazione dei bundle per il catalogo e la demo. Prove sulle cinque viste fino a 5.000 birre sintetiche. Restano da ricevere e verificare i dati autentici. Nessuna pubblicazione automatica.

## Addendum sidri — requisiti trasversali

L'Atlante include birre e sidri; esclusi vini, distillati, cocktail e altre bevande. Campo beverage_type (beer, cider) sulle voci e sulle radici della tassonomia. Il sidro ha una tassonomia autonoma, mai classificata come famiglia birraria, ed è un territorio distinto navigabile come gli altri. Identità grafica: #B8CB46, #354C20, pattern dei semi della frutta. Produttore generico nel modello dati, distinto in birrificio e produttore di sidro. Conteggi di birre e sidri separati. Nessun'altra categoria di bevanda in questa fase.

- Sprint 05: contratto e CSV passano a v2; v1 accettato con conversione esplicita.
- Sprint 06: database, API, import, ricerca, filtri, statistiche, Live e Laboratorio Birraio adeguati.
- Sprint 07 e DATA-01: stessi vincoli, applicati quando sono stati definiti.

## Sprint 06 — Persistent Data Layer

Server Fastify e SQLite con migrazioni versionate, API pubbliche in sola lettura (/api/health, /api/dataset), API amministrative con sessioni lato server, import transazionale idempotente con validazione e revisione dei duplicati, backup e ripristino coerenti, Dockerfile, Compose e guida di installazione. Il frontend legge /api/dataset e Live lo aggiorna periodicamente. Il Laboratorio Birraio invia l'archivio verificato al server dopo accesso, simulazione e conferma. Vedere [backend](BACKEND.md) e [installazione](DEPLOY.md). Nessuna modifica al VPS.

## Sprint 07 — Laboratorio Birraio

Area privata /admin mobile-first con accesso, inserimento rapido (bevanda, nome, produttore, stile), autocompletamento, classificazione automatica tramite tassonomia e sinonimi, coda Da rivedere, modifica delle voci, disponibilità facoltativa, import JSON e CSV con anteprima e salvataggio, duplicati segnalati, esportazione JSON e CSV v2, storico importazioni. Nessuna cancellazione, nessun prezzo, quantità, recensione o magazzino, nessun servizio AI. Restano da fare: gestione di tag e sinonimi da interfaccia, unione assistita dei duplicati, prove su telefoni fisici.

## DATA-01 — Estrazione archivio Leggimenu

Script una tantum (tools/leggimenu) che legge le categorie di birre e sidri del menu pubblico, dal sito o da pagine salvate dal browser, e produce file grezzi, candidati normalizzati in contratto v2, produttori, revisione, classificazioni incerte, report e proposta di archivio. Nessun prezzo, immagine o descrizione integrale. Nessuna importazione automatica, nessuna disponibilità assegnata. Da server cloud il sito risponde 403 (Cloudflare) e lo script si ferma senza aggirare il blocco. I file estratti restano fuori dal repository. Vedere [DATA-01](DATA-01.md). Restano da fare: revisione manuale dei candidati, approvazione della tassonomia proposta, importazione.
