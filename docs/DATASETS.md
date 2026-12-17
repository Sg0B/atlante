# Archivio · contratto stabile v1 per JSON e CSV

Lo schema formale è [dataset.schema.json](dataset.schema.json) (JSON Schema 2020-12). Il validatore in src/data/schema.ts lo genera con Zod. Il test di allineamento rileva divergenze. [demo.json](../src/data/demo.json) è un esempio completo con 46 birre fittizie.

## Configurazione

La configurazione predefinita usa il file demo interno. Un URL esterno da solo accetta soltanto un file con kind uguale a demo. Per il catalogo reale sono obbligatorie entrambe le variabili Vite. Esempio per un futuro JSON approvato e servito separatamente

```sh
VITE_DATASET_KIND=catalog VITE_DATASET_URL=/archivio.json npm run build
```

Con queste opzioni il bundle esclude la fixture demo. Un errore di rete o un tipo diverso da quello previsto bloccano il caricamento iniziale. Live mantiene l'ultimo archivio valido in caso di errori successivi. Non cambiare tipo durante una sessione. L'URL deve essere pubblico e privo di segreti. Per altri domini abilitare CORS. Non collocare mai file da revisionare in public, che Vite copia nella build. Usare una cartella privata fuori dal progetto per i file originali.

I prefissi di ID birra demo- e synthetic- e la fonte Fixture sintetica v1 sono riservati alle prove. La validazione impedisce di caricarli come catalog. Il tipo non certifica l'autenticità dei dati. Verificare sempre fonti e diritti prima di distribuire un catalogo.

## Procedura locale

1. Aprire /admin/import e selezionare un singolo file .json oppure .csv UTF-8. È ammesso il BOM. Si può usare il verificatore anche se il catalogo remoto è indisponibile.
2. Correggere gli errori bloccanti nel file originale e ricaricarlo. I percorsi JSON indicano indici da zero. Nel CSV si numerano i record logici da 1 inclusa l'intestazione, escludendo righe vuote. Un campo multilinea può quindi spostare la corrispondenza con le righe fisiche. Il controllo dei riferimenti segue la validazione strutturale.
3. Controllare i conteggi, i primi dieci record, i dati parziali e i possibili duplicati. Annulla rilascia l'anteprima. Conferma e scarica JSON produce un nuovo file validato. Il sorgente resta invariato. Non ci sono upload, scritture persistenti, merge o sostituzioni automatiche del catalogo. Reimportare il JSON produce lo stesso contenuto.
4. Per il catalogo usare soltanto il JSON revisionato. Il CSV serve per la conversione locale. Non usare dati di prova come catalogo reale.

## Regole di identità e versione

La v1 conserva il formato JSON degli sprint precedenti. Cambiamenti incompatibili richiederanno una nuova versione e una conversione esplicita. Il validatore rifiuta versioni sconosciute. Gli ID sono sensibili alle maiuscole e stabili nel tempo. Lo stesso ID due volte nella stessa collezione è un errore. Con ID distinti la chiave di revisione è il nome normalizzato (Unicode NFKC, minuscole, spazi esterni rimossi e spazi consecutivi ridotti a uno) più l'insieme ordinato degli ID dei birrifici. Anche due insiemi vuoti possono generare un avviso. Il programma non fonde né elimina ricette, collaborazioni o versioni diverse.

## Campi obbligatori

L'oggetto radice richiede version uguale a 1, kind uguale a demo oppure catalog e i cinque array seguenti. Sono vietati campi aggiuntivi. Gli ID sono stringhe stabili, univoche per collezione, con lettere ASCII, cifre, trattino o underscore. I testi devono avere contenuto dopo la rimozione degli spazi esterni.

| Array | Oggetti e significato |
| --- | --- |
| breweries | id, name del birrificio |
| tags | id, name dell'attributo trasversale |
| taxonomy | id, name, parentId. Una famiglia ha parentId null. Seguono stile e sottostile facoltativo |
| synonyms | alias testuale, taxonomyId di destinazione. Gli alias includono nella ricerca anche i discendenti. Possono essere ambigui e non classificano automaticamente |
| beers | id, name, breweryIds e tagIds come array di riferimenti, taxonomyId oppure null, declaredStyle come testo originale oppure null, source testuale, status e availability |

status ammette identificata, parziale, da identificare. availability è true, false o null per disponibilità ignota. Gli array vuoti rappresentano relazioni non documentate. Non inventare nomi per compensare valori assenti. Usare nomi distinti per birrifici e tag quando si desiderano opzioni separate nei filtri per nome.

Il caricatore controlla anche riferimenti mancanti, cicli, percorsi duplicati e profondità superiore a tre livelli. Gli ID di associazione ripetuti vengono contati una volta. Con taxonomyId nullo la birra appartiene ai Territori inesplorati. Conservare il nome esatto dello stile dichiarato anche quando è diverso dallo stile normalizzato. Le possibili omonimie con ID diversi restano distinte e sono segnalate dal motore per revisione.

Il campo declaredStyle è obbligatorio e mantiene ogni carattere, anche gli spazi iniziali e finali. Una stringa fatta solo di spazi è invalida. Usare null quando lo stile manca. Gli altri testi liberi perdono gli spazi esterni. Non usare Territori inesplorati come nome di famiglia, perché è riservato. L'assenza del birrificio si rappresenta con breweryIds vuoto, una collaborazione con più ID nella stessa birra. Ogni birra vale una unità indipendentemente da tag e partecipanti.

## CSV v1

[Scarica il modello dimostrativo](demo-import.csv). File unico con separatore virgola, righe LF o CRLF, 14 colonne obbligatorie nello stesso ordine. Racchiudere tra doppi apici i valori contenenti virgole, doppi apici o ritorni a capo. Raddoppiare ogni doppio apice interno. Non aggiungere spazi attorno ai separatori.

```csv
version,kind,entity,id,name,parentId,alias,taxonomyId,breweryIds,tagIds,declaredStyle,source,status,availability
```

Ogni record ripete 1 nella colonna version e lo stesso kind (demo o catalog). Inserire esattamente uno dei valori entity seguenti. Lasciare vuote tutte le colonne non pertinenti, mantenendo le virgole anche alla fine. Le righe possono apparire in qualsiasi ordine.

| entity | Colonne da compilare oltre alle prime tre |
| --- | --- |
| breweries | id, name |
| tags | id, name |
| taxonomy | id, name, parentId vuoto solo per una famiglia |
| synonyms | alias, taxonomyId obbligatorio |
| beers | id, name, taxonomyId, breweryIds, tagIds, declaredStyle, source, status, availability |

Per un record beers, breweryIds e tagIds contengono ID separati da barra verticale, ad esempio `d0|d1`. Il campo vuoto corrisponde a un array vuoto. taxonomyId e declaredStyle vuoti diventano null. availability accetta solo true, false o campo vuoto per null. Non inserire la parola null per rappresentare celle vuote. status e source sono obbligatori. Non sono consentite intestazioni diverse o righe con colonne mancanti. Il file deve avere almeno un record. Il formato JSON consente anche un archivio completamente vuoto.

Per rigenerare lo schema con Node 24 dalla radice del progetto usare

```sh
node --input-type=module -e "import {schema} from './src/data/schema.ts';import {z} from 'zod';console.log(JSON.stringify(z.toJSONSchema(schema),null,2))" > docs/dataset.schema.json
```
