import Papa from "papaparse";
import { identity } from "../engine";
import { check } from "./validate";
import type { ArchiveFile } from "./schema";
/** Intestazione CSV v1 (Sprint 05): solo birre e birrifici, convertita in v2. */
export const columnsV1 =
  "version,kind,entity,id,name,parentId,alias,taxonomyId,breweryIds,tagIds,declaredStyle,source,status,availability";
/** Intestazione CSV v2: birre e sidri, produttori generici. */
export const columns =
  "version,kind,entity,id,name,type,parentId,beverageType,alias,taxonomyId,producerIds,tagIds,declaredStyle,source,status,availability";
const specs = {
  "1": {
    header: columnsV1,
    fields: {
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
    } as Record<string, string[]>,
  },
  "2": {
    header: columns,
    fields: {
      producers: ["id", "name", "type"],
      tags: ["id", "name"],
      taxonomy: ["id", "name", "parentId", "beverageType"],
      synonyms: ["alias", "taxonomyId"],
      drinks: [
        "id",
        "name",
        "beverageType",
        "taxonomyId",
        "producerIds",
        "tagIds",
        "declaredStyle",
        "source",
        "status",
        "availability",
      ],
    } as Record<string, string[]>,
  },
};
const lists = ["breweryIds", "producerIds", "tagIds"];
const nullable = ["declaredStyle", "taxonomyId", "parentId"];
function csv(text: string, errors: string[], rows: Map<string, number>) {
  const parsed = Papa.parse<string[]>(text, {
    delimiter: ",",
    skipEmptyLines: true,
  });
  for (const error of parsed.errors)
    errors.push(`CSV · record ${(error.row ?? 0) + 1} · ${error.message}`);
  const [header, ...lines] = parsed.data;
  const spec = Object.values(specs).find((s) => header?.join(",") === s.header);
  if (!spec)
    throw Error(
      "Intestazione CSV errata. Richiesta " + columns + " (v2) oppure " + columnsV1 + " (v1)",
    );
  if (!lines.length) throw Error("CSV senza record");
  const tables = Object.fromEntries(
    Object.keys(spec.fields).map((k) => [k, [] as unknown[]]),
  );
  const [version, kind] = lines[0];
  lines.forEach((line, i) => {
    const row = i + 2;
    const fail = (message: string) =>
      errors.push(`CSV · record ${row} · ${message}`);
    if (line.length !== header.length) return fail("Numero di colonne errato");
    if (line[0] !== version || line[1] !== kind)
      return fail("Versione o tipo non uniforme");
    const table = line[2];
    if (!Object.hasOwn(spec.fields, table)) return fail("Entità sconosciuta");
    const obj: Record<string, unknown> = {};
    header.forEach((key, j) => {
      if (j < 3) return;
      const v = line[j];
      if (!spec.fields[table].includes(key)) {
        if (v !== "") fail("Campo non previsto " + key);
        return;
      }
      if (lists.includes(key)) obj[key] = v ? v.split("|") : [];
      else if (key === "availability")
        obj[key] =
          v === "" ? null : v === "true" ? true : v === "false" ? false : v;
      else if (nullable.includes(key)) obj[key] = v === "" ? null : v;
      // Sui nodi figli beverageType resta assente: lo ereditano dalla radice.
      else if (key === "beverageType" && table === "taxonomy" && v === "") return;
      else obj[key] = v;
    });
    rows.set(table + "." + tables[table].length, row);
    tables[table].push(obj);
  });
  return { version: Number(version) || version, kind, ...tables };
}
export interface Preview {
  errors: string[];
  warnings: string[];
  file?: ArchiveFile;
  /** true se il file era v1 ed è stato convertito in v2. */
  upgraded?: boolean;
}
export function preview(text: string, format: "csv" | "json"): Preview {
  const errors: string[] = [],
    warnings: string[] = [],
    rows = new Map<string, number>();
  try {
    const source = text.replace(/^\uFEFF/, "");
    const raw =
      format === "csv" ? csv(source, errors, rows) : JSON.parse(source);
    const result = check(raw);
    if (!result.success) {
      for (const issue of result.issues) {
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
    const table = result.upgraded ? "beers" : "drinks";
    const seen = new Map<string, string>();
    file.drinks.forEach((b, i) => {
      const key = identity(b);
      const where = rows.has(table + "." + i)
        ? "Record " + rows.get(table + "." + i)
        : table + "." + i;
      if (seen.has(key))
        warnings.push(
          `${where} · Possibile duplicato ${b.id} / ${seen.get(key)} · ${b.name}`,
        );
      else seen.set(key, b.id);
      if (
        !b.producerIds.length ||
        !b.taxonomyId ||
        !b.declaredStyle ||
        b.status !== "identificata"
      )
        warnings.push(`${where} · Dati parziali · ${b.name}`);
    });
    return { file, warnings, errors, upgraded: result.upgraded };
  } catch (e) {
    return {
      errors: [...errors, e instanceof Error ? e.message : "File non valido"],
      warnings,
    };
  }
}
/** Esporta un archivio v2 nel CSV v2 documentato; reimportandolo si ottiene lo stesso archivio. */
export function toCsv(file: ArchiveFile) {
  const head = columns.split(",");
  const rows: string[][] = [head];
  const add = (entity: string, values: Record<string, unknown>) =>
    rows.push(
      head.map((key, i) => {
        if (i === 0) return String(file.version);
        if (i === 1) return file.kind;
        if (i === 2) return entity;
        const v = values[key];
        if (v === undefined || v === null) return "";
        return Array.isArray(v) ? v.join("|") : String(v);
      }),
    );
  file.producers.forEach((p) => add("producers", p));
  file.tags.forEach((t) => add("tags", t));
  file.taxonomy.forEach((t) => add("taxonomy", t));
  file.synonyms.forEach((s) => add("synonyms", s));
  file.drinks.forEach((d) => add("drinks", d));
  return Papa.unparse(rows, { newline: "\n" }) + "\n";
}
