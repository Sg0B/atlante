import { test, expect, vi } from "vitest";
import { frame, playlist, seconds, spotlight } from "./player";
import { watchDataset } from "./refresh";
import { createAtlas } from "../engine";
import raw from "../data/demo.json";
import { parseDataset } from "../data/load";
test("durata limitata e ciclo dei moduli compatibili", () => {
  for (const v of [null, "", "abc", "9", "3601", "1.1"])
    expect(seconds(v, 60)).toBe(60);
  expect(seconds("90", 60)).toBe(90);
  expect(frame(0, "radial").view.id).toBe("radial");
  expect(frame(2 * playlist.length, "radial").view.id).toBe("radial");
  expect(playlist.every((v) => v.live)).toBe(true);
});
test("i protagonisti appartengono alla selezione e rispettano le collaborazioni", () => {
  const { records, producers } = parseDataset(raw);
  const { root } = createAtlas(records, (b) => b.tags.includes("DDH"));
  expect(spotlight(frame(0, null), root, producers)).toBeNull();
  expect(spotlight(frame(1, null), root, producers)?.branch.data.name).toBe(
    "Bosco Alto",
  );
  expect(spotlight(frame(3, null), root, producers)?.maker?.id).toBe("d0");
  expect(spotlight(frame(7, null), root, producers)?.maker?.id).toBe("d1");
  expect(spotlight(frame(3, null), root, [])?.maker).toBeNull();
  expect(spotlight(frame(3, null), createAtlas([]).root, producers)).toBeNull();
});
test("aggiornamento seriale, errore, recupero e arresto", async () => {
  vi.useFakeTimers();
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(raw))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(
      Response.json({ ...raw, drinks: raw.drinks.slice(0, 2) }),
    );
  const success = vi.fn(),
    failure = vi.fn();
  const stop = watchDataset("/file", 30, success, failure);
  try {
    await vi.advanceTimersByTimeAsync(61000);
    expect(success.mock.calls.map(([d]) => d.records.length)).toEqual([50, 2]);
    expect(failure).toHaveBeenCalledOnce();
    stop();
    await vi.advanceTimersByTimeAsync(120000);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    stop();
    fetch.mockRestore();
    vi.useRealTimers();
  }
});
test("annulla la richiesta ancora in corso allo smontaggio", () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(() => new Promise(() => {}));
  const stop = watchDataset("/file", 30, vi.fn(), vi.fn());
  const signal = fetch.mock.calls[0][1]?.signal;
  stop();
  expect(signal?.aborted).toBe(true);
  fetch.mockRestore();
});
