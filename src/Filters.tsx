import { useRef } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { Beer } from "./engine";
export const fields = ["q", "type", "brewery", "tag", "stock"];
export function Filters({
  records,
  params,
  apply,
}: {
  records: Beer[];
  params: URLSearchParams;
  apply: (f: FormData) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const options = (key: "tags" | "producers") =>
    Array.from(new Set(records.flatMap((b) => b[key])))
      .sort()
      .map((v) => <option key={v}>{v}</option>);
  const active = fields.filter((k) => params.get(k)).length;
  return (
    <>
      <button
        className={active ? "active" : ""}
        aria-label="Filtri"
        onClick={() => ref.current?.showModal()}
      >
        <SlidersHorizontal size={17} /> {active || "Filtri"}
      </button>
      <dialog
        onClose={(e) => e.currentTarget.querySelector("form")?.reset()}
        aria-label="Filtra archivio"
        ref={ref}
      >
        <section>
          Filtri
          <button
            aria-label="Chiudi filtri"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </section>
        <form
          key={params.toString()}
          onSubmit={(e) => {
            e.preventDefault();
            ref.current?.close();
            apply(new FormData(e.currentTarget));
          }}
        >
          <label>
            Cerca nell’archivio
            <input
              name="q"
              type="search"
              defaultValue={params.get("q") ?? ""}
              placeholder="Birra, sidro, stile o sinonimo"
            />
          </label>
          <label>
            Bevanda
            <select
              aria-label="Bevanda"
              name="type"
              defaultValue={params.get("type") ?? ""}
            >
              <option value="">Birre e sidri</option>
              <option value="beer">Solo birre</option>
              <option value="cider">Solo sidri</option>
            </select>
          </label>
          <label>
            Produttore
            <select
              aria-label="Produttore"
              name="brewery"
              defaultValue={params.get("brewery") ?? ""}
            >
              <option value="">Tutti</option>
              {options("producers")}
            </select>
          </label>
          <label>
            Tag
            <select
              aria-label="Tag"
              name="tag"
              defaultValue={params.get("tag") ?? ""}
            >
              <option value="">Tutti</option>
              {options("tags")}
            </select>
          </label>
          <label>
            Disponibilità
            <select
              aria-label="Disponibilità"
              name="stock"
              defaultValue={params.get("stock") ?? ""}
            >
              <option value="">Tutte</option>
              <option value="true">Disponibile</option>
              <option value="false">Non disponibile</option>
              <option value="null">Non verificata</option>
            </select>
          </label>
          <section>
            <button
              type="button"
              onClick={() => {
                ref.current?.close();
                apply(new FormData());
              }}
            >
              Azzera
            </button>
            <button className="active">Applica</button>
          </section>
        </form>
      </dialog>
    </>
  );
}
