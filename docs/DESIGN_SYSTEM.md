# Generative Museum · Sprint 01.1

> **VISUAL-01** (dicembre 2026): carta `#F5F0E7`, inchiostro `#242C27`, titoli editoriali in serif, motivi SVG di Marco e token per taxonomy ID da `src/design/visual-registry.json`. Prevale su tabella identità, GenerativePattern e assegnazioni per nome descritti sotto. Vedere [VISUAL-01](VISUAL-01.md).

Il manifesto cambia composizione a ogni livello. Il nome identifica il territorio, il numero indica le voci distinte (birre o sidri, conteggiati separatamente nelle didascalie), il disegno rende riconoscibile la famiglia anche senza leggere il colore. La superficie è l'unico segnale quantitativo oltre al conteggio.

## Tipografia e impaginazione

Archivo Black maiuscolo per testata, titoli, nomi e numeri. Space Grotesk per navigazione, didascalie e dettagli. Font locali via Fontsource, licenze in public/licenses. Carta #EEEDE5, inchiostro #202020. Rettangoli a spigolo vivo, campiture piatte, intervalli di 2 px sotto i 500 px e 3 px oltre. Niente gradienti, ombre o immagini raster.

La shell usa 100dvh con fallback 100vh e safe area. ResizeObserver misura lo spazio residuo. D3 ricompone le aree su entrambe le dimensioni. Il testo si adatta a larghezza, altezza e lunghezza delle righe. Nelle celle verticali il disegno occupa la fascia fra nome e conteggio. In quelle orizzontali si allinea al bordo inferiore destro.

## Identità visive

La fonte per i temi è src/design/theme.ts. La terza tinta di ogni tema è riservata al testo. I colori della coppia servono per fondo e segno.

| Tema | Fondo | Segno | Motivo | Applicazione demo |
| --- | --- | --- | --- | --- |
| Pale Ale & IPA | #D9F46C | #284C39 | Dischi e bolle | Ale, Pale Ale, IPA |
| Lager | #E9A43A | #FFF0B7 | Sinusoidi | Lager |
| Ale belghe | #CE503C | #FFC6B1 | Reticolo diagonale | Speciali |
| Stout & Porter | #332A2C | #F1DBCA | Cerchi concentrici | Stout e Territori inesplorati |
| Frumento | #D5C9A2 | #73633B | Ellissi radiali | Riservato |
| Acide | #435AC2 | #B6CBFF | Celle di Voronoi | Acide e miste |
| Sidri | #B8CB46 | #354C20 | Semi della frutta | Ogni radice cider e i suoi discendenti |

Gli abbinamenti provvisori sono esclusivamente grafici. Il tema segue l'antenato riconosciuto più vicino, escludendo il nome della birra. Nessuna riclassificazione. Il tema Sidri non dipende dal nome: si applica a tutto ciò che discende da una radice con beverageType cider, e a ogni sidro nei Territori inesplorati.

## Riutilizzo e movimento

Usare appearance(nodo) e GenerativePattern con motif e seed derivato dall'ID stabile. La composizione SVG resta ripetibile e viene ritagliata al ridimensionamento. phase e density consentono sviluppi futuri pilotati dai dati. Nessun ciclo di animazione permanente. Zoom di 380 ms, 700 ms in Live. Con prefers-reduced-motion le transizioni vengono disattivate.

Conservare etichette, focus visibile, cronologia e pulsanti di almeno 44 px. La vista Elenco permette di raggiungere anche le celle troppo piccole senza alterare la proporzionalità delle superfici.

## Sprint 02
Nelle viste SVG mantenere la geometria dei cerchi durante la rotazione. La legenda interattiva passa sotto la figura in verticale e al suo fianco in orizzontale. Nomi e pesi rimangono disponibili nella legenda e in Elenco. Il selettore nativo e Filtri condividono la fascia inferiore. Le bolle riprendono i pattern del territorio. Negli anelli e nei rami più densi si privilegiano colori, spessori ed etichette.

## Sprint 04 · esposizione

In Live la fascia identificativa sostituisce i controlli dopo cinque secondi. Il primo piano combina nome monumentale, informazioni essenziali e pattern del territorio. Per il birrificio il motivo riprende la prima birra associata nella selezione. I pannelli affiancati diventano sovrapposti in verticale. Solo Live anima i pattern in modo continuo, con oscillazioni di 24 secondi e ingresso delle scene in 1,25 secondi. Pausa e movimento ridotto sospendono i pattern.

## Sprint 06 · sidri

Il motivo seeds dispone semi a goccia in raggiere di cinque, come nel torsolo, su una griglia sfalsata con seed stabile. Testo #354C20 su #B8CB46. Il sidro è un territorio distinto con lo stesso comportamento degli altri. Nelle didascalie i conteggi restano separati, ad esempio 46 birre · 4 sidri. La radice si intitola Birre e sidri. Nelle celle Treemap troppo strette la parola più lunga va a capo invece di uscire dalla cella.

## Sprint 07 · Laboratorio

Il Laboratorio riusa carta, inchiostro e tipografia del museo con la massima semplicità: una colonna, titoli Archivo Black, controlli piatti a spigolo vivo, selettori segmentati inchiostro su carta. La classificazione certa usa la coppia Pale Ale & IPA; quella da rivedere un bordo tratteggiato; i duplicati il rosso delle Ale belghe. Nessun pattern generativo nei moduli, per non distrarre dall'inserimento.
