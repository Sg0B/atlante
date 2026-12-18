import { usePlayer, playlist, seconds, spotlight } from "./live/player";
import { Spotlight } from "./live/Spotlight";
import { watchDataset } from "./live/refresh";
import "./style.css";
import "./live/live.css";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Asterisk,
  Pause,
  Play,
  SkipForward,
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

import { countLabel, createAtlas, type Branch } from "./engine";
import { matches, type Dataset } from "./data/load";
import { Filters, fields } from "./Filters";
import { lazy, Suspense, useMemo } from "react";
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
function App({ records, kind, producers }: Dataset) {
  const all = useMemo(() => createAtlas(records), [records]);
  const [today, refresh] = useState(() => daily(new Date()));
  useEffect(() => {
    if (live) return;
    const timer = setInterval(() => refresh(daily(new Date())), 30000);
    return () => clearInterval(timer);
  }, []);
  const [query, update] = useState(location.search);
  const params = new URLSearchParams(query);
  const player = usePlayer(live, query);
  const atlas = useMemo(() => {
    const q = new URLSearchParams(query);
    return createAtlas(records, (b) => matches(b, q));
  }, [records, query]);
  const selected = atlas.resolve(params.get("n") ?? "");
  const automatic = live && player.started;
  const node =
    automatic && (selected.data.beer || !selected.value)
      ? atlas.root
      : selected;
  const feature = live ? spotlight(player.current, node, producers) : null;
  const [wide, expand] = useState(false);
  const [origin, anchor] = useState("center");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const producer = automatic
    ? undefined
    : producers.find((b) => b.id === params.get("maker"));
  const associated = producer
    ? records.filter((b) => b.producerIds.includes(producer.id))
    : [];
  const invalid =
    !automatic &&
    ((!!params.get("maker") && !producer) ||
      (!!params.get("n") &&
        node === atlas.root &&
        params.get("n") !== "atlas"));
  const manual = live
    ? player.current.view
    : (Object.values(registry).find((v) => v.id === params.get("view")) ??
      undefined);
  const view = manual ?? today;
  const beer = node.data.beer;
  const badge = kind === "demo" ? "Dati demo" : "Archivio";
  function navigate(
    q: URLSearchParams,
    point = "center",
    chosenView = view.id,
  ) {
    if (live) {
      player.restart();
      q.set("view", chosenView);
    }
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
    if (!live) heading.current?.focus({ preventScroll: true });
  }, [node]);
  const trail = atlas.path(node);
  return (
    <div
      className={
        "shell " +
        (wide ? "wide " : "") +
        (live
          ? "live " +
            (player.idle ? "idle " : "") +
            (player.paused ? "paused" : "")
          : "")
      }
    >
      {live && (
        <div className="liveBand" data-view={view.id}>
          <strong>
            <Asterisk /> L’Atlante Birraio di Giacomo
          </strong>
          <span>
            {feature
              ? feature.maker
                ? "Birrificio"
                : "Birra"
              : node.depth
                ? node.data.name
                : shortName(view.id)}
          </span>
          <b>{badge}</b>
        </div>
      )}
      <header>
        <div className="wrap">
          <a className="brand" href="/">
            <Asterisk strokeWidth={4} size={34} />
            <span className="title">
              <span>
                L’Atlante Birraio <em>di Giacomo</em>
              </span>
              <small>Prima edizione · 2026</small>
            </span>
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
            <a href="/admin/import">Verifica JSON o CSV →</a>
            <p>Verifica un archivio prima della pubblicazione.</p>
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
                <h1
                  ref={heading}
                  tabIndex={-1}
                  className={
                    beer && !producer && !invalid ? "quiet" : undefined
                  }
                >
                  {invalid
                    ? "Voce non disponibile"
                    : (producer?.name ??
                      (node.depth ? node.data.name : "Birre e sidri"))}
                </h1>
                {!invalid && !producer && !beer && (
                  <p>{countLabel(node)}</p>
                )}{" "}
              </div>
              <aside>
                {live && (
                  <>
                    <button
                      aria-label={player.paused ? "Riprendi" : "Pausa"}
                      onClick={player.toggle}
                    >
                      {player.paused ? <Play size={19} /> : <Pause size={19} />}
                    </button>
                    <button aria-label="Prossima vista" onClick={player.next}>
                      <SkipForward size={19} />
                    </button>
                  </>
                )}
                {wide && <b>{badge}</b>}
                <SearchArchive
                  root={all.root}
                  producers={producers}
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
              key={
                view.id +
                node.data.id +
                producer?.id +
                (feature?.maker?.id ?? feature?.branch.data.id ?? "")
              }
            >
              {feature ? (
                <Spotlight item={feature} />
              ) : invalid ? (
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
                      navigate(params, "center", e.target.value);
                    }}
                  >
                    {!live && (
                      <option value="">Oggi · {shortName(today.id)}</option>
                    )}
                    {(live ? playlist : Object.values(registry)).map((v) => (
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
function Source() {
  const [data, set] = useState<Dataset>();
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(
    () =>
      watchDataset(
        import.meta.env.VITE_DATASET_URL,
        live ? seconds(import.meta.env.VITE_LIVE_REFRESH, 300, 30) : 0,
        (d) => {
          set(d);
          fail(false);
        },
        () => fail(true),
      ),
    [attempt],
  );
  if (data) return <App {...data} />;
  if (!error) return <p role="status">Caricamento archivio…</p>;
  return (
    <article role="alert">
      Archivio non disponibile. Verifica il file JSON e i riferimenti tra i
      dati.
      <button
        onClick={() => {
          fail(false);
          retry((i) => i + 1);
        }}
      >
        Riprova
      </button>
    </article>
  );
}
const ImportPage = lazy(() =>
  import("./ImportPage").then((m) => ({ default: m.ImportPage })),
);
// Il Laboratorio Birraio è un chunk separato: il pubblico non lo scarica.
const Lab = lazy(() => import("./admin/Lab").then((m) => ({ default: m.Lab })));
createRoot(document.getElementById("root")!).render(
  route === "/admin/import" ? (
    <Suspense fallback={<p>Caricamento…</p>}>
      <ImportPage />
    </Suspense>
  ) : admin ? (
    <Suspense fallback={<p>Caricamento…</p>}>
      <Lab />
    </Suspense>
  ) : (
    <Source />
  ),
);
