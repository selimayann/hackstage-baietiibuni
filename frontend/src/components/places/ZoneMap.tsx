// Owner: Onete. Harta pe zone a unei planete, pentru /harta și /prieteni. Nu cere date: le primește pe toate.
import { useEffect, useRef } from 'react'
import { Flag } from 'lucide-react'
import type { CrowdLevel } from '../../api/types'
import { LEVELS } from '../festival/levels'
import { cn } from '../ui'
import FestivalArt from './FestivalArt'
import PlanetArt from './PlanetArt'
import { routeBetween } from './route'
import { routeFocus } from './routeLabels'
import RouteLine from './RouteLine'

/** O zonă din GET /zones. `x`, `y` și `size` sunt în procente din desen. */
export interface MapZone {
  slug: string
  planet: string
  name: string
  x: number
  y: number
  size: number
  level?: CrowdLevel
}

export interface MapPerson {
  id: string | number
  name: string
  /** slug-ul zonei; fără el, omul nu apare pe hartă */
  zone?: string | null
  /** `false` = ultimul loc cunoscut, desenat estompat */
  live?: boolean
}

interface Props {
  zones: MapZone[]
  people?: MapPerson[]
  /** slug-ul zonei în care vă întâlniți */
  meetingPoint?: string | null
  /** zona apăsată; ține starea în pagina ta */
  selected?: string | null
  /** fără el, zonele nu se pot apăsa */
  onPickZone?: (slug: string) => void
  /** drumul dintre două zone, de exemplu de la tine la un prieten */
  route?: { from: string; to: string } | null
  label?: string
}

const MAX_NAMES = 3

export default function ZoneMap({ zones, people = [], meetingPoint, selected, onPickZone, route, label = 'Harta pe zone' }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const festival = zones.some((z) => z.planet === 'valuri')
  const spot = (slug?: string) => {
    const z = zones.find((x) => x.slug === slug)
    return z && { slug: z.slug, name: z.name, map_xy: [z.x, z.y] as [number, number] }
  }
  const from = spot(route?.from)
  const to = spot(route?.to)
  const path = from && to ? routeBetween(from, to, festival) : undefined

  // Pe telefon desenul e mai lat decât ecranul: pornește de la rută, de la zona aleasă sau de la primul om
  const first = people.find((p) => p.zone)?.zone
  const x = path ? routeFocus(path) : (spot(selected ?? first ?? meetingPoint ?? undefined)?.map_xy[0] ?? 50)
  useEffect(() => {
    const el = box.current
    if (el) el.scrollLeft = (el.scrollWidth * x) / 100 - el.clientWidth / 2
  }, [x])

  return (
    <div ref={box} role="group" aria-label={label} className="overflow-x-auto rounded-3xl border border-line [scrollbar-color:var(--color-line-strong)_transparent]">
      <div className="relative isolate aspect-[1000/640] min-w-[680px] overflow-hidden">
        {festival ? <FestivalArt /> : <PlanetArt zones={zones} />}
        <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full">
          {zones.map((z) => {
            const color = z.level ? LEVELS[z.level].color : '#38bdf8'
            const active = z.slug === selected
            return (
              <ellipse
                key={z.slug} cx={z.x * 10} cy={z.y * 6.4} rx={z.size * 10} ry={z.size * 7}
                fill={color} fillOpacity={active ? 0.6 : 0.35} stroke={active ? '#fbbf24' : color} strokeWidth={active ? 7 : 4}
              />
            )
          })}
        </svg>
        {path && <RouteLine route={path} />}
        {zones.map((z) => {
          const here = people.filter((p) => p.zone === z.slug)
          const meet = meetingPoint === z.slug
          const Tag = onPickZone ? 'button' : 'div'
          const level = z.level && LEVELS[z.level].label
          return (
            <Tag
              key={z.slug}
              {...(onPickZone ? { type: 'button' as const, 'aria-pressed': z.slug === selected, onClick: () => onPickZone(z.slug) } : { role: 'group' })}
              aria-label={[
                level ? `${z.name}: ${level}` : z.name,
                here.length > 0 && `aici: ${here.map((p) => (p.live === false ? `${p.name}, ultimul loc cunoscut` : p.name)).join('; ')}`,
                meet && 'punctul de întâlnire',
              ].filter(Boolean).join('. ')}
              style={{ left: `${z.x}%`, top: `${z.y}%`, minWidth: `${z.size * 2}%`, minHeight: `${z.size * 2.2}%` }}
              className={cn(
                'absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-3xl',
                onPickZone && 'group cursor-pointer',
              )}
            >
              {here.length > 0 && (
                <span className="flex flex-wrap justify-center gap-1">
                  {here.slice(0, MAX_NAMES).map((p) => (
                    <span
                      key={p.id}
                      className={cn(
                        'rounded-full border-2 px-2 py-0.5 text-sm font-bold whitespace-nowrap',
                        p.live === false ? 'border-dashed border-white bg-slate-800 text-white' : 'border-slate-950 bg-white text-slate-950',
                      )}
                    >
                      {p.name}
                    </span>
                  ))}
                  {here.length > MAX_NAMES && <span className="rounded-full bg-white px-2 py-0.5 text-sm font-bold text-slate-950">+{here.length - MAX_NAMES}</span>}
                </span>
              )}
              {meet && (
                <span className="flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-sm font-bold whitespace-nowrap text-on-primary">
                  <Flag aria-hidden className="size-3.5" /> Ne vedem aici
                </span>
              )}
              <span className="rounded-full bg-canvas/85 px-2.5 py-0.5 text-center text-xs font-semibold whitespace-nowrap text-ink group-hover:text-primary group-aria-pressed:bg-primary group-aria-pressed:text-on-primary">
                {z.name}{level && ` · ${level}`}
              </span>
            </Tag>
          )
        })}
      </div>
    </div>
  )
}
