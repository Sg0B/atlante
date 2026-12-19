import { expect, test } from "vitest";
import { historyEntry } from "./history";

const base = { id: 1, createdAt: "2026-12-18T23:00:00.000Z", username: null };
const tally = (created = 0, updated = 0, unchanged = 0) => ({
  created,
  updated,
  unchanged,
});
// Forme esatte scritte in produzione prima di HOTFIX-01 (senza `operation`).
const legacyImport = {
  dryRun: false,
  kind: "catalog",
  counts: {
    producers: tally(120),
    tags: tally(3),
    taxonomy: tally(85),
    synonyms: tally(10),
    drinks: tally(497),
  },
  possibleDuplicates: [{ ids: ["a", "b"], name: "Doppia" }],
  total: { beer: 474, cider: 23 },
  upgraded: false,
};
const legacyChanges = {
  plan: "DATA-03",
  changed: 57,
  taxonomyAdded: 13,
  tagsAdded: 1,
  conflicts: 0,
};

test("import iniziale scritto prima di HOTFIX-01", () => {
  expect(historyEntry(base, JSON.stringify(legacyImport))).toEqual({
    ...base,
    operation: "import",
    kind: "catalog",
    upgraded: false,
    counts: { drinks: tally(497), producers: tally(120) },
    total: { beer: 474, cider: 23 },
    possibleDuplicates: 1,
  });
});

test("piano DATA-03 scritto prima di HOTFIX-01: nessun counts, riconosciuto dal piano", () => {
  expect(historyEntry(base, JSON.stringify(legacyChanges))).toEqual({
    ...base,
    operation: "changes",
    plan: "DATA-03",
    changed: 57,
    taxonomyAdded: 13,
    tagsAdded: 1,
    conflicts: 0,
    total: null,
  });
});

test("righe nuove con operation e totale dopo le modifiche", () => {
  const e = historyEntry(
    base,
    JSON.stringify({
      operation: "changes",
      ...legacyChanges,
      total: { beer: 474, cider: 23 },
    }),
  );
  expect(e).toMatchObject({ operation: "changes", total: { beer: 474 } });
  expect(
    historyEntry(
      base,
      JSON.stringify({ operation: "import", ...legacyImport }),
    ),
  ).toMatchObject({ operation: "import", total: { cider: 23 } });
});

test("dati mancanti o illeggibili: voce sconosciuta, nessun numero inventato", () => {
  for (const summary of [
    "{non json",
    "null",
    "42",
    "[]",
    "{}",
    JSON.stringify({ counts: {} }),
    JSON.stringify({ counts: { drinks: { created: 1 } } }),
    JSON.stringify({ plan: "X", changed: "57" }),
    JSON.stringify({ operation: "altro", counts: legacyImport.counts }),
  ])
    expect(historyEntry(base, summary)).toEqual({
      ...base,
      operation: "unknown",
    });
});

test("import incompleto ma con i conteggi delle voci: si mostra ciò che c'è", () => {
  expect(
    historyEntry(base, JSON.stringify({ counts: { drinks: tally(1, 2, 3) } })),
  ).toEqual({
    ...base,
    operation: "import",
    kind: null,
    upgraded: false,
    counts: { drinks: tally(1, 2, 3), producers: null },
    total: null,
    possibleDuplicates: 0,
  });
});
