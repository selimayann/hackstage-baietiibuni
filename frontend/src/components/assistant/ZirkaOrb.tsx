// Helios, asistentul cu voce: un soare care e și asistent. Discul e soarele la apus (alb, chihlimbar, coral),
// iar razele sunt undele vocii, ca un egalizator așezat în cerc: stă (razele respiră încet), ascultă (razele cresc
// cu vocea omului, într-un val care trece prin ele), gândește (razele se rotesc ca un indicator, roz-violet),
// vorbește (razele bat în ritmul vocii lui). Doi ochi mici îi dau personalitate. Desen propriu, SVG;
// cu „mișcare redusă” rămâne nemișcat. Numele componentei și al fișierului rămân cele vechi (#195).
import { useEffect, useId, useRef } from 'react'
import './zirka.css'

export type ZirkaOrbState = 'idle' | 'listening' | 'thinking' | 'speaking'

const RAYS = 14
const INNER = 31 // de unde pornesc razele (discul are raza 26)

/** Culoarea razelor și a marginii discului, după stare. */
const PALETTE: Record<ZirkaOrbState, { ray: string; rim: string }> = {
  idle: { ray: '#ffb347', rim: '#ff7a59' },
  listening: { ray: '#ffd166', rim: '#ff9f43' },
  thinking: { ray: '#ff6fae', rim: '#b56cff' },
  speaking: { ray: '#ffc24b', rim: '#ff6b5b' },
}

/** Lungimea fiecărei raze la momentul t, după stare și volum. */
function rayLength(state: ZirkaOrbState, i: number, t: number, level: number) {
  const a = (i / RAYS) * Math.PI * 2
  switch (state) {
    case 'listening': // un val care trece prin raze, mai mare când omul vorbește mai tare
      return 5 + (4 + level * 12) * (0.5 + 0.5 * Math.sin(a * 2 - t * 5))
    case 'thinking': // o rază lungă care se rotește, ca un indicator de încărcare
      return 4 + 9 * Math.max(0, Math.cos(a - t * 4)) ** 3
    case 'speaking': // razele bat în ritmul vocii, fiecare puțin altfel
      return 5 + (3 + level * 11) * (0.55 + 0.45 * Math.sin(t * 9 + i * 1.7))
    default: // respiră încet
      return 6 + 2 * Math.sin(t * 1.4 + a)
  }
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
  const rays = useRef<(SVGLineElement | null)[]>([])
  const live = useRef({ state, level })
  useEffect(() => {
    live.current = { state, level }
  }, [state, level])

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const cur = Array.from({ length: RAYS }, () => 6)
    const start = performance.now()
    let raf = 0
    const draw = () => {
      const t = reduce ? 0 : (performance.now() - start) / 1000
      const { state: s, level: l } = live.current
      for (let i = 0; i < RAYS; i++) {
        const target = rayLength(s, i, t, Math.min(1, Math.max(0, l)))
        cur[i] += (target - cur[i]) * (reduce ? 1 : 0.2)
        const a = (i / RAYS) * Math.PI * 2 - Math.PI / 2
        const r1 = INNER, r2 = INNER + cur[i]
        const el = rays.current[i]
        if (el) {
          el.setAttribute('x1', (50 + r1 * Math.cos(a)).toFixed(2))
          el.setAttribute('y1', (50 + r1 * Math.sin(a)).toFixed(2))
          el.setAttribute('x2', (50 + r2 * Math.cos(a)).toFixed(2))
          el.setAttribute('y2', (50 + r2 * Math.sin(a)).toFixed(2))
        }
      }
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

  const { ray, rim } = PALETTE[state]
  const ink = '#3b1d12' // ochii: maro foarte închis, se citesc pe discul cald
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`zirka-orb helios ${className}`} data-state={state} aria-hidden="true">
      <defs>
        {/* soarele la apus: alb în centru, chihlimbar, coral pe margine */}
        <radialGradient id={`hc${uid}`} cx="42%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="38%" stopColor="#ffd27a" />
          <stop offset="78%" stopColor="#ff9f43" />
          <stop offset="100%" stopColor={rim} />
        </radialGradient>
        <radialGradient id={`hg${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="45%" stopColor={ray} stopOpacity="0.35" />
          <stop offset="100%" stopColor={ray} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* lumina din jurul soarelui */}
      <circle cx="50" cy="50" r="49" fill={`url(#hg${uid})`} className="helios-glow" />
      <circle cx="50" cy="50" r="47" className="zirka-orb-halo" fill="none" stroke={ray} strokeWidth="1.6" />

      {/* razele: undele vocii */}
      <g stroke={ray} strokeWidth="4.2" strokeLinecap="round">
        {Array.from({ length: RAYS }, (_, i) => (
          <line key={i} ref={(el) => { rays.current[i] = el }} x1="50" y1="19" x2="50" y2="13" />
        ))}
      </g>

      {/* discul */}
      <circle cx="50" cy="50" r="26" fill={`url(#hc${uid})`} />
      <circle cx="50" cy="50" r="26" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1" />

      {eyes && (
        <g className="zirka-orb-eyes">
          {state === 'speaking' ? (
            <>
              <path d="M40 49 q3.5 -4.5 7 0" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
              <path d="M53 49 q3.5 -4.5 7 0" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
            </>
          ) : (
            <g className="zirka-orb-blink">
              <rect x={state === 'thinking' ? 42 : 41} y={state === 'thinking' ? 41 : 43} width="5" height={state === 'listening' ? 10 : 8.5} rx="2.5" fill={ink} />
              <rect x={state === 'thinking' ? 55 : 54} y={state === 'thinking' ? 41 : 43} width="5" height={state === 'listening' ? 10 : 8.5} rx="2.5" fill={ink} />
            </g>
          )}
          {/* obrajii: o umbră caldă, ca să pară prietenos */}
          <ellipse cx="37.5" cy="58" rx="3.6" ry="2" fill="#ff6b5b" fillOpacity="0.35" />
          <ellipse cx="62.5" cy="58" rx="3.6" ry="2" fill="#ff6b5b" fillOpacity="0.35" />
        </g>
      )}
    </svg>
  )
}
