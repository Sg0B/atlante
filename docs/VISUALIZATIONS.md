# Catalogo visualizzazioni
Riferimento: https://observablehq.com/@d3/gallery — verificare licenze degli esempi prima di riutilizzare codice.
Motore comune: dataset filtrato, gerarchia famiglia/stile/sottostile/birra, conteggi distinti, palette, selezione, breadcrumb. Registry con id, titolo, descrizione, componente, requisiti dati, compatibilità mobile/live. Ogni modulo riceve dati e callback comuni, senza fetch autonomo. Ridimensionamento responsive; cleanup di simulazioni e animazioni.

1. Treemap zoomabile — d3.treemap; area = numero birre distinte; click per approfondire, foglia apre scheda. Priorità MVP.
2. Circle Packing — d3.pack; ogni foglia una birra, contenitori gerarchici.
3. Sunburst — d3.partition; archi proporzionali ai conteggi.
4. Albero radiale — d3.cluster; genealogia tassonomica.
5. Costellazioni — d3.forceSimulation; nodi birre, birrifici, stili; collegamenti reali.
6. Effervescenza — beeswarm; una bolla per birra, raggruppamenti per stile.
7. Fiumi di birra — d3-sankey (dipendenza separata); relazioni birrifici/stili, collaborazioni conteggiate con criterio esplicito.

Atlante del giorno: selezione deterministica per data Europe/Rome fra moduli compatibili, scelta manuale sempre disponibile. Live: playlist dei moduli compatibili, default 60s, pausa e reduced motion. Nessun grafico temporale o quantitativo senza dati necessari. Le bolle sono simboli, non misure fisiche della carbonazione.

## Mobile-first
Usare ResizeObserver sul contenitore e ricalcolare d3.treemap().size([width,height]) a ogni variazione utile, mantenendo il nodo selezionato. Nessuna semplice scalatura di una treemap desktop. Testare orientamento portrait e landscape.

## Sprint 02 · motore condiviso

Le cinque viste di src/visualizations/index.tsx ricevono node e open. Le geometrie D3 operano su copie o su punti derivati dalla selezione. I nodi grafici rimandano alla gerarchia filtrata originale. Non effettuare richieste di rete nei grafici.

| Parametro view | Rappresentazione |
| --- | --- |
| treemap | Superficie proporzionale al conteggio al livello corrente |
| packing | Cerchi annidati con una foglia per birra. Gli spazi interni influenzano le superfici dei gruppi |
| sunburst | Angolo proporzionale al conteggio e anello per profondità |
| radial | Dendrogramma con foglie allineate sul bordo. Le distanze non indicano affinità gustative |
| bubbles | Una bolla per figlio diretto. Area proporzionale al conteggio. Simulazione D3 di attrazione e collisione a iterazioni finite, senza timer attivo |

Il selettore conserva la posizione. Le viste SVG hanno una legenda attiva per il livello seguente. Il focus o il tocco su un segno porta direttamente al nodo selezionato. Indice, percorso, pulsante indietro e cronologia risalgono la gerarchia. Il dettaglio birra conclude la navigazione. Live riusa le viste manuali e dal quarto sprint le alterna tramite la [playlist automatica](LIVE.md).

## Sprint 03 · selezione pubblica

Il numero di giorni civili trascorsi dal 1 gennaio 1970, calcolato con anno, mese e giorno di Europe/Rome, determina l'indice modulo il numero delle viste mobili nel registry. L'ordine del registry è parte della sequenza. Non dipende dalla durata delle giornate di cambio dell'ora. Il client ricontrolla la data ogni 30 secondi. Il parametro view prevale sulla data. Condividi lo aggiunge anche per Oggi.

Il parametro maker identifica un birrificio tramite ID, mentre brewery filtra per nome. La scheda birra usa n con il prefisso beer/ e mantiene l'ordine degli ID dei birrifici. I dati senza tassonomia restano nei Territori inesplorati. Lo stile dichiarato e lo stato di identificazione rimangono visibili indipendentemente dal percorso normalizzato. Una disponibilità nulla è sconosciuta. Link non risolvibili, archivio vuoto, ricerca senza risultati e filtri senza corrispondenze hanno messaggi distinti.

## VISUAL-01 · colori

Tutte le viste leggono il colore da `appearance(nodo).chart` (token del ramo specifico). Solo la Treemap usa i motivi SVG. Le voci assegnate direttamente a un nodo che ha anche sottostili formano un gruppo residuale virtuale con il nome esatto del nodo (IPA, Lager, Sidri…), presente in tutte le viste; non è un nodo della tassonomia e non si confonde con i Territori inesplorati (voci senza classificazione). Vedere [DATA-03](DATA-03.md). Vedere [VISUAL-01](VISUAL-01.md).
