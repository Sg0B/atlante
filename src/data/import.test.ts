import { test, expect, vi } from "vitest";
import { columns, preview } from "./import";
import { parseDataset, loadDataset } from "./load";
import demo from "./demo.json";
import csv from "../../docs/demo-import.csv?raw";
import csvV1 from "../../docs/demo-import-v1.csv?raw";
test("CSV documentato, BOM, collaborazione, sinonimo e stile verbatim", () => {
  const result = preview(
    "\uFEFF" +
      csv
        .replace(",American IPA,Fixture", ',"  IPA, ""A""  ",Fixture')
        .replaceAll("\n", "\r\n"),
    "csv",
  );
  expect(result.errors).toEqual([]);
  const beer = parseDataset(result.file).records[0];
  expect(beer.declaredStyle).toBe('  IPA, "A"  ');
  expect(beer.producers).toHaveLength(2);
  expect(beer.keywords).toContain("India Pale Ale");
  expect(beer.availability).toBeNull();
});
test("conserva dati sconosciuti senza aggiungere valori", () => {
  const b = {
    ...demo.drinks[0],
    producerIds: [],
    taxonomyId: null,
    declaredStyle: "  Test  ",
    status: "parziale",
  };
  const result = preview(JSON.stringify({ ...demo, drinks: [b] }), "json");
  expect(result.warnings).toHaveLength(1);
  expect(parseDataset(result.file).records[0]).toMatchObject({
    producers: [],
    family: "",
    declaredStyle: "  Test  ",
  });
});
test("identità normalizzata con collaborazioni in ordine diverso", () => {
  const first = demo.drinks[0],
    other = {
      ...first,
      id: "variant",
      name: "  BOSCO  ALTO",
      producerIds: [...first.producerIds].reverse(),
    };
  const r = preview(
    JSON.stringify({
      ...demo,
      drinks: [first, other, { ...other, id: "third", producerIds: ["d1"] }],
    }),
    "json",
  );
  expect(r.warnings).toHaveLength(1);
  expect(r.file?.drinks).toHaveLength(3);
});
test("rileva più riferimenti non validi con posizione CSV", () => {
  const result = preview(csv.replace("d0|d1,ddh", "a|b,c"), "csv");
  expect(result.errors).toHaveLength(3);
  expect(result.errors.every((s) => s.includes("record 12"))).toBe(true);
  expect(result.file).toBeUndefined();
});
test("blocca file malformati e misti", () => {
  for (const bad of [
    columns,
    csv.replace("2,demo", "1,catalog"),
    csv.replace("d0|d1", "d0,d1"),
    csv.replace("2,demo,drinks", "2,demo,xxx"),
    csv.replace("identificata,", "identificata,yes"),
    csv.replace("2,demo,drinks", '"2,demo,drinks'),
    csv.replace(",cider,,secco", ",wine,,secco"),
    csv.replace(",Ale,,,beer", ",Ale,,,"),
  ]) {
    expect(preview(bad, "csv").errors.length).toBeGreaterThan(0);
  }
  expect(preview("{", "json").file).toBeUndefined();
  expect(
    preview(JSON.stringify({ ...demo, kind: "catalog" }), "json").file,
  ).toBeUndefined();
});
test("catalogo e demo non si sostituiscono", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(demo));
  vi.stubEnv("VITE_DATASET_KIND", "catalog");
  try {
    await expect(loadDataset()).rejects.toThrow("URL");
    await expect(loadDataset("/file")).rejects.toThrow("Tipo");
    expect(fetch).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllEnvs();
    fetch.mockRestore();
  }
});

test("CSV e JSON v1 convertiti in v2 con errori sui nomi originali", () => {
  const result = preview(csvV1, "csv");
  expect(result.errors).toEqual([]);
  expect(result.upgraded).toBe(true);
  expect(result.file?.version).toBe(2);
  expect(result.file?.drinks[0]).toMatchObject({
    beverageType: "beer",
    producerIds: ["d0", "d1"],
  });
  expect(result.file?.producers.every((p) => p.type === "brewery")).toBe(true);
  const broken = preview(csvV1.replace("d0|d1,ddh", "d0|zz,ddh"), "csv");
  expect(broken.errors[0]).toMatch(/record 9 · beers\.0\.breweryIds\.1/);
});
test("sidro con tassonomia autonoma e bevande escluse", () => {
  const cider = demo.drinks.find((d) => d.beverageType === "cider")!;
  const beerRoot = demo.taxonomy.find((t) => t.beverageType === "beer")!;
  const misplaced = preview(
    JSON.stringify({
      ...demo,
      drinks: [{ ...cider, taxonomyId: beerRoot.id }],
    }),
    "json",
  );
  expect(misplaced.errors.join()).toMatch(/Tassonomia beer per una bevanda cider/);
  const wine = preview(
    JSON.stringify({ ...demo, drinks: [{ ...cider, beverageType: "wine" }] }),
    "json",
  );
  expect(wine.file).toBeUndefined();
  const records = parseDataset(demo).records;
  expect(records.filter((r) => r.beverageType === "cider")).toHaveLength(4);
});
