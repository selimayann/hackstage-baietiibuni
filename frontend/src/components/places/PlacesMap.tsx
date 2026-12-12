// Importat cu lazy(), ca Leaflet să se încarce doar pe paginile cu hartă.
import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import type { CrowdZone, Place } from '../../api/types'
import CrowdLayer from '../festival/CrowdLayer'
import { CATEGORIES } from './categories'
import { plural } from './utils'

const FOCUS_ZOOM = 18
/** Pinii mai apropiați de atât se strâng într-un grup. Cel ales are 40 px, ceilalți 32, deci nu se suprapun. */
const GROUP_PX = 40

function pinIcon(color: string, selected: boolean) {
  const size = selected ? 40 : 32 // ținta de atins are minimum 24 px (WCAG 2.5.8)
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    html: `<span style="display:block;width:100%;height:100%;border-radius:9999px;background:${color};border:3px solid #07080a;box-shadow:${
      selected ? '0 0 0 4px #d6ff3d,0 6px 16px rgba(0,0,0,.45)' : '0 2px 6px rgba(0,0,0,.4)'
    }"></span>`,
  })
}

function groupIcon(count: number) {
  return L.divIcon({
    className: '',
    iconSize: [36, 36],
    html: `<span data-group style="display:grid;place-items:center;width:100%;height:100%;border-radius:9999px;background:#07080a;color:#f3f1ea;border:3px solid #f3f1ea;font:700 14px/1 Inter,sans-serif">${count}</span>`,
  })
}

/** Cu un pin ales, harta merge la el. Altfel arată toți pinii filtrați. */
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
      map.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: FOCUS_ZOOM, animate })
    }
  }, [map, bounds, selected])
  return null
}

function Pin({ place, selected, onSelect }: { place: Place; selected: boolean; onSelect?: (slug: string) => void }) {
  const ref = useRef<L.Marker>(null)
  const icon = useMemo(() => pinIcon(CATEGORIES[place.category].color, selected), [place.category, selected])

  useEffect(() => {
    if (selected) ref.current?.openPopup()
    else ref.current?.closePopup()
  }, [selected])

  return (
    <Marker
      ref={ref}
      position={[place.lat, place.lng]}
      icon={icon}
      title={place.name}
      alt={`${place.name}, ${CATEGORIES[place.category].label}`}
      zIndexOffset={selected ? 1000 : 0}
      eventHandlers={{ click: () => onSelect?.(place.slug) }}
    >
      <Popup autoPan={false}>
        <strong>{place.name}</strong>
        <br />
        {CATEGORIES[place.category].label}
      </Popup>
    </Marker>
  )
}

/** Un grup stă pe primul lui loc, deci două grupuri sunt mereu la cel puțin GROUP_PX distanță. */
function groupPlaces(map: L.Map, zoom: number, places: Place[]) {
  const groups: { at: L.Point; places: Place[] }[] = []
  for (const p of places) {
    const at = map.project([p.lat, p.lng], zoom)
    const near = groups.find((g) => g.at.distanceTo(at) < GROUP_PX)
    if (near) near.places.push(p)
    else groups.push({ at, places: [p] })
  }
  return groups.map((g) => g.places)
}

function Pins({ places, selectedSlug, onSelect }: Omit<Props, 'zones'>) {
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  const selected = places.find((p) => p.slug === selectedSlug)
  const groups = useMemo(
    () => groupPlaces(map, zoom, places.filter((p) => p.slug !== selectedSlug)),
    [map, zoom, places, selectedSlug],
  )
  return (
    <>
      {groups.map((g) =>
        g.length === 1 ? (
          <Pin key={g[0].slug} place={g[0]} selected={false} onSelect={onSelect} />
        ) : (
          <Marker
            key={`grup-${g[0].slug}`}
            position={[g[0].lat, g[0].lng]}
            icon={groupIcon(g.length)}
            title={`${plural(g.length, 'loc', 'locuri')} aici. Apropie harta`}
            eventHandlers={{
              click: () => map.fitBounds(L.latLngBounds(g.map((p) => [p.lat, p.lng])), { padding: [48, 48], maxZoom: FOCUS_ZOOM }),
            }}
          />
        ),
      )}
      {selected && <Pin key={selected.slug} place={selected} selected onSelect={onSelect} />}
    </>
  )
}

interface Props {
  places: Place[]
  selectedSlug?: string
  onSelect?: (slug: string) => void
  /** aglomerația live, desenată sub pini */
  zones?: CrowdZone[]
}

export default function PlacesMap({ places, selectedSlug, onSelect, zones }: Props) {
  return (
    // isolate: straturile Leaflet au z-index mare și altfel ar acoperi meniul și asistentul
    <MapContainer center={[44.3775, 28.7075]} zoom={15} className="isolate h-full w-full">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        attribution='&copy; contribuitorii <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <Viewport places={places} selected={places.find((p) => p.slug === selectedSlug)} zones={zones} />
      {zones && <CrowdLayer zones={zones} labels={places.length === 0} />}
      <Pins places={places} selectedSlug={selectedSlug} onSelect={onSelect} />
    </MapContainer>
  )
}
