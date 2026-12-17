# AGENTS.md
Leggi docs/PRD.md, DESIGN_SYSTEM.md, VISUALIZATIONS.md e ROADMAP.md prima di implementare. Limita il lavoro allo sprint richiesto. Non modificare infrastruttura o pubblicare senza autorizzazione. Mantieni TypeScript tipizzato, moduli grafici indipendenti e un unico motore dati; D3 calcola geometrie, React gestisce UI e stato. Non duplicare filtri o palette. Non inventare dati reali: fixture separate, esplicitamente demo. Conserva provenienza, stile originale e incertezze. Non eliminare automaticamente birre storiche. Proteggi tutte le scritture lato server; non committare segreti, CSV di cassa, dati privati o materiale di terzi non autorizzato. Testa aggregazioni, deduplicazione, navigazione e autorizzazioni pertinenti. Esegui lint, typecheck, test e build; comunica esiti effettivi, file modificati, limiti e prossimi passi. Non dichiarare deploy o test riusciti se non eseguiti. Aggiorna documentazione se necessario.

## Mobile-first
Mobile-first vincolante: implementare e verificare la Treemap portrait a pieno viewport utile prima del desktop. Non usare aspect ratio fisso orizzontale.

## Generative Museum · 01.1
Seguire docs/DESIGN_SYSTEM.md anche per Live. Riutilizzare src/design/theme.ts e GenerativePattern con seed stabile. Mantenere separati temi e tassonomia. Usare Archivo Black e Space Grotesk locali, superfici piatte e SVG procedurali. Verificare su mobile e desktop gli ingombri di nomi e conteggi, il movimento ridotto e la stabilità del disegno. Conservare le licenze dei font.
