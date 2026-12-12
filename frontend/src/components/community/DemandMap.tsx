// Owner: Robert. Harta „Vreau concert aici”: cercuri pe orașe, cu atât mai mari cu cât au mai multe voturi,
// plus concertele anunțate. Se importă cu lazy(), ca Leaflet să se încarce doar unde e nevoie.
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { CityDemand, TourDate } from '../../api/types'

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [28, 28], maxZoom: 6 })
  }, [map, points])
  return null
}

export default function DemandMap({ demand, tour }: { demand: CityDemand[]; tour: TourDate[] }) {
  const max = Math.max(1, ...demand.map((d) => d.votes))
  const pts: [number, number][] = [...demand, ...tour].map((x) => [x.lat, x.lng])
  return (
    <MapContainer center={[45.9, 24.9]} zoom={5} scrollWheelZoom={false} className="isolate h-72 w-full rounded-2xl">
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
        attribution='&copy; contribuitorii <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
      <Fit points={pts} />
      {tour.map((t) => (
        <CircleMarker key={t.id} center={[t.lat, t.lng]} radius={6} pathOptions={{ color: '#0e7490', fillColor: '#22d3ee', fillOpacity: 0.9, weight: 2 }}>
          <Tooltip>{t.city}: concert anunțat</Tooltip>
        </CircleMarker>
      ))}
      {demand.map((d) => (
        <CircleMarker key={d.city} center={[d.lat, d.lng]} radius={8 + 22 * Math.sqrt(d.votes / max)}
          pathOptions={{ color: d.voted ? '#000000' : '#b45309', fillColor: '#f59e0b', fillOpacity: d.voted ? 0.75 : 0.5, weight: d.voted ? 3 : 1 }}>
          <Tooltip>{d.city}: {d.votes} voturi{d.voted ? ' (și al tău)' : ''}</Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
