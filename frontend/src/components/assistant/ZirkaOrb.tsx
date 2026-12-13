// Helios, asistentul cu voce: un soare adevărat, animat din straturi.
// Imaginea e a lui Ayan (soarele dat de el, `sun/`), decupată de pe fundal și despărțită în două:
// - discul (suprafața): două copii suprapuse care se rotesc încet în sensuri opuse, a doua în mod „overlay”;
//   petele luminoase alunecă unele peste altele și suprafața pare că fierbe;
// - coroana (razele): două copii, una întoarsă în oglindă, care se leagănă și se lungesc în ritmuri diferite,
//   peste o rotire foarte lentă: flăcările se mișcă, nu se învârt ca o roată;
// - fumul: câteva rotocoale care se ridică de pe margine, se lărgesc și se sting (mai puține la iconița mică).
// Starea se vede fără să strice soarele: ascultă (un cerc cyan care se lărgește), gândește (un arc luminos aleargă
// în jur, razele se rotesc mai repede), vorbește (soarele pulsează cu vocea).
// Totul se mișcă doar cu `transform` și `opacity` (fără JavaScript pe cadru, fără filtre). Cu „mișcare redusă”
// rămâne nemișcat. Numele componentei și al fișierului rămân cele vechi (#195).
import type { CSSProperties } from 'react'
import corona192 from './sun/corona-192.webp'
import corona512 from './sun/corona-512.webp'
import disc192 from './sun/disc-192.webp'
import disc512 from './sun/disc-512.webp'
import sun96 from './sun/sun-96.webp'
import './zirka.css'

export type ZirkaOrbState = 'idle' | 'listening' | 'thinking' | 'speaking'

/** Culoarea semnelor de stare (aceleași culori ca punctul de stare din fereastra de chat). */
const ACCENT: Record<ZirkaOrbState, string> = {
  idle: '#ffb648',
  listening: '#5ad8f2',
  thinking: '#ff7ab8',
  speaking: '#ffd36a',
}

/** Rotocoalele de fum: de unde pleacă (x, % din lățime), cât de mari (% din lățime), cât durează, când pornesc, încotro alunecă. */
const SMOKE_BACK = [
  { x: 32, s: 36, d: 5.4, delay: -0.6, drift: -42 },
  { x: 52, s: 44, d: 6.8, delay: -3.1, drift: 18 },
  { x: 68, s: 34, d: 4.9, delay: -1.9, drift: 46 },
  { x: 44, s: 30, d: 6.1, delay: -4.4, drift: -12 },
  { x: 60, s: 38, d: 7.6, delay: -6.0, drift: 34 },
]
const SMOKE_FRONT = [
  { x: 58, s: 26, d: 7.4, delay: -2.6, drift: 30 },
  { x: 40, s: 24, d: 6.3, delay: -5.2, drift: -30 },
]

const wisp = (w: (typeof SMOKE_BACK)[number], i: number) => (
  <i
    key={i}
    style={
      { '--x': `${w.x}%`, '--s': `${w.s}%`, '--d': `${w.d}s`, '--delay': `${w.delay}s`, '--drift': `${w.drift}%` } as CSSProperties
    }
  />
)

const img = (src: string, className?: string) => <img src={src} className={className} alt="" draggable={false} decoding="async" />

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
  const big = size > 96
  const disc = big ? disc512 : disc192
  const corona = big ? corona512 : corona192
  const l = Math.min(1, Math.max(0, level))
  // soarele pulsează cu vocea: a omului când ascultă, a lui când vorbește
  const pulse = state === 'speaking' || state === 'listening' ? 1 + l * 0.08 : 1
  return (
    <span
      className={`helios zirka-orb ${className}`}
      data-state={state}
      style={{ '--helios-size': `${size}px`, '--helios-accent': ACCENT[state], '--helios-pulse': pulse.toFixed(3) } as CSSProperties}
      aria-hidden="true"
    >
      <span className="helios-smoke">{(big ? SMOKE_BACK : SMOKE_BACK.slice(0, 3)).map(wisp)}</span>
      <span className="helios-glow" />
      <span className="helios-sun">
        <span className="helios-rays">
          <span className="helios-flare helios-flare-a">{img(corona)}</span>
          <span className="helios-flare helios-flare-b">{img(corona)}</span>
        </span>
        <span className="helios-disc">
          {img(disc, 'helios-surface')}
          {img(disc, 'helios-boil')}
        </span>
      </span>
      <span className="helios-smoke helios-smoke-front">{(big ? SMOKE_FRONT : SMOKE_FRONT.slice(0, 1)).map(wisp)}</span>
      {/* gândește: un arc luminos aleargă în jur; ascultă: un cerc care se lărgește */}
      <svg viewBox="0 0 100 100" className="helios-layer helios-scan">
        <circle cx="50" cy="50" r="47" fill="none" stroke="var(--helios-accent)" strokeWidth="2.2" strokeLinecap="round" pathLength="360" strokeDasharray="70 290" />
      </svg>
      <span className="helios-ripple" />
    </span>
  )
}

/** Soarele mic și nemișcat de lângă mesajele lui Helios (28 px). La un mesaj de eroare e stins (gri). */
export function HeliosMark({ error = false, className = 'block size-7' }: { error?: boolean; className?: string }) {
  return (
    <img
      src={sun96}
      className={className}
      style={error ? { filter: 'grayscale(0.85) brightness(0.85)' } : undefined}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
    />
  )
}
