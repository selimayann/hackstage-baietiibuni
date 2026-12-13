// Owner: Onete. Harta 3D a unei planete: scena, pinii cu nume și butoanele de cameră. Nu cere date, le primește.
import { useEffect, useMemo, useRef, useState } from 'react'
import { House, Minus, Moon, Play, Plus, RotateCw, Square, Sun } from 'lucide-react'
import { cn } from '../../ui'
import { CATEGORIES, MINOR } from '../categories'
import type { RouteMode, RouteZone, Trip } from '../crowdRoute'
import { THEMES, type Spot3D } from './planets'
import { hasLogo, logoStyle } from './nibiru/logos'
import { useMapWheel } from './wheel'
import { FestivalScene, type CrowdSpot } from './scene'
import type { World } from './scenery'
import { loadWorld } from './worlds'
import './map3d.css'

/** Un om de pe hartă (familie, prieteni, tu). Adăugat de Ayan pentru /familie și /prieteni; harta doar îl desenează. */
export interface MapPerson3D {
  id: string
  name: string
  /** slug-ul locului lângă care e omul; fără un loc de pe hartă, omul nu apare */
  spot: string
  /** `meet` = punctul de întâlnire, desenat ca o stea */
  kind: 'me' | 'family' | 'friend' | 'meet'
  /** false = ultimul loc știut, desenat estompat */
  live?: boolean
  /** a cerut ajutor: pinul e roșu și pulsează */
  alert?: boolean
  /** un rând scurt sub nume, de exemplu „acum 2 min” */
  note?: string
}

interface Props {
  planet: string
  /** terenul; fără el, harta și-l încarcă singură */
  world?: World
  spots: Spot3D[]
  /** oamenii de pe hartă; apăsarea unuia cheamă `onPickPerson` */
  people?: MapPerson3D[]
  activePerson?: string | null
  onPickPerson?: (id: string) => void
  /** fără turul ghidat (paginile care arată oameni) */
  noTour?: boolean
  /** locurile care trec de filtre; celelalte rămân pe hartă, dar fără pin */
  shown?: (spot: Spot3D) => boolean
  selected?: string | null
  onSelect: (slug: string | null) => void
  crowd?: CrowdSpot[]
  /** cercurile colorate ale zonelor */
  rings?: boolean
  /** locul de plecare: de la el până la cel ales se desenează drumul */
  from?: string | null
  /** zonele de care ține cont drumul și cum îl alegem */
  routeZones?: RouteZone[]
  mode?: RouteMode
  /** drumul desenat: minutele și ce ocolește */
  onRoute?: (trip: Trip<unknown> | null) => void
  onStats?: (stats: FestivalScene['stats']) => void
  onBroken?: () => void
  className?: string
}

/** Cât de sus stă pinul deasupra clădirii. */
const HEIGHT: Partial<Record<Spot3D['model'], number>> = { sledding: 15, bigWheel: 36, parkingNorth: 16, parkingSouth: 16, busStation: 11, beachBar: 12, exhibit: 12, arena: 55, centralStage: 33, beerGarden: 15, spaceTheater: 16, foolHall: 13, lidlStore: 11, hypePlay: 14, rides: 14, museum: 17, balloon: 30, wreck: 12, campingField: 9, entrance: 15, ziplineNorth: 26, ziplineSouth: 26, umbrellaRink: 10, hospital: 10, namedStand: 8, vip: 10, bpMain: 52, bpEssence: 33, bpVip: 20, bpGate: 23, merchHall: 17, chillZone: 16, helipad: 9, bpCamping: 9, bpZipNorth: 26, bpZipSouth: 26, marker: 3, satStage: 45, hallStage: 20, leafStage: 30, jupiterStage: 44, neptuneStage: 43, marsStage: 44, venusStage: 38, mercuryStage: 46, terraStage: 43, uranusStage: 50, smallStage: 17, merchTent: 13, casino: 20, lakeHouse: 18, kiosk: 12, ringGate: 24,  }
const rank = (s: Spot3D) => (s.major ? 0 : MINOR.includes(s.category) ? 2 : 1)

const NO_PEOPLE: MapPerson3D[] = []

export default function Map3D({ planet, world: given, spots, people = NO_PEOPLE, activePerson, onPickPerson, noTour = false, shown = () => true, selected, onSelect, crowd, rings = false, from, routeZones, mode, onRoute, onStats, onBroken, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  useMapWheel(frame)
  const pins = useRef(new Map<string, HTMLButtonElement>())
  const folk = useRef(new Map<string, HTMLButtonElement>())
  const [scene, setScene] = useState<FestivalScene | null>(null)
  const [night, setNight] = useState(true)
  const [broken, setBroken] = useState(false)
  const [loaded, setLoaded] = useState<{ planet: string; world: World }>()
  const world = given ?? (loaded?.planet === planet ? loaded.world : undefined)
  useEffect(() => {
    if (given || !THEMES[planet]) return
    let alive = true
    loadWorld(planet).then((w) => alive && setLoaded({ planet, world: w }), () => alive && setBroken(true))
    return () => { alive = false }
  }, [given, planet])
  const [tour, setTour] = useState(false)
  // motorul trăiește mai mult decât o randare: citește mereu ultimele valori
  const now = useRef({ spots, shown, selected, onSelect, people })
  useEffect(() => { now.current = { spots, shown, selected, onSelect, people } })
  const order = useMemo(() => [...spots].sort((a, b) => rank(a) - rank(b)), [spots])

  useEffect(() => {
    const theme = THEMES[planet]
    if (!canvas.current || !theme || !world || !spots.length) return
    const at = { x: 0, y: 0, far: 0, on: false }
    let tick = 0
    let engine: FestivalScene | undefined
    const place = () => {
      if (!engine) return
      const { shown, selected } = now.current
      const sorting = tick++ % 10 === 0 // suprapunerile se refac de câteva ori pe secundă
      const taken: [number, number, number, number][] = []
      const first = order.find((s) => s.slug === selected)
      for (const s of first ? [first, ...order.filter((o) => o !== first)] : order) {
        const el = pins.current.get(s.slug)
        if (!el) continue
        engine.project(s, s.high ?? (HEIGHT[s.model] ?? 8) * (s.scale ?? 1), at)
        // pinii ascunși nu se mută: pagina are de refăcut doar ce se vede
        if (sorting || el.dataset.on === 'true') el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`
        if (!sorting) continue
        const chosen = s === first
        const named = chosen || s.major || at.far < 92
        const half = named ? Math.min(90, s.name.length * 3.7 + 22) : 17
        const box: [number, number, number, number] = [at.x - half, at.y - (named ? 44 : 36), at.x + half, at.y]
        const limit = s.major ? Infinity : (MINOR.includes(s.category) ? 260 : s.model === 'namedStand' ? 190 : 330) * engine.size
        const free = chosen || taken.every((b) => box[0] > b[2] || box[2] < b[0] || box[1] > b[3] || box[3] < b[1])
        // de aproape, standurile au deja numele pe firmă
        const signed = s.model === 'namedStand' && at.far < (hasLogo(s.slug) ? 125 : 75)
        const visible = at.on && (chosen || (shown(s) && at.far < limit && free && !signed))
        if (visible) taken.push(box)
        if (el.dataset.on !== String(visible)) { el.dataset.on = String(visible); el.tabIndex = visible ? 0 : -1 }
        if (el.dataset.named !== String(named)) el.dataset.named = String(named)
      }
      // oamenii stau deasupra pinului locului; cei din același loc, unul lângă altul
      const seats = new Map<string, number>()
      for (const p of now.current.people) {
        const el = folk.current.get(p.id)
        const s = now.current.spots.find((x) => x.slug === p.spot)
        if (!el || !s) continue
        const seat = seats.get(p.spot) ?? 0
        seats.set(p.spot, seat + 1)
        const together = now.current.people.filter((x) => x.spot === p.spot).length
        engine.project(s, (HEIGHT[s.model] ?? 8) * (s.scale ?? 1) + 7, at)
        el.style.transform = `translate(${(at.x + (seat - (together - 1) / 2) * 54).toFixed(1)}px, ${(at.y - 26).toFixed(1)}px) translate(-50%, -100%)`
        el.dataset.on = String(at.on)
      }
    }
    let timer: ReturnType<typeof setInterval> | undefined
    // întâi lăsăm pagina să deseneze mesajul de încărcare; harta se construiește apoi pe bucăți
    let gone = false
    const start = setTimeout(() => {
      FestivalScene.open(canvas.current!, {
        theme, spots, world, night: true, still: matchMedia('(prefers-reduced-motion: reduce)').matches,
        onPick: (slug) => now.current.onSelect(slug),
        onFrame: place,
        onLost: () => setBroken(true),
      }, () => gone).then((made) => {
        if (!made) return
        if (gone) return made.dispose()
        engine = made
        setScene(made)
        if (onStats) timer = setInterval(() => onStats({ ...made.stats }), 1000)
      }, () => gone || setBroken(true)) // fără WebGL; pagina poate arăta harta 2D
    }, 60)
    return () => {
      gone = true
      clearTimeout(start)
      clearInterval(timer)
      setScene(null)
      engine?.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planet, world, order])

  useEffect(() => scene?.setNight(night), [scene, night])
  useEffect(() => scene?.setCrowd(crowd ?? [], rings), [scene, crowd, rings])
  useEffect(() => {
    onRoute?.(scene?.setFocus(spots.find((s) => s.slug === selected), spots.find((s) => s.slug === from), routeZones, mode) ?? null)
  }, [scene, spots, selected, from, routeZones, mode, onRoute])

  // turul ghidat: zboară pe rând la reperele mari, până atinge omul harta
  useEffect(() => {
    if (!tour) return
    const stops = spots.filter((s) => s.major && s.category !== 'info')
    let i = 0
    const next = () => onSelect(stops[i++ % stops.length].slug)
    next()
    const timer = setInterval(next, 6000)
    return () => clearInterval(timer)
  }, [tour, spots, onSelect])

  useEffect(() => { if (broken) onBroken?.() }, [broken, onBroken])

  if (broken) return <p role="alert" className="rounded-2xl bg-warning-soft p-4 text-warning">Telefonul sau browserul tău nu poate desena harta 3D.</p>
  return (
    <div ref={frame} role="group" aria-label="Harta 3D" onPointerDownCapture={(e) => { if (!(e.target as Element).closest('[data-tour]')) setTour(false) }} className={cn('map3d relative isolate touch-none overflow-hidden bg-canvas select-none', className)}>
      {/* un canvas nou pentru fiecare planetă: contextul WebGL vechi se eliberează */}
      <canvas key={planet} ref={canvas} aria-hidden className="block size-full touch-none" />
      {!scene && <p role="status" className="absolute inset-0 grid place-items-center bg-canvas font-semibold text-muted"><span className="animate-pulse motion-reduce:animate-none">Se pregătește harta…</span></p>}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {spots.map((s) => {
          const { color, icon: Icon, label } = CATEGORIES[s.category]
          return (
            <button
              key={s.slug}
              ref={(el) => { if (el) pins.current.set(s.slug, el); else pins.current.delete(s.slug) }}
              type="button"
              data-on="false"
              aria-label={`${s.name}, ${label}`}
              aria-pressed={s.slug === selected}
              onClick={() => onSelect(s.slug)}
              className="map3d-pin"
              style={{ '--pin': s.planet?.color ?? color } as React.CSSProperties}
            >
              {s.model === 'namedStand' && hasLogo(s.slug) ? <span className="map3d-pin__icon map3d-pin__icon--logo" style={logoStyle(s.slug)} /> : <span className="map3d-pin__icon"><Icon aria-hidden className="size-4" /></span>}
              <span className="map3d-pin__name">{s.name}</span>
            </button>
          )
        })}
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {people.map((p) => (
          <button
            key={p.id}
            ref={(el) => { if (el) folk.current.set(p.id, el); else folk.current.delete(p.id) }}
            type="button"
            data-on="false"
            data-kind={p.kind}
            data-live={p.live !== false}
            data-alert={!!p.alert}
            aria-pressed={p.id === activePerson}
            aria-label={`${p.name}${p.alert ? ', a cerut ajutor' : ''}${p.live === false ? ', ultimul loc știut' : ''}${p.note ? `, ${p.note}` : ''}`}
            onClick={() => onPickPerson?.(p.id)}
            className="map3d-person"
          >
            <span className="map3d-person__face" aria-hidden>{p.kind === 'me' ? 'Tu' : p.kind === 'meet' ? '★' : p.name.charAt(0).toUpperCase()}</span>
            {(p.kind !== 'me' || p.note) && (
              <span className="map3d-person__tag" aria-hidden>
                {p.kind !== 'me' && <span className="map3d-person__name">{p.name}</span>}
                {p.note && <span className="map3d-person__note">{p.note}</span>}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="absolute right-3 bottom-3 flex flex-col gap-2">
        {!noTour && <button type="button" data-tour aria-label={tour ? 'Oprește turul' : 'Pornește turul'} title={tour ? 'Oprește turul' : 'Pornește turul'} aria-pressed={tour} onClick={() => setTour(!tour)} className="grid size-11 place-items-center rounded-full bg-primary text-on-primary">{tour ? <Square aria-hidden className="size-4 fill-current" /> : <Play aria-hidden className="size-5 fill-current" />}</button>}
        <Tool label={night ? 'Arată ziua' : 'Arată noaptea'} onClick={() => setNight(!night)}>{night ? <Sun /> : <Moon />}</Tool>
        <Tool label="Rotește" onClick={() => scene?.turn(Math.PI / 4)}><RotateCw /></Tool>
        <Tool label="Apropie" onClick={() => scene?.zoom(0.65)}><Plus /></Tool>
        <Tool label="Depărtează" onClick={() => scene?.zoom(1.5)}><Minus /></Tool>
        <Tool label="Toată harta" onClick={() => { onSelect(null); scene?.flyHome() }}><House /></Tool>
      </div>
    </div>
  )
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-11 place-items-center rounded-full bg-canvas/85 text-ink ring-1 ring-white/20 ring-inset hover:bg-canvas [&_svg]:size-5">
      {children}
    </button>
  )
}
