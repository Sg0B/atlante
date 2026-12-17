# Dataset JSON · versione 1

Lo schema formale è [dataset.schema.json](dataset.schema.json) (JSON Schema 2020-12). Il validatore in src/data/schema.ts lo genera con Zod. Il test di allineamento rileva divergenze. [demo.json](../src/data/demo.json) è un esempio completo con 46 birre fittizie.

## Configurazione

Senza VITE_DATASET_URL l’app importa solo la fixture demo. Per verificare un altro file nello stesso formato, salvare un JSON pubblicabile come public/archivio.json e avviare con `VITE_DATASET_URL=/archivio.json npm run dev`. Per una build impostare la variabile prima di npm run build. In alternativa usare un URL HTTPS con CORS abilitato. Il browser richiede il file senza credenziali. Il valore della variabile è pubblico e non deve contenere segreti. Non aggiungere dati privati al repository.

Il caricamento avviene una volta all'avvio, prima delle viste. Se il file esterno fallisce o è invalido, compare un errore con possibilità di riprovare. Nessuna integrazione automatica con la demo. La dichiarazione kind proviene dal fornitore e non certifica l'autenticità del contenuto.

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

Per rigenerare lo schema con Node 24 dalla radice del progetto usare

```sh
node --input-type=module -e "import {schema} from './src/data/schema.ts';import {z} from 'zod';console.log(JSON.stringify(z.toJSONSchema(schema),null,2))" > docs/dataset.schema.json
```
