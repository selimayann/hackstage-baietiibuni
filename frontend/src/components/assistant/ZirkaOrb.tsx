// Owner: Petru. Sfera lui Aphelios: o picătură de mare cu ochi. Înăuntru sunt valuri care se mișcă după stare:
// stă (valuri liniștite), ascultă (valurile cresc cu vocea omului), gândește (apa se învârte, roz),
// vorbește (valurile bat în ritmul vocii). Desen propriu, SVG; cu „mișcare redusă” rămâne nemișcată.
import { useEffect, useId, useRef } from 'react'
import './zirka.css'

export type ZirkaOrbState = 'idle' | 'listening' | 'thinking' | 'speaking'

const PALETTE: Record<ZirkaOrbState, [string, string, string]> = {
  // [valul din spate, valul din mijloc, valul din față]
  idle: ['#b79bff', '#7c5cff', '#ff3d9a'],
  listening: ['#d9c8ff', '#b79bff', '#b79bff'],
  thinking: ['#ff6fae', '#b56cff', '#7c5cff'],
  speaking: ['#b79bff', '#7c5cff', '#ff3d9a'],
}

/** Cât de înalte sunt valurile și cât de repede merg, după stare. */
function target(state: ZirkaOrbState, level: number) {
  switch (state) {
    case 'listening':
      return { amp: 3 + level * 14, speed: 0.06, base: 54 - level * 8 }
    case 'thinking':
      return { amp: 5, speed: 0.11, base: 56 }
    case 'speaking':
      return { amp: 4 + level * 12, speed: 0.08, base: 52 - level * 6 }
    default:
      return { amp: 2.6, speed: 0.022, base: 58 }
  }
}

function wavePath(base: number, amp: number, phase: number, k: number) {
  let d = `M0 ${base + amp * Math.sin(phase)}`
  for (let x = 4; x <= 100; x += 4) {
    const y = base + amp * Math.sin(x * k + phase) + amp * 0.35 * Math.sin(x * k * 2.3 + phase * 1.6)
    d += ` L${x} ${y.toFixed(2)}`
  }
  return `${d} L100 100 L0 100 Z`
}

export default function ZirkaOrb({
  state,
  level = 0,
  size = 64,
  eyes = true,
  className = '',
}: {
  state: ZirkaOrbState
  /** 0..1, volumul vocii */
  level?: number
  size?: number
  eyes?: boolean
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const paths = [useRef<SVGPathElement>(null), useRef<SVGPathElement>(null), useRef<SVGPathElement>(null)]
  const live = useRef({ state, level })
  useEffect(() => {
    live.current = { state, level }
  }, [state, level])

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const cur = { amp: 2.6, base: 58, phase: 0 }
    let raf = 0
    const draw = () => {
      const t = target(live.current.state, Math.min(1, Math.max(0, live.current.level)))
      cur.amp += (t.amp - cur.amp) * 0.12
      cur.base += (t.base - cur.base) * 0.08
      if (!reduce) cur.phase += t.speed
      paths[0].current?.setAttribute('d', wavePath(cur.base - 7, cur.amp * 0.8, cur.phase * 0.7 + 2, 0.07))
      paths[1].current?.setAttribute('d', wavePath(cur.base - 2, cur.amp, -cur.phase * 0.9 + 1, 0.09))
      paths[2].current?.setAttribute('d', wavePath(cur.base + 6, cur.amp * 0.7, cur.phase * 1.2, 0.06))
      if (!reduce) raf = requestAnimationFrame(draw)
    }
    draw()
    if (reduce) {
      // fără animație: desenăm doar când se schimbă starea
      const id = window.setInterval(draw, 250)
      return () => window.clearInterval(id)
    }
    return () => cancelAnimationFrame(raf)
  }, [])

  const [back, mid, front] = PALETTE[state]
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`zirka-orb ${className}`}
      data-state={state}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={`zc${uid}`}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
        <radialGradient id={`zbg${uid}`} cx="50%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#1d3a44" />
          <stop offset="100%" stopColor="#0a1216" />
        </radialGradient>
        <linearGradient id={`zfront${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={front} />
          <stop offset="100%" stopColor={mid} />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" className="zirka-orb-halo" fill="none" stroke={state === 'thinking' ? '#ff6fae' : '#5ad8f2'} strokeWidth="2" />
      <g clipPath={`url(#zc${uid})`}>
        <rect width="100" height="100" fill={`url(#zbg${uid})`} />
        <path ref={paths[0]} fill={back} fillOpacity="0.45" className="zirka-orb-fill" />
        <path ref={paths[1]} fill={mid} fillOpacity="0.8" className="zirka-orb-fill" />
        <path ref={paths[2]} fill={`url(#zfront${uid})`} className="zirka-orb-fill" />
        {/* luciul de sticlă */}
        <ellipse cx="34" cy="22" rx="16" ry="7" fill="#fff" fillOpacity="0.14" transform="rotate(-24 34 22)" />
      </g>
      {eyes && (
        <g className="zirka-orb-eyes">
          {state === 'speaking' ? (
            <>
              <path d="M33 38 q5 -6 10 0" fill="none" stroke="#f3f1ea" strokeWidth="3.4" strokeLinecap="round" />
              <path d="M57 38 q5 -6 10 0" fill="none" stroke="#f3f1ea" strokeWidth="3.4" strokeLinecap="round" />
            </>
          ) : (
            <g className="zirka-orb-blink">
              <rect x={state === 'thinking' ? 37 : 34} y={state === 'thinking' ? 28 : 31} width="7" height={state === 'listening' ? 13 : 11} rx="3.5" fill="#f3f1ea" />
              <rect x={state === 'thinking' ? 59 : 56} y={state === 'thinking' ? 28 : 31} width="7" height={state === 'listening' ? 13 : 11} rx="3.5" fill="#f3f1ea" />
            </g>
          )}
        </g>
      )}
      <circle cx="50" cy="50" r="46" fill="none" stroke="#f3f1ea" strokeOpacity="0.1" strokeWidth="1.2" />
    </svg>
  )
}
