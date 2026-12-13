// Owner: Robert. Harta autobuzelor: liniile, stațiile, festivalul și autobuzele care merg acum (la 5 secunde).
// Autobuzul cu GPS-ul șoferului are un punct verde „live”; celelalte merg după orar. Separată de harta
// mașinilor lui Ayan. Se importă cu lazy(), ca Leaflet să se încarce doar pe /drum.
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './drum.css'
import { FULL_CLASS, FullscreenButton, useMapFullscreen } from './fullscreen'
import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { getLiveBuses, hhmm, LEVEL_COLOR, LEVEL_LABEL, type BusLines, type LiveBus } from './busApi'

function busIcon(b: LiveBus, mine: boolean) {
  const size = mine ? 42 : 36 // țintă pentru deget (#285)
  // inelul arată cât e de plin: verde liber, galben aproape plin, roșu plin
  const ring = b.occupancy ? LEVEL_COLOR[b.occupancy.level] : '#0b0d12'
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${b.color};display:grid;place-items:center;
      box-shadow:0 0 0 2px #0b0d12,0 0 0 ${mine ? 6 : 5}px ${ring}${mine ? ',0 0 0 9px ' + b.color + '66' : ''};position:relative">
      <svg width="${size * 0.55}" height="${size * 0.55}" viewBox="0 0 24 24" fill="none" stroke="#0b0d12" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>
      </svg>
      ${b.live ? '<span style="position:absolute;top:-2px;right:-2px;width:10px;height:10px;border-radius:50%;background:#34d399;box-shadow:0 0 0 2px #0b0d12"></span>' : ''}
    </div>`,
  })
}

/** Mai multe autobuze apropiate pe ecran: un cerc cu numărul lor, în culorile liniilor din el (#285). */
function groupIcon(group: LiveBus[]) {
  const colors = [...new Set(group.map((b) => b.color))]
  const bg = colors.length > 1 ? `conic-gradient(${colors.map((c, i) => `${c} ${(i / colors.length) * 100}% ${((i + 1) / colors.length) * 100}%`).join(',')})` : colors[0]
  return L.divIcon({
    className: '',
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    html: `<div style="width:42px;height:42px;border-radius:50%;background:${bg};display:grid;place-items:center;box-shadow:0 0 0 3px #0b0d12">
      <span style="width:28px;height:28px;border-radius:50%;background:#0b0d12;color:#fff;display:grid;place-items:center;font:700 13px system-ui">${group.length}</span>
    </div>`,
  })
}

const GROUP_PX = 40 // două autobuze mai apropiate de atât pe ecran se arată ca un singur cerc

/** Autobuzele, grupate după cât de aproape sunt pe ecran la zoom-ul de acum; se regrupează la zoom. */
function BusMarkers({ buses, runId }: { buses: LiveBus[]; runId?: string | null }) {
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useEffect(() => {
    const on = () => setZoom(map.getZoom())
    map.on('zoomend', on)
    return () => {
      map.off('zoomend', on)
    }
  }, [map])
  const groups = useMemo(() => {
    // fiecare autobuz pornește singur; unim grupurile ale căror mijloace (unde se desenează) sunt prea aproape,
    // până nu se mai atinge niciunul. Autobuzul meu rămâne mereu separat.
    let out = buses.map((b) => ({ at: map.project([b.lat, b.lng], zoom), items: [b] }))
    const mine = (g: { items: LiveBus[] }) => g.items.some((i) => i.run_id === runId)
    for (let merged = true; merged; ) {
      merged = false
      for (let i = 0; i < out.length && !merged; i++)
        for (let j = i + 1; j < out.length && !merged; j++) {
          if (mine(out[i]) || mine(out[j]) || out[i].at.distanceTo(out[j].at) >= GROUP_PX) continue
          const items = [...out[i].items, ...out[j].items]
          const at = items.map((b) => map.project([b.lat, b.lng], zoom)).reduce((p, q) => p.add(q)).divideBy(items.length)
          out = [...out.filter((_, k) => k !== i && k !== j), { at, items }]
          merged = true
        }
    }
    return out
  }, [buses, zoom, map, runId])

  return (
    <>
      {groups.map((g) => {
        const b = g.items[0]
        if (g.items.length === 1)
          return (
            <Marker key={`${b.run_id}-${b.bus}`} position={[b.lat, b.lng]} icon={busIcon(b, b.run_id === runId)}>
              <Tooltip direction={g.at.x - map.project(map.getCenter(), zoom).x > 0 ? 'left' : 'right'} className="bus-tip">
                <strong>{b.direction === 'to' ? 'Spre festival' : 'Înapoi'} · autobuzul {b.bus}{b.live ? ' · live' : ''}</strong>
                <br />Urmează {b.next_stop_name}, la {hhmm(b.next_at)}
                {b.occupancy && (
                  <>
                    <br />{LEVEL_LABEL[b.occupancy.level]}: {b.occupancy.reserved}/{b.occupancy.reserved_total} scaune rezervate,{' '}
                    {b.occupancy.standing}/{b.occupancy.standing_total} în picioare
                    {b.occupancy.free_on_board ? `, ${b.occupancy.free_on_board} cu bilet nerezervat` : ''}
                  </>
                )}
              </Tooltip>
            </Marker>
          )
        const { lat, lng } = map.unproject(g.at, zoom)
        const to = g.items.filter((x) => x.direction === 'to').length
        return (
          <Marker key={`g-${g.items.map((x) => `${x.run_id}-${x.bus}`).join('|')}`} position={[lat, lng]} icon={groupIcon(g.items)}
            eventHandlers={{
              // apăsat: zoom până se desparte grupul
              click: () => map.fitBounds(L.latLngBounds(g.items.map((x) => [x.lat, x.lng] as [number, number])).pad(0.6), { maxZoom: Math.max(map.getZoom() + 2, 13) }),
            }}>
            <Tooltip direction={g.at.x - map.project(map.getCenter(), zoom).x > 0 ? 'left' : 'right'} className="bus-tip">
              {g.items.length} autobuze{to ? ` · ${to} spre festival` : ''}{g.items.length - to ? ` · ${g.items.length - to} înapoi` : ''} · apasă ca să le vezi
            </Tooltip>
          </Marker>
        )
      })}
    </>
  )
}

/** Pe PC: ciupitul pe touchpad (vine ca Ctrl + rotiță) și Ctrl + rotiță fac zoom; rotița simplă derulează pagina. */
function PinchZoom() {
  const map = useMap()
  useEffect(() => {
    const el = map.getContainer()
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const step = Math.max(-1, Math.min(1, -e.deltaY / 40))
      map.setZoomAround(map.mouseEventToContainerPoint(e as unknown as MouseEvent), map.getZoom() + step, { animate: false })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [map])
  return null
}

function Fit({ points }: { points: [number, number][] }) {
  // `points` se schimbă când omul alege altă linie: atunci reîncadrăm, chiar dacă mișcase harta
  const map = useMap()
  // harta își ia forma pătrată abia după prima afișare: o reîncadrăm când își schimbă mărimea (doar până o mișcă omul)
  useEffect(() => {
    if (!points.length) return
    let touched = false
    const fit = () => {
      if (touched) return
      map.invalidateSize()
      map.fitBounds(L.latLngBounds(points), { padding: [20, 20] })
    }
    fit()
    // doar omul oprește reîncadrarea (mouse, deget, rotiță), nu zoom-ul pornit de fitBounds
    const el = map.getContainer()
    const stop = () => (touched = true)
    const events = ['pointerdown', 'wheel', 'touchstart'] as const
    events.forEach((e) => el.addEventListener(e, stop, { passive: true }))
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => {
      ro.disconnect()
      events.forEach((e) => el.removeEventListener(e, stop))
    }
  }, [map, points])
  return null
}

// harta întunecată, ca restul aplicației: aceleași plăci OpenStreetMap, întoarse din CSS (doar plăcile, nu și liniile)
const DARK_TILES = `.bus-tiles-dark{filter:invert(1) hue-rotate(180deg) brightness(.95) contrast(.85) saturate(.6)}
.bus-map .leaflet-bar{border:0;box-shadow:none}
.bus-map .leaflet-bar a{background:var(--color-raised);color:var(--color-ink);border-color:var(--color-line)}
.bus-map .leaflet-bar a:hover{background:var(--color-subtle)}
.bus-map .leaflet-control-attribution{background:rgb(7 8 10/.7);color:var(--color-faint)}
.bus-map .leaflet-control-attribution a{color:var(--color-muted)}
.bus-map .leaflet-tooltip{background:var(--color-raised);color:var(--color-ink);border:1px solid var(--color-line-strong);box-shadow:none}
.bus-map .leaflet-tooltip-right:before{border-right-color:var(--color-line-strong)}
.bus-map .leaflet-tooltip-left:before{border-left-color:var(--color-line-strong)}
.bus-map .leaflet-tooltip-top:before{border-top-color:var(--color-line-strong)}`

export default function BusMap({ lines, line, stop, runId }: { lines: BusLines; line?: string; stop?: string | null; runId?: string | null }) {
  const [buses, setBuses] = useState<LiveBus[]>([])
  useEffect(() => {
    let alive = true
    const load = () => getLiveBuses().then((r) => alive && setBuses(r.buses)).catch(() => {})
    load()
    const t = window.setInterval(load, 5000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [])

  const fs = useMapFullscreen<HTMLDivElement>()
  const fest = lines.festival
  // la pornire și la schimbarea liniei, harta se încadrează pe linia aleasă și festival (#285)
  const points = useMemo<[number, number][]>(
    () => [[fest.lat, fest.lng], ...lines.lines.filter((l) => !line || l.slug === line).flatMap((l) => l.stops.map((s) => [s.lat, s.lng] as [number, number]))],
    [lines, fest, line],
  )

  return (
    <div className="flex flex-col gap-2">
    <style>{DARK_TILES}</style>
    {/* harta pe tot ecranul: butonul sus, în dreapta */}
    {/* mărimea stă pe container: MapContainer (react-leaflet) nu-și schimbă clasele după ce e creat */}
    <div ref={fs.ref} className={fs.full ? FULL_CLASS : 'relative h-[70vh] min-h-[24rem] overflow-hidden rounded-3xl lg:h-[min(78vh,820px)]'}>
    <MapContainer center={[fest.lat, fest.lng]} zoom={9} zoomSnap={0.25} scrollWheelZoom={false} touchZoom
      className="bus-map isolate size-full bg-surface">
      <PinchZoom />
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} className="bus-tiles-dark"
        attribution='&copy; contribuitorii <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
      <Fit points={points} />
      {lines.lines.map((l) => (
        <Polyline key={l.slug} positions={[...l.stops.map((s) => [s.lat, s.lng] as [number, number]), [fest.lat, fest.lng]]}
          pathOptions={{ color: l.color, weight: 4, opacity: 0.55 }} />
      ))}
      {lines.lines.flatMap((l) =>
        l.stops.map((s) => (
          <CircleMarker key={`${l.slug}-${s.slug}`} center={[s.lat, s.lng]} radius={s.slug === stop ? 9 : 6}
            pathOptions={{ color: '#0b0d12', weight: 2, fillColor: s.slug === stop ? '#ffffff' : l.color, fillOpacity: 1 }}>
            <Tooltip>{s.name} · {s.minutes} min până la festival</Tooltip>
          </CircleMarker>
        )),
      )}
      <CircleMarker center={[fest.lat, fest.lng]} radius={11} pathOptions={{ color: '#0b0d12', weight: 3, fillColor: '#ff3d9a', fillOpacity: 1 }}>
        <Tooltip permanent direction="right">NIBIRU</Tooltip>
      </CircleMarker>
      <BusMarkers buses={buses} runId={runId} />
    </MapContainer>
      <FullscreenButton full={fs.full} onClick={fs.toggle} className="absolute top-3 right-3 z-[1000]" />
    </div>
    <p className="text-sm text-muted" aria-live="polite">
      {buses.length ? `${buses.length} ${buses.length === 1 ? 'autobuz' : 'autobuze'} pe drum acum` : 'Niciun autobuz pe drum acum'}
      {buses.some((b) => b.live) ? ' · cele cu punct verde au GPS-ul șoferului' : ''}
      <span className="max-sm:hidden"> · Ctrl + rotiță pentru zoom</span>
    </p>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Cât e de plin autobuzul (inelul din jur)">
      {(Object.keys(LEVEL_COLOR) as (keyof typeof LEVEL_COLOR)[]).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className="size-3 rounded-full" style={{ border: `3px solid ${LEVEL_COLOR[k]}` }} aria-hidden="true" />
          {LEVEL_LABEL[k]}
        </li>
      ))}
      <li>· apasă pe autobuz ca să vezi locurile</li>
    </ul>
    </div>
  )
}
