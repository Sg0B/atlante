# VISUAL-02 · Christmas Polish

Rifinitura di VISUAL-01 prima della consegna. Solo frontend: nessuna modifica a database, migrazioni, API, backend, tassonomia, catalogo, palette, pattern o font.

## Treemap · celle piccole

- `src/visualizations/label.ts`: le celle ampie restano come VISUAL-01 (numero monumentale). Quando il nome scenderebbe sotto 12 px si passa a `nameFirst`: il nome va a capo su 1–4 righe, nome e numero si riducono insieme e il numero non supera 1,3 volte il nome. Se il numero non entra resta il solo nome (modo `name`). Soglia di leggibilità 8 px.
- Solo se nemmeno il nome entra a 8 px la cella mostra il numero (o nulla). Al **tocco** queste celle mostrano un cartiglio con nome e conteggio (≥ 44 px, colori del ramo); il secondo tocco sulla cella o sul cartiglio apre il livello. Tocco altrove o Esc chiudono. Mouse, penna e tastiera aprono subito: la navigazione non cambia.
- La geometria della treemap (superfici proporzionali) non cambia.

## Scheda della singola birra

- Un'unica superficie: il motivo dello stile copre tutta la scheda (niente più fascia separata). Sotto le informazioni un velo piatto del colore della scheda (78%) attenua il motivo; il bordo del velo sfuma in 36 px.
- Il nome è il titolo della scheda in Archivo Black, dimensionato sulla parola più lunga (container query). Lo stile dichiarato passa sotto il nome. Il titolo del livello sopra la scheda resta per gli screen reader ma non si vede, per non ripetere il nome.
- La fonte è una riga discreta a 11 px in fondo, sempre presente.

## Disponibilità

Etichetta pubblica `null` → "Non verificata" (scheda e filtro). Valori interni invariati.

## Identità

Testata "L’Atlante Birraio di Giacomo" (anche nel titolo della pagina e nella fascia Live) con "Prima edizione · 2026" in piccolo: sotto il nome su mobile (testata ≤ 52 px), accanto su desktop.

## Rifiniture

- Radiale: i nodi interni non si sovrappongono fra loro né al centro (`ringRadii` in `geometry.ts`).
- Legende lunghe: in verticale usano lo spazio lasciato libero dal disegno quadrato, scorrono dentro sé stesse (`overscroll-behavior: contain`), bordo di chiusura.

## Verifica

`e2e/visual.spec.ts` (sezione VISUAL-02) sulla fixture sintetica: nomi nelle celle piccole, cartiglio al tocco, apertura immediata con mouse, scheda, testata a 320/390/1440, Radiale senza sovrapposizioni, legenda scorrevole fino all'ultima voce.
