// Owner: Robert. Sfera lui Aphelios (WAVEZ 2): ascultă (unde care pleacă), gândește (inele care se rotesc),
// vorbește (miezul crește cu volumul), stă (respiră încet). Desen propriu, SVG, în culorile WAVEZ.
import './hud.css'

import { ORB_LABEL, type OrbState } from './orb'

export default function HudOrb({ state, level = 0, size = 280 }: { state: OrbState; /** 0..1, volumul când vorbește */ level?: number; size?: number }) {
  const scale = state === 'speaking' ? 1 + Math.min(1, level) * 0.18 : 1
  const core = state === 'listening' ? '#22d3ee' : state === 'thinking' ? '#a78bfa' : '#fbbf24'
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className="hud-orb" data-state={state} role="img" aria-label={`Aphelios: ${ORB_LABEL[state]}`}>
      <defs>
        <radialGradient id="orb-core" cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor="#fff7ed" />
          <stop offset="35%" stopColor={core} />
          <stop offset="100%" stopColor="#0b1222" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="orb-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={core} stopOpacity="0.45" />
          <stop offset="100%" stopColor={core} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="98" fill="url(#orb-glow)" />
      {[0, 1, 2].map((i) => (
        <circle key={i} className={`hud-orb-wave w${i + 1}`} cx="100" cy="100" r="54" fill="none" stroke="#22d3ee" strokeWidth="1.5" opacity={state === 'listening' ? 0.6 : 0} />
      ))}
      <g className="hud-orb-ring">
        <circle cx="100" cy="100" r="82" fill="none" stroke="#22d3ee" strokeOpacity="0.5" strokeWidth="1.2" strokeDasharray="4 10 30 10" />
      </g>
      <g className="hud-orb-ring rev">
        <circle cx="100" cy="100" r="70" fill="none" stroke="#fbbf24" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="60 14 6 14" />
      </g>
      {/* gradații pe cercul exterior, ca pe un cadran */}
      {Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2
        const r1 = 92, r2 = i % 4 === 0 ? 86 : 89
        return <line key={i} x1={100 + r1 * Math.cos(a)} y1={100 + r1 * Math.sin(a)} x2={100 + r2 * Math.cos(a)} y2={100 + r2 * Math.sin(a)} stroke="#67e8f9" strokeOpacity="0.35" strokeWidth="1" />
      })}
      <g className="hud-orb-core" style={{ transform: `scale(${scale})` }}>
        <circle cx="100" cy="100" r="50" fill="url(#orb-core)" />
        <circle cx="100" cy="100" r="50" fill="none" stroke={core} strokeOpacity="0.8" strokeWidth="1.5" />
      </g>
    </svg>
  )
}
