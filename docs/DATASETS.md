# Archivio · contratto v2 per birre e sidri (JSON e CSV)

Lo schema formale è [dataset.schema.json](dataset.schema.json) (JSON Schema 2020-12). Il validatore in src/data/schema.ts lo genera con Zod. Il test di allineamento rileva divergenze. [demo.json](../src/data/demo.json) è un esempio completo con 46 birre e 4 sidri fittizi.

L'Atlante include soltanto birre e sidri. Vini, distillati, cocktail e altre bevande sono esclusi e il validatore li rifiuta. Non introdurre altre categorie senza una decisione esplicita.

## Versioni

La v2 (Sprint 06, addendum sidri) è il formato canonico: frontend, API e download del Laboratorio producono solo v2. La v1 degli Sprint 02-05 resta accettata in lettura e viene convertita esplicitamente: ogni voce diventa una birra, ogni produttore un birrificio, ogni radice della tassonomia una famiglia birraria. Gli errori di un file v1 sono riportati con i nomi originali (beers, breweries, breweryIds). Lo schema v1 resta in [dataset.v1.schema.json](dataset.v1.schema.json).

## Configurazione

La configurazione predefinita usa il file demo interno. Un URL esterno da solo accetta soltanto un file con kind uguale a demo. Per il catalogo reale sono obbligatorie entrambe le variabili Vite. Esempio per un futuro JSON approvato e servito separatamente

```sh
VITE_DATASET_KIND=catalog VITE_DATASET_URL=/archivio.json npm run build
```

Con queste opzioni il bundle esclude la fixture demo. Un errore di rete o un tipo diverso da quello previsto bloccano il caricamento iniziale. Live mantiene l'ultimo archivio valido in caso di errori successivi. Non cambiare tipo durante una sessione. L'URL deve essere pubblico e privo di segreti. Per altri domini abilitare CORS. Non collocare mai file da revisionare in public, che Vite copia nella build. Usare una cartella privata fuori dal progetto per i file originali.

I prefissi di ID demo- e synthetic- e la fonte Fixture sintetica v1 sono riservati alle prove. La validazione impedisce di caricarli come catalog. Il tipo non certifica l'autenticità dei dati. Verificare sempre fonti e diritti prima di distribuire un catalogo.

## Procedura locale

1. Aprire /admin/import e selezionare un singolo file .json oppure .csv UTF-8. È ammesso il BOM. Si può usare il verificatore anche se il catalogo remoto è indisponibile.
2. Correggere gli errori bloccanti nel file originale e ricaricarlo. I percorsi JSON indicano indici da zero. Nel CSV si numerano i record logici da 1 inclusa l'intestazione, escludendo righe vuote. Un campo multilinea può quindi spostare la corrispondenza con le righe fisiche. Il controllo dei riferimenti segue la validazione strutturale.
3. Controllare i conteggi, i primi dieci record, i dati parziali e i possibili duplicati. Annulla rilascia l'anteprima. Conferma e scarica JSON produce un nuovo file v2 validato. Il sorgente resta invariato. Reimportare il JSON produce lo stesso contenuto. Dallo Sprint 06 la sezione Archivio sul server permette, dopo l'accesso, di simulare l'import nel database e poi confermarlo. Nessuna richiesta parte prima di quel gesto. Vedere [backend](BACKEND.md).
4. Per il catalogo usare soltanto il JSON revisionato. Il CSV serve per la conversione locale. Non usare dati di prova come catalogo reale.

## Regole di identità e versione

Cambiamenti incompatibili richiedono una nuova versione e una conversione esplicita, come è avvenuto da v1 a v2. Il validatore rifiuta versioni sconosciute. Gli ID sono sensibili alle maiuscole e stabili nel tempo. Lo stesso ID due volte nella stessa collezione è un errore. Con ID distinti la chiave di revisione è il nome normalizzato (Unicode NFKC, minuscole, spazi esterni rimossi e spazi consecutivi ridotti a uno) più l'insieme ordinato degli ID dei produttori, separatamente per birre e sidri. Anche due insiemi vuoti possono generare un avviso. Il programma non fonde né elimina ricette, collaborazioni o versioni diverse.

## Campi obbligatori

L'oggetto radice richiede version uguale a 2, kind uguale a demo oppure catalog e i cinque array seguenti. Sono vietati campi aggiuntivi. Gli ID sono stringhe stabili, univoche per collezione, con lettere ASCII, cifre, trattino o underscore. I testi devono avere contenuto dopo la rimozione degli spazi esterni.

| Array | Oggetti e significato |
| --- | --- |
| producers | id, name, type: brewery (birrificio) oppure cidery (produttore di sidro) |
| tags | id, name dell'attributo trasversale |
| taxonomy | id, name, parentId. Una radice (territorio) ha parentId null e beverageType beer oppure cider. I discendenti non hanno beverageType e lo ereditano |
| synonyms | alias testuale, taxonomyId di destinazione. Gli alias includono nella ricerca anche i discendenti. Possono essere ambigui e non classificano automaticamente |
| drinks | id, name, beverageType beer oppure cider, producerIds e tagIds come array di riferimenti, taxonomyId oppure null, declaredStyle come testo originale oppure null, source testuale, status e availability |

status ammette identificata, parziale, da identificare. availability è true, false o null per disponibilità ignota. Gli array vuoti rappresentano relazioni non documentate. Non inventare nomi per compensare valori assenti. Usare nomi distinti per produttori e tag quando si desiderano opzioni separate nei filtri per nome.

Il sidro ha una tassonomia autonoma: un sidro deve appartenere a un ramo con radice cider e una birra a un ramo con radice beer. Non classificare il sidro come famiglia birraria. Il tipo di produttore descrive il produttore e non vincola la bevanda: un birrificio può comparire su un sidro.

Il caricatore controlla anche riferimenti mancanti, cicli, percorsi duplicati e profondità superiore a tre livelli. Gli ID di associazione ripetuti vengono contati una volta. Con taxonomyId nullo la voce appartiene ai Territori inesplorati, condivisi da birre e sidri e conteggiati separatamente. Conservare il nome esatto dello stile dichiarato anche quando è diverso dallo stile normalizzato. Le possibili omonimie con ID diversi restano distinte e sono segnalate dal motore per revisione.

Il campo declaredStyle è obbligatorio e mantiene ogni carattere, anche gli spazi iniziali e finali. Una stringa fatta solo di spazi è invalida. Usare null quando lo stile manca. Gli altri testi liberi perdono gli spazi esterni. Non usare Territori inesplorati come nome di famiglia, perché è riservato. L'assenza del produttore si rappresenta con producerIds vuoto, una collaborazione con più ID nella stessa voce. Ogni voce vale una unità indipendentemente da tag e partecipanti. Birre e sidri si contano sempre separatamente: un totale complessivo non è un numero di birre.

## CSV v2

[Scarica il modello dimostrativo](demo-import.csv). File unico con separatore virgola, righe LF o CRLF, 16 colonne obbligatorie nello stesso ordine. Racchiudere tra doppi apici i valori contenenti virgole, doppi apici o ritorni a capo. Raddoppiare ogni doppio apice interno. Non aggiungere spazi attorno ai separatori.

```csv
version,kind,entity,id,name,type,parentId,beverageType,alias,taxonomyId,producerIds,tagIds,declaredStyle,source,status,availability
```

Ogni record ripete 2 nella colonna version e lo stesso kind (demo o catalog). Inserire esattamente uno dei valori entity seguenti. Lasciare vuote tutte le colonne non pertinenti, mantenendo le virgole anche alla fine. Le righe possono apparire in qualsiasi ordine.

| entity | Colonne da compilare oltre alle prime tre |
| --- | --- |
| producers | id, name, type (brewery o cidery) |
| tags | id, name |
| taxonomy | id, name, parentId vuoto e beverageType solo per una radice |
| synonyms | alias, taxonomyId obbligatorio |
| drinks | id, name, beverageType, taxonomyId, producerIds, tagIds, declaredStyle, source, status, availability |

Per un record drinks, producerIds e tagIds contengono ID separati da barra verticale, ad esempio `d0|d1`. Il campo vuoto corrisponde a un array vuoto. taxonomyId e declaredStyle vuoti diventano null. availability accetta solo true, false o campo vuoto per null. Non inserire la parola null per rappresentare celle vuote. status e source sono obbligatori. Non sono consentite intestazioni diverse o righe con colonne mancanti. Il file deve avere almeno un record. Il formato JSON consente anche un archivio completamente vuoto.

Il CSV v1 a 14 colonne dello Sprint 05 ([modello v1](demo-import-v1.csv)) resta accettato e viene convertito in v2.

Per rigenerare lo schema con Node 24 dalla radice del progetto usare

```sh
node --input-type=module -e "import {schema} from './src/data/schema.ts';import {z} from 'zod';console.log(JSON.stringify(z.toJSONSchema(schema),null,2))" > docs/dataset.schema.json
```
