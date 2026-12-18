import { registry } from "./visualizations";
import type { Beer } from "./engine";
export const publicViews = Object.values(registry).filter((v) => v.mobile);
export function daily(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  const day = Date.UTC(get("year"), get("month") - 1, get("day")) / 86400000;
  return publicViews[
    ((day % publicViews.length) + publicViews.length) % publicViews.length
  ];
}
export function google(...terms: string[]) {
  return (
    "https://www.google.com/search?" +
    new URLSearchParams({ q: terms.join(" ") })
  );
}
export function availability(b: Beer) {
  return b.availability === null
    ? "Non verificata"
    : b.availability
      ? "Disponibile"
      : "Non disponibile";
}
export function shareUrl(view: string) {
  const url = new URL(location.href);
  url.searchParams.set("view", view);
  return url.href;
}
