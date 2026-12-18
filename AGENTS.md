# AGENTS.md
Leggi docs/PRD.md, DESIGN_SYSTEM.md, VISUALIZATIONS.md e ROADMAP.md prima di implementare. Limita il lavoro allo sprint richiesto. Non modificare infrastruttura o pubblicare senza autorizzazione. Mantieni TypeScript tipizzato, moduli grafici indipendenti e un unico motore dati; D3 calcola geometrie, React gestisce UI e stato. Non duplicare filtri o palette. Non inventare dati reali: fixture separate, esplicitamente demo. Conserva provenienza, stile originale e incertezze. Non eliminare automaticamente birre storiche. Proteggi tutte le scritture lato server; non committare segreti, CSV di cassa, dati privati o materiale di terzi non autorizzato. Testa aggregazioni, deduplicazione, navigazione e autorizzazioni pertinenti. Esegui lint, typecheck, test e build; comunica esiti effettivi, file modificati, limiti e prossimi passi. Non dichiarare deploy o test riusciti se non eseguiti. Aggiorna documentazione se necessario.

## Mobile-first
Mobile-first vincolante: implementare e verificare la Treemap portrait a pieno viewport utile prima del desktop. Non usare aspect ratio fisso orizzontale.

## Generative Museum · 01.1
Seguire docs/DESIGN_SYSTEM.md, docs/VISUAL-01.md e docs/VISUAL-02.md anche per Live. Identità grafica solo da src/design/visual-registry.json tramite src/design/tokens.ts e theme.ts (taxonomy ID reale, mai il nome); motivi di Marco solo nella Treemap e nelle schede, colori soli nelle altre viste. Mantenere separati temi e tassonomia. Usare Archivo Black e Space Grotesk locali (testata e titoli in Georgia), superfici piatte. Verificare su mobile e desktop gli ingombri di nomi e conteggi, il movimento ridotto e la stabilità del disegno. Conservare le licenze dei font.

## Backend · Sprint 06
Backend in server/: Node.js 24, TypeScript, Fastify, SQLite. Nessun Supabase, PostgreSQL o altro servizio esterno. Seguire docs/BACKEND.md. Ogni modifica allo schema è una nuova migrazione in server/migrations.ts, mai la modifica di una già rilasciata. API pubbliche solo GET; ogni scrittura sotto /api/admin con sessione lato server, JSON e controllo Origin. Import sempre transazionale, unione per ID senza cancellazioni e con lo stesso validatore del frontend. Non committare database, backup, .env o credenziali. Non modificare il VPS: il deploy (Docker, Caddy, VPS Aruba, atlante.sourlemon.cloud) segue docs/DEPLOY.md solo su autorizzazione.

## Birre e sidri
Solo birre e sidri (beverageType beer, cider); nessun'altra bevanda. Il sidro ha tassonomia autonoma e territorio distinto con tema seeds. Usare il produttore generico (brewery, cidery). Contare birre e sidri separatamente con tally, countLabel o countText di src/engine.ts; non presentare un totale come numero di birre. Il tipo interno Beer del frontend rappresenta una voce dell'archivio, birra o sidro. Contratto canonico v2, v1 solo in ingresso con conversione esplicita.

## Laboratorio Birraio · Sprint 07
L'area /admin (src/admin) è un chunk separato e privilegia lo smartphone: campi a 16 px, pulsanti di almeno 48 px, navigazione in basso. Nessuna route di cancellazione: le voci storiche si modificano, non si eliminano. La classificazione automatica usa solo src/data/classify.ts; le incertezze vanno in revisione (classification da_rivedere), mai indovinate. Il verificatore locale /admin/import non invia nulla finché l'utente non sceglie di salvare. Niente servizi AI a pagamento, prezzi, quantità, recensioni o magazzino.

## DATA-01 · Leggimenu
Lo script in tools/leggimenu estrae solo i campi previsti da docs/DATA-01.md. Niente prezzi, immagini o descrizioni integrali. Non aggirare blocchi del sito: al primo rifiuto ci si ferma. L'output va in data/ (non versionato) e non si importa mai automaticamente. Le classificazioni non certe restano senza nodo.
