import { useState, type FormEvent } from "react";
import { countText } from "../engine";
import type { ArchiveFile } from "../data/schema";
import {
  ApiError,
  currentUser,
  importArchive,
  login,
  logout,
  type ImportReport,
} from "./api";

const labels = {
  producers: "Produttori",
  tags: "Tag",
  taxonomy: "Tassonomia",
  synonyms: "Sinonimi",
  drinks: "Birre e sidri",
} as const;

function Summary({ report }: { report: ImportReport }) {
  return (
    <>
      <ul>
        {Object.entries(labels).map(([key, label]) => {
          const c = report.counts[key as keyof typeof labels];
          return (
            <li key={key}>
              {label} · {c.created} nuovi · {c.updated} aggiornati ·{" "}
              {c.unchanged} invariati
            </li>
          );
        })}
      </ul>
      <p>
        Totale nel database{report.dryRun ? " dopo la conferma" : ""} ·{" "}
        {countText(report.total)}
      </p>
      {report.possibleDuplicates.length > 0 && (
        <ul>
          {report.possibleDuplicates.map((d) => (
            <li key={d.ids.join()}>
              Possibile duplicato · {d.name} · {d.ids.join(" / ")}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * Salvataggio nel database tramite le API amministrative.
 * Nessuna richiesta parte finché l'utente non sceglie di accedere.
 */
export function ServerImport({
  file,
  saved: done,
}: {
  file: ArchiveFile;
  saved?: () => void;
}) {
  const [user, setUser] = useState<string | null>();
  const [opened, open] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const [simulated, simulate] = useState<ImportReport>();
  const [saved, save] = useState<ImportReport>();

  async function run<T>(task: () => Promise<T>) {
    setBusy(true);
    setError(undefined);
    try {
      return await task();
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError("Errore", 0));
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    open(true);
    const name = await run(currentUser);
    if (name !== undefined) setUser(name);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const result = await run(() =>
      login(String(form.get("username")), String(form.get("password"))),
    );
    if (result) setUser(result.username);
  }

  return (
    <section aria-label="Salvataggio nel database">
      <h2>Archivio sul server</h2>
      {!opened ? (
        <button onClick={start}>Accedi per salvare nel database</button>
      ) : user === null ? (
        <form onSubmit={submit}>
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
          <button className="active" disabled={busy}>
            Accedi
          </button>
        </form>
      ) : user ? (
        <>
          <p>
            Collegato come {user} ·{" "}
            <button
              onClick={() =>
                run(logout).then(() => {
                  setUser(null);
                  simulate(undefined);
                })
              }
            >
              Esci
            </button>
          </p>
          <p>
            L’import unisce per ID: crea e aggiorna, non elimina birre assenti
            dal file. Prima simula, poi conferma.
          </p>
          <button
            disabled={busy}
            onClick={async () => {
              save(undefined);
              const r = await run(() => importArchive(file, true));
              if (r) simulate(r);
            }}
          >
            Simula sul server
          </button>
          {simulated && (
            <>
              <Summary report={simulated} />
              <button
                className="active"
                disabled={busy}
                onClick={async () => {
                  const r = await run(() => importArchive(file, false));
                  if (r) {
                    save(r);
                    simulate(undefined);
                    done?.();
                  }
                }}
              >
                Conferma e salva nel database
              </button>
            </>
          )}
          {saved && (
            <>
              <p role="status">Archivio salvato.</p>
              <Summary report={saved} />
            </>
          )}
        </>
      ) : null}
      {busy && <p role="status">Richiesta in corso…</p>}
      {error && (
        <div role="alert">
          <p>{error.message}</p>
          {error.issues.length > 0 && (
            <ul>
              {error.issues.slice(0, 25).map((i, n) => (
                <li key={n}>
                  {i.path || "Archivio"} · {i.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
