import { useState } from 'react'
import type { CrowdZone } from '../../api/types'
import { EMPHASIS, LEVELS } from '../festival/levels'
import { cn } from '../ui'
import { CATEGORIES, MINOR, type MapPlace } from './categories'
import { hasLogo, logoStyle } from './map3d/nibiru/logos'
import MapPin from './MapPin'
import MapScroller from './MapScroller'
import PlanImage from './PlanImage'
import type { FestivalSite } from './map3d/sites'
import type { Route } from './route'
import { QUEUE, queueShort, type Stand } from './stands'
import RouteLine from './RouteLine'
import { routeFocus, startsAbove } from './routeLabels'

/** Reperele cu nume mereu scris. Restul locurilor își arată numele când apropii harta sau treci peste ele. */
const NAMED = ['scena-dunelor', 'scena-plajei', 'faleza-valurilor', 'curtea-cu-nuci', 'camping-pescarusul', 'poarta-vest', 'poarta-sud', 'plaja', 'muzeul-planetelor', 'hype-play', 'parcare-1']
/** Ce se vede pe harta întreagă, fără filtre. Magazinele și standurile apar când apropii harta. */
const OVERVIEW = [...NAMED, 'parc-distractii', 'parcare-2', 'autogara', 'epava', 'space-theater', 'the-fool', 'magazin-lidl', 'roata-panoramica', 'roller-rink', 'terenuri-padel', 'baschet', 'tiroliana-lidl', 'spital', 'caravana-medicala', 'help-desk', 'wc-berarie', 'wc-promenada', 'wc-arena']
/** Unde stă eticheta fiecărei zone de aglomerație față de centrul ei, în procente. */
const LABEL_BELOW = 7

interface Props {
  /** pinii ceruți de filtre */
  places: MapPlace[]
  /** omul a ales o categorie sau caută ceva: se arată toate rezultatele, oricât de departe e harta */
  filtered?: boolean
  selectedSlug?: string
  onSelect: (slug: string) => void
  zones?: (CrowdZone & { x?: number; y?: number; size?: number })[]
  /** ruta până la un punct de apă, de prim ajutor sau până la zona unui prieten */
  route?: Route
  /** alt festival decât NIBIRU */
  site?: FestivalSite
  /** standurile comparate acum: fiecare își arată coada pe hartă */
  queues?: Stand[]
}

/** Pe telefon desenul e mai lat decât ecranul și se derulează, ca pinii să rămână ușor de atins. */
export default function FestivalMap({ places, filtered = false, selectedSlug, onSelect, zones, route, site, queues }: Props) {
  const { named, overview } = site ?? { named: NAMED, overview: OVERVIEW }
  const [zoom, setZoom] = useState(1)
  const target = places.find((p) => p.slug === selectedSlug)
  const pins = places.filter((p) => filtered || zoom > 1 || p.slug === selectedSlug || overview.includes(p.slug))

  // Locul ales din listă sau ruta ajunge în centru; fără ele, harta pornește de la festival, nu de la parcări
  const middle = route && ([routeFocus(route), (route.line[0][1] + route.line[route.line.length - 1][1]) / 12.8] as [number, number])
  return (
    <MapScroller label="Planul festivalului" focus={middle ?? target?.map_xy ?? 55} minWidth="min-w-[760px]" reveal={route} zoom={zoom} onZoom={setZoom}>
      <PlanImage src={site?.plan} />
      {zones && (
        <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full">
          {zones.map((z) => {
            const { color } = LEVELS[z.level]
            const e = EMPHASIS[z.level]
            return z.x && z.y && z.size && (
              <ellipse
                key={z.slug} cx={z.x * 10} cy={z.y * 6.4} rx={z.size * 10} ry={z.size * 8}
                fill={color} fillOpacity={e.fill} stroke={color} strokeOpacity={z.level === 'ok' ? 0.6 : 1} strokeWidth={e.stroke}
                className={e.pulse ? (z.level === 'danger' ? 'crowd-pulse crowd-pulse-fast' : 'crowd-pulse') : undefined}
              />
            )
          })}
        </svg>
      )}

      {route && <RouteLine route={route} end={selectedSlug === route.to.slug ? undefined : `${route.to.name} · ${route.minutes} min`} />}

      {zones?.map((z) => {
        const { color, label } = LEVELS[z.level]
        return z.x && z.y && (
          <span
            key={z.slug}
            style={{ left: `${z.x}%`, top: `${z.y + LABEL_BELOW}%` }}
            className="map-label pointer-events-none absolute z-[6] flex -translate-x-1/2 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-tight font-semibold whitespace-nowrap"
          >
            <span aria-hidden className="size-2.5 rounded-full ring-1 ring-white" style={{ background: color }} />
            {z.name}: {label}
          </span>
        )
      })}

      {queues?.map((s) => (
        <span
          key={s.slug}
          aria-hidden
          style={{ left: `${s.map_xy[0]}%`, top: `${s.map_xy[1]}%` }}
          className="map-label pointer-events-none absolute z-[4] flex -translate-x-1/2 translate-y-3 items-center gap-1 rounded-full px-1.5 text-[11px] leading-4 font-semibold whitespace-nowrap"
        >
          <span className="size-2 rounded-full" style={{ background: QUEUE[s.level].color }} />{queueShort(s)}
        </span>
      ))}

      {pins.map((p) => {
        if (!p.map_xy) return null
        const { color, icon, label } = CATEGORIES[p.category]
        const chosen = p.slug === selectedSlug
        if (hasLogo(p.slug) && !chosen) {
          return (
            <button
              key={p.slug}
              type="button"
              aria-label={`${p.name}, ${label}`}
              onClick={() => onSelect(p.slug)}
              style={{ left: `${p.map_xy[0]}%`, top: `${p.map_xy[1]}%` }}
              className="group absolute z-[2] grid -translate-x-1/2 -translate-y-1/2 place-items-center hover:z-30 focus-visible:z-30"
            >
              <span aria-hidden className={cn('block rounded bg-white shadow ring-1 ring-white transition-transform group-hover:scale-125 motion-reduce:transition-none', zoom > 4 ? 'size-8' : zoom > 2 ? 'size-5' : zoom > 1 ? 'size-3.5' : 'size-5')} style={logoStyle(p.slug)} />
              <span className="map-label pointer-events-none absolute bottom-full mb-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">{p.name}</span>
            </button>
          )
        }
        return (
          <MapPin
            key={p.slug}
            name={p.name}
            kind={label}
            color={color}
            icon={icon}
            at={p.map_xy}
            small={MINOR.includes(p.category) || !overview.includes(p.slug)}
            named={!zones && !route && named.includes(p.slug)}
            chosen={chosen}
            note={chosen && route ? `${route.minutes} min` : undefined}
            labelBelow={chosen ? !!route && startsAbove(route) : p.slug === 'curtea-cu-nuci'}
            onSelect={() => onSelect(p.slug)}
          />
        )
      })}
    </MapScroller>
  )
}
