import { appearance } from "../design/theme";
import { beverageLabel, countText, producerLabel } from "../engine";
import { GenerativePattern } from "../design/GenerativePattern";
import type { spotlight } from "./player";
export function Spotlight({
  item,
}: {
  item: NonNullable<ReturnType<typeof spotlight>>;
}) {
  const { maker, branch, counts } = item;
  const { style, motif } = appearance(branch);
  const beer = branch.data.beer!;
  const name = maker?.name ?? beer.name;
  return (
    <article
      className="spot"
      style={style}
      data-feature={maker ? "brewery" : "beer"}
    >
      <div className="spotCopy">
        <strong>
          {maker
            ? producerLabel[maker.type]
            : beverageLabel[beer.beverageType].replace(/^./, (c) =>
                c.toUpperCase(),
              )}{" "}
          in primo piano
        </strong>
        <h2
          style={{
            fontSize: `min(14cqw, ${160 / Math.max(...name.split(" ").map((w) => w.length))}cqw, 21cqh)`,
          }}
        >
          {name}
        </h2>
        <div>
          {maker ? (
            <>
              <p>{countText(counts!)} nella selezione</p>
              <small>Tra cui {beer.name}</small>
            </>
          ) : (
            <>
              <p>{beer.declaredStyle ?? "Stile da identificare"}</p>
              <small>
                {beer.producers.join(" × ") || "Produttore da identificare"}
              </small>
            </>
          )}
        </div>
      </div>
      <div className="spotPrint">
        <GenerativePattern seed={maker?.id ?? beer.id} motif={motif} />
      </div>
    </article>
  );
}
