import {
  pathV1,
  schema,
  schemaV1,
  upgrade,
  type ArchiveFile,
} from "./schema";
import { unknown } from "../engine";
export const validate = schema.superRefine((data, ctx) => {
  function issue(path: (string | number)[], message: string) {
    ctx.addIssue({ code: "custom", path, message });
  }
  for (const key of ["drinks", "producers", "taxonomy", "tags"] as const) {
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
    if (start.parentId === null && !start.beverageType)
      issue(["taxonomy", i, "beverageType"], "Radice senza beverageType");
    if (start.parentId !== null && start.beverageType)
      issue(
        ["taxonomy", i, "beverageType"],
        "beverageType ammesso solo sulle radici",
      );
    const key = JSON.stringify(path);
    if (paths.has(key)) issue(["taxonomy", i, "name"], "Percorso duplicato");
    if (path[0] === unknown)
      issue(
        ["taxonomy", i, "name"],
        "Nome riservato ai record senza classificazione",
      );
    paths.add(key);
  });
  const root = (id: string) => {
    let node = tax.get(id);
    for (let i = 0; node?.parentId && i < 3; i++) node = tax.get(node.parentId);
    return node;
  };
  const producers = new Set(data.producers.map((x) => x.id)),
    tags = new Set(data.tags.map((x) => x.id));
  data.synonyms.forEach((s, i) => {
    if (!tax.has(s.taxonomyId))
      issue(["synonyms", i, "taxonomyId"], "Nodo assente " + s.taxonomyId);
  });
  data.drinks.forEach((b, i) => {
    if (b.taxonomyId !== null && !tax.has(b.taxonomyId))
      issue(["drinks", i, "taxonomyId"], "Nodo assente " + b.taxonomyId);
    const family = b.taxonomyId === null ? undefined : root(b.taxonomyId);
    if (family?.beverageType && family.beverageType !== b.beverageType)
      issue(
        ["drinks", i, "taxonomyId"],
        `Tassonomia ${family.beverageType} per una bevanda ${b.beverageType}`,
      );
    for (const key of ["producerIds", "tagIds"] as const) {
      const ids = key === "producerIds" ? producers : tags;
      b[key].forEach((id, j) => {
        if (!ids.has(id))
          issue(["drinks", i, key, j], "Riferimento assente " + id);
      });
    }
    if (
      data.kind === "catalog" &&
      (b.id.startsWith("demo-") ||
        b.id.startsWith("synthetic-") ||
        b.source === "Fixture sintetica v1")
    )
      issue(["drinks", i, "source"], "Record di prova vietato nel catalogo");
  });
});

export interface Issue {
  path: PropertyKey[];
  message: string;
}
export type Checked =
  | { success: true; data: ArchiveFile; upgraded: boolean }
  | { success: false; issues: Issue[] };

/**
 * Valida un archivio v2 oppure converte un v1 e lo valida.
 * Per i file v1 i percorsi degli errori usano i nomi originali (beers, breweries).
 */
export function check(raw: unknown): Checked {
  const v1 =
    typeof raw === "object" && raw !== null && "version" in raw
      ? raw.version === 1
      : false;
  if (v1) {
    const old = schemaV1.safeParse(raw);
    if (!old.success) return { success: false, issues: old.error.issues };
    const result = validate.safeParse(upgrade(old.data));
    return result.success
      ? { success: true, data: result.data, upgraded: true }
      : {
          success: false,
          issues: result.error.issues.map((i) => ({
            path: pathV1(i.path),
            message: i.message,
          })),
        };
  }
  const result = validate.safeParse(raw);
  return result.success
    ? { success: true, data: result.data, upgraded: false }
    : { success: false, issues: result.error.issues };
}
