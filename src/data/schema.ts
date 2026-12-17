import { z } from "zod";
const text = z.string().trim().min(1);
const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
const item = z.strictObject({ id, name: text });
export const schema = z.strictObject({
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
      declaredStyle: z.string().regex(/\S/).nullable(),
      source: text,
      status: z.enum(["identificata", "parziale", "da identificare"]),
      availability: z.boolean().nullable(),
    })
    .array(),
});
export type ArchiveFile = z.infer<typeof schema>;
