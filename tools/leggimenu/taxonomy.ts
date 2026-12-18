import type { ArchiveFile } from "../../src/data/schema";
import raw from "./taxonomy.json";

export type Taxonomy = Pick<ArchiveFile, "taxonomy" | "synonyms">;

/** Tassonomia proposta per il catalogo reale (birre e sidri), da approvare prima dell'importazione. */
export const proposedTaxonomy: Taxonomy = {
  taxonomy: raw.taxonomy as Taxonomy["taxonomy"],
  synonyms: raw.synonyms,
};
