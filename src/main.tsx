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
import { BeerCard, BreweryCard, Share, SearchArchive } from "./Archive";
import { daily } from "./public";

function shortName(id: string) {
  return (
    (
      { radial: "Radiale", bubbles: "Bolle", packing: "Cerchi" } as Record<
        string,
        string
      >
    )[id] ?? registry[id].title
  );
}
const route = location.pathname.replace(/\/$/, "");
const live = route === "/live",
  admin = route === "/admin";
function App({ records, kind, breweries }: Dataset) {
  const all = useMemo(() => createAtlas(records), [records]);
  const [today, refresh] = useState(() => daily(new Date()));
  useEffect(() => {
    const timer = setInterval(() => refresh(daily(new Date())), 30000);
    return () => clearInterval(timer);
  }, []);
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
  const producer = breweries.find((b) => b.id === params.get("maker"));
  const associated = producer
    ? records.filter((b) => b.breweryIds.includes(producer.id))
    : [];
  const invalid =
    (!!params.get("maker") && !producer) ||
    (!!params.get("n") && node === atlas.root && params.get("n") !== "atlas");
  const manual =
    Object.values(registry).find((v) => v.id === params.get("view")) ??
    (live ? registry.treemap : undefined);
  const view = manual ?? today;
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
    params.delete("maker");
    if (n.depth) params.set("n", n.data.id);
    else params.delete("n");
    navigate(params, point);
  }
  function maker(id: string) {
    params.delete("n");
    params.set("maker", id);
    navigate(params);
  }
  function show(n: Branch) {
    if (!atlas.resolve(n.data.id).depth)
      fields.forEach((k) => params.delete(k));
    open(n);
  }
  function apply(f: FormData) {
    params.delete("maker");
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
        !document.querySelector("dialog[open]") &&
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
            {(producer || invalid) && (
              <div className="trail">
                <div>
                  <button onClick={() => open(atlas.root)}>Indice</button>
                  <ChevronRight size={14} />
                  {producer ? "Birrificio" : "Link non disponibile"}
                </div>
              </div>
            )}
            {!producer && !invalid && node.depth > 0 && (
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
                  {invalid
                    ? "Voce non disponibile"
                    : (producer?.name ??
                      (node.depth ? node.data.name : "Famiglie birrarie"))}
                </h1>
                {!invalid && !producer && !beer && (
                  <p>
                    {node.value} {node.value === 1 ? "birra" : "birre"}
                  </p>
                )}{" "}
              </div>
              <aside>
                {wide && <b>{badge}</b>}
                <SearchArchive
                  root={all.root}
                  breweries={breweries}
                  open={show}
                  maker={maker}
                />
                {!invalid && !producer && !beer && (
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
              key={view.id + node.data.id + producer?.id}
            >
              {invalid ? (
                <div className="empty">
                  La voce è assente o esclusa dai filtri.
                  <button
                    onClick={() =>
                      navigate(new URLSearchParams({ view: view.id }))
                    }
                  >
                    Torna all’atlante
                  </button>
                </div>
              ) : producer ? (
                <BreweryCard
                  maker={producer}
                  beers={associated}
                  choose={(id) => show(all.resolve("beer/" + id))}
                />
              ) : !records.length ? (
                <div className="empty">
                  L’archivio non contiene ancora birre.
                </div>
              ) : !node.value ? (
                <div className="empty">
                  Nessuna birra trovata
                  <button onClick={() => apply(new FormData())}>
                    Azzera filtri
                  </button>
                </div>
              ) : beer ? (
                <BeerCard node={node} kind={kind} maker={maker} />
              ) : (
                <view.Component node={node} open={open} />
              )}
            </div>
            <footer>
              {producer || invalid ? (
                <button
                  className="back"
                  aria-label="Torna all’indice"
                  onClick={() => open(atlas.root)}
                >
                  <ArrowLeft size={17} />
                  <span>Indice</span>
                </button>
              ) : node.parent ? (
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
                <Share view={view.id} />
                <Filters records={records} params={params} apply={apply} />
                <label className="selector">
                  <select
                    aria-label="Visualizzazione"
                    title={(manual ? "" : "Atlante del giorno · ") + view.title}
                    value={manual?.id ?? ""}
                    onChange={(e) => {
                      if (e.target.value) params.set("view", e.target.value);
                      else params.delete("view");
                      navigate(params);
                    }}
                  >
                    {!live && (
                      <option value="">Oggi · {shortName(today.id)}</option>
                    )}
                    {Object.values(registry).map((v) => (
                      <option title={v.title} key={v.id} value={v.id}>
                        {shortName(v.id)}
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
