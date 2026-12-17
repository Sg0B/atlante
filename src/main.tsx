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
import { demo } from "./data/demo";
import { registry } from "./visualizations";
import { GenerativePattern } from "./design/GenerativePattern";
import { appearance } from "./design/theme";
const atlas = createAtlas(demo);
const route = location.pathname.replace(/\/$/, "");
const live = route === "/live",
  admin = route === "/admin";
const current = () =>
  atlas.resolve(new URLSearchParams(location.search).get("n") ?? "");
function App() {
  const [node, set] = useState(current),
    [wide, expand] = useState(false);
  const [origin, anchor] = useState("center");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const view = registry.treemap;
  const beer = node.data.beer;
  function open(n: Branch, point = "center") {
    anchor(point);
    dialog.current?.close();
    if (n === node) return;
    history.pushState(
      null,
      "",
      location.pathname +
        (n.depth ? "?n=" + encodeURIComponent(n.data.id) : ""),
    );
    set(n);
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
      dialog.current?.close();
      anchor("center");
      set(current());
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
            <b>Dati demo</b>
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
                  href={url || "/"}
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
            <b>Dati demo</b>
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
                {wide && <b>Dati demo</b>}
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
              key={node.data.id}
            >
              {beer ? (
                <article className="leaf" style={appearance(node).style}>
                  <GenerativePattern
                    motif={appearance(node).motif}
                    seed={node.data.id}
                  />
                  <small>BIRRA DIMOSTRATIVA</small>
                  <h2>{beer.declaredStyle ?? "Stile da identificare"}</h2>
                  <p>{beer.breweries.join(" × ")}</p>
                  <p>{beer.source}</p>
                </article>
              ) : (
                <view.Component node={node} open={open} />
              )}
            </div>
            <footer>
              {node.parent ? (
                <button onClick={() => open(node.parent!)}>
                  <ArrowLeft size={17} /> Torna a {node.parent.data.name}
                </button>
              ) : (
                <span>
                  <Info size={16} /> L’area indica il numero di birre
                </span>
              )}
              {!beer && (
                <span>
                  <PanelsTopLeft size={17} />
                  {view.title}
                </span>
              )}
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
createRoot(document.getElementById("root")!).render(<App />);
