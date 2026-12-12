// Owner: Robert. O planetă stilizată (WAVEZ 2, /planete): sferă moale și lucioasă, cu textură ca de marmură
// în culorile ei, lumină caldă din stânga-sus, lumină de margine, umbră și, la unele, inel. Desen propriu, în CSS + SVG.
import type { CSSProperties } from 'react'
import './planets.css'

export type PlanetLook = 'bands' | 'swirl' | 'rock'

/** Textura de suprafață, ca imagine SVG (zgomot fractal, deformat), peste culoarea planetei. */
function texture(look: PlanetLook, seed: number) {
  const f = look === 'bands' ? '0.004 0.06' : look === 'swirl' ? '0.012' : '0.06'
  const scale = look === 'bands' ? 40 : look === 'swirl' ? 70 : 12
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'>
    <filter id='t' x='0' y='0' width='100%' height='100%'>
      <feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='4' seed='${seed}' result='n'/>
      <feDisplacementMap in='n' in2='n' scale='${scale}' xChannelSelector='R' yChannelSelector='G'/>
      <feColorMatrix type='saturate' values='0'/>
      <feComponentTransfer><feFuncA type='linear' slope='1'/><feFuncR type='gamma' exponent='${look === 'rock' ? 1.6 : 1.2}'/></feComponentTransfer>
    </filter>
    <rect width='300' height='300' filter='url(#t)'/>
  </svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`
}

export default function PlanetSphere({ color, look, ring = false, seed = 3, size, selected = false, delay = 0 }: {
  color: string
  look: PlanetLook
  ring?: boolean
  seed?: number
  /** diametrul, în unități CSS (de exemplu „18%” sau „120px”) */
  size: string
  selected?: boolean
  /** decalajul plutirii, ca planetele să nu se miște la unison */
  delay?: number
}) {
  const style = {
    '--pc': color,
    '--tex': texture(look, seed),
    width: size,
    animationDelay: `${-delay}s`,
  } as CSSProperties
  return (
    <span className={`planet ${selected ? 'is-selected' : ''}`} style={style} aria-hidden="true">
      {ring && <span className="planet-ring planet-ring--back" />}
      <span className="planet-body">
        <span className="planet-shade" />
      </span>
      {ring && <span className="planet-ring planet-ring--front" />}
      <span className="planet-shadow" />
    </span>
  )
}
