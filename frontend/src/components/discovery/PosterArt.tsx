// Owner: Robert. Poster ilustrat, desenat de noi în SVG (fără poze externe, fără mărci).
// Fiecare slug primește deterministic o paletă (apus, noapte, răsărit, lagună) și o poziție a soarelui.

const PALETTES = [
  { sky: ['#1e1b4b', '#7c3aed', '#f97316'], sun: '#fde047', sea: ['#0c4a6e', '#082f49'] }, // apus violet
  { sky: ['#020617', '#1e3a8a', '#0ea5e9'], sun: '#e0f2fe', sea: ['#0f172a', '#020617'] }, // noapte cu lună
  { sky: ['#7c2d12', '#ea580c', '#fbbf24'], sun: '#fff7ed', sea: ['#9a3412', '#431407'] }, // apus de foc
  { sky: ['#134e4a', '#14b8a6', '#fde68a'], sun: '#fffbeb', sea: ['#115e59', '#042f2e'] }, // lagună
  { sky: ['#4a044e', '#db2777', '#fb923c'], sun: '#fef3c7', sea: ['#500724', '#1e0313'] }, // neon roz
  { sky: ['#0c0a09', '#44403c', '#f59e0b'], sun: '#fef9c3', sea: ['#1c1917', '#0c0a09'] }, // chihlimbar
]

function hash(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

export default function PosterArt({ seed, className = '', sunX: sunXProp }: { seed: string; className?: string; sunX?: number }) {
  const h = hash(seed)
  const p = PALETTES[h % PALETTES.length]
  const sunX = sunXProp ?? 25 + (h >> 3) % 50
  const sunY = 42 + (h >> 7) % 14
  const id = `pa${h.toString(36)}`
  const wave = (y: number, amp: number, phase: number) => {
    let d = `M0 ${y}`
    for (let x = 0; x <= 100; x += 10) d += ` Q${x + 5} ${y + (((x / 10 + phase) % 2) ? amp : -amp)} ${x + 10} ${y}`
    return `${d} V100 H0 Z`
  }
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="0.55" stopColor={p.sky[1]} />
          <stop offset="1" stopColor={p.sky[2]} />
        </linearGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sea[0]} />
          <stop offset="1" stopColor={p.sea[1]} />
        </linearGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0" stopColor={p.sun} stopOpacity="0.55" />
          <stop offset="1" stopColor={p.sun} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id}s)`} />
      <circle cx={sunX} cy={sunY} r="28" fill={`url(#${id}g)`} />
      <circle cx={sunX} cy={sunY} r="11" fill={p.sun} />
      {/* dungi de lumină pe soare */}
      {[0, 1, 2].map((i) => (
        <rect key={i} x={sunX - Math.sqrt(121 - (3 + i * 3) ** 2)} y={sunY + 3 + i * 3} width={2 * Math.sqrt(121 - (3 + i * 3) ** 2)} height={0.8 + i * 0.4} fill={p.sky[1]} />
      ))}
      <path d={wave(64, 2.2, h % 2)} fill={`url(#${id}w)`} opacity="0.85" />
      <path d={wave(72, 2.8, (h + 1) % 2)} fill={p.sea[1]} opacity="0.9" />
      {/* reflexia soarelui pe apă */}
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={sunX - 8 + i * 1.5} y={68 + i * 5} width={16 - i * 3} height="0.9" rx="0.45" fill={p.sun} opacity={0.7 - i * 0.15} />
      ))}
    </svg>
  )
}
