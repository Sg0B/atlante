# Atlante Live · Sprint 04

Aprire `/live` sul monitor. La pagina riempie il viewport e parte in autonomia. Per eliminare la cornice del browser usare Schermo intero oppure avviare il browser in modalità chiosco. La Fullscreen API richiede un gesto dell'utente. Se il browser la blocca resta disponibile il layout esteso. Il sistema operativo deve mantenere acceso lo schermo.

## Sequenza

La playlist segue i moduli con live abilitato nel registry. Parte dalla Treemap o dal parametro view. Ogni intervallo è diviso in 80% grafico e 20% primo piano. Con la durata standard un nuovo grafico inizia ogni 60 secondi. Dopo 48 secondi appare una birra per 12 secondi. Nel ciclo successivo appare un birrificio. Le schede avanzano nell'ordine della selezione, includono le collaborazioni e ripartono dopo l'ultima voce. Se manca il birrificio si mostra una birra. Nessun primo piano con selezione vuota.

Il percorso gerarchico e i filtri restringono l'esposizione. Il numero di birre e di sidri di un produttore è relativo alla selezione ed è mostrato separatamente. Se il link iniziale punta a una singola scheda, la rotazione riparte dall'insieme filtrato. Il passaggio automatico non aggiunge voci alla cronologia. La scelta manuale riavvia la playlist dalla vista scelta.

## Configurazione

| Impostazione | Valore iniziale | Uso |
| --- | --- | --- |
| interval nella query | 60 | Secondi interi da 10 a 3600. Prevale sulla configurazione Vite |
| VITE_LIVE_INTERVAL | 60 | Durata di base in secondi, da 10 a 3600 |
| VITE_DATASET_KIND | demo | Usare catalog solo con archivio reale verificato e URL configurato |
| VITE_DATASET_URL | assente | URL pubblico di un [dataset conforme](DATASETS.md) |
| VITE_LIVE_REFRESH | 300 | Secondi tra fine richiesta e controllo successivo, da 30 a 3600 |

Le variabili Vite si impostano prima dell'avvio o della build. Non contengono segreti. Esempio per iniziare con Sunburst e cambiare grafico ogni 90 secondi sulla demo

```text
/live?view=sunburst&interval=90
```

Dopo cinque secondi di inattività restano il manifesto e la fascia identificativa, compresa l'etichetta demo. Muovere il puntatore, toccare o premere un tasto per rivedere i controlli. Pausa sospende la sequenza e il movimento dei pattern. Riprendi conserva il tempo residuo. Prossima vista salta al grafico successivo. Una finestra di dialogo aperta o la pagina in background sospendono il timer. Con prefers-reduced-motion le scene si alternano senza zoom e senza movimento dei pattern.

## Dati e continuità

Con la demo locale non si eseguono richieste periodiche. Con un URL esterno, Live usa richieste seriali senza cache e senza credenziali, con timeout di 15 secondi e validazione prima della sostituzione. All'errore iniziale riprova automaticamente o tramite Riprova. Dopo il primo successo un guasto lascia in uso l'ultimo archivio valido in memoria. Un file valido senza voci mostra lo stato vuoto. Dallo Sprint 06 il backend espone lo stesso JSON su /api/dataset: l'immagine Docker usa VITE_DATASET_URL=/api/dataset, quindi Live rilegge il database ogni VITE_LIVE_REFRESH secondi e mostra subito import e disponibilità aggiornate.

Un solo modulo alla volta occupa la scena. I timer e gli osservatori vengono rimossi allo smontaggio e la richiesta pendente viene annullata. I pattern usano trasformazioni CSS. Le simulazioni D3 hanno un numero finito di iterazioni.

## Verifica riproducibile

Dopo npm run build, avviare npm run preview sulla porta 4173. In un secondo terminale eseguire `node scripts/live-check.mjs` con Chromium Playwright installato. In alternativa impostare CHROMIUM_PATH sul binario di sistema. LIVE_URL permette di selezionare un'altra anteprima con demo, Treemap e intervallo standard.

Prova Chromium a 1600×900 con tempo accelerato, 120 cicli, un campione ogni 20 dopo raccolta esplicita della memoria. I sei campioni hanno registrato un documento, 866 nodi DOM e 280 listener. Una sola scena e cronologia invariata. Heap JS in MiB pari a 4,59, 4,68, 4,77, 4,81, 4,84 e 4,86. Queste misure non garantiscono stabilità indefinita. Prima dell'installazione verificare memoria, leggibilità, sospensione del monitor e ripristino della rete per più giorni sull'hardware finale.
