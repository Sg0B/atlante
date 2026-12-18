# DATA-03 · Qualità del catalogo e rilascio di Natale

Aggiornamento puntuale del catalogo esistente a partire dalle decisioni approvate (manifest) e dall'audit DATA-QA-01. Il manifest **non** è un archivio da importare: nessun reimport, nessuna cancellazione, nessuna modifica a disponibilità, utenti o sessioni.

I file d'ingresso (`DATA-03-DECISIONS.json`, `atlante-audit-data-qa-01.json`) e il piano generato contengono dati del catalogo privato di lavoro: restano fuori dal repository.

## Strumenti

| Passo        | Comando                                                                                                                        | Dove               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| Piano        | `node build/server/data03.js --decisions DATA-03-DECISIONS.json --audit atlante-audit-data-qa-01.json --out piano-data03.json` | in locale          |
| Dry-run      | `node build/server/cli.js changes piano-data03.json` (o `-` per stdin)                                                         | sul database reale |
| Applicazione | `node build/server/cli.js changes - --apply [--approve id,id] < piano-data03.json`                                             | sul database reale |

- `tools/data03/plan.ts` controlla che ogni decisione abbia un ID dell'audit e che l'istantanea `expected` coincida con l'audit; converte gli stati del manifest nell'enum del DB (`da_identificare` → `da identificare`) e i tag nei tag canonici (`gluten-free`, `analcolico`, `ddh`).
- `server/changes.ts` applica il piano in **una transazione**. Senza `--apply` è un dry-run che esegue le stesse operazioni e poi annulla tutto: il report è identico a quello dell'applicazione. Con `--apply` la CLI crea prima un backup `pre-changes-*.sqlite` in `BACKUP_DIR`.

## Regole di sicurezza

- **Identità**: per ogni ID il nome normalizzato (maiuscole, apostrofi e spazi non contano; vale anche il nome già rinominato), i produttori e la bevanda devono coincidere con l'audit. Nessun abbinamento approssimativo.
- **Campo per campo** (`name`, `taxonomyId`, `status`): valore attuale uguale al finale → nulla; uguale all'atteso → modifica; diverso → conflitto, l'intera voce è saltata e segnalata.
- **Idempotenza**: una seconda applicazione non produce modifiche, nodi, tag né incrementi di revisione.
- **Integrità**: dopo le modifiche lo stesso validatore del frontend (tre livelli, `beverageType` solo sulle radici, riferimenti), `foreign_key_check`, nodi fratelli unici e conteggi per bevanda invariati; altrimenti rollback completo.
- Voci presenti nel DB e assenti dall'audit (aggiunte successive) sono elencate in `notInPlan` e non toccate. ID dell'audit assenti dal DB vanno in `unmatched`.
- `declaredStyle` non viene mai modificato (anche per Rauchbier resta lo stile dichiarato originale); i tag esistenti non vengono mai rimossi.

## Tassonomia

Lo stile approvato si risolve, nell'ordine e solo nella tassonomia della bevanda: nome di un nodo esistente, sinonimo del DB, alias esplicito del piano (`Sidro` → radice Sidri, `NZ IPA` → New Zealand IPA, `Hefeweizen` → Weizen), infine un nodo nuovo **approvato** (`additions` in `tools/data03/plan.ts`), creato solo se serve a una voce. Uno stile che non rientra in questi casi viene segnalato in `unresolvedStyles`, mai inventato.

Nodi nuovi approvati: Sidro al mosto d’uva, Sidro alla frutta, Sidro secco, Sidro semisecco, Sidro dolce, Perry (sotto Sidri); Vollbier, Czech Pale Lager, Italian Grape Lager (Lager); Heller Bock (Bock); Lambic alla frutta, Faro (Lambic); Imperial Sour Ale, Fruited Sour, Catharina Sour (Sour Ale); Vieille Saison (Acide e selvagge); Best Bitter (Bitter); Adambier (Speciali). I nodi già presenti vengono riusati.

I nodi nuovi non hanno una voce nel `visual-registry.json`: `resolveToken` eredita il token del genitore (verificato in `tools/data03/plan.test.ts`).

## Regole automatiche sulle voci senza decisione

Solo dichiarazioni esplicite, mai fatti esterni, rinomine o cambi di stato:

1. **Stile dichiarato esatto**: se lo stile dichiarato coincide con un solo nodo o sinonimo ed è diverso dal nodo assegnato, la voce passa a quel nodo (`classification = automatica`). Mai verso un antenato più generico (ad esempio West Coast IPA dichiarata IPA resta West Coast IPA).
2. **DDH**: tag DDH se la sigla isolata o “double dry hop…” compare nel nome o nello stile dichiarato.
3. **Stato**: nessuna promozione automatica. Approvare uno stile non conferma l'identità completa della voce: lo stato cambia solo con un valore esplicito nella decisione (ad esempio Scotch Ale e Hefeweizen → `da identificare`), altrimenti resta quello attuale.

Segnalazioni bloccanti: `verifica_specifica`, `stile_misto_o_mappatura_da_rivedere`, `produttore_assente`. Le voci escluse finiscono in `heldForReview`.

Le decisioni con approvazione implicita (`confirmation`) restano in `awaitingApproval` finché non si passa `--approve <id>`. Gruppo residuale ed etichette degli stili dipendono solo dalla classificazione, mai dallo stato di identificazione.

## Visualizzazione

- Gruppo residuale virtuale: le voci assegnate direttamente a un nodo che ha sottostili formano un gruppo con il **nome esatto del nodo** (IPA dentro IPA, Lager dentro Lager, Sidri dentro Sidri), in tutte le viste. Non è un nodo della tassonomia; ID invariato (`…/~senza-sottostile`) per non rompere i link. Le voci senza classificazione restano nei Territori inesplorati (`group` assente).
- Stile pubblico (`styleLabel` in `src/engine.ts`): lo stile dichiarato; se manca, il nome del nodo assegnato e nella scheda la riga “Stile dichiarato: Non indicato”; senza nodo, “Stile da identificare”.
- I tag (DDH, Gluten Free, Analcolico…) si mostrano accanto a quelli esistenti nella scheda e restano filtrabili.
