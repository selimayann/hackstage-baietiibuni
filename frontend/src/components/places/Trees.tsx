/** Copaci văzuți de sus, cu umbra spre stânga jos: soarele apune în dreapta. Doar pentru hărțile desenate (1000 × 640). */
export default function Trees({ at, tint = ['#14532d', '#1f7a44', '#3f9d5b'] }: { at: number[][]; tint?: [string, string, string] | string[] }) {
  return at.map(([x, y], i) => {
    const r = [13, 10, 15][i % 3]
    return (
      <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${r / 13})`}>
        <ellipse cx="-7" cy="9" rx="15" ry="10" fill="#020617" fillOpacity=".35" />
        <path d="M0 -14C7 -16 14 -9 13 -2 17 5 10 13 3 12-3 16-13 12-12 4-17-2-11-12-4-11Z" fill={tint[0]} />
        <path d="M2 -11C8 -11 12 -5 10 0 11 6 4 9 0 7-6 9-10 3-8-1-10-7-3-11 2-11Z" fill={tint[1]} />
        <circle cx="4" cy="-5" r="4" fill={tint[2]} />
      </g>
    )
  })
}
