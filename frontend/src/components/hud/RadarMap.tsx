// Owner: Robert. Harta-radar pe zone (WAVEZ 2, /prieteni): zonele așezate după coordonatele lor, oamenii ca puncte
// în zona lor (plin și pulsând = live; gol și estompat = ultimul loc cunoscut), punctul de întâlnire ca o stea.
// Fiecare zonă e un buton: o alegi ca să spui „Sunt aici” fără GPS.
import type { Zone } from '../../api/types'
import './hud.css'

const LEVEL_COLOR: Record<string, string> = { ok: '#34d399', busy: '#fbbf24', crowded: '#fb923c', danger: '#f87171' }
const C = 200

/** Un om pe radar: în zona lui, plin și pulsând dacă e live, gol și estompat dacă e doar ultimul loc cunoscut. */
export interface RadarDot {
  id: string
  name: string
  kind: 'me' | 'friend' | 'family'
  zone: string
  live: boolean
}

/** Zonele se așază după pozițiile desenate de Onete (`x`, `y` în procente), în pătratul din cercul radarului. */
const place = (z: Zone) => ({ x: 46 + (z.x / 100) * 308, y: 46 + (z.y / 100) * 308, r: 20 + z.size * 1.4 })

export default function RadarMap({ zones, dots, meetingZone, selected, focus, onSelect }: {
  zones: Zone[]
  dots: RadarDot[]
  meetingZone: string | null
  selected: string | null
  /** omul căutat (de exemplu, din „arată-mi-l pe hartă” de la Helios) */
  focus?: string | null
  onSelect: (slug: string) => void
}) {
  const byZone = new Map<string, RadarDot[]>()
  for (const d of dots) byZone.set(d.zone, [...(byZone.get(d.zone) ?? []), d])

  return (
    <svg viewBox="0 0 400 400" className="h-auto w-full max-w-[560px]" role="group" aria-label="Harta-radar a zonelor, cu oamenii tăi">
      <defs>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#5ad8f2" stopOpacity="0" />
          <stop offset="100%" stopColor="#5ad8f2" stopOpacity="0.28" />
        </linearGradient>
      </defs>
      {[60, 115, 170, 195].map((r) => <circle key={r} cx={C} cy={C} r={r} fill="none" stroke="#5ad8f2" strokeOpacity={0.12} />)}
      <line x1={C} y1={5} x2={C} y2={395} stroke="#5ad8f2" strokeOpacity={0.08} />
      <line x1={5} y1={C} x2={395} y2={C} stroke="#5ad8f2" strokeOpacity={0.08} />
      <text x={C} y={18} textAnchor="middle" fill="#5ad8f2" fontSize="10" opacity="0.7">N</text>
      <g className="hud-sweep" aria-hidden="true">
        <path d={`M${C},${C} L${C + 195},${C} A195,195 0 0,0 ${C + 195 * Math.cos(-0.5)},${C + 195 * Math.sin(-0.5)} Z`} fill="url(#sweep)" />
      </g>

      {zones.map((z) => {
        const p = place(z)
        const here = byZone.get(z.slug) ?? []
        const isSel = selected === z.slug
        const isMeet = meetingZone === z.slug
        const names = here.map((x) => (x.kind === 'me' ? 'tu' : x.name)).join(', ')
        const color = LEVEL_COLOR[z.level] ?? '#34d399'
        return (
          <g key={z.slug} role="button" tabIndex={0} aria-pressed={isSel}
            aria-label={`${z.name}${z.level === 'crowded' || z.level === 'danger' ? ', aglomerat' : ''}${here.length ? `: ${names}` : ''}${isMeet ? ', punctul de întâlnire' : ''}. Apasă ca să alegi zona.`}
            onClick={() => onSelect(z.slug)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(z.slug))}
            className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-[#ffd84a]">
            <circle cx={p.x} cy={p.y} r={p.r} fill={color} fillOpacity={0.1} stroke={isSel ? '#ffd84a' : color} strokeOpacity={isSel ? 1 : 0.55} strokeWidth={isSel ? 2.5 : 1.2} />
            <text x={p.x} y={p.y + p.r + 13} textAnchor="middle" fill="#f3f1ea" fontSize="11" fontWeight="700">{z.name}</text>
            {(z.level === 'crowded' || z.level === 'danger') && (
              <text x={p.x} y={p.y + p.r + 25} textAnchor="middle" fill={color} fontSize="9.5" fontWeight="800" letterSpacing="0.5">Aglomerat</text>
            )}
            {isMeet && <path d={star(p.x, p.y - p.r, 9, 4)} fill="#ffd84a" stroke="#000000" strokeWidth="1.2" aria-hidden="true" />}
            {here.map((x, i) => {
              const a = (i / Math.max(1, here.length)) * Math.PI * 2 - Math.PI / 2
              const d = here.length === 1 ? 0 : Math.min(15, p.r - 8)
              const px = p.x + d * Math.cos(a), py = p.y + d * Math.sin(a)
              const c = x.kind === 'me' ? '#5ad8f2' : x.kind === 'family' ? '#ff6fae' : '#d6ff3d'
              return (
                <g key={x.id} aria-hidden="true">
                  {x.live && <circle className="hud-live" cx={px} cy={py} r={6} fill={c} />}
                  {focus === x.id && <circle cx={px} cy={py} r={12} fill="none" stroke="#ffd84a" strokeWidth={2} />}
                  <circle cx={px} cy={py} r={6} fill={x.live ? c : 'transparent'} stroke={c} strokeWidth={2} strokeDasharray={x.live ? undefined : '2 2'} opacity={x.live ? 1 : 0.6} />
                  <text x={px} y={py - 9} textAnchor="middle" fill={c} fontSize="9" fontWeight="800">{x.kind === 'me' ? 'TU' : x.name}</text>
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}

function star(cx: number, cy: number, r1: number, r2: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? r2 : r1
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    return `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`
  }).join(' ') + 'Z'
}
