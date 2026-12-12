import type { CrowdZone } from '../../api/types'
import { LEVELS } from '../festival/levels'
import { CATEGORIES, MINOR, type MapPlace } from './categories'
import FestivalArt from './FestivalArt'
import MapPin from './MapPin'
import MapScroller from './MapScroller'
import type { Route, Spot } from './route'
import RouteLine from './RouteLine'
import { routeFocus, startsAbove } from './routeLabels'

/** Locurile desenate mari pe hartă: rămân mereu pe ea, ca repere. */
const LANDMARKS = ['scena-dunelor', 'scena-plajei', 'faleza-valurilor', 'curtea-cu-nuci', 'camping-pescarusul', 'terenuri-padel']

/** Intrarea principală își arată mereu numele, ca scenele. */
const NAMED = ['intrarea-nord']

/** Unde stă eticheta fiecărei zone de aglomerație (zones.json), în procente, și cât de mare e pata ei, în pixeli din desen. */
const ZONES: Record<string, { at: [number, number]; blob: [number, number, number] }> = {
  'intrarea-nord': { at: [88.5, 26], blob: [885, 165, 48] },
  'fata-scenei': { at: [86, 62], blob: [860, 375, 92] },
  faleza: { at: [55.5, 75], blob: [560, 440, 88] },
  camping: { at: [33.5, 33], blob: [335, 155, 92] },
  'curtea-cu-nuci': { at: [33.5, 61.5], blob: [335, 340, 76] },
  'scena-plajei': { at: [18.5, 80], blob: [185, 465, 80] },
}

/** Capătul rutei cade pe reperul ăsta sau chiar sub el, peste numele lui. */
const isNear = (a: Spot, b: Spot) => !!a.map_xy && !!b.map_xy && Math.abs(a.map_xy[0] - b.map_xy[0]) < 5 && Math.abs(a.map_xy[1] - b.map_xy[1]) < 12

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
              return r && <ellipse key={z.slug} cx={cx} cy={cy} rx={r} ry={r * 0.7} fill={color} fillOpacity=".4" stroke={color} strokeWidth="4" />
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
            className="group absolute flex h-[17%] w-[14%] -translate-x-1/2 -translate-y-1/2 items-end justify-center rounded-3xl aria-pressed:ring-3 aria-pressed:ring-primary"
          >
            {/* Cu aglomerația pornită, numele vine din eticheta zonei; capetele rutei au eticheta lor */}
            {!(zones && p.slug !== 'terenuri-padel') && !(route && [route.from, route.to].some((end) => isNear(end, p))) && (
              <span className="map-label translate-y-3/5 rounded-full px-3 py-0.5 font-display text-sm tracking-wide whitespace-nowrap uppercase group-hover:text-primary group-aria-pressed:bg-primary group-aria-pressed:text-on-primary">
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
              className="map-label pointer-events-none absolute flex -translate-x-1/2 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-tight font-semibold whitespace-nowrap"
            >
              <span aria-hidden className="size-2.5 rounded-full ring-1 ring-white" style={{ background: color }} />
              {z.name}: {label}
            </span>
          )
        })}

        {pins.map((p) => {
          if (!p.map_xy) return null
          const { color, icon, label } = CATEGORIES[p.category]
          const chosen = p.slug === selectedSlug
          return (
            <MapPin
              key={p.slug}
              name={p.name}
              kind={label}
              color={color}
              icon={icon}
              at={p.map_xy}
              small={MINOR.includes(p.category)}
              named={NAMED.includes(p.slug) && !zones}
              chosen={chosen}
              note={chosen && route ? `${route.minutes} min` : undefined}
              labelBelow={chosen && !!route && startsAbove(route)}
              onSelect={() => onSelect(p.slug)}
            />
          )
        })}
    </MapScroller>
  )
}
