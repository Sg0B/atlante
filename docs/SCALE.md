# Prove di scala · Sprint 05

Eseguire `npm run test:scale` con Chromium Playwright installato oppure impostare CHROMIUM_PATH sul binario di sistema. Serve la porta locale 5193 libera. Lo script crea una build temporanea e intercetta la richiesta JSON nel browser. Genera solo in memoria file di tipo demo con cinque famiglie, 25 stili, fino a 100 sottostili, 20 birrifici, collaborazioni, tag, un alias, classificazioni incomplete e birrifici ignoti. Non serve un catalogo esterno.

## Risultati

Superate 40 combinazioni su Chromium headless Linux con movimento ridotto. Tempi in millisecondi, una singola osservazione per cella, dalla navigazione alla presenza degli elementi del grafico più due frame del browser. La suite end-to-end condivideva la macchina durante la misura. Carico, cache e avvio del browser incidono sui valori. Usare i tempi come indicazioni diagnostiche, senza dedurne prestazioni garantite sul chiosco.

| Viewport | Birre | Treemap | Circle Packing | Sunburst | Dendrogramma | Bolle |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 390×844 | 100 | 402 | 162 | 139 | 158 | 259 |
| 390×844 | 500 | 252 | 275 | 330 | 233 | 422 |
| 390×844 | 1.000 | 324 | 489 | 330 | 273 | 241 |
| 390×844 | 5.000 | 414 | 644 | 681 | 840 | 503 |
| 1440×900 | 100 | 464 | 298 | 186 | 281 | 390 |
| 1440×900 | 500 | 1040 | 528 | 246 | 1671 | 546 |
| 1440×900 | 1.000 | 716 | 431 | 654 | 660 | 501 |
| 1440×900 | 5.000 | 366 | 1655 | 797 | 2165 | 1054 |

Per ogni cella lo script controlla totale, vista, numero atteso di elementi, ingombro della pagina, assenza di NaN nei tracciati SVG e di eccezioni JS. Entra in una famiglia, cerca l'ultima birra del file e apre la scheda. Questi passaggi successivi non sono inclusi nei tempi. Per limitare il DOM la ricerca prepara i risultati all'apertura e mostra gruppi successivi di birre e categorie. Le celle Treemap sotto la soglia touch omettono il pattern.

Il test non valuta la leggibilità di ogni singola foglia, la distribuzione estrema di 5.000 birre in un unico stile o un telefono fisico. Sui grafici densi usare ricerca, legenda, elenco e approfondimento. Ripetere le prove con la distribuzione reale prima della pubblicazione.
