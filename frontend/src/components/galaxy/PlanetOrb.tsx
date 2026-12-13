// Owner: Ayan. O planetă: sferă reală, desenată în WebGL (planetGL.ts), cu suprafață, relief, atmosferă,
// inel, sateliți și lumină dintr-o parte. Culoarea, suprafața, inelul și sateliții vin de la server
// (Planet.color, look, ring, moons). Fără WebGL rămâne o sferă simplă, din CSS. Desen propriu.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { PlanetLook } from '../../api/types'
import './galaxy.css'
import { hexToRgb, mountPlanet, planetsSupported, type OrbParams } from './planetGL'

const LOOK_ID: Record<PlanetLook, number> = { swirl: 0, bands: 1, rock: 2, ice: 3, lava: 4 }

/** Un număr stabil din slug, ca fiecare planetă să aibă mereu aceeași suprafață. */
export function seedOf(text: string): number {
  let h = 7
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 997
  return h + 1
}

export default function PlanetOrb({ color, look = 'swirl', ring = false, moons = 0, aura = false, logo = null, sun = false, seed = 3, size = '100%', spin = 48, float = true, light, paused = false, res = 1, className = '' }: {
  color: string
  look?: PlanetLook
  ring?: boolean
  /** 0–3 sateliți */
  moons?: number
  /** aripi de lumină în jur: planeta principală; 'core' = centrul galaxiei, cu raze, unde de energie și scântei */
  aura?: boolean | 'core'
  /** logo-ul festivalului, care plutește în fața planetei (adresa imaginii) */
  logo?: string | null
  /** desenează soarele în locul unei planete */
  sun?: boolean
  seed?: number
  /** diametrul sferei, în unități CSS */
  size?: string
  /** în câte secunde face o rotație */
  spin?: number
  /** plutește ușor în sus și în jos */
  float?: boolean
  /** direcția luminii [x, y, z]; obiectul poate fi schimbat la fiecare cadru (sistemul solar) */
  light?: ArrayLike<number>
  /** nu se redesenează (când nu se vede) */
  paused?: boolean
  /** doar pe telefon: cât din rezoluție se desenează (0,3–1), pentru o planetă arătată micșorată */
  res?: number
  className?: string
}) {
  const [gl] = useState(planetsSupported)
  const [drawn, setDrawn] = useState(false) // până la primul desen WebGL se vede sfera din CSS
  const canvas = useRef<HTMLCanvasElement>(null)
  const count = Math.max(0, Math.min(3, moons))
  // canvasul e mai mare decât sfera, ca să încapă atmosfera, inelul, sateliții sau coroana soarelui
  const k = sun ? 3 : aura === 'core' ? 3.4 : ring || aura || count > 0 ? 2.3 : 1.45
  const make = (): OrbParams => ({ rgb: hexToRgb(color), look: LOOK_ID[look] ?? 0, ring, aura: aura === 'core' ? 2 : aura ? 1 : 0, moons: count, seed, sun, k, spin, light: light ?? null, off: paused, res })
  const params = useRef<OrbParams | null>(null)
  useEffect(() => { params.current = make() })

  useEffect(() => {
    if (!gl || !canvas.current) return
    return mountPlanet(canvas.current, () => params.current ?? make(), () => setDrawn(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl])

  const pad = `${(-(k - 1) / 2) * 100}%`
  return (
    <span className={`gx-orb ${float ? 'gx-float' : ''} ${className}`} style={{ '--pc': color, width: size, animationDelay: `${-(seed % 7)}s` } as CSSProperties} aria-hidden="true">
      {!drawn && <span className={`gx-orb-flat ${sun ? 'is-sun' : ''}`} />}
      {gl && <canvas ref={canvas} className="gx-orb-gl" style={{ left: pad, top: pad, width: `${k * 100}%`, height: `${k * 100}%` }} />}
      {logo && <img className="gx-orb-logo" src={logo} alt="" draggable={false} />}
    </span>
  )
}
