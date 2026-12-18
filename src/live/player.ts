import { useEffect, useState, useRef } from "react";
import { registry } from "../visualizations";
import type { Branch } from "../engine";
import type { Dataset } from "../data/load";
export const playlist = Object.values(registry).filter((v) => v.live);
export function seconds(value: unknown, fallback: number, min = 10) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= 3600 ? n : fallback;
}
export function frame(index: number, first: string | null) {
  const start = Math.max(
    0,
    playlist.findIndex((v) => v.id === first),
  );
  const slot = Math.floor(index / 2);
  return {
    view: playlist[(start + slot) % playlist.length],
    feature: index % 2 === 0 ? null : slot % 2 === 0 ? "beer" : "brewery",
    item: Math.floor(slot / 2),
  };
}
export function spotlight(
  current: ReturnType<typeof frame>,
  node: Branch,
  producers: Dataset["producers"],
) {
  if (!current.feature || !node.value) return null;
  const leaves = node.leaves();
  const branch = leaves[current.item % leaves.length];
  if (current.feature === "brewery") {
    const ids = new Set(leaves.flatMap((n) => n.data.beer!.producerIds));
    const options = producers.filter((m) => ids.has(m.id));
    if (options.length) {
      const maker = options[current.item % options.length];
      const works = leaves.filter((n) =>
        n.data.beer!.producerIds.includes(maker.id),
      );
      const counts = { beer: 0, cider: 0 };
      for (const w of works) counts[w.data.beer!.beverageType]++;
      return { branch: works[0], maker, count: works.length, counts };
    }
  }
  return { branch, maker: null, count: 1, counts: null };
}
export function usePlayer(enabled: boolean, query: string) {
  const params = new URLSearchParams(query);
  const duration = seconds(
    params.get("interval"),
    seconds(import.meta.env.VITE_LIVE_INTERVAL, 60),
  );
  const [index, step] = useState(0);
  const [paused, pause] = useState(false);
  const [idle, hide] = useState(false);
  const [blocked, block] = useState(false);
  const remaining = useRef({ index: -1, query: "", ms: 0 });
  useEffect(() => {
    step(0);
  }, [query]);
  useEffect(() => {
    if (!enabled) return;
    let timer: number;
    function wake() {
      hide(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => hide(true), 5000);
    }
    function visibility() {
      block(document.hidden || !!document.querySelector("dialog[open]"));
      wake();
    }
    const events = ["pointermove", "pointerdown", "keydown", "wheel"];
    events.forEach((event) => document.addEventListener(event, wake));
    document.addEventListener("visibilitychange", visibility);
    const observer = new MutationObserver(visibility);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["open"],
      subtree: true,
    });
    visibility();
    return () => {
      observer.disconnect();
      events.forEach((event) => document.removeEventListener(event, wake));
      document.removeEventListener("visibilitychange", visibility);
      window.clearTimeout(timer);
    };
  }, [enabled]);
  useEffect(() => {
    if (!enabled || paused || blocked) return;
    const last = remaining.current;
    const ms =
      last.index === index && last.query === query
        ? last.ms
        : duration * (index % 2 ? 200 : 800);
    const start = performance.now();
    const timer = window.setTimeout(() => step((i) => i + 1), ms);
    return () => {
      window.clearTimeout(timer);
      remaining.current = {
        index,
        query,
        ms: Math.max(0, ms - (performance.now() - start)),
      };
    };
  }, [enabled, index, paused, blocked, duration, query]);
  return {
    current: frame(index, params.get("view")),
    paused,
    idle: idle && !blocked,
    started: index > 0,
    restart: () => step(0),
    toggle: () => pause((p) => !p),
    next: () => step((i) => i + 2 - (i % 2)),
  };
}
