// Owner: Petru. Harta orașelor care cer un concert: un cerc pe oraș, mai mare unde sunt mai multe voturi.
// Importat cu lazy(), ca Leaflet să se încarce doar pe pagina studioului.
import { useMemo } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import type { CityDemand } from '../../api/types'

const PRIMARY = '#fbbf24'

export default function DemandMap({ cities }: { cities: CityDemand[] }) {
  const max = Math.max(...cities.map((c) => c.votes), 1)
  const bounds = useMemo(() => L.latLngBounds(cities.map((c) => [c.lat, c.lng] as [number, number])), [cities])
  if (!cities.length) return null
  return (
    <MapContainer
      bounds={bounds}
      boundsOptions={{ padding: [40, 40] }}
      scrollWheelZoom={false}
      className="h-80 w-full rounded-2xl"
      aria-label="Harta orașelor care cer un concert"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {cities.map((c) => (
        <CircleMarker
          key={c.city}
          center={[c.lat, c.lng]}
          radius={8 + Math.sqrt(c.votes / max) * 22}
          pathOptions={{ color: '#020617', weight: 2, fillColor: PRIMARY, fillOpacity: 0.75 }}
        >
          <Tooltip>
            {c.city}: {c.votes.toLocaleString('ro-RO')} voturi
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
