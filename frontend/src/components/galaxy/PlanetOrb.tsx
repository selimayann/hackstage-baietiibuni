// Owner: Ayan. O planetă desenată în CSS + SVG: sferă cu suprafață care se rotește, lumină dintr-o parte,
// atmosferă, inel în benzi (ca la Saturn), sateliți pe orbită și, la planeta de gheață, calote și ninsoare.
// Culoarea, suprafața, inelul și sateliții vin de la server (Planet.color, look, ring, moons). Desen propriu.
import type { CSSProperties } from 'react'
import type { PlanetLook } from '../../api/types'
import './galaxy.css'

type Layer = { seed: number; f: string; oct: number; rgb: string; a: number; b: number }

// Fiecare strat e zgomot fractal care se repetă fără cusătură (stitchTiles), transformat în pete
// întunecate, luminoase sau incandescente. Fără mix-blend-mode: straturile au deja culoare și transparență.
const LOOKS: Record<PlanetLook, (seed: number) => Layer[]> = {
  swirl: (s) => [
    { seed: s, f: '0.008 0.017', oct: 4, rgb: '0 0 0', a: 2.1, b: -0.85 },
    { seed: s + 11, f: '0.006 0.02', oct: 3, rgb: '1 1 1', a: 1.9, b: -0.95 },
  ],
  bands: (s) => [
    { seed: s, f: '0.002 0.05', oct: 3, rgb: '0 0 0', a: 2.0, b: -0.75 },
    { seed: s + 11, f: '0.003 0.08', oct: 2, rgb: '1 1 1', a: 1.8, b: -0.85 },
    { seed: s + 23, f: '0.02 0.03', oct: 3, rgb: '0.35 0.1 0', a: 2.4, b: -1.35 },
  ],
  rock: (s) => [
    { seed: s, f: '0.03', oct: 5, rgb: '0 0 0', a: 2.6, b: -1.05 },
    { seed: s + 11, f: '0.06', oct: 3, rgb: '0 0 0', a: 3.0, b: -1.6 },
    { seed: s + 23, f: '0.018', oct: 3, rgb: '1 1 1', a: 1.4, b: -0.8 },
  ],
  ice: (s) => [
    { seed: s, f: '0.01 0.022', oct: 4, rgb: '0.05 0.2 0.45', a: 2.0, b: -0.9 },
    { seed: s + 11, f: '0.012 0.03', oct: 4, rgb: '1 1 1', a: 4.2, b: -2.25 },
    { seed: s + 23, f: '0.05', oct: 2, rgb: '1 1 1', a: 2.2, b: -1.25 },
  ],
  lava: (s) => [
    { seed: s, f: '0.02', oct: 4, rgb: '0 0 0', a: 3.2, b: -1.0 },
    { seed: s + 11, f: '0.016', oct: 4, rgb: '1 0.55 0.1', a: 7, b: -3.9 },
    { seed: s + 23, f: '0.03', oct: 3, rgb: '1 0.9 0.5', a: 9, b: -5.6 },
  ],
}

const cache = new Map<string, string>()

/** Suprafața ca imagine SVG de 512 × 256, care se repetă pe orizontală. */
function texture(look: PlanetLook, seed: number): string {
  const key = `${look}:${seed}`
  const hit = cache.get(key)
  if (hit) return hit
  const layers = (LOOKS[look] ?? LOOKS.swirl)(seed)
  const filters = layers.map((l, i) => {
    const [r, g, b] = l.rgb.split(' ')
    return `<filter id='f${i}' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>
      <feTurbulence type='fractalNoise' baseFrequency='${l.f}' numOctaves='${l.oct}' seed='${l.seed}' stitchTiles='stitch'/>
      <feColorMatrix values='0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  ${l.a} 0 0 0 ${l.b}'/>
    </filter>`
  }).join('')
  const rects = layers.map((_, i) => `<rect width='512' height='256' filter='url(#f${i})'/>`).join('')
  const url = `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='512' height='256'>${filters}${rects}</svg>`)}")`
  cache.set(key, url)
  return url
}

/** Un număr stabil din slug, ca fiecare planetă să aibă mereu aceeași suprafață. */
export function seedOf(text: string): number {
  let h = 7
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 997
  return h + 1
}

export default function PlanetOrb({ color, look = 'swirl', ring = false, moons = 0, seed = 3, size = '100%', spin = 48, float = true, className = '' }: {
  color: string
  look?: PlanetLook
  ring?: boolean
  /** 0–3 sateliți */
  moons?: number
  seed?: number
  /** diametrul, în unități CSS */
  size?: string
  /** în câte secunde face suprafața o rotație */
  spin?: number
  /** plutește ușor în sus și în jos */
  float?: boolean
  className?: string
}) {
  const style = { '--pc': color, '--tex': texture(look, seed), '--spin': `${spin}s`, width: size, animationDelay: `${-(seed % 7)}s` } as CSSProperties
  return (
    <span className={`gx-orb gx-look-${look} ${float ? 'gx-float' : ''} ${className}`} style={style} aria-hidden="true">
      <span className="gx-orb-halo" />
      {ring && <span className="gx-orb-ring gx-orb-ring--back" />}
      <span className="gx-orb-body">
        <span className="gx-orb-tex" />
        {look === 'ice' && <span className="gx-orb-caps" />}
        <span className="gx-orb-shade" />
      </span>
      {ring && <span className="gx-orb-ring gx-orb-ring--front" />}
      {Array.from({ length: Math.max(0, Math.min(3, moons)) }, (_, i) => (
        <span key={i} className={`gx-orb-moon gx-orb-moon--${i + 1}`}><i /></span>
      ))}
      {look === 'ice' && <span className="gx-orb-snow">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</span>}
    </span>
  )
}
