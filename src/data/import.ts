import Papa from "papaparse";
import { identity } from "../engine";
import { validate } from "./validate";
import type { ArchiveFile } from "./schema";
export const columns =
  "version,kind,entity,id,name,parentId,alias,taxonomyId,breweryIds,tagIds,declaredStyle,source,status,availability";
const fields = {
  breweries: ["id", "name"],
  tags: ["id", "name"],
  taxonomy: ["id", "name", "parentId"],
  synonyms: ["alias", "taxonomyId"],
  beers: [
    "id",
    "name",
    "taxonomyId",
    "breweryIds",
    "tagIds",
    "declaredStyle",
    "source",
    "status",
    "availability",
  ],
};
type Table = keyof typeof fields;
function csv(text: string, errors: string[], rows: Map<string, number>) {
  const parsed = Papa.parse<string[]>(text, {
    delimiter: ",",
    skipEmptyLines: true,
  });
  for (const error of parsed.errors)
    errors.push(`CSV · record ${(error.row ?? 0) + 1} · ${error.message}`);
  const [header, ...lines] = parsed.data;
  if (
    header?.length !== columns.split(",").length ||
    header.join(",") !== columns
  )
    throw Error("Intestazione CSV errata. Richiesta " + columns);
  if (!lines.length) throw Error("CSV senza record");
  const tables = {
    beers: [],
    breweries: [],
    tags: [],
    taxonomy: [],
    synonyms: [],
  } as Record<Table, unknown[]>;
  const [version, kind] = lines[0];
  lines.forEach((line, i) => {
    const row = i + 2;
    const fail = (message: string) =>
      errors.push(`CSV · record ${row} · ${message}`);
    if (line.length !== header.length) return fail("Numero di colonne errato");
    if (line[0] !== version || line[1] !== kind)
      return fail("Versione o tipo non uniforme");
    const table = line[2] as Table;
    if (!Object.hasOwn(fields, table)) return fail("Entità sconosciuta");
    const obj: Record<string, unknown> = {};
    header.forEach((key, j) => {
      if (j < 3) return;
      const v = line[j];
      if (!fields[table].includes(key)) {
        if (v !== "") fail("Campo non previsto " + key);
        return;
      }
      if (key === "breweryIds" || key === "tagIds")
        obj[key] = v ? v.split("|") : [];
      else if (key === "availability")
        obj[key] =
          v === "" ? null : v === "true" ? true : v === "false" ? false : v;
      else if (["declaredStyle", "taxonomyId", "parentId"].includes(key))
        obj[key] = v === "" ? null : v;
      else obj[key] = v;
    });
    rows.set(table + "." + tables[table].length, row);
    tables[table].push(obj);
  });
  return { version: version === "1" ? 1 : version, kind, ...tables };
}
export interface Preview {
  errors: string[];
  warnings: string[];
  file?: ArchiveFile;
}
export function preview(text: string, format: "csv" | "json"): Preview {
  const errors: string[] = [],
    warnings: string[] = [],
    rows = new Map<string, number>();
  try {
    const source = text.replace(/^\uFEFF/, "");
    const raw =
      format === "csv" ? csv(source, errors, rows) : JSON.parse(source);
    const result = validate.safeParse(raw);
    if (!result.success) {
      for (const issue of result.error.issues) {
        const row = rows.get(issue.path.slice(0, 2).join("."));
        errors.push(
          (row ? "CSV · record " + row + " · " : "") +
            (issue.path.join(".") || "Archivio") +
            " · " +
            issue.message,
        );
      }
    }
    if (!result.success || errors.length) return { errors, warnings };
    const file = result.data;
    const seen = new Map<string, string>();
    file.beers.forEach((b, i) => {
      const key = identity(b);
      const where = rows.has("beers." + i)
        ? "Record " + rows.get("beers." + i)
        : "beers." + i;
      if (seen.has(key))
        warnings.push(
          `${where} · Possibile duplicato ${b.id} / ${seen.get(key)} · ${b.name}`,
        );
      else seen.set(key, b.id);
      if (
        !b.breweryIds.length ||
        !b.taxonomyId ||
        !b.declaredStyle ||
        b.status !== "identificata"
      )
        warnings.push(`${where} · Dati parziali · ${b.name}`);
    });
    return { file, warnings, errors };
  } catch (e) {
    return {
      errors: [...errors, e instanceof Error ? e.message : "File non valido"],
      warnings,
    };
  }
}
