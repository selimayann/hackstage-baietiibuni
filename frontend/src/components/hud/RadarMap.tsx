// Owner: Robert. Harta-radar pe zone (WAVEZ 2, /prieteni): zonele așezate după coordonatele lor, oamenii ca puncte
// în zona lor (plin și pulsând = live; gol și estompat = ultimul loc cunoscut), punctul de întâlnire ca o stea.
// Fiecare zonă e un buton: o alegi ca să spui „Sunt aici” fără GPS.
import type { CrowdZone } from '../../api/types'
import './hud.css'
import { isLive, type MeetingPoint, type Person } from './people'

const LEVEL_COLOR: Record<string, string> = { ok: '#34d399', busy: '#fbbf24', crowded: '#fb923c', danger: '#f87171' }
const C = 200
const R = 150

/** Zonele pe un cerc, în ordinea direcției lor reale față de centru (nordul rămâne sus).
 *  Coordonatele adevărate sunt prea apropiate ca zonele să nu se suprapună pe un ecran de telefon. */
function layout(zones: CrowdZone[]) {
  const cy = zones.reduce((s, z) => s + z.lat, 0) / zones.length
  const cx = zones.reduce((s, z) => s + z.lng, 0) / zones.length
  const k = Math.cos((cy * Math.PI) / 180)
  const sorted = [...zones].sort((a, b) => Math.atan2(a.lat - cy, (a.lng - cx) * k) - Math.atan2(b.lat - cy, (b.lng - cx) * k))
  const start = Math.atan2(sorted[0].lat - cy, (sorted[0].lng - cx) * k)
  const r = R - 30
  return new Map(sorted.map((z, i) => {
    const a = start + (i / sorted.length) * Math.PI * 2
    return [z.slug, { x: C + r * Math.cos(a), y: C - r * Math.sin(a) }]
  }))
}

export default function RadarMap({ zones, people, meeting, selected, onSelect, now }: {
  zones: CrowdZone[]
  people: Person[]
  meeting: MeetingPoint | null
  selected: string | null
  onSelect: (slug: string) => void
  now: number
}) {
  const pos = layout(zones)
  const byZone = new Map<string, Person[]>()
  for (const p of people) if (p.zone) byZone.set(p.zone, [...(byZone.get(p.zone) ?? []), p])

  return (
    <svg viewBox="0 0 400 400" className="h-auto w-full max-w-[560px]" role="group" aria-label="Harta-radar a zonelor, cu oamenii tăi">
      <defs>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.28" />
        </linearGradient>
      </defs>
      {/* inele și axe */}
      {[0.33, 0.66, 1].map((f) => <circle key={f} cx={C} cy={C} r={R * f + 20} fill="none" stroke="#22d3ee" strokeOpacity={0.14} />)}
      <line x1={C} y1={10} x2={C} y2={390} stroke="#22d3ee" strokeOpacity={0.1} />
      <line x1={10} y1={C} x2={390} y2={C} stroke="#22d3ee" strokeOpacity={0.1} />
      <text x={C} y={22} textAnchor="middle" fill="#67e8f9" fontSize="10" opacity="0.7">N</text>
      <g className="hud-sweep" aria-hidden="true">
        <path d={`M${C},${C} L${C + R + 20},${C} A${R + 20},${R + 20} 0 0,0 ${C + (R + 20) * Math.cos(-0.5)},${C + (R + 20) * Math.sin(-0.5)} Z`} fill="url(#sweep)" />
      </g>

      {zones.map((z) => {
        const p = pos.get(z.slug)!
        const here = byZone.get(z.slug) ?? []
        const isSel = selected === z.slug
        const isMeet = meeting?.zone === z.slug
        const names = here.map((x) => (x.relation === 'me' ? 'tu' : x.name)).join(', ')
        return (
          <g key={z.slug} role="button" tabIndex={0} aria-pressed={isSel}
            aria-label={`${z.name}${here.length ? `: ${names}` : ''}${isMeet ? ', punctul de întâlnire' : ''}. Apasă ca să alegi zona.`}
            onClick={() => onSelect(z.slug)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(z.slug))}
            className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-[#fde047]">
            <circle cx={p.x} cy={p.y} r={30} fill={LEVEL_COLOR[z.level] ?? '#34d399'} fillOpacity={0.1}
              stroke={isSel ? '#fde047' : LEVEL_COLOR[z.level] ?? '#34d399'} strokeOpacity={isSel ? 1 : 0.55} strokeWidth={isSel ? 2.5 : 1.2} />
            <text x={p.x} y={p.y + 44} textAnchor="middle" fill="#e2e8f0" fontSize="10.5" fontWeight="700">{z.name}</text>
            {isMeet && (
              <g aria-hidden="true">
                <path d={star(p.x, p.y - 30, 9, 4)} fill="#fde047" stroke="#020617" strokeWidth="1.2" />
              </g>
            )}
            {here.map((x, i) => {
              const a = (i / Math.max(1, here.length)) * Math.PI * 2 - Math.PI / 2
              const d = here.length === 1 ? 0 : 15
              const px = p.x + d * Math.cos(a), py = p.y + d * Math.sin(a)
              const live = isLive(x, now)
              const me = x.relation === 'me'
              const color = me ? '#22d3ee' : x.relation === 'family' ? '#fb7185' : '#fbbf24'
              return (
                <g key={x.id} aria-hidden="true">
                  {live && <circle className="hud-live" cx={px} cy={py} r={6} fill={color} />}
                  <circle cx={px} cy={py} r={6} fill={live ? color : 'transparent'} stroke={color} strokeWidth={2} strokeDasharray={live ? undefined : '2 2'} opacity={live ? 1 : 0.6} />
                  <text x={px} y={py - 9} textAnchor="middle" fill={color} fontSize="9" fontWeight="800">{me ? 'TU' : x.name}</text>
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
