// Owner: Ayan. Asistentul ca o planetă „glitched” (#185): o planetă desenată în WebGL (PlanetOrb), peste care trec
// benzi care o decalează și îi schimbă culoarea, linii de scanare și margini în roșu și albastru, ca un semnal care
// se prinde greu. Starea schimbă ritmul: stă (glitch rar), ascultă (mai des, crește cu vocea omului), gândește
// (culorile se rotesc), vorbește (pulsează după voce). Cu „mișcare redusă” rămâne doar planeta.
import type { CSSProperties } from 'react'
import './galaxy.css'
import PlanetOrb from './PlanetOrb'

export type GlitchState = 'idle' | 'listening' | 'thinking' | 'speaking'

const COLOR: Record<GlitchState, string> = {
  idle: '#5ad8f2',
  listening: '#7cf3ff',
  thinking: '#ff6fae',
  speaking: '#5ad8f2',
}

export default function GlitchPlanet({ state, level = 0, className = '' }: {
  state: GlitchState
  /** 0..1, cât de tare vorbește omul sau asistentul */
  level?: number
  className?: string
}) {
  const lvl = Math.min(1, Math.max(0, level))
  const style = {
    '--gl-scale': (state === 'speaking' || state === 'listening' ? 1 + lvl * 0.06 : 1).toFixed(3),
    '--gl-shift': `${(state === 'listening' ? 3 + lvl * 9 : state === 'speaking' ? 2 + lvl * 6 : 2).toFixed(1)}px`,
  } as CSSProperties
  return (
    <span className={`gx-glitch is-${state} ${className}`} style={style} aria-hidden="true">
      <span className="gx-glitch-core">
        <PlanetOrb color={COLOR[state]} look="swirl" moons={1} seed={state === 'thinking' ? 77 : 41} float={false} spin={state === 'thinking' ? 14 : 40} />
      </span>
      <span className="gx-glitch-band gx-glitch-band--1" />
      <span className="gx-glitch-band gx-glitch-band--2" />
      <span className="gx-glitch-band gx-glitch-band--3" />
      <span className="gx-glitch-scan" />
    </span>
  )
}
