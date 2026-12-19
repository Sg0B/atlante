import { z } from "zod";

/**
 * Storico del Laboratorio (tabella import_runs). Ogni riga conserva il riepilogo
 * JSON dell'operazione che l'ha scritta, e le operazioni non hanno la stessa forma:
 * - import di un archivio (Sprint 06): { kind, counts, total, possibleDuplicates, upgraded };
 * - piano di modifiche `changes --apply` (DATA-03): { plan, changed, taxonomyAdded, tagsAdded, conflicts }.
 * Le righe già scritte non si toccano: questo modulo le legge tutte, comprese quelle
 * senza `operation` (scritte prima di HOTFIX-01) o incomplete.
 */

const count = z.number().int().nonnegative();
const tally = z.object({ created: count, updated: count, unchanged: count });
const total = z.object({ beer: count, cider: count });

const importSummary = z.object({
  kind: z.string().optional(),
  upgraded: z.boolean().optional(),
  counts: z
    .object({ drinks: tally, producers: tally.optional() })
    .passthrough(),
  total: total.optional(),
  possibleDuplicates: z.array(z.unknown()).optional(),
});

const changesSummary = z.object({
  plan: z.string(),
  changed: count,
  taxonomyAdded: count,
  tagsAdded: count,
  conflicts: count,
  total: total.optional(),
});

interface Base {
  id: number;
  createdAt: string;
  username: string | null;
}
export interface ImportEntry extends Base {
  operation: "import";
  kind: string | null;
  upgraded: boolean;
  counts: {
    drinks: z.infer<typeof tally>;
    producers: z.infer<typeof tally> | null;
  };
  total: z.infer<typeof total> | null;
  possibleDuplicates: number;
}
export interface ChangesEntry extends Base {
  operation: "changes";
  plan: string;
  changed: number;
  taxonomyAdded: number;
  tagsAdded: number;
  conflicts: number;
  total: z.infer<typeof total> | null;
}
/** Riepilogo illeggibile o incompleto: la riga resta visibile, senza numeri inventati. */
export interface UnknownEntry extends Base {
  operation: "unknown";
}
export type HistoryEntry = ImportEntry | ChangesEntry | UnknownEntry;

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Converte una riga di import_runs nella voce dello storico, qualunque operazione l'abbia scritta. */
export function historyEntry(base: Base, summary: string): HistoryEntry {
  const raw = parse(summary);
  const s =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  // Le righe precedenti a HOTFIX-01 non dichiarano l'operazione: la si riconosce dalla forma.
  const op =
    s.operation ??
    (typeof s.plan === "string" ? "changes" : "counts" in s ? "import" : null);
  if (op === "changes") {
    const c = changesSummary.safeParse(s);
    if (c.success)
      return {
        ...base,
        operation: "changes",
        plan: c.data.plan,
        changed: c.data.changed,
        taxonomyAdded: c.data.taxonomyAdded,
        tagsAdded: c.data.tagsAdded,
        conflicts: c.data.conflicts,
        total: c.data.total ?? null,
      };
  }
  if (op === "import") {
    const i = importSummary.safeParse(s);
    if (i.success)
      return {
        ...base,
        operation: "import",
        kind: i.data.kind ?? null,
        upgraded: Boolean(i.data.upgraded),
        counts: {
          drinks: i.data.counts.drinks,
          producers: i.data.counts.producers ?? null,
        },
        total: i.data.total ?? null,
        possibleDuplicates: i.data.possibleDuplicates?.length ?? 0,
      };
  }
  return { ...base, operation: "unknown" };
}
