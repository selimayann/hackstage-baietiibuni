// Owner: Robert. Poster ilustrat, desenat de noi în SVG (fără poze externe, fără mărci).
// Fiecare slug primește deterministic o paletă și o poziție a soarelui. Cu `animated`, valurile curg,
// soarele respiră și apa sclipește (oprite automat la prefers-reduced-motion, vezi motion.css).
import './motion.css'

const PALETTES = [
  { sky: ['#1e1b4b', '#7c3aed', '#f97316'], sun: ['#fff7d6', '#fbbf24'], sea: ['#1e3a8a', '#0b1235'] }, // apus violet
  { sky: ['#020617', '#1e3a8a', '#38bdf8'], sun: ['#ffffff', '#bae6fd'], sea: ['#0f2a4a', '#020617'] }, // noapte cu lună
  { sky: ['#431407', '#ea580c', '#fcd34d'], sun: ['#fffbeb', '#fde047'], sea: ['#7c2d12', '#1c0a04'] }, // apus de foc
  { sky: ['#0b3b3a', '#14b8a6', '#fde68a'], sun: ['#fffbeb', '#fef08a'], sea: ['#115e59', '#03201f'] }, // lagună
  { sky: ['#3b0764', '#db2777', '#fb923c'], sun: ['#fff1f2', '#fdba74'], sea: ['#4c0519', '#14020a'] }, // neon roz
  { sky: ['#0c0a09', '#57534e', '#f59e0b'], sun: ['#fefce8', '#fcd34d'], sea: ['#1c1917', '#0c0a09'] }, // chihlimbar
]

function hash(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/** un val periodic pe 200 de unități (de două ori lățimea), ca translateX(-50%) să se lege fără cusătură */
function wavePath(y: number, amp: number, len = 25) {
  let d = `M0 ${y}`
  for (let x = 0; x < 200; x += len) d += ` q${len / 4} ${-amp} ${len / 2} 0 t${len / 2} 0`
  return `${d} V100 H0 Z`
}

export default function PosterArt({
  seed,
  className = '',
  sunX: sunXProp,
  animated = false,
}: {
  seed: string
  className?: string
  sunX?: number
  animated?: boolean
}) {
  const h = hash(seed)
  const p = PALETTES[h % PALETTES.length]
  const sunX = sunXProp ?? 25 + ((h >> 3) % 50)
  const sunY = 46 + ((h >> 7) % 8)
  const horizon = 62
  const id = `pa${h.toString(36)}`
  const a = (cls: string) => (animated ? cls : undefined)

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="0.6" stopColor={p.sky[1]} />
          <stop offset="1" stopColor={p.sky[2]} />
        </linearGradient>
        <radialGradient id={`${id}sun`} cx="0.5" cy="0.45" r="0.55">
          <stop offset="0" stopColor={p.sun[0]} />
          <stop offset="0.3" stopColor={p.sun[1]} />
          <stop offset="1" stopColor={p.sky[2]} />
        </radialGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0" stopColor={p.sun[1]} stopOpacity="0.7" />
          <stop offset="0.45" stopColor={p.sun[1]} stopOpacity="0.18" />
          <stop offset="1" stopColor={p.sun[1]} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sea[0]} />
          <stop offset="1" stopColor={p.sea[1]} />
        </linearGradient>
        {/* soarele apune: se vede doar deasupra orizontului */}
        <clipPath id={`${id}c`}>
          <rect x="0" y="0" width="100" height={horizon + 1} />
        </clipPath>
      </defs>

      <rect width="100" height="100" fill={`url(#${id}s)`} />
      <circle cx={sunX} cy={sunY} r="30" fill={`url(#${id}g)`} className={a('v-glow')} />
      <circle cx={sunX} cy={sunY} r="12" fill={`url(#${id}sun)`} clipPath={`url(#${id}c)`} />

      {/* marea: trei straturi de valuri, cele din spate mai lente */}
      <g className={a('v-wave-slow')}>
        <path d={wavePath(horizon, 1.2, 20)} fill={p.sea[0]} opacity="0.75" />
      </g>
      {/* reflexia soarelui pe apă */}
      {[
        [-5, 2.5, 4], [3, 3.2, 3], [-2, 5.5, 5], [6, 7, 2.5], [-7, 8.5, 2], [1, 10.5, 3.5], [-4, 13, 2], [4, 15, 2.5],
      ].map(([dx, dy, w], i) => (
        <rect
          key={i}
          x={sunX + dx - w / 2}
          y={horizon + dy}
          width={w}
          height="0.45"
          rx="0.22"
          fill={p.sun[1]}
          opacity={0.55 - i * 0.04}
          className={a('v-shimmer')}
          style={animated ? { animationDelay: `${(i * 0.37) % 3}s` } : undefined}
        />
      ))}
      <g className={a('v-wave')}>
        <path d={wavePath(horizon + 9, 1.8, 25)} fill={`url(#${id}w)`} opacity="0.85" />
      </g>
      <g className={a('v-wave-slow')} style={animated ? { animationDirection: 'reverse' } : undefined}>
        <path d={wavePath(horizon + 18, 2.4, 50)} fill={p.sea[1]} opacity="0.95" />
      </g>
    </svg>
  )
}
