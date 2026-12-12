import type { CrowdZone } from '../../api/types'
import { LEVELS } from '../festival/levels'
import { cn } from '../ui'
import { CATEGORIES, type MapPlace } from './categories'
import FestivalArt from './FestivalArt'
import MapScroller from './MapScroller'
import type { Route } from './route'
import RouteLine from './RouteLine'
import { routeFocus, startsAbove } from './routeLabels'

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
  /** ruta până la un punct de apă, de prim ajutor sau până la zona unui prieten */
  route?: Route
}

/** Pe telefon desenul e mai lat decât ecranul și se derulează pe orizontală, ca pinii să rămână ușor de atins. */
export default function FestivalMap({ all, places, selectedSlug, onSelect, zones, route }: Props) {
  const landmarks = all.filter((p) => LANDMARKS.includes(p.slug))
  const pins = places.filter((p) => !LANDMARKS.includes(p.slug))
  const target = all.find((p) => p.slug === selectedSlug)

  // Locul ales din listă sau ruta ajunge în centru; fără ele, harta pornește din stânga, unde niciun nume nu e tăiat
  const x = route ? routeFocus(route) : (target?.map_xy?.[0] ?? 0)
  return (
    <MapScroller label="Harta festivalului" focus={x} minWidth="min-w-[760px]" reveal={route}>
        <FestivalArt />
        {zones && (
          <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full">
            {zones.map((z) => {
              const [cx, cy, r] = ZONES[z.slug]?.blob ?? []
              const { color } = LEVELS[z.level]
              return r && (
                <g key={z.slug}>
                  <ellipse cx={cx} cy={cy} rx={r} ry={r * 0.7} fill={color} fillOpacity=".16" />
                  <ellipse cx={cx} cy={cy} rx={r} ry={r * 0.7} fill="none" stroke={color} strokeOpacity=".7" strokeWidth="2" strokeDasharray="6 6" />
                </g>
              )
            })}
          </svg>
        )}

        {route && <RouteLine route={route} end={selectedSlug === route.to.slug ? undefined : `${route.to.name} · ${route.minutes} min`} />}

        {landmarks.map((p) => p.map_xy && (
          <button
            key={p.slug}
            type="button"
            aria-pressed={p.slug === selectedSlug}
            aria-label={p.name}
            onClick={() => onSelect(p.slug)}
            style={{ left: `${p.map_xy[0]}%`, top: `${p.map_xy[1]}%` }}
            className="group absolute flex h-[17%] w-[14%] -translate-x-1/2 -translate-y-1/2 items-end justify-center rounded-[22px] transition-colors hover:bg-white/[0.03] aria-pressed:bg-primary/[0.06]"
          >
            {/* Cu aglomerația pornită, numele vine din eticheta zonei */}
            {!(zones && p.slug !== 'terenuri-padel') && (
              <span className="translate-y-3/5 rounded-full bg-canvas/90 px-3 py-1 font-display text-[13px] font-semibold tracking-tight whitespace-nowrap text-ink ring-1 ring-white/10 backdrop-blur-sm transition-colors group-hover:ring-white/30 group-aria-pressed:bg-primary group-aria-pressed:text-on-primary group-aria-pressed:ring-primary">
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
              style={{ left: `${at[0]}%`, top: `${at[1]}%` }}
              className="pointer-events-none absolute z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-canvas/90 py-1 pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap text-ink ring-1 ring-white/10 backdrop-blur-sm"
            >
              <span aria-hidden className="size-2 rounded-full" style={{ background: color }} />
              {z.name} <span className="text-muted">· {label}</span>
            </span>
          )
        })}

        {pins.map((p) => {
          if (!p.map_xy) return null
          const { color, ink, icon: Icon, label } = CATEGORIES[p.category]
          const chosen = p.slug === selectedSlug
          return (
            <button
              key={p.slug}
              type="button"
              aria-pressed={chosen}
              aria-label={`${p.name}, ${label}`}
              title={p.name}
              onClick={() => onSelect(p.slug)}
              style={{ left: `${p.map_xy[0]}%`, top: `${p.map_xy[1]}%` }}
              className={cn('group absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full hover:z-10', chosen && 'z-20')}
            >
              <span
                style={{ background: color, color: ink }}
                className={cn(
                  'grid place-items-center rounded-full shadow-[0_0_0_2px_#07080a,0_2px_6px_rgba(0,0,0,.5)] transition-transform duration-150 motion-reduce:transition-none',
                  chosen ? 'size-10 shadow-[0_0_0_2px_#07080a,0_0_0_5px_#d6ff3d,0_6px_16px_rgba(0,0,0,.6)]' : 'size-7 group-hover:scale-115',
                )}
              >
                <Icon aria-hidden className={chosen ? 'size-5' : 'size-3.5'} strokeWidth={2.5} />
              </span>
              {chosen && (
                <span className={cn('absolute rounded-full bg-primary px-3 py-1 font-display text-[13px] font-semibold tracking-tight whitespace-nowrap text-on-primary shadow-[0_4px_14px_rgba(0,0,0,.5)]', (route ? startsAbove(route) : p.map_xy[1] < 15) ? 'top-full mt-2.5' : 'bottom-full mb-2.5', p.map_xy[0] < 12 ? 'left-0' : p.map_xy[0] > 88 ? 'right-0' : '')}>
                  {p.name}{route && ` · ${route.minutes} min`}
                </span>
              )}
            </button>
          )
        })}
    </MapScroller>
  )
}
