import { z } from "zod";
const text = z.string().trim().min(1);
const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
const item = z.strictObject({ id, name: text });
const status = z.enum(["identificata", "parziale", "da identificare"]);
const declaredStyle = z.string().regex(/\S/).nullable();

/** Bevande ammesse nell'Atlante. Non aggiungere altre categorie senza decisione esplicita. */
export const beverageTypes = ["beer", "cider"] as const;
export const producerTypes = ["brewery", "cidery"] as const;
export const beverageType = z.enum(beverageTypes);
export type BeverageType = z.infer<typeof beverageType>;
export type ProducerType = (typeof producerTypes)[number];

/** Contratto v2: birre e sidri, produttori generici. Formato canonico. */
export const schema = z.strictObject({
  version: z.literal(2),
  kind: z.enum(["demo", "catalog"]),
  producers: item.extend({ type: z.enum(producerTypes) }).array(),
  tags: item.array(),
  /** beverageType è obbligatorio sulle radici e vietato sui discendenti, che lo ereditano. */
  taxonomy: item
    .extend({ parentId: id.nullable(), beverageType: beverageType.optional() })
    .array(),
  synonyms: z.strictObject({ alias: text, taxonomyId: id }).array(),
  drinks: item
    .extend({
      beverageType,
      producerIds: id.array(),
      tagIds: id.array(),
      taxonomyId: id.nullable(),
      declaredStyle,
      source: text,
      status,
      availability: z.boolean().nullable(),
    })
    .array(),
});
export type ArchiveFile = z.infer<typeof schema>;

/** Contratto v1 degli Sprint 02-05: solo birre e birrifici. Accettato e convertito. */
export const schemaV1 = z.strictObject({
  version: z.literal(1),
  kind: z.enum(["demo", "catalog"]),
  breweries: item.array(),
  tags: item.array(),
  taxonomy: item.extend({ parentId: id.nullable() }).array(),
  synonyms: z.strictObject({ alias: text, taxonomyId: id }).array(),
  beers: item
    .extend({
      breweryIds: id.array(),
      tagIds: id.array(),
      taxonomyId: id.nullable(),
      declaredStyle,
      source: text,
      status,
      availability: z.boolean().nullable(),
    })
    .array(),
});
export type ArchiveFileV1 = z.infer<typeof schemaV1>;

/** Conversione esplicita v1 → v2: ogni voce è una birra, ogni produttore un birrificio. */
export function upgrade(v1: ArchiveFileV1): ArchiveFile {
  return {
    version: 2,
    kind: v1.kind,
    producers: v1.breweries.map((b) => ({ ...b, type: "brewery" })),
    tags: v1.tags,
    taxonomy: v1.taxonomy.map((t) =>
      t.parentId === null ? { ...t, beverageType: "beer" } : t,
    ),
    synonyms: v1.synonyms,
    drinks: v1.beers.map(({ breweryIds, ...b }) => ({
      id: b.id,
      name: b.name,
      beverageType: "beer",
      producerIds: breweryIds,
      tagIds: b.tagIds,
      taxonomyId: b.taxonomyId,
      declaredStyle: b.declaredStyle,
      source: b.source,
      status: b.status,
      availability: b.availability,
    })),
  };
}

/** Percorsi v2 riportati ai nomi v1 per segnalare gli errori sul file originale. */
export function pathV1(path: PropertyKey[]) {
  const names: Record<string, string> = {
    drinks: "beers",
    producers: "breweries",
    producerIds: "breweryIds",
  };
  return path.map((p) => (typeof p === "string" ? (names[p] ?? p) : p));
}
