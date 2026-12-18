import { useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, Search, X, Link2, Check } from "lucide-react";
import type { Dataset } from "./data/load";
import { appearance } from "./design/theme";
import { MotifFill } from "./design/Motif";
import { rgb } from "./design/tokens";
import { availability, google, shareUrl } from "./public";
import {
  beverageLabel,
  countText,
  producerLabel,
  styleLabel,
  type Branch,
  type Beer,
} from "./engine";
type Maker = Dataset["producers"][number];
export function Share({ view }: { view: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, set] = useState(false);
  const url = shareUrl(view);
  return (
    <>
      <button
        aria-label="Condividi"
        onClick={() => {
          set(false);
          ref.current?.showModal();
        }}
      >
        <Link2 size={19} />
      </button>
      <dialog ref={ref} aria-label="Condividi">
        <section>
          Condividi
          <button aria-label="Chiudi link" onClick={() => ref.current?.close()}>
            <X />
          </button>
        </section>
        <input
          aria-label="Link della pagina"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              set(true);
            } catch {
              ref.current?.querySelector("input")?.select();
            }
          }}
        >
          {copied ? (
            <>
              <Check /> Copiato
            </>
          ) : (
            "Copia link"
          )}
        </button>
      </dialog>
    </>
  );
}
export function SearchArchive({
  root,
  producers,
  open,
  maker,
}: {
  root: Branch;
  producers: Maker[];
  open: (n: Branch) => void;
  maker: (id: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, set] = useState("");
  const q = text.trim().toLowerCase();
  const hit = (s: string) => s.toLowerCase().includes(q);
  const [limit, extend] = useState(60);
  const [visible, setVisible] = useState(false);
  const nodes = visible ? root.descendants().slice(1) : [];
  const beers = nodes.filter(
    (n) =>
      n.data.beer &&
      (hit(n.data.name) ||
        (!!q &&
          [n.data.beer.declaredStyle, ...(n.data.beer.keywords ?? [])].some(
            (s) => s && hit(s),
          ))),
  );
  const categories = nodes.filter((n) => !n.data.beer && hit(n.data.name));
  const makers = visible ? producers.filter((m) => hit(m.name)) : [];
  function results(title: string, list: Branch[]) {
    return (
      list.length > 0 && (
        <>
          <h3>{title}</h3>
          {list.slice(0, limit).map((n) => (
            <button
              key={n.data.id}
              onClick={() => {
                ref.current?.close();
                open(n);
              }}
            >
              {n.data.name}
              <small>
                {n.data.beer
                  ? n.data.beer.producers.join(" × ")
                  : n.parent?.data.name}
              </small>
            </button>
          ))}
        </>
      )
    );
  }
  return (
    <>
      <button
        aria-label="Cerca"
        onClick={() => {
          set("");
          setVisible(true);
          ref.current?.showModal();
        }}
      >
        <Search size={19} />
      </button>
      <dialog
        onClose={() => setVisible(false)}
        className="search"
        aria-label="Ricerca"
        ref={ref}
      >
        <section>
          Cerca
          <button
            aria-label="Chiudi ricerca"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </section>
        <input
          autoFocus
          aria-label="Cerca in tutto l’archivio"
          type="search"
          placeholder="Birra, sidro, produttore, famiglia o stile"
          value={text}
          onChange={(e) => {
            extend(60);
            set(e.target.value);
          }}
        />
        <div className="hits" key={q}>
          {makers.length > 0 && (
            <>
              <h3>Produttori</h3>
              {makers.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    ref.current?.close();
                    maker(m.id);
                  }}
                >
                  {m.name}
                  <ArrowUpRight size={17} />
                </button>
              ))}
            </>
          )}
          {results("Famiglie e stili", categories)}
          {results("Birre e sidri", beers)}
          {Math.max(beers.length, categories.length) > limit && (
            <button onClick={() => extend(limit + 100)}>
              Mostra altri risultati
            </button>
          )}
          {!makers.length && !categories.length && !beers.length && (
            <p role="status">Nessun risultato. Prova un altro nome.</p>
          )}
        </div>
      </dialog>
    </>
  );
}
function Google({ terms }: { terms: string[] }) {
  return (
    <a target="_blank" rel="noopener noreferrer" href={google(...terms)}>
      Cerca su Google <ArrowUpRight size={19} />
    </a>
  );
}
export function BeerCard({
  node,
  kind,
  maker,
}: {
  node: Branch;
  kind: Dataset["kind"];
  maker: (id: string) => void;
}) {
  const beer = node.data.beer!;
  const { style, token } = appearance(node);
  // Velo piatto del colore della scheda: il motivo continua, attenuato, sotto le informazioni.
  const [r, g, b] = rgb(token.background);
  const longest = Math.max(...beer.name.split(/\s+/).map((w) => w.length), 4);
  const label = styleLabel(beer);
  return (
    <article className="record" style={style}>
      <div className="sheet">
        <MotifFill token={token} />
        <header style={{ "--chars": longest } as CSSProperties}>
          <small>
            {beverageLabel[beer.beverageType].toUpperCase()}
            {kind === "demo"
              ? " DIMOSTRATIV" + (beer.beverageType === "cider" ? "O" : "A")
              : ""}{" "}
            · {beer.status}
          </small>
          <h2 lang="it">{beer.name}</h2>
          <p className="declared" data-declared={label.declared}>
            {label.text}
          </p>
        </header>
        <div
          className="facts"
          style={{ "--veil": `rgb(${r} ${g} ${b} / 0.78)` } as CSSProperties}
        >
          {beer.producers.map((name, i) => (
            <button
              key={beer.producerIds[i]}
              onClick={() => maker(beer.producerIds[i])}
            >
              {name}
              <ArrowUpRight size={20} />
            </button>
          ))}
          {!beer.producers.length && <p>Produttore da identificare</p>}
          <dl>
            <dt>Classificazione</dt>
            <dd>
              {[beer.family, beer.style, beer.substyle]
                .filter(Boolean)
                .join(" / ") || "Territori inesplorati"}
            </dd>
            <dt>Disponibilità</dt>
            <dd>{availability(beer)}</dd>
            {!beer.declaredStyle && (
              <>
                <dt>Stile dichiarato</dt>
                <dd>Non indicato</dd>
              </>
            )}
            {!!beer.tags.length && (
              <>
                <dt>Tag</dt>
                <dd>{beer.tags.join(" · ")}</dd>
              </>
            )}
          </dl>
          <Google terms={[beer.name, ...beer.producers]} />
          <p className="source">
            <span>Fonte</span> {beer.source}
          </p>
        </div>
      </div>
    </article>
  );
}
export function BreweryCard({
  maker,
  beers,
  choose,
}: {
  maker: Maker;
  beers: Beer[];
  choose: (id: string) => void;
}) {
  return (
    <article className="brew">
      <div>
        <small>{producerLabel[maker.type].toUpperCase()}</small>
        <h2>{beers.length}</h2>
        <p>
          {countText({
            beer: beers.filter((b) => b.beverageType === "beer").length,
            cider: beers.filter((b) => b.beverageType === "cider").length,
          })}{" "}
          associati
        </p>
        <Google terms={[maker.name]} />
      </div>
      <div>
        {beers.length === 0 && <p>Nessuna voce associata.</p>}
        {beers.map((b) => (
          <button key={b.id} onClick={() => choose(b.id)}>
            {b.name}
            <small>{styleLabel(b).text}</small>
            <ArrowUpRight size={16} />
          </button>
        ))}
      </div>
    </article>
  );
}
