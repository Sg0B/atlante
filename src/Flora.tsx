const series = (n: number) => Array.from({ length: n }, (_, i) => i);
function Leaf({ at }: { at: string }) {
  return (
    <g transform={at}>
      <path d="M0 0 Q-50 -40 0 -105 Q48 -49 0 0 M0 0V-101" />
      {series(16).map((i) => (
        <path
          key={i}
          d={`M0 ${-4 - i * 5.6} q${i % 2 ? 10 : -10} -8 ${(i % 2 ? 1 : -1) * 21 * Math.sin(((i + 2) / 20) * Math.PI)} -24`}
        />
      ))}
    </g>
  );
}
function Hop({ at }: { at: string }) {
  return (
    <g transform={at}>
      {series(6)
        .reverse()
        .map((i) => {
          const w = 12 + 19 * Math.sin(i * 0.65);
          return (
            <g key={i} transform={`translate(0 ${i * 14}) scale(${w / 30} 1)`}>
              {[-1, 1].map((s) => (
                <path
                  key={s}
                  transform={`scale(${s} 1)`}
                  fill="var(--base)"
                  d="M0 0 Q26 -16 33 23 Q13 22 0 10 M4 3 Q19 2 30 20 M6 6 L26 18"
                />
              ))}
              <path
                fill="var(--base)"
                d="M0 -7 Q30 5 0 32 Q-30 5 0 -7 M0 29V3 M0 26L9 6 M0 26L-9 6"
              />
            </g>
          );
        })}
    </g>
  );
}
function Ear({ at }: { at: string }) {
  return (
    <g transform={at}>
      <path d="M0 60V-100" />
      {series(14).map((i) => (
        <path
          key={i}
          transform={`translate(0 ${-i * 7}) scale(${i % 2 ? 1 : -1} 1)`}
          d="M0 0Q-3 -18 13 -25Q16 -9 0 0L13 -25 24 -78"
        />
      ))}
    </g>
  );
}
export function Flora({ kind }: { kind: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 200"
      stroke="currentColor"
      strokeWidth="1.25"
      fill="none"
      strokeLinecap="round"
    >
      {kind === "lager" || kind === "grano" ? (
        [0, 1, 2].map((i) => (
          <Ear
            key={i}
            at={`translate(${62 + 44 * i} ${151 + 12 * i}) rotate(${(kind === "lager" ? 1 : -1) * (i * 21 - 25)}) scale(.89)`}
          />
        ))
      ) : kind === "ale" || kind === "logo" ? (
        <>
          <path d="M196 207Q198 37 60 65Q74 55 95 114" />
          <Leaf at="translate(134 72) rotate(-53) scale(.91)" />
          <Leaf at="translate(143 74) rotate(13) scale(.76)" />
          <Hop at="translate(102 98) rotate(-18) scale(.93)" />
          <Hop at="translate(62 68) rotate(15) scale(1.13)" />
        </>
      ) : (
        <>
          <path d="M196 203Q120 97 60 67L22 18" />
          {series(5).map((i) => (
            <Leaf
              key={i}
              at={`translate(${70 + i * 22} ${73 + i * 20}) rotate(${i % 2 ? -108 : 26}) scale(${kind === "scure" ? 1 : 0.72})`}
            />
          ))}
          {kind !== "scure" &&
            series(kind === "acide" ? 5 : 2).map((i) => (
              <g
                key={i}
                transform={`translate(${40 + i * 22} ${103 + (i % 2) * 37})`}
              >
                <path d="M0 0Q-10 -35 24 -44" />
                <circle fill="var(--base)" r="19" />
                <path d="M-14 3Q-14 -12 -3 -14M-10 2Q-10 -7 -5 -8M5 14Q14 10 15 1" />
              </g>
            ))}
        </>
      )}
    </svg>
  );
}
