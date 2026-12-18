import { expect, test } from "vitest";
import demo from "./demo.json";
import { classify, fold } from "./classify";
import type { ArchiveFile } from "./schema";
const archive = demo as ArchiveFile;
const id = (name: string) => archive.taxonomy.find((t) => t.name === name)!.id;

test("normalizza accenti, maiuscole e punteggiatura", () =>
  expect(fold("  Bière—Brut!  ")).toBe("biere brut"));

test("corrispondenza esatta univoca: certa", () => {
  expect(classify("american ipa", "beer", archive)).toMatchObject({
    confidence: "certa",
    taxonomyId: id("American IPA"),
  });
  expect(classify("Pils", "beer", archive).confidence).toBe("certa");
});

test("termine contenuto: probabile, vince il più lungo", () => {
  const r = classify("West Coast IPA", "beer", archive);
  expect(r).toMatchObject({ confidence: "probabile", taxonomyId: id("IPA") });
  expect(classify("Imperial Double IPA", "beer", archive).taxonomyId).toBe(
    id("Double IPA"),
  );
});

test("sinonimi e ambiguità", () => {
  const withAlias: ArchiveFile = {
    ...archive,
    synonyms: [
      ...archive.synonyms,
      { alias: "Weizen", taxonomyId: id("Saison") },
      { alias: "Weizen", taxonomyId: id("Pils") },
    ],
  };
  expect(classify("Cidre", "cider", withAlias)).toMatchObject({
    confidence: "certa",
    taxonomyId: id("Sidri"),
  });
  const r = classify("weizen", "beer", withAlias);
  expect(r.confidence).toBe("incerta");
  expect(r.taxonomyId).toBeNull();
  expect(r.candidates).toHaveLength(2);
});

test("birre e sidri non si mescolano", () => {
  expect(classify("Sidro secco", "beer", archive).confidence).toBe("nessuna");
  expect(classify("Sidro secco", "cider", archive).taxonomyId).toBe(
    id("Sidro secco"),
  );
  expect(classify("IPA", "cider", archive).confidence).toBe("nessuna");
  expect(classify(null, "beer", archive).confidence).toBe("nessuna");
});
