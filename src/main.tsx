import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Asterisk,
  Map,
  Radio,
  Settings2,
  List,
  Maximize2,
  Minimize2,
  PanelsTopLeft,
  ArrowLeft,
  ChevronRight,
  X,
  Info,
} from "lucide-react";
import "./style.css";
import { createAtlas, type Branch } from "./engine";
import { loadDataset, matches, type Dataset } from "./data/load";
import { Filters, fields } from "./Filters";
import { useMemo } from "react";
import { registry } from "./visualizations";
import { GenerativePattern } from "./design/GenerativePattern";
import { appearance } from "./design/theme";

const route = location.pathname.replace(/\/$/, "");
const live = route === "/live",
  admin = route === "/admin";
function App({ records, kind }: Dataset) {
  const [query, update] = useState(location.search);
  const params = new URLSearchParams(query);
  const atlas = useMemo(() => {
    const q = new URLSearchParams(query);
    return createAtlas(records, (b) => matches(b, q));
  }, [records, query]);
  const node = atlas.resolve(params.get("n") ?? "");
  const [wide, expand] = useState(false);
  const [origin, anchor] = useState("center");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const view =
    Object.values(registry).find((v) => v.id === params.get("view")) ??
    registry.treemap;
  const beer = node.data.beer;
  const badge = kind === "demo" ? "Dati demo" : "Archivio";
  function navigate(q: URLSearchParams, point = "center") {
    anchor(point);
    dialog.current?.close();
    const url = location.pathname + (q.size ? "?" + q : "");
    if (url !== location.pathname + location.search)
      history.pushState(null, "", url);
    update(location.search);
  }
  function open(n: Branch, point = "center") {
    if (n.depth) params.set("n", n.data.id);
    else params.delete("n");
    navigate(params, point);
  }
  function apply(f: FormData) {
    for (const key of fields) {
      const value = String(f.get(key) ?? "").trim();
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (!node.leaves().some((n) => n.data.beer && matches(n.data.beer, params)))
      params.delete("n");
    navigate(params);
  }
  async function toggle() {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (!wide && document.fullscreenEnabled) {
      try {
        await document.documentElement.requestFullscreen();
        return;
      } catch {
        /* Usa lo spazio disponibile nel browser incorporato. */
      }
    }
    expand(!wide);
  }
  useEffect(() => {
    const back = () => {
      document
        .querySelectorAll<HTMLDialogElement>("dialog[open]")
        .forEach((d) => d.close());
      dialog.current?.close();
      anchor("center");
      update(location.search);
    };
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !dialog.current?.open &&
        !document.fullscreenElement
      )
        expand(false);
    };
    const sync = () => expand(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("popstate", back);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("popstate", back);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [node]);
  const trail = atlas.path(node);
  return (
    <div className={"shell " + (wide ? "wide " : "") + (live ? "live" : "")}>
      <header>
        <div className="wrap">
          <a className="brand" href="/">
            <Asterisk strokeWidth={4} size={34} />
            Atlante Birraio <em>di Giacomo</em>
          </a>
          <nav>
            <b>{badge}</b>
            {(
              [
                ["", "Atlante", Map],
                ["/live", "Live", Radio],
                ["/admin", "Admin", Settings2],
              ] as const
            ).map(([url, text, Icon]) =>
              live && url === "/admin" ? null : (
                <a
                  key={url}
                  aria-current={route === url ? "page" : undefined}
                  href={(url || "/") + (url === "/admin" ? "" : query)}
                >
                  <Icon size={17} />
                  {text}
                </a>
              ),
            )}
          </nav>
        </div>
      </header>
      <main className="wrap">
        {admin ? (
          <article>
            <b>{badge}</b>
            <h1>Laboratorio Birraio</h1>
            <p>
              Area amministrativa in preparazione. Nessuna modifica disponibile.
            </p>
          </article>
        ) : (
          <>
            {node.depth > 0 && (
              <div className="trail">
                <div>
                  {trail.map((n, i) => (
                    <span key={n.data.id}>
                      {i > 0 && <ChevronRight size={14} />}
                      <button disabled={n === node} onClick={() => open(n)}>
                        {i ? n.data.name : "Indice"}
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}{" "}
            <section>
              <div>
                <h1 ref={heading} tabIndex={-1}>
                  {node.depth ? node.data.name : "Famiglie birrarie"}
                </h1>
                {!beer && <p>{node.value} birre</p>}{" "}
              </div>
              <aside>
                {wide && <b>{badge}</b>}
                {!beer && (
                  <button
                    aria-label="Elenco"
                    className="find"
                    onClick={() => dialog.current?.showModal()}
                  >
                    <List size={19} />
                    <span>Elenco</span>
                  </button>
                )}
                <button
                  aria-label={wide ? "Riduci" : "Schermo intero"}
                  onClick={toggle}
                >
                  {wide ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
              </aside>
            </section>
            <div
              className="scene"
              style={{ transformOrigin: origin }}
              key={view.id + node.data.id}
            >
              {!node.value ? (
                <div className="empty">
                  Nessuna birra trovata
                  <button onClick={() => apply(new FormData())}>
                    Azzera filtri
                  </button>
                </div>
              ) : beer ? (
                <article className="leaf" style={appearance(node).style}>
                  <GenerativePattern
                    motif={appearance(node).motif}
                    seed={node.data.id}
                  />
                  <small>
                    {kind === "demo" ? "BIRRA DIMOSTRATIVA" : "BIRRA"}
                  </small>
                  <h2>{beer.declaredStyle ?? "Stile da identificare"}</h2>
                  <p>
                    {beer.breweries.join(" × ") || "Birrificio da identificare"}
                  </p>
                  <p>{beer.source}</p>
                </article>
              ) : (
                <view.Component node={node} open={open} />
              )}
            </div>
            <footer>
              {node.parent ? (
                <button
                  className="back"
                  aria-label={"Torna a " + node.parent.data.name}
                  onClick={() => open(node.parent!)}
                >
                  <ArrowLeft size={17} />
                  <span>Torna a {node.parent.data.name}</span>
                </button>
              ) : (
                <span className="caption">
                  <Info size={16} />
                  {view.description}
                </span>
              )}
              <aside>
                <Filters records={records} params={params} apply={apply} />
                <label className="selector">
                  <PanelsTopLeft size={17} />
                  <select
                    aria-label="Visualizzazione"
                    value={view.id}
                    onChange={(e) => {
                      params.set("view", e.target.value);
                      navigate(params);
                    }}
                  >
                    {Object.values(registry).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title}
                      </option>
                    ))}
                  </select>
                </label>
              </aside>
            </footer>
            <dialog ref={dialog} aria-label="Elenco">
              <section>
                Elenco
                <button
                  aria-label="Chiudi"
                  onClick={() => dialog.current?.close()}
                >
                  <X />
                </button>
              </section>
              {node.children?.map((n) => (
                <button key={n.data.id} onClick={() => open(n)}>
                  {n.data.name} {n.data.beer ? "" : " · " + n.value}
                  <ChevronRight size={16} />
                </button>
              ))}
            </dialog>
          </>
        )}
      </main>
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
root.render(<p role="status">Caricamento archivio…</p>);
loadDataset(import.meta.env.VITE_DATASET_URL)
  .then((data) => root.render(<App {...data} />))
  .catch(() =>
    root.render(
      <article role="alert">
        Archivio non disponibile. Verifica il file JSON e i riferimenti tra i
        dati.<button onClick={() => location.reload()}>Riprova</button>
      </article>,
    ),
  );
