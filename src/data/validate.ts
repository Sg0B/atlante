import { schema } from "./schema";
import { unknown } from "../engine";
export const validate = schema.superRefine((data, ctx) => {
  function issue(path: (string | number)[], message: string) {
    ctx.addIssue({ code: "custom", path, message });
  }
  for (const key of ["beers", "breweries", "taxonomy", "tags"] as const) {
    const ids = new Map<string, number>();
    data[key].forEach(({ id }, i) => {
      if (ids.has(id))
        issue(
          [key, i, "id"],
          `ID duplicato "${id}" (prima voce ${ids.get(id)! + 1})`,
        );
      else ids.set(id, i);
    });
  }
  const tax = new Map(data.taxonomy.map((t) => [t.id, t]));
  const paths = new Set<string>();
  data.taxonomy.forEach((start, i) => {
    const path: string[] = [];
    let node: typeof start | undefined = start;
    const seen = new Set<string>();
    while (node) {
      if (seen.has(node.id)) {
        issue(["taxonomy", i, "parentId"], "Ciclo nella tassonomia");
        return;
      }
      if (path.length >= 3) {
        issue(["taxonomy", i, "parentId"], "Massimo tre livelli");
        return;
      }
      seen.add(node.id);
      path.unshift(node.name);
      if (node.parentId === null) break;
      const id: string = node.parentId;
      node = tax.get(id);
      if (!node) {
        issue(["taxonomy", i, "parentId"], "Genitore assente " + id);
        return;
      }
    }
    const key = JSON.stringify(path);
    if (paths.has(key)) issue(["taxonomy", i, "name"], "Percorso duplicato");
    if (path[0] === unknown)
      issue(
        ["taxonomy", i, "name"],
        "Nome riservato ai record senza classificazione",
      );
    paths.add(key);
  });
  const breweries = new Set(data.breweries.map((x) => x.id)),
    tags = new Set(data.tags.map((x) => x.id));
  data.synonyms.forEach((s, i) => {
    if (!tax.has(s.taxonomyId))
      issue(["synonyms", i, "taxonomyId"], "Nodo assente " + s.taxonomyId);
  });
  data.beers.forEach((b, i) => {
    if (b.taxonomyId !== null && !tax.has(b.taxonomyId))
      issue(["beers", i, "taxonomyId"], "Nodo assente " + b.taxonomyId);
    for (const key of ["breweryIds", "tagIds"] as const) {
      const ids = key === "breweryIds" ? breweries : tags;
      b[key].forEach((id, j) => {
        if (!ids.has(id))
          issue(["beers", i, key, j], "Riferimento assente " + id);
      });
    }
    if (
      data.kind === "catalog" &&
      (b.id.startsWith("demo-") ||
        b.id.startsWith("synthetic-") ||
        b.source === "Fixture sintetica v1")
    )
      issue(["beers", i, "source"], "Record di prova vietato nel catalogo");
  });
});
