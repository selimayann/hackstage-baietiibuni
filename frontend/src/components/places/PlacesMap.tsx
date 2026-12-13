// Owner: Onete. Harta reală, pe străzile din OpenStreetMap. Importată cu lazy(), ca Leaflet să se încarce doar pe paginile cu hartă.
// Reperele au iconiță și nume, restul locurilor sunt puncte mici. Ținta de atins rămâne de HIT px, oricât de mic e punctul.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { AttributionControl, MapContainer, Marker, TileLayer, useMap, useMapEvents, ZoomControl } from 'react-leaflet'
import type { CrowdZone, Place } from '../../api/types'
import CrowdLayer from '../festival/CrowdLayer'
import { cn } from '../ui'
import { CATEGORIES } from './categories'
import './map.css'
import { plural } from './utils'

const FOCUS_ZOOM = 17
const MAX_ZOOM = 20 // plăcile OSM se opresc la 19; ultimul pas le mărește, ca standurile vecine să se despartă
/** De la zoomul ăsta, și locurile mici au iconiță. */
const ICONS_ZOOM = 18
/** Ținta de atins, în pixeli. Locurile mai apropiate de atât se strâng într-un grup. */
const HIT = 26
/** La atâtea locuri sau mai puține, toate își arată numele. */
const FEW = 12
const ICON = L.divIcon({ className: 'real-pin', iconSize: [HIT, HIT], html: '' })

/** Cu un loc ales, harta merge la el. Altfel arată toate locurile filtrate. */
function Viewport({ places, selected, zones }: { places: Place[]; selected?: Place; zones?: CrowdZone[] }) {
  const map = useMap()
  // Zonele se reîncarcă la câteva secunde, dar nu se mută: harta se așază o singură dată pe ele
  const bounds = JSON.stringify((places.length ? places : (zones ?? [])).map((p) => [p.lat, p.lng]))
  useEffect(() => {
    const points = JSON.parse(bounds) as [number, number][]
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (selected) {
      map.setView([selected.lat, selected.lng], Math.max(map.getZoom(), FOCUS_ZOOM), { animate })
    } else if (points.length) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: FOCUS_ZOOM, animate })
    }
  }, [map, bounds, selected])
  return null
}

/** Un marcaj Leaflet cu conținutul desenat de React. */
function Mark({ at, title, z = 0, onClick, children }: { at: Place; title: string; z?: number; onClick: () => void; children: ReactNode }) {
  const ref = useRef<L.Marker>(null)
  const [box, setBox] = useState<HTMLElement>()
  useEffect(() => setBox(ref.current?.getElement()), [])
  const handlers = useMemo(() => ({ click: onClick }), [onClick])
  return (
    <Marker ref={ref} position={[at.lat, at.lng]} icon={ICON} title={title} zIndexOffset={z} riseOnHover eventHandlers={handlers}>
      {box && createPortal(children, box)}
    </Marker>
  )
}

type Look = 'dot' | 'icon' | 'major' | 'chosen'
const SIZE: Record<Look, string> = { dot: 'size-2.5 ring-1', icon: 'size-5 ring-1', major: 'size-6 ring-2', chosen: 'size-8 ring-3' }

function Pin({ place, look, named, onSelect }: { place: Place; look: Look; named: boolean; onSelect: (slug: string) => void }) {
  const { color, icon: Icon, label } = CATEGORIES[place.category]
  return (
    <Mark at={place} title={`${place.name}, ${label}`} z={look === 'chosen' ? 2000 : look === 'major' ? 1000 : 0} onClick={() => onSelect(place.slug)}>
      <span className={cn('real-pin-dot grid place-items-center rounded-full text-white', look === 'chosen' ? 'ring-primary' : 'ring-white', SIZE[look])} style={{ background: color }}>
        {look !== 'dot' && <Icon aria-hidden className="size-[62%]" strokeWidth={2.5} />}
      </span>
      <span aria-hidden className={cn('real-pin-name', look === 'chosen' ? 'bg-primary text-sm font-bold text-on-primary' : 'map-label text-xs font-semibold', !named && 'is-hidden')}>
        {place.name}
      </span>
    </Mark>
  )
}

/**
 * Ce se vede la un zoom: reperele mereu, locurile mici lipite de un reper abia când apropii, iar cele lipite între ele
 * strânse într-un grup. Numele care s-ar suprapune rămân ascunse până apropii harta.
 */
function arrange(map: L.Map, zoom: number, places: Place[], selected: Place | undefined, major: string[]) {
  const at = (p: Place) => map.project([p.lat, p.lng], zoom)
  const fixed = [...(selected ? [selected] : []), ...places.filter((p) => p !== selected && major.includes(p.slug))]
  const taken = fixed.map(at)
  const groups: { at: L.Point; places: Place[] }[] = []
  for (const p of places) {
    if (fixed.includes(p)) continue
    const point = at(p)
    if (zoom < MAX_ZOOM && taken.some((t) => t.distanceTo(point) < HIT * 0.8)) continue
    const near = groups.find((g) => g.at.distanceTo(point) < HIT)
    if (near) near.places.push(p)
    else groups.push({ at: point, places: [p] })
  }
  const boxes: L.Bounds[] = []
  const named = new Set<string>()
  for (const p of places.length <= FEW ? [...fixed, ...places.filter((p) => !fixed.includes(p))] : fixed) {
    const { x, y } = at(p)
    const half = p.name.length * 3.6 + 10 // lățimea aproximativă a numelui, la text-xs
    const box = L.bounds([x - half, y - 38], [x + half, y - 14])
    if (p !== selected && boxes.some((b) => b.overlaps(box))) continue
    boxes.push(box)
    named.add(p.slug)
  }
  return { fixed, groups: groups.map((g) => g.places), named }
}

/** Culoarea grupului e a categoriei cu cele mai multe locuri în el. */
const mainColor = (places: Place[]) => {
  const colors = places.map((p) => CATEGORIES[p.category].color)
  return colors.reduce((a, b) => (colors.filter((c) => c === b).length > colors.filter((c) => c === a).length ? b : a))
}

function Pins({ places, selected, major, onSelect }: { places: Place[]; selected?: Place; major: string[]; onSelect: (slug: string) => void }) {
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  const { fixed, groups, named } = useMemo(() => arrange(map, zoom, places, selected, major), [map, zoom, places, selected, major])
  return (
    <>
      {groups.map((g) => {
        const [p] = g
        if (g.length === 1) return <Pin key={p.slug} place={p} look={zoom >= ICONS_ZOOM || places.length <= FEW ? 'icon' : 'dot'} named={named.has(p.slug)} onSelect={onSelect} />
        return (
          <Mark key={`grup-${p.slug}`} at={p} title={`${plural(g.length, 'loc', 'locuri')} aici. Apropie harta`} onClick={() => map.setView(L.latLngBounds(g.map((q) => [q.lat, q.lng])).getCenter(), Math.min(MAX_ZOOM, Math.max(zoom + 1, map.getBoundsZoom(L.latLngBounds(g.map((q) => [q.lat, q.lng])), false, L.point(60, 60)))))}>
            <span data-group className="real-pin-dot grid size-5 place-items-center rounded-full text-[11px] leading-none font-bold text-white ring-1 ring-white/70" style={{ background: mainColor(g) }}>{g.length}</span>
          </Mark>
        )
      })}
      {fixed.map((p) => <Pin key={p.slug} place={p} look={p === selected ? 'chosen' : 'major'} named={named.has(p.slug)} onSelect={onSelect} />)}
    </>
  )
}

interface Props {
  places: Place[]
  selectedSlug?: string
  /** fără el, harta ține singură minte locul apăsat */
  onSelect?: (slug: string) => void
  /** reperele: mereu pe hartă, cu iconiță și nume */
  major?: string[]
  /** aglomerația live, desenată sub pini */
  zones?: CrowdZone[]
}

const NONE: string[] = []

export default function PlacesMap({ places, selectedSlug, onSelect, major = NONE, zones }: Props) {
  const [own, setOwn] = useState<string>()
  const selected = places.find((p) => p.slug === (onSelect ? selectedSlug : own))
  return (
    // isolate: straturile Leaflet au z-index mare și altfel ar acoperi meniul și asistentul
    <MapContainer center={[43.9645, 28.6435]} zoom={15} maxZoom={MAX_ZOOM} zoomControl={false} attributionControl={false} className="real-map isolate h-full w-full">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={MAX_ZOOM}
        maxNativeZoom={19}
        attribution='&copy; contribuitorii <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <AttributionControl position="bottomleft" prefix={false} />
      <ZoomControl position="topright" zoomInTitle="Apropie harta" zoomOutTitle="Depărtează harta" />
      <Viewport places={places} selected={selected} zones={zones} />
      {zones && <CrowdLayer zones={zones} labels={places.length <= 1} />}
      <Pins places={places} selected={selected} major={major} onSelect={onSelect ?? setOwn} />
    </MapContainer>
  )
}
