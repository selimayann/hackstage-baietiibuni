// Helios, asistentul cu voce: un soare cu inele de instrument în jur, în stilul unui asistent de bord.
// - discul: soarele (alb fierbinte în centru, auriu, portocaliu pe margine), cu o coroană fină de raze;
// - razele sunt undele vocii: stau (coroană liniștită), ascultă (un val trece prin ele, cu vocea omului),
//   gândește (o rază lungă se rotește), vorbește (bat simetric, ca un egalizator în cerc);
// - două inele subțiri se rotesc încet în sensuri opuse; culoarea lor spune starea (chihlimbar, cyan când ascultă,
//   roz când gândește), iar când gândește un arc luminos aleargă pe inelul din afară.
// Desen propriu, SVG. Straturile care se rotesc sunt elemente separate, mișcate doar cu `transform` (nu costă nimic
// cât stă); razele se redesenează din JavaScript doar cât ascultă, gândește sau vorbește. Cu „mișcare redusă” rămâne
// nemișcat. Numele componentei și al fișierului rămân cele vechi (#195).
import { useEffect, useId, useRef, type CSSProperties } from 'react'
import './zirka.css'

export type ZirkaOrbState = 'idle' | 'listening' | 'thinking' | 'speaking'

const RAYS = 36
const INNER = 27.5 // de unde pornesc razele (discul are raza 22)
const MAX_RAY = 13 // peste atât ar atinge inelul cu gradații
const TAU = Math.PI * 2

/** Culoarea inelelor, după stare (aceleași culori ca punctul de stare din fereastra de chat). */
const ACCENT: Record<ZirkaOrbState, string> = {
  idle: '#ffb648',
  listening: '#5ad8f2',
  thinking: '#ff7ab8',
  speaking: '#ffd36a',
}

/** Coroana în repaus: o rază lungă, una scurtă. */
const rest = (i: number) => (i % 2 === 0 ? 6.5 : 3.6)
const angle = (i: number) => (i / RAYS) * TAU - Math.PI / 2

/** Lungimea fiecărei raze la momentul t, după stare și volum. */
function rayLength(state: ZirkaOrbState, i: number, t: number, level: number) {
  const a = (i / RAYS) * TAU
  const mirror = Math.min(i, RAYS - i) // stânga și dreapta bat la fel: arată desenat, nu întâmplător
  let len: number
  switch (state) {
    case 'listening': // un val care trece prin raze, mai mare când omul vorbește mai tare
      len = rest(i) * 0.7 + (2.5 + level * 9) * (0.5 + 0.5 * Math.sin(a * 3 - t * 6))
      break
    case 'thinking': // o rază lungă care se rotește
      len = rest(i) * 0.55 + 9 * Math.max(0, Math.cos(a - t * 5)) ** 4
      break
    case 'speaking': // egalizator în cerc, în ritmul vocii
      len = rest(i) * 0.6 + (2 + level * 10) * (0.5 + 0.5 * Math.sin(t * 10 + mirror * 2.4))
      break
    default:
      len = rest(i)
  }
  return Math.min(MAX_RAY, len)
}

export default function ZirkaOrb({
  state,
  level = 0,
  size = 64,
  className = '',
}: {
  state: ZirkaOrbState
  /** 0..1, volumul vocii */
  level?: number
  size?: number
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const rays = useRef<(SVGLineElement | null)[]>([])
  const core = useRef<SVGSVGElement>(null)
  const live = useRef({ state, level })
  const loop = useRef({ raf: 0, t0: 0, cur: Array.from({ length: RAYS }, (_, i) => rest(i)) })

  // Bucla de desen pornește doar când Helios face ceva și se oprește singură după ce razele s-au așezat la loc.
  useEffect(() => {
    live.current = { state, level }
    const L = loop.current
    if (state === 'idle' || L.raf) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    L.t0 = performance.now()
    const draw = () => {
      const { state: s, level: raw } = live.current
      const l = Math.min(1, Math.max(0, raw))
      const t = (performance.now() - L.t0) / 1000
      let moving = s !== 'idle'
      for (let i = 0; i < RAYS; i++) {
        const d = rayLength(s, i, t, l) - L.cur[i]
        L.cur[i] += d * 0.22
        if (Math.abs(d) > 0.05) moving = true
        const el = rays.current[i]
        if (el) {
          const a = angle(i)
          el.setAttribute('x2', (50 + (INNER + L.cur[i]) * Math.cos(a)).toFixed(2))
          el.setAttribute('y2', (50 + (INNER + L.cur[i]) * Math.sin(a)).toFixed(2))
        }
      }
      // discul pulsează ușor cu vocea
      if (core.current) core.current.style.transform = s === 'speaking' || s === 'listening' ? `scale(${(1 + l * 0.06).toFixed(3)})` : ''
      L.raf = moving ? requestAnimationFrame(draw) : 0
    }
    L.raf = requestAnimationFrame(draw)
  }, [state, level])
  useEffect(() => {
    const L = loop.current
    return () => {
      cancelAnimationFrame(L.raf)
      L.raf = 0
    }
  }, [])

  return (
    <span
      className={`helios zirka-orb ${className}`}
      data-state={state}
      style={{ '--helios-size': `${size}px`, '--helios-accent': ACCENT[state] } as CSSProperties}
      aria-hidden="true"
    >
      <span className="helios-glow" />

      {/* coroana: razele sunt undele vocii */}
      <svg viewBox="0 0 100 100" className="helios-layer helios-rays">
        <defs>
          <radialGradient id={`hr${uid}`} gradientUnits="userSpaceOnUse" cx="50" cy="50" r="42">
            <stop offset="58%" stopColor="#fff3c4" />
            <stop offset="78%" stopColor="#ffb648" />
            <stop offset="100%" stopColor="#ff7a2e" stopOpacity="0.35" />
          </radialGradient>
        </defs>
        <g stroke={`url(#hr${uid})`} strokeWidth="1.7" strokeLinecap="round">
          {Array.from({ length: RAYS }, (_, i) => {
            const a = angle(i)
            const r2 = INNER + rest(i)
            return (
              <line
                key={i}
                ref={(el) => { rays.current[i] = el }}
                x1={(50 + INNER * Math.cos(a)).toFixed(2)}
                y1={(50 + INNER * Math.sin(a)).toFixed(2)}
                x2={(50 + r2 * Math.cos(a)).toFixed(2)}
                y2={(50 + r2 * Math.sin(a)).toFixed(2)}
              />
            )
          })}
        </g>
      </svg>

      {/* discul */}
      <svg ref={core} viewBox="0 0 100 100" className="helios-layer helios-core">
        <defs>
          <radialGradient id={`hb${uid}`}>
            <stop offset="62%" stopColor="#ffae3d" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#ff8a2e" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`hc${uid}`}>
            <stop offset="0%" stopColor="#fffef6" />
            <stop offset="30%" stopColor="#fff0b8" />
            <stop offset="58%" stopColor="#ffc859" />
            <stop offset="82%" stopColor="#ff9a32" />
            <stop offset="100%" stopColor="#f2601f" />
          </radialGradient>
          <radialGradient id={`hh${uid}`} cx="36%" cy="30%" r="46%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="29.5" fill={`url(#hb${uid})`} />
        <circle cx="50" cy="50" r="22" fill={`url(#hc${uid})`} />
        <circle cx="50" cy="50" r="22" fill={`url(#hh${uid})`} />
        <circle cx="50" cy="50" r="22" fill="none" stroke="#fff6d6" strokeOpacity="0.55" strokeWidth="0.7" />
      </svg>

      {/* inelul din afară: arce, în sensul acelor de ceas */}
      <svg viewBox="0 0 100 100" className="helios-layer helios-ring-a">
        <circle cx="50" cy="50" r="46.5" fill="none" stroke="var(--helios-accent)" strokeWidth="1.1" strokeLinecap="round" pathLength="360" strokeDasharray="72 14 8 14 104 18 4 18 88 20" />
      </svg>
      {/* inelul cu gradații: invers */}
      <svg viewBox="0 0 100 100" className="helios-layer helios-ring-b">
        <circle cx="50" cy="50" r="42.6" fill="none" stroke="var(--helios-accent)" strokeOpacity="0.45" strokeWidth="1.8" pathLength="360" strokeDasharray="0.8 5.2" />
        <circle cx="50" cy="50" r="42.6" fill="none" stroke="var(--helios-accent)" strokeWidth="3" pathLength="360" strokeDasharray="2.4 87.6" />
      </svg>
      {/* gândește: un arc luminos aleargă pe inel; ascultă: un cerc care se lărgește */}
      <svg viewBox="0 0 100 100" className="helios-layer helios-scan">
        <circle cx="50" cy="50" r="46.5" fill="none" stroke="var(--helios-accent)" strokeWidth="2.4" strokeLinecap="round" pathLength="360" strokeDasharray="64 296" />
      </svg>
      <span className="helios-ripple" />
    </span>
  )
}

/** Soarele mic și nemișcat de lângă mesajele lui Helios (28 px): doar discul și coroana, ca să rămână curat la mărimea asta. */
export function HeliosMark({ error = false, className = 'block size-7' }: { error?: boolean; className?: string }) {
  const id = error ? 'helios-mark-err' : 'helios-mark'
  const ray = error ? '#b8a06a' : '#ffb648'
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={id}>
          <stop offset="0%" stopColor={error ? '#f1e6cf' : '#fffef6'} />
          <stop offset="45%" stopColor={error ? '#d9c08a' : '#ffd77a'} />
          <stop offset="100%" stopColor={error ? '#a8875a' : '#f2601f'} />
        </radialGradient>
      </defs>
      <g stroke={ray} strokeWidth="1.5" strokeLinecap="round">
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * TAU - Math.PI / 2
          const r2 = i % 2 === 0 ? 12.6 : 11
          return <line key={i} x1={14 + 9.2 * Math.cos(a)} y1={14 + 9.2 * Math.sin(a)} x2={14 + r2 * Math.cos(a)} y2={14 + r2 * Math.sin(a)} />
        })}
      </g>
      <circle cx="14" cy="14" r="7" fill={`url(#${id})`} />
    </svg>
  )
}
