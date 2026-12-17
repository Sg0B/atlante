import { test, expect, vi } from "vitest";
import { columns, preview } from "./import";
import { parseDataset, loadDataset } from "./load";
import demo from "./demo.json";
import csv from "../../docs/demo-import.csv?raw";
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
  expect(beer.breweries).toHaveLength(2);
  expect(beer.keywords).toContain("India Pale Ale");
  expect(beer.availability).toBeNull();
});
test("conserva dati sconosciuti senza aggiungere valori", () => {
  const b = {
    ...demo.beers[0],
    breweryIds: [],
    taxonomyId: null,
    declaredStyle: "  Test  ",
    status: "parziale",
  };
  const result = preview(JSON.stringify({ ...demo, beers: [b] }), "json");
  expect(result.warnings).toHaveLength(1);
  expect(parseDataset(result.file).records[0]).toMatchObject({
    breweries: [],
    family: "",
    declaredStyle: "  Test  ",
  });
});
test("identità normalizzata con collaborazioni in ordine diverso", () => {
  const first = demo.beers[0],
    other = {
      ...first,
      id: "variant",
      name: "  BOSCO  ALTO",
      breweryIds: [...first.breweryIds].reverse(),
    };
  const r = preview(
    JSON.stringify({
      ...demo,
      beers: [first, other, { ...other, id: "third", breweryIds: ["d1"] }],
    }),
    "json",
  );
  expect(r.warnings).toHaveLength(1);
  expect(r.file?.beers).toHaveLength(3);
});
test("rileva più riferimenti non validi con posizione CSV", () => {
  const result = preview(csv.replace("d0|d1,ddh", "a|b,c"), "csv");
  expect(result.errors).toHaveLength(3);
  expect(result.errors.every((s) => s.includes("record 9"))).toBe(true);
  expect(result.file).toBeUndefined();
});
test("blocca file malformati e misti", () => {
  for (const bad of [
    columns,
    csv.replace("1,demo", "2,catalog"),
    csv.replace("d0|d1", "d0,d1"),
    csv.replace("1,demo,beers", "1,demo,xxx"),
    csv.replace("identificata,", "identificata,yes"),
    csv.replace("1,demo,beers", '"1,demo,beers'),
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
