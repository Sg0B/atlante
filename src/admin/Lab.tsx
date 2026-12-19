import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ApiError,
  currentUser,
  DuplicateApiError,
  loadCatalog,
  loadImports,
  login,
  logout,
  saveDrink,
  type ClassificationState,
  type DrinkPayload,
  type HistoryEntry,
  type LabCatalog,
} from "./api";
import { classify, fold, taxonomyIndex } from "../data/classify";
import type { ArchiveFile, BeverageType } from "../data/schema";
import { countText, identity } from "../engine";
import { ImportPage } from "../ImportPage";
import "../import.css";
import "./lab.css";

type Drink = ArchiveFile["drinks"][number];
type Tab = "add" | "archive" | "review" | "import" | "history";
const beverages: [BeverageType, string][] = [
  ["beer", "Birra"],
  ["cider", "Sidro"],
];
const stateLabel: Record<ClassificationState, string> = {
  automatica: "Classificata automaticamente",
  confermata: "Classificazione confermata",
  da_rivedere: "Da rivedere",
};

/** Area privata /admin: accesso, inserimento rapido, archivio, revisione, import, storico. */
export function Lab() {
  const [user, setUser] = useState<string | null | "offline">();
  useEffect(() => {
    currentUser().then(setUser, () => setUser("offline"));
  }, []);
  if (user === undefined) return <p role="status">Caricamento…</p>;
  if (user === "offline")
    return (
      <main className="lab">
        <h1>Laboratorio Birraio</h1>
        <p role="alert">
          Server non raggiungibile. Resta disponibile la verifica locale dei
          file.
        </p>
        <a className="cta" href="/admin/import">
          Verifica JSON o CSV →
        </a>
        <a href="/">← Atlante</a>
      </main>
    );
  if (user === null) return <Login done={setUser} />;
  return <Workspace user={user} leave={() => setUser(null)} />;
}

function Login({ done }: { done: (name: string) => void }) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      const r = await login(
        String(form.get("username")),
        String(form.get("password")),
      );
      done(r.username);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? "Troppi tentativi. Riprova tra un minuto."
          : err instanceof ApiError && err.status === 401
            ? "Credenziali non valide."
            : "Accesso non riuscito.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="lab">
      <h1>Laboratorio Birraio</h1>
      <p>Area riservata. Accesso solo per gli amministratori.</p>
      <form className="sheet" onSubmit={submit}>
        <label>
          Utente
          <input name="username" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Accedi
        </button>
      </form>
      <a href="/">← Atlante</a>
    </main>
  );
}

function Workspace({ user, leave }: { user: string; leave: () => void }) {
  const [tab, setTab] = useState<Tab>("add");
  const [data, setData] = useState<LabCatalog>();
  const [editing, edit] = useState<Drink>();
  const [error, setError] = useState<string>();
  const reload = () =>
    loadCatalog().then(
      (d) => {
        setData(d);
        setError(undefined);
      },
      (e) => {
        if (e instanceof ApiError && e.status === 401) leave();
        else setError("Archivio non disponibile.");
      },
    );
  useEffect(() => {
    void reload();
  }, []);
  const review = data
    ? data.archive.drinks.filter(
        (d) => data.classification[d.id] === "da_rivedere",
      )
    : [];
  const tabs: [Tab, string][] = [
    ["add", "Inserisci"],
    ["archive", "Archivio"],
    ["review", `Da rivedere${review.length ? " · " + review.length : ""}`],
    ["import", "Importa"],
    ["history", "Storico"],
  ];
  return (
    <div className="lab">
      <header>
        <h1>Laboratorio Birraio</h1>
        <span>
          {user}
          <button onClick={() => logout().finally(leave)}>Esci</button>
        </span>
      </header>
      {error && <p role="alert">{error}</p>}
      {!data ? (
        !error && <p role="status">Caricamento archivio…</p>
      ) : editing ? (
        <section>
          <h2>Modifica</h2>
          <DrinkForm
            key={editing.id}
            catalog={data}
            drink={editing}
            saved={async () => {
              await reload();
              edit(undefined);
            }}
            cancel={() => edit(undefined)}
            open={edit}
          />
        </section>
      ) : tab === "add" ? (
        <section>
          <h2>Nuova voce</h2>
          <DrinkForm catalog={data} saved={reload} open={edit} />
        </section>
      ) : tab === "archive" ? (
        <Archive catalog={data} open={edit} />
      ) : tab === "review" ? (
        <Review items={review} catalog={data} open={edit} />
      ) : tab === "import" ? (
        <ImportPage embedded saved={reload} />
      ) : (
        <History />
      )}
      <nav aria-label="Sezioni del Laboratorio">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            aria-current={tab === id && !editing ? "page" : undefined}
            onClick={() => {
              edit(undefined);
              setTab(id);
            }}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Segmented<T extends string | number>({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: T;
  options: [T, string][];
  change: (v: T) => void;
}) {
  return (
    <fieldset className="segmented">
      <legend>{label}</legend>
      {options.map(([v, text]) => (
        <button
          type="button"
          key={String(v)}
          aria-pressed={v === value}
          onClick={() => change(v)}
        >
          {text}
        </button>
      ))}
    </fieldset>
  );
}

/** Inserimento rapido (tre campi più bevanda) e modifica completa. */
function DrinkForm({
  catalog,
  drink,
  saved,
  cancel,
  open,
}: {
  catalog: LabCatalog;
  drink?: Drink;
  saved: () => Promise<unknown> | void;
  cancel?: () => void;
  open: (d: Drink) => void;
}) {
  const { archive } = catalog;
  const names = useMemo(
    () => new Map(archive.producers.map((p) => [p.id, p.name])),
    [archive],
  );
  const [type, setType] = useState<BeverageType>(drink?.beverageType ?? "beer");
  const [name, setName] = useState(drink?.name ?? "");
  const [producers, setProducers] = useState<string[]>(
    drink?.producerIds.map((id) => names.get(id) ?? id) ?? [""],
  );
  const [style, setStyle] = useState(drink?.declaredStyle ?? "");
  // Scelta manuale della classificazione: undefined = automatica dal dizionario.
  const [manual, setManual] = useState<string | null | undefined>(
    drink && catalog.classification[drink.id] !== "automatica"
      ? drink.taxonomyId
      : undefined,
  );
  const [availability, setAvailability] = useState(drink?.availability ?? null);
  const [status, setStatus] = useState(drink?.status);
  const [manualTouched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const [duplicates, setDuplicates] = useState<{ id: string; name: string }[]>(
    [],
  );

  const index = useMemo(() => taxonomyIndex(archive), [archive]);
  const nodes = archive.taxonomy
    .filter((t) => index.get(t.id)?.beverageType === type)
    .map((t) => ({ id: t.id, path: index.get(t.id)!.path }))
    .sort((a, b) => a.path.localeCompare(b.path, "it"));
  const auto = classify(style, type, archive);
  const reviewing = drink && catalog.classification[drink.id] === "da_rivedere";
  // Una voce da rivedere resta tale finché qualcuno non sceglie o conferma la classificazione.
  const choice: { taxonomyId: string | null; state: ClassificationState } =
    manual !== undefined
      ? {
          taxonomyId: manual,
          state: reviewing && !manualTouched ? "da_rivedere" : "confermata",
        }
      : {
          taxonomyId: auto.taxonomyId,
          state: auto.confidence === "certa" ? "automatica" : "da_rivedere",
        };

  const filled = producers.map((p) => p.trim()).filter(Boolean);
  const byName = new Map(archive.producers.map((p) => [fold(p.name), p.id]));
  const live = name.trim()
    ? archive.drinks.filter(
        (d) =>
          d.id !== drink?.id &&
          identity(d) ===
            identity({
              name,
              beverageType: type,
              producerIds: filled.map((p) => byName.get(fold(p)) ?? "new:" + p),
            }),
      )
    : [];
  const styles = useMemo(() => {
    const set = new Set<string>();
    for (const d of archive.drinks)
      if (d.beverageType === type && d.declaredStyle) set.add(d.declaredStyle);
    for (const t of archive.taxonomy)
      if (index.get(t.id)?.beverageType === type) set.add(t.name);
    for (const s of archive.synonyms)
      if (index.get(s.taxonomyId)?.beverageType === type) set.add(s.alias);
    return [...set].sort((a, b) => a.localeCompare(b, "it"));
  }, [archive, index, type]);
  const makers = archive.producers
    .filter((p) => p.type === (type === "cider" ? "cidery" : "brewery"))
    .concat(
      archive.producers.filter(
        (p) => p.type !== (type === "cider" ? "cidery" : "brewery"),
      ),
    );

  async function submit(force = false) {
    setBusy(true);
    setMessage(undefined);
    const payload: DrinkPayload = {
      beverageType: type,
      name: name.trim(),
      producers: filled,
      declaredStyle: style.trim() ? style : null,
      taxonomyId: choice.taxonomyId,
      classification: choice.state,
      availability,
      ...(drink ? { status } : {}),
      force,
    };
    try {
      await saveDrink(payload, drink?.id);
      setDuplicates([]);
      if (!drink) {
        setMessage(`Salvata: ${payload.name}`);
        setName("");
        setProducers([""]);
        setStyle("");
        setManual(undefined);
        setTouched(false);
        setAvailability(null);
      }
      await saved();
    } catch (e) {
      if (e instanceof DuplicateApiError) setDuplicates(e.duplicates);
      else
        setMessage(
          e instanceof ApiError
            ? [e.message, ...e.issues.map((i) => i.message)].join(" · ")
            : "Salvataggio non riuscito",
        );
    } finally {
      setBusy(false);
    }
  }

  const label = type === "cider" ? "sidro" : "birra";
  return (
    <form
      className="sheet"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Segmented
        label="Bevanda"
        value={type}
        options={beverages}
        change={(v) => {
          setType(v);
          setManual(undefined);
        }}
      />
      <label>
        Nome {label}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoComplete="off"
          enterKeyHint="next"
        />
      </label>
      {producers.map((p, i) => (
        <label key={i}>
          {type === "cider" ? "Produttore di sidro" : "Birrificio"}
          {i > 0 && " " + (i + 1)}
          {p.trim() && !byName.has(fold(p)) && (
            <small className="hint">Nuovo: verrà creato</small>
          )}
          <input
            value={p}
            list="lab-producers"
            autoComplete="off"
            onChange={(e) =>
              setProducers(
                producers.map((x, j) => (j === i ? e.target.value : x)),
              )
            }
          />
        </label>
      ))}
      <datalist id="lab-producers">
        {makers.map((m) => (
          <option key={m.id} value={m.name} />
        ))}
      </datalist>
      {drink && (
        <button type="button" onClick={() => setProducers([...producers, ""])}>
          + Collaborazione
        </button>
      )}
      <label>
        Stile dichiarato
        <input
          value={style}
          list="lab-styles"
          autoComplete="off"
          onChange={(e) => {
            setStyle(e.target.value);
            if (!manualTouched) setManual(undefined);
          }}
        />
      </label>
      <datalist id="lab-styles">
        {styles.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className={"classification " + choice.state} aria-live="polite">
        <strong>
          {choice.taxonomyId
            ? index.get(choice.taxonomyId)?.path
            : "Territori inesplorati"}
        </strong>
        <small>
          {manual !== undefined
            ? stateLabel[choice.state]
            : auto.confidence === "certa"
              ? "Classificazione automatica"
              : auto.confidence === "probabile"
                ? "Proposta dal dizionario, da rivedere"
                : auto.confidence === "incerta"
                  ? "Stile ambiguo, scegli una voce"
                  : style.trim()
                    ? "Nessuna corrispondenza, da rivedere"
                    : "Senza stile, da rivedere"}
        </small>
        {manual === undefined &&
          auto.confidence !== "certa" &&
          auto.candidates.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => {
                setManual(c.id);
                setTouched(true);
              }}
            >
              Scegli · {c.path}
            </button>
          ))}
        <label>
          Classificazione
          <select
            value={choice.taxonomyId ?? ""}
            onChange={(e) => {
              setManual(e.target.value || null);
              setTouched(true);
            }}
          >
            <option value="">Territori inesplorati</option>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.path}
              </option>
            ))}
          </select>
        </label>
        {reviewing && manual !== undefined && !manualTouched && (
          <button
            type="button"
            onClick={() => setTouched(true)}
            className="primary"
          >
            Conferma classificazione
          </button>
        )}
      </div>

      <Segmented
        label="Disponibilità (facoltativa)"
        value={String(availability)}
        options={[
          ["null", "Non indicata"],
          ["true", "Disponibile"],
          ["false", "Non disponibile"],
        ]}
        change={(v) => setAvailability(v === "null" ? null : v === "true")}
      />
      {drink && (
        <label>
          Identificazione
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as Drink["status"])}
          >
            <option value="identificata">Identificata</option>
            <option value="parziale">Parziale</option>
            <option value="da identificare">Da identificare</option>
          </select>
        </label>
      )}

      {(live.length > 0 || duplicates.length > 0) && (
        <div className="warning" role="alert">
          <strong>Possibile duplicato</strong>
          {(duplicates.length ? duplicates : live).map((d) => {
            const found = archive.drinks.find((x) => x.id === d.id);
            return (
              <button
                type="button"
                key={d.id}
                onClick={() => found && open(found)}
              >
                {d.name} · {d.id}
              </button>
            );
          })}
          {duplicates.length > 0 && (
            <button type="button" onClick={() => submit(true)}>
              Salva comunque come voce distinta
            </button>
          )}
        </div>
      )}
      {message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy || !name.trim()}>
        {drink ? "Salva modifiche" : `Aggiungi ${label}`}
      </button>
      {cancel && (
        <button type="button" onClick={cancel}>
          Annulla
        </button>
      )}
    </form>
  );
}

function Row({
  drink,
  catalog,
  open,
}: {
  drink: Drink;
  catalog: LabCatalog;
  open: (d: Drink) => void;
}) {
  const names = drink.producerIds
    .map((id) => catalog.archive.producers.find((p) => p.id === id)?.name)
    .filter(Boolean);
  return (
    <button className="row" onClick={() => open(drink)}>
      <strong>{drink.name}</strong>
      <small>
        {drink.beverageType === "cider" ? "Sidro" : "Birra"} ·{" "}
        {names.join(" × ") || "Produttore da identificare"} ·{" "}
        {drink.declaredStyle ?? "Stile da identificare"}
        {drink.availability !== null &&
          (drink.availability ? " · Disponibile" : " · Non disponibile")}
      </small>
    </button>
  );
}

function Archive({
  catalog,
  open,
}: {
  catalog: LabCatalog;
  open: (d: Drink) => void;
}) {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(50);
  const { drinks, producers } = catalog.archive;
  const term = fold(q);
  const hits = [...drinks]
    .reverse()
    .filter(
      (d) =>
        !term ||
        [
          d.name,
          d.declaredStyle ?? "",
          ...d.producerIds.map(
            (id) => producers.find((p) => p.id === id)?.name ?? "",
          ),
        ].some((s) => fold(s).includes(term)),
    );
  return (
    <section>
      <h2>Archivio</h2>
      <p>
        {countText({
          beer: drinks.filter((d) => d.beverageType === "beer").length,
          cider: drinks.filter((d) => d.beverageType === "cider").length,
        })}{" "}
        · le voci storiche non si cancellano
      </p>
      <div className="exports">
        <a href="/api/admin/export?format=json" download>
          Esporta JSON
        </a>
        <a href="/api/admin/export?format=csv" download>
          Esporta CSV
        </a>
      </div>
      <label>
        Cerca
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nome, produttore o stile"
        />
      </label>
      <div className="list">
        {hits.slice(0, limit).map((d) => (
          <Row key={d.id} drink={d} catalog={catalog} open={open} />
        ))}
        {!hits.length && <p>Nessuna voce.</p>}
        {hits.length > limit && (
          <button onClick={() => setLimit(limit + 100)}>Mostra altre</button>
        )}
      </div>
    </section>
  );
}

function Review({
  items,
  catalog,
  open,
}: {
  items: Drink[];
  catalog: LabCatalog;
  open: (d: Drink) => void;
}) {
  return (
    <section>
      <h2>Da rivedere</h2>
      <p>
        Classificazioni incerte o assenti. Apri una voce, scegli la
        classificazione e salva.
      </p>
      <div className="list">
        {items.map((d) => (
          <Row key={d.id} drink={d} catalog={catalog} open={open} />
        ))}
        {!items.length && <p>Nessuna classificazione da rivedere.</p>}
      </div>
    </section>
  );
}

function History() {
  const [runs, setRuns] = useState<HistoryEntry[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadImports().then(setRuns, () => {
      setFailed(true);
      setRuns([]);
    });
  }, []);
  if (!runs) return <p role="status">Caricamento…</p>;
  const date = (s: string) =>
    new Date(s).toLocaleString("it-IT", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Rome",
    });
  return (
    <section>
      <h2>Storico importazioni e modifiche</h2>
      {failed && (
        <p role="alert">Storico non disponibile: riprova più tardi.</p>
      )}
      <div className="list">
        {runs.map((r) => (
          <article className="row" key={r.id}>
            <strong>
              {date(r.createdAt)} · {r.username ?? "terminale"}
            </strong>
            <HistoryDetail run={r} />
          </article>
        ))}
        {!runs.length && !failed && <p>Nessuna importazione registrata.</p>}
      </div>
    </section>
  );
}

/** Dettaglio di una riga dello storico secondo l'operazione che l'ha scritta. */
function HistoryDetail({ run: r }: { run: HistoryEntry }) {
  const plural = (n: number, one: string, many: string) =>
    `${n} ${n === 1 ? one : many}`;
  switch (r.operation) {
    case "import":
      return (
        <>
          <small>
            Import · voci: {r.counts.drinks.created} nuove,{" "}
            {r.counts.drinks.updated} aggiornate, {r.counts.drinks.unchanged}{" "}
            invariate
            {r.counts.producers &&
              ` · produttori: ${r.counts.producers.created} nuovi`}
            {r.possibleDuplicates
              ? ` · ${r.possibleDuplicates} possibili duplicati`
              : ""}
            {r.upgraded ? " · convertito da v1" : ""}
          </small>
          {r.total && <small>Dopo l’import: {countText(r.total)}</small>}
        </>
      );
    case "changes":
      return (
        <>
          <small>
            Piano di modifiche {r.plan} ·{" "}
            {plural(r.changed, "scheda aggiornata", "schede aggiornate")},{" "}
            {plural(r.taxonomyAdded, "nuovo nodo", "nuovi nodi")},{" "}
            {plural(r.tagsAdded, "nuovo tag", "nuovi tag")},{" "}
            {plural(r.conflicts, "conflitto", "conflitti")}
          </small>
          {r.total && <small>Dopo le modifiche: {countText(r.total)}</small>}
        </>
      );
    default:
      return (
        <small>
          Operazione registrata, riepilogo incompleto o non leggibile.
        </small>
      );
  }
}
