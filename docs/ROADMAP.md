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

## Backend — pianificazione da confermare
API Node/TS, PostgreSQL, migrazioni, import validato, tassonomia e dataset reale verificati, autenticazione admin e CRUD. Test accessi anonimi negati alle scritture.

## Sprint 04 — Atlante Live
Playlist dal registry, primi piani di birre e birrifici, pausa, comandi a scomparsa, pattern animati, aggiornamento dati e prova accelerata. Vedere [guida Live](LIVE.md).

## Infrastruttura — pianificazione da confermare
Docker Compose produzione, Caddy, DNS verificato, backup DB, deploy GitHub Actions con utente dedicato. Possibile anticipare pubblicazione di un prototipo statico esplicitamente demo dopo approvazione. Nessuna credenziale nel repo.
## Futuro
Import cassa, sincronizzazione menu autorizzata, nuove visualizzazioni. Cronologia solo se supportata da dati reali.

## Mobile-first
Criteri Sprint 01 aggiuntivi: verificare viewport 320x568, 390x844, 430x932 e desktop 1440x900; nessuno overflow orizzontale, zoom gerarchico a piena area utile, rotazione senza perdita del nodo selezionato. Documentare verifiche realmente eseguite.

## Sprint 05 — Real Data Integration

Contratto v1 stabilizzato, validazione strutturale e relazionale, revisione duplicati e anteprima locale JSON e CSV. Separazione dei bundle per il catalogo e la demo. Prove sulle cinque viste fino a 5.000 birre sintetiche. Restano da ricevere e verificare i dati autentici. Nessuna pubblicazione automatica.
