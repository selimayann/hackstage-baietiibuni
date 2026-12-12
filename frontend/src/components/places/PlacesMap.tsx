// Importat cu lazy(), ca Leaflet să se încarce doar pe paginile cu hartă.
import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import type { Place } from '../../api/types'
import { CATEGORIES } from './categories'

const FOCUS_ZOOM = 17

function pinIcon(color: string, selected: boolean) {
  const size = selected ? 40 : 28 // ținta de atins are minimum 24 px (WCAG 2.5.8)
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    html: `<span style="display:block;width:100%;height:100%;border-radius:9999px;background:${color};border:${
      selected ? 5 : 3
    }px solid #020617;box-shadow:0 0 0 2px #fff"></span>`,
  })
}

/** Cu un pin ales, harta merge la el. Altfel arată toți pinii filtrați. */
function Viewport({ places, selected }: { places: Place[]; selected?: Place }) {
  const map = useMap()
  useEffect(() => {
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (selected) {
      map.setView([selected.lat, selected.lng], Math.max(map.getZoom(), FOCUS_ZOOM), { animate })
    } else if (places.length) {
      map.fitBounds(L.latLngBounds(places.map((p) => [p.lat, p.lng])), { padding: [32, 32], maxZoom: FOCUS_ZOOM, animate })
    }
  }, [map, places, selected])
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

interface Props {
  places: Place[]
  selectedSlug?: string
  onSelect?: (slug: string) => void
}

export default function PlacesMap({ places, selectedSlug, onSelect }: Props) {
  return (
    // isolate: straturile Leaflet au z-index mare și altfel ar acoperi meniul și asistentul
    <MapContainer center={[44.3775, 28.7075]} zoom={15} className="isolate h-full w-full">
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        attribution='&copy; contribuitorii <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <Viewport places={places} selected={places.find((p) => p.slug === selectedSlug)} />
      {places.map((p) => (
        <Pin key={p.slug} place={p} selected={p.slug === selectedSlug} onSelect={onSelect} />
      ))}
    </MapContainer>
  )
}
