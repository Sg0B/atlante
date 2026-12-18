import { test, expect } from "vitest";
import { daily, google, publicViews, availability } from "./public";
import { demo } from "./data/demo";
test("selezione per data civile italiana, anche al cambio di ora legale", () => {
  const view = (time: string) => daily(new Date(time)).id;
  expect(view("2026-03-28T23:00Z")).toBe(view("2026-03-29T21:59Z"));
  expect(view("2026-03-29T21:59Z")).not.toBe(view("2026-03-29T22:00Z"));
  expect(view("2026-10-24T22:00Z")).toBe(view("2026-10-25T22:59Z"));
  expect(view("2026-10-25T23:00Z")).not.toBe(view("2026-10-25T22:59Z"));
});
test("ogni vista compare una volta nel ciclo", () => {
  const ids = publicViews.map(
    (_, i) => daily(new Date(Date.UTC(2026, 1, i + 1, 12))).id,
  );
  expect(ids.sort()).toEqual(publicViews.map((v) => v.id).sort());
});
test("query Google e disponibilità ignota", () => {
  const url = new URL(google("Città & Sole", "L'Orto #1"));
  expect(url.searchParams.get("q")).toBe("Città & Sole L'Orto #1");
  expect(availability(demo[0])).toBe("Non verificata");
  expect(availability({ ...demo[0], availability: false })).toBe(
    "Non disponibile",
  );
});
