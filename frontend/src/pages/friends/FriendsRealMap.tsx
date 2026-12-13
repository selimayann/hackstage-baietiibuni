// Petru: harta reală de pe /prieteni, ca Find My: străzile din jur (OpenStreetMap, întunecate cu un filtru), locul tău și al
// prietenilor, din GPS-ul telefonului, din WiFi sau din rețeaua mobilă (cum îl dă telefonul), plus locul celor
// auziți prin Bluetooth de un alt telefon. Se încarcă cu lazy(), ca Leaflet să vină doar pe pagina asta.
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { Circle, MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { MapPoint } from './mapPoints'


const COLORS = { me: '#5ad8f2', friend: '#b79bff', family: '#ff6fae' } as const
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function icon(p: MapPoint, focused: boolean) {
  const size = p.kind === 'me' ? 22 : focused ? 44 : 38
  const color = COLORS[p.kind]
  const html = p.kind === 'me'
    ? `<div class="frm-me" style="--c:${color}"><span></span></div>`
    : `<div class="frm-pin ${p.live ? '' : 'is-old'}" style="--c:${color};width:${size}px;height:${size}px">${esc(p.name.slice(0, 1).toUpperCase())}</div>`
  return L.divIcon({ className: '', html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
}

/** Încadrează toți oamenii la început și când apare cineva nou, dar nu după ce omul a mișcat harta. */
function Fit({ points, recenter }: { points: MapPoint[]; recenter: number }) {
  const map = useMap()
  const touched = useRef(false)
  const seen = useRef('')
  useEffect(() => {
    const el = map.getContainer()
    const stop = () => { touched.current = true }
    el.addEventListener('pointerdown', stop, { passive: true })
    el.addEventListener('wheel', stop, { passive: true })
    return () => { el.removeEventListener('pointerdown', stop); el.removeEventListener('wheel', stop) }
  }, [map])
  useEffect(() => { touched.current = false; seen.current = '' }, [recenter])
  useEffect(() => {
    if (!points.length) return
    const ids = points.map((p) => p.id).sort().join(',')
    if (touched.current && ids === seen.current) return
    seen.current = ids
    map.invalidateSize()
    if (points.length === 1) map.setView([points[0].lat, points[0].lng], 17, { animate: false })
    else map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: [80, 80], maxZoom: 18, animate: false })
  }, [map, points, recenter])
  return null
}

export default function FriendsRealMap({ points, sharing, focus, onFocus, recenter, onRecenter }: {
  points: MapPoint[]
  /** îmi împart deja locația: pe harta goală nu mai cerem să o pornească */
  sharing: boolean
  focus: string | null
  onFocus: (id: string) => void
  recenter: number
  onRecenter: () => void
}) {
  const start = useMemo<[number, number]>(() => (points[0] ? [points[0].lat, points[0].lng] : [44.4268, 26.1025]), [points])
  return (
    <div className="relative size-full">
      <MapContainer center={start} zoom={points.length ? 16 : 12} className="frm size-full" zoomControl={false} attributionControl>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
          attribution='&copy; contribuitorii <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
        {points.map((p) => p.accuracy ? (
          <Circle key={`a-${p.id}`} center={[p.lat, p.lng]} radius={p.accuracy} pathOptions={{ color: COLORS[p.kind], weight: 1, opacity: 0.5, fillOpacity: 0.08 }} />
        ) : null)}
        {points.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={icon(p, focus === p.id)} zIndexOffset={p.kind === 'me' ? 1000 : focus === p.id ? 500 : 0}
            eventHandlers={{ click: () => onFocus(p.id) }}>
            <Tooltip direction="top" offset={[0, -20]} permanent={p.kind !== 'me'} className="frm-tip">
              <strong>{p.name}</strong>{p.kind !== 'me' && <span> · {p.note}</span>}
            </Tooltip>
          </Marker>
        ))}
        <Fit points={points} recenter={recenter} />
      </MapContainer>
      <button type="button" onClick={onRecenter} aria-label="Arată-i pe toți"
        className="absolute right-3 bottom-8 z-[500] grid size-12 place-items-center rounded-full bg-canvas/90 text-ink shadow-lg ring-1 ring-white/20 ring-inset active:scale-95">
        <LocateFixed size={20} aria-hidden="true" />
      </button>
      {points.length === 0 && (
        <p className="absolute inset-x-4 top-4 z-[500] rounded-2xl bg-canvas/90 px-4 py-3 text-sm text-muted ring-1 ring-white/15 ring-inset">
          {sharing
            ? 'Încă nu știm exact locul nimănui. Apare aici cine are GPS bun, de obicei pe telefon și afară.'
            : 'Încă nu e niciun loc pe hartă. Pornește „Împarte locația mea” și acceptă locația: apari aici, iar prietenii tăi la fel.'}
        </p>
      )}
      <style>{`
        .frm { background: #0b0d12; }
        .frm .leaflet-tile-pane { filter: invert(1) hue-rotate(180deg) brightness(0.95) contrast(0.9) saturate(0.6); }
        .frm .leaflet-control-attribution { background: rgb(11 13 18 / 0.7); color: #9aa0aa; font-size: 10px; }
        .frm .leaflet-control-attribution a { color: #c9cdd4; }
        .frm-pin { display: grid; place-items: center; border-radius: 50%; background: var(--c); color: #0b0d12; font-weight: 800; font-size: 15px;
          box-shadow: 0 0 0 3px #0b0d12, 0 0 0 6px color-mix(in oklab, var(--c) 45%, transparent), 0 6px 16px rgb(0 0 0 / 0.5); transition: transform 200ms; }
        .frm-pin.is-old { filter: grayscale(0.7) brightness(0.75); box-shadow: 0 0 0 3px #0b0d12, 0 0 0 5px rgb(255 255 255 / 0.25); }
        .frm-me { position: relative; width: 22px; height: 22px; }
        .frm-me span { position: absolute; inset: 0; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 3px #fff, 0 2px 10px rgb(0 0 0 / 0.5); }
        .frm-me::before { content: ''; position: absolute; inset: -10px; border-radius: 50%; background: var(--c); opacity: 0.35; animation: frm-ping 1.8s ease-out infinite; }
        @keyframes frm-ping { from { transform: scale(0.5); opacity: 0.5; } to { transform: scale(1.6); opacity: 0; } }
        .frm-tip { background: rgb(11 13 18 / 0.88); color: #f3f1ea; border: 1px solid rgb(255 255 255 / 0.15); border-radius: 10px; font-size: 12px; padding: 3px 8px; box-shadow: none; }
        .frm-tip::before { display: none; }
        @media (prefers-reduced-motion: reduce) { .frm-me::before { animation: none; } }
      `}</style>
    </div>
  )
}
