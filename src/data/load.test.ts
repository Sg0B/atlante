import { expect, test, vi } from "vitest";
import { z } from "zod";
import raw from "./demo.json";
import jsonSchema from "../../docs/dataset.schema.json";
import { schema } from "./schema";
import { matches, parseDataset, loadDataset } from "./load";
test("schema pubblicato allineato al validatore", () =>
  expect(z.toJSONSchema(schema)).toEqual(jsonSchema));
test("filtra per sinonimo ereditato, tag e birrificio", () => {
  const { records } = parseDataset({
    ...raw,
    synonyms: [{ alias: "alta fermentazione", taxonomyId: raw.taxonomy[0].id }],
  });
  expect(
    records
      .filter((b) =>
        matches(
          b,
          new URLSearchParams(
            "q=alta+fermentazione&tag=DDH&brewery=Orto+di+Carta&stock=null",
          ),
        ),
      )
      .map((b) => b.name),
  ).toEqual(["Bosco Alto"]);
  expect(
    records.filter((b) => matches(b, new URLSearchParams("stock=false"))),
  ).toHaveLength(0);
});
test("rifiuta cicli, identificativi duplicati e riferimenti mancanti", () => {
  for (const bad of [
    { taxonomy: raw.taxonomy.map((t) => ({ ...t, parentId: t.id })) },
    { drinks: [raw.drinks[0], raw.drinks[0]] },
    { producers: [] },
    { tags: [] },
    { version: 3 },
  ]) {
    expect(() => parseDataset({ ...raw, ...bad })).toThrow();
  }
});
test("un errore esterno non carica la demo", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("", { status: 404 }))
    .mockResolvedValueOnce(
      Response.json({ ...raw, drinks: raw.drinks.slice(0, 1) }),
    );
  try {
    await expect(loadDataset("/error")).rejects.toThrow("404");
    expect((await loadDataset("/demo")).records).toHaveLength(1);
  } finally {
    fetch.mockRestore();
  }
});
