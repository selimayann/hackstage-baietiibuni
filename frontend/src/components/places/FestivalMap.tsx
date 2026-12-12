import { useEffect, useRef } from 'react'
import type { CrowdZone } from '../../api/types'
import { LEVELS } from '../festival/levels'
import { cn } from '../ui'
import { CATEGORIES, type MapPlace } from './categories'
import FestivalArt from './FestivalArt'
import type { Route } from './route'

/** Locurile desenate mari pe hartă: rămân mereu pe ea, ca repere. */
const LANDMARKS = ['scena-dunelor', 'scena-plajei', 'faleza-valurilor', 'curtea-cu-nuci', 'camping-pescarusul', 'terenuri-padel']

/** Unde stă eticheta fiecărei zone de aglomerație (zones.json), în procente, și cât de mare e pata ei, în pixeli din desen. */
const ZONES: Record<string, { at: [number, number]; blob: [number, number, number] }> = {
  'intrarea-nord': { at: [88.5, 26], blob: [885, 165, 48] },
  'fata-scenei': { at: [86, 62], blob: [860, 375, 92] },
  faleza: { at: [55.5, 75], blob: [560, 440, 88] },
  camping: { at: [33.5, 33], blob: [335, 155, 92] },
  'curtea-cu-nuci': { at: [33.5, 61.5], blob: [335, 340, 76] },
  'scena-plajei': { at: [18.5, 80], blob: [185, 465, 80] },
}

interface Props {
  /** toate locurile, pentru repere */
  all: MapPlace[]
  /** pinii ceruți de filtre */
  places: MapPlace[]
  selectedSlug?: string
  onSelect: (slug: string) => void
  zones?: CrowdZone[]
  /** ruta până la cel mai apropiat punct de apă sau de prim ajutor */
  route?: Route
}

/** Pe telefon desenul e mai lat decât ecranul și se derulează pe orizontală, ca pinii să rămână ușor de atins. */
export default function FestivalMap({ all, places, selectedSlug, onSelect, zones, route }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const landmarks = all.filter((p) => LANDMARKS.includes(p.slug))
  const pins = places.filter((p) => !LANDMARKS.includes(p.slug))
  const target = all.find((p) => p.slug === selectedSlug)

  // Locul ales din listă sau mijlocul rutei ajunge în centru; fără ele, harta pornește centrată
  const x = route ? (route.line[0][0] + route.line[route.line.length - 1][0]) / 20 : (target?.map_xy?.[0] ?? 50)
  useEffect(() => {
    const el = box.current
    if (el) el.scrollLeft = (el.scrollWidth * x) / 100 - el.clientWidth / 2
  }, [x])

  // Pe telefon harta stă sub filtre: după ce alegi de unde pleci, pagina coboară la ea
  useEffect(() => {
    if (route && window.matchMedia('(max-width: 1023px)').matches) box.current?.scrollIntoView({ block: 'nearest' })
  }, [route])

  // Etichetele capetelor stau în afara rutei, ca să nu se acopere între ele
  const start = route?.line[0]
  const startAbove = !!route && !!start && start[1] < route.line[route.line.length - 1][1]

  return (
    <div ref={box} role="group" aria-label="Harta festivalului" className="scroll-mt-20 scroll-mb-20 overflow-x-auto rounded-3xl border border-line [scrollbar-color:var(--color-line-strong)_transparent]">
      <div className="relative isolate aspect-[1000/640] min-w-[760px] overflow-hidden">
        <FestivalArt />
        {zones && (
          <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full">
            {zones.map((z) => {
              const [cx, cy, r] = ZONES[z.slug]?.blob ?? []
              const { color } = LEVELS[z.level]
              return r && <ellipse key={z.slug} cx={cx} cy={cy} rx={r} ry={r * 0.7} fill={color} fillOpacity=".4" stroke={color} strokeWidth="4" />
            })}
          </svg>
        )}

        {route && (
          <svg viewBox="0 0 1000 640" aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full">
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              <polyline points={route.line.join(' ')} stroke="#020617" strokeWidth="13" />
              <polyline points={route.line.join(' ')} stroke="#fff" strokeWidth="6" strokeDasharray="1 13" />
            </g>
            <circle cx={route.line[0][0]} cy={route.line[0][1]} r="11" fill="#fff" stroke="#020617" strokeWidth="5" />
          </svg>
        )}

        {landmarks.map((p) => p.map_xy && (
          <button
            key={p.slug}
            type="button"
            aria-pressed={p.slug === selectedSlug}
            aria-label={p.name}
            onClick={() => onSelect(p.slug)}
            style={{ left: `${p.map_xy[0]}%`, top: `${p.map_xy[1]}%` }}
            className="group absolute flex h-[17%] w-[14%] -translate-x-1/2 -translate-y-1/2 items-end justify-center rounded-3xl aria-pressed:ring-3 aria-pressed:ring-primary"
          >
            {/* Cu aglomerația pornită, numele vine din eticheta zonei */}
            {!(zones && p.slug !== 'terenuri-padel') && (
              <span className="translate-y-3/5 rounded-full bg-canvas/85 px-2.5 py-0.5 font-display text-sm tracking-wide whitespace-nowrap uppercase group-hover:text-primary group-aria-pressed:bg-primary group-aria-pressed:text-on-primary">
                {p.name}
              </span>
            )}
          </button>
        ))}

        {zones?.map((z) => {
          const at = ZONES[z.slug]?.at
          const { color, label } = LEVELS[z.level]
          return at && (
            <span
              key={z.slug}
              style={{ left: `${at[0]}%`, top: `${at[1]}%`, borderColor: color }}
              className="pointer-events-none absolute -translate-x-1/2 rounded-lg border-2 bg-white px-1.5 py-0.5 text-center text-xs leading-tight font-semibold whitespace-nowrap text-slate-950"
            >
              {z.name}: {label}
            </span>
          )
        })}

        {pins.map((p) => {
          if (!p.map_xy) return null
          const { color, icon: Icon, label } = CATEGORIES[p.category]
          const chosen = p.slug === selectedSlug
          return (
            <button
              key={p.slug}
              type="button"
              aria-pressed={chosen}
              aria-label={`${p.name}, ${label}`}
              title={p.name}
              onClick={() => onSelect(p.slug)}
              style={{ left: `${p.map_xy[0]}%`, top: `${p.map_xy[1]}%`, background: color }}
              className={cn(
                'absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-canvas text-canvas ring-2 ring-white hover:z-10',
                chosen && 'z-20 size-11 ring-4 ring-primary',
              )}
            >
              <Icon aria-hidden className={chosen ? 'size-6' : 'size-4'} strokeWidth={2.5} />
              {chosen && (
                <span className={cn('absolute rounded-full bg-primary px-2.5 py-0.5 text-sm font-bold whitespace-nowrap text-on-primary', (route ? startAbove : p.map_xy[1] < 15) ? 'top-full mt-2' : 'bottom-full mb-2', p.map_xy[0] < 12 ? 'left-0' : p.map_xy[0] > 88 ? 'right-0' : '')}>
                  {p.name}{route && ` · ${route.minutes} min`}
                </span>
              )}
            </button>
          )
        })}
        {start && (
          <span
            style={{ left: `${start[0] / 10}%`, top: `${start[1] / 6.4}%` }}
            className={cn(
              'pointer-events-none absolute z-20 rounded-full bg-white px-2.5 py-0.5 text-sm font-bold whitespace-nowrap text-slate-950',
              startAbove ? '-translate-y-[170%]' : 'translate-y-[70%]',
              start[0] < 80 ? '' : start[0] > 920 ? '-translate-x-full' : '-translate-x-1/2',
            )}
          >
            Ești aici
          </span>
        )}
      </div>
    </div>
  )
}
