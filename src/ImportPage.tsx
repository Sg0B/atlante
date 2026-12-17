import { useRef, useState } from "react";
import { preview, type Preview } from "./data/import";
import "./import.css";
function Report({ title, items }: { title: string; items: string[] }) {
  const [limit, more] = useState(25);
  if (!items.length) return null;
  return (
    <div>
      <h2>
        {title} · {items.length}
      </h2>
      <ul>
        {items.slice(0, limit).map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
      {items.length > limit && (
        <button onClick={() => more(limit + 50)}>Mostra altri</button>
      )}
    </div>
  );
}
export function ImportPage() {
  const [result, set] = useState<Preview>();
  const [busy, reading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function read(file?: File) {
    set(undefined);
    if (!file) return;
    reading(true);
    try {
      const format = file.name.split(".").pop()?.toLowerCase();
      if (format !== "csv" && format !== "json")
        throw Error("Formato richiesto JSON o CSV");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      set(preview(text, format));
    } catch (e) {
      set({
        errors: [e instanceof Error ? e.message : "File non leggibile"],
        warnings: [],
      });
    } finally {
      reading(false);
    }
  }
  const data = result?.file;
  function download() {
    if (!data) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    link.download = "atlante-" + data.kind + "-v1.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <main className="importer">
      <a href="/admin">← Laboratorio Birraio</a>
      <h1>Importa archivio</h1>
      <p>Verifica locale · JSON o CSV UTF-8 · versione 1</p>
      <p>
        Il file resta nel browser. Nessun salvataggio sul server. L’archivio
        pubblico rimane invariato.
      </p>
      <label>
        Seleziona file
        <input
          type="file"
          ref={input}
          accept=".json,.csv"
          disabled={busy}
          onChange={(e) => read(e.target.files?.[0])}
        />
      </label>
      {busy && <p role="status">Verifica in corso…</p>}
      {result && (
        <>
          <Report title="Errori bloccanti" items={result.errors} />
          {data && (
            <>
              <h2>
                {data.kind === "demo" ? "Dati demo" : "Catalogo da verificare"}
              </h2>
              <p>
                {data.beers.length} birre · {data.breweries.length} birrifici ·{" "}
                {data.taxonomy.length} nodi · {data.synonyms.length} sinonimi ·{" "}
                {data.tags.length} tag
              </p>
              <Report title="Da verificare" items={result.warnings} />
              <h2>Anteprima · prime 10 birre</h2>
              {data.beers.slice(0, 10).map((b) => (
                <div className="sample" key={b.id}>
                  <strong>{b.name}</strong> · {b.id}
                  <p>
                    {b.declaredStyle ?? "Stile mancante"} ·{" "}
                    {b.breweryIds.join(" × ") || "Birrificio sconosciuto"}
                  </p>
                </div>
              ))}
              <p>
                Le possibili duplicazioni restano distinte. Controlla le fonti
                prima dell’uso.
              </p>
              <button className="active" onClick={download}>
                Conferma e scarica JSON
              </button>
            </>
          )}
          <button
            onClick={() => {
              set(undefined);
              if (input.current) input.current.value = "";
            }}
          >
            Annulla
          </button>
        </>
      )}
    </main>
  );
}
