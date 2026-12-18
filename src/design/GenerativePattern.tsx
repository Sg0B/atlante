import { Delaunay, randomLcg } from "d3";
import { memo } from "react";
import type { Motif } from "./theme";
interface Props {
  motif: Motif;
  seed: string;
  phase?: number;
  density?: number;
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export function generator(seed: string) {
  let hash = 2166136261;
  for (const c of seed) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return randomLcg(hash >>> 0);
}
export const GenerativePattern = memo(function GenerativePattern({
  motif,
  seed,
  phase = 0,
  density = 1,
}: Props) {
  const rand = generator(seed);
  const n = Math.round(16 * Math.max(0.5, Math.min(2, density)));
  const offset = rand() * 6.28 + phase;
  function draw() {
    switch (motif) {
      case "bubbles": {
        // Pack tangent-looking discs, leaving a narrow channel of negative space.
        const discs = [
          [92, 87, 41],
          [53, 44, 15 + rand() * 2],
          [83, 22, 18],
          [29, 74, 14],
        ];
        for (let i = 0; i < 600; i++) {
          const x = rand() * 110,
            y = rand() * 110;
          if (x + y < 64) continue;
          const r = Math.min(
            19,
            ...discs.map(([a, b, s]) => Math.hypot(x - a, y - b) - s - 1.6),
          );
          if (r > 42 / n) discs.push([x, y, r]);
        }
        return discs.map(([x, y, r], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r * (0.97 + 0.03 * Math.cos(phase + i))}
            fill={i % 4 === 1 ? "none" : "currentColor"}
            stroke="currentColor"
            strokeWidth={i % 4 === 1 ? r * 0.25 : 0}
          />
        ));
      }
      case "waves":
        return range(n + 10).map((i) => (
          <path
            key={i}
            fill="none"
            stroke="currentColor"
            strokeWidth={52 / n}
            d={range(111)
              .map(
                (x) =>
                  `${x ? "L" : "M"}${x - 4} ${((i - 5) * 108) / n + 14 * Math.sin(x * 0.078 + offset + i * 0.09)}`,
              )
              .join("")}
          />
        ));
      case "lattice":
        return (
          <g transform={`rotate(${35 + offset} 50 50)`}>
            {range(n + 8).map((i) => (
              <path
                key={i}
                stroke="currentColor"
                strokeWidth={42 / n}
                d={`M${((i - 4) * 110) / n} -40v180 M-40 ${((i - 4) * 110) / n}h180`}
              />
            ))}
          </g>
        );
      case "rings":
        return range(n).map((i) => (
          <circle
            key={i}
            cx={63 + 8 * Math.cos(offset)}
            cy="69"
            r={((i + 0.5) * 110) / n}
            stroke="currentColor"
            strokeWidth={55 / n}
            fill="none"
          />
        ));
      case "ellipses":
        return range(n).map((i) => (
          <ellipse
            key={i}
            cx="50"
            cy="50"
            rx="14"
            ry="49"
            transform={`rotate(${(180 * i) / n + offset} 50 50)`}
            stroke="currentColor"
            strokeWidth="1.6"
            fill="none"
          />
        ));
      case "seeds": {
        // Semi a goccia disposti a raggiera come nel torsolo, ripetuti su griglia sfalsata.
        const step = 200 / n;
        const seeds = [];
        for (let row = -1; row * step < 110; row++)
          for (let col = -1; col * step < 110; col++) {
            const cx = col * step + (row % 2 ? step / 2 : 0) + rand() * 2,
              cy = row * step * 0.9 + rand() * 2;
            for (let k = 0; k < 5; k++) {
              const a = (k * 72 + offset * 57.3 + row * 36) % 360;
              seeds.push(
                <path
                  key={`${row}.${col}.${k}`}
                  transform={`translate(${cx} ${cy}) rotate(${a}) translate(0 ${-step * 0.2})`}
                  d={`M0 0C${step * 0.09} ${-step * 0.07} ${step * 0.07} ${-step * 0.2} 0 ${-step * 0.26}C${-step * 0.07} ${-step * 0.2} ${-step * 0.09} ${-step * 0.07} 0 0Z`}
                  fill="currentColor"
                />,
              );
            }
          }
        return seeds;
      }
      case "cells": {
        const points = range(n * 2).map(
          () =>
            [rand() * 100 + Math.sin(phase), rand() * 100] as [number, number],
        );
        const mesh = Delaunay.from(points).voronoi([-5, -5, 105, 105]);
        return points.map(([x, y], i) => (
          <g key={i}>
            <path
              d={mesh.renderCell(i)}
              fill="none"
              stroke="currentColor"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
            <circle cx={x} cy={y} r={1 + rand() * 3} fill="currentColor" />
          </g>
        ));
      }
    }
  }
  return (
    <svg
      preserveAspectRatio="xMidYMid slice"
      className="pattern"
      aria-hidden="true"
      viewBox="0 0 100 100"
    >
      {draw()}
    </svg>
  );
});
