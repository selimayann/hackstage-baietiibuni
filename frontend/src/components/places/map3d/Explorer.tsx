// Owner: Onete. Harta 3D cu tot ce ține de ea: planetele, filtrele, căutarea, fișa locului, drumul și ecranul complet.
// Se încarcă separat (lazy), doar când omul deschide harta 3D.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Maximize, Minimize } from 'lucide-react'
import { getLive, getPlanets, getZones } from '../../../api/client'
import type { CrowdLevel, PlaceCategory } from '../../../api/types'
import { cn, ErrorState, PageSpinner } from '../../ui'
import { LEVEL_IDS, LEVELS } from '../../festival/levels'
import { useLive } from '../../festival/useLive'
import { CATEGORIES, GROUPS } from '../categories'
import CrowdNote from '../CrowdNote'
import { levelsKey, withLive, type Trip } from '../crowdRoute'
import { onPlan } from '../plan'
import type { Spot } from '../route'
import StandNote from '../StandNote'
import { getStands, useStandOptions } from '../stands'
import { useLoad } from '../useLoad'
import { useMapWheel } from './wheel'
import Map3D from './Map3D'
import { hasLogo, logoStyle } from './nibiru/logos'
import { LIVE_ZONE, NIBIRU_ZONES, nibiruSpots, OX, OY } from './nibiru/places'
import { THEMES } from './planets'
import { liveOf, loadSite, planZones } from './sites'
import { useActiveInView } from '../useActiveInView'
import { loadWorld } from './worlds'

const NIBIRU = { zones: NIBIRU_ZONES, live: LIVE_ZONE, hint: 'Caută: KFC, parcare…' }

const ORDER = Object.keys(THEMES)

interface Props {
  /** planeta de pe hartă și schimbarea ei */
  planet: string
  onPlanet: (slug: string) => void
  /** filtrele stau în pagină, deasupra hărții; pe ecran complet apar și peste hartă */
  group: string | null
  onGroup: (id: string | null) => void
  category?: PlaceCategory | null
  crowd: boolean
  onCrowd: (on: boolean) => void
  query: string
  onQuery: (query: string) => void
  className?: string
  /** colțuri rotunjite. Sunt desenate peste hartă: decuparea cu border-radius înjumătățește cadrele în Firefox */
  rounded?: boolean
  /** telefonul nu poate desena 3D: pagina trece pe planul obișnuit */
  onBroken?: () => void
  /** contorul de cadre și nivelurile puse de mână, doar în laborator */
  debug?: boolean
}

export default function Explorer({ planet, onPlanet, group, onGroup, category, crowd: rings, onCrowd, query, onQuery, className, rounded, onBroken, debug = false }: Props) {
  const [selected, setSelected] = useState<string | null>(null)
  const [trip, setTrip] = useState<Trip<unknown> | null>(null)
  const [short, setShort] = useState(false)
  const [from, setFrom] = useState<string | null>(null)
  const [level, setLevel] = useState<CrowdLevel | null>(null)
  const [stats, setStats] = useState({ fps: 0, calls: 0, triangles: 0 })
  const sky = useLoad('harta-3d', async () => {
    const [galaxy, zones] = await Promise.all([getPlanets(), getZones()])
    return { galaxy, zones }
  })
  const place = useLoad(`harta-3d-${planet}`, async () => {
    const [own, world] = await Promise.all([loadSite(planet), loadWorld(planet)])
    return { own, world }
  })
  const error = sky.error ?? place.error
  const own = place.data?.own
  const site = planet === 'valuri' ? NIBIRU : own
  const spots = useMemo(() => (planet === 'valuri' ? (sky.data ? nibiruSpots(sky.data.galaxy.planets) : []) : (own?.spots() ?? [])), [sky.data, planet, own])
  // nivelurile se citesc des, dar harta și drumul se refac doar când se schimbă ceva
  const live = useLive(getLive, 5, !!site)
  const key = levelsKey(live.data?.zones)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const now = useMemo(() => live.data?.zones ?? [], [key])
  const crowd = useMemo(() => (site
    ? site.zones.map((z) => {
      const real = now.find((n) => n.slug === site.live[z.slug])?.level ?? 'ok'
      // în fața scenelor rămâne publicul desenat de la început; când zona se umple, vin și mai mulți
      return { ...z, level: level ?? real, fill: level ?? (LEVEL_IDS.indexOf(real) > LEVEL_IDS.indexOf(z.level) ? real : z.level) }
    })
    : []), [site, level, now])
  const routeZones = useMemo(() => {
    if (planet === 'valuri') return withLive(sky.data?.zones, now)
    return own ? withLive(planZones(own), liveOf(own, now)) : []
  }, [sky.data, planet, own, now])
  const categories = category ? [category] : GROUPS.find((g) => g.id === group)?.categories
  const spot = spots.find((s) => s.slug === selected)
  const start = spots.find((s) => s.slug === from)
  // fișa unui stand: coada de acum și unde găsești același lucru mai repede, pornind de aici dacă nu ai ales alt loc
  const stands = useLive(getStands, 10, planet === 'valuri' && !!selected).data
  const stand = planet === 'valuri' ? stands?.stands.find((s) => s.slug === selected) : undefined
  const product = stands?.products.find((p) => p.slug === stand?.products[0])
  const leaving = useMemo((): Spot | undefined => {
    const s = spots.find((p) => p.slug === (from ?? selected))
    if (!s || planet !== 'valuri') return undefined
    const [x, y] = onPlan([s.x + OX, s.y + OY])
    return { slug: s.slug, name: s.name, map_xy: [x / 10, y / 6.4] }
  }, [spots, from, selected, planet])
  const { options } = useStandOptions(stands, product?.slug, leaving, routeZones)
  const chosen = options.find((o) => o.stand === stand)
  const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const found = query.trim().length > 1 ? spots.filter((s) => plain(s.name).includes(plain(query.trim()))).slice(0, 6) : []
  const go = (slug: string) => {
    onPlanet(slug)
    setSelected(null)
    setFrom(null)
  }
  const chip = 'shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold bg-canvas/85 text-ink ring-1 ring-white/20 ring-inset aria-pressed:bg-primary aria-pressed:text-on-primary'

  const box = useRef<HTMLDivElement>(null)
  useMapWheel(box)
  const [full, setFull] = useState(false)
  const row = useActiveInView<HTMLElement>(planet, sky.data, full)
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])

  if (error !== undefined) return <ErrorState error={error} onRetry={() => { void sky.reload(); void place.reload() }} />
  return (
    <div ref={box} className={cn('relative overflow-hidden bg-canvas select-none', className)}> {/* select-none: în Safari, trasul de hartă selecta textul și o colora toată */}
      {!(sky.data && place.data) && <PageSpinner label="Se încarcă harta…" />}
      {sky.data && place.data && <Map3D key={planet} planet={planet} world={place.data.world} spots={spots} shown={(s) => !categories || categories.includes(s.category)} selected={selected} onSelect={setSelected} crowd={crowd} rings={rings} from={from} routeZones={routeZones} mode={short ? 'short' : spot?.category === 'medical' ? 'fast' : 'calm'} onRoute={setTrip} onStats={debug ? setStats : undefined} onBroken={onBroken} className="size-full" />}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-3 [&>*]:pointer-events-auto">
        {(full || debug) && <>
        <nav ref={row} aria-label="Festivalul" className="mr-13 flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {sky.data?.galaxy.planets.filter((p) => THEMES[p.slug]).sort((a, b) => ORDER.indexOf(a.slug) - ORDER.indexOf(b.slug)).map((p) => <button key={p.slug} type="button" aria-pressed={p.slug === planet} onClick={() => go(p.slug)} className={chip}>{p.name} · {p.city}</button>)}
        </nav>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {GROUPS.map((g) => <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => onGroup(group === g.id ? null : g.id)} className={chip}>{g.label}</button>)}
        </div>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          <label className={chip}><span className="sr-only">Caută un loc</span><input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={site?.hint ?? 'Caută un loc'} className="w-40 select-text bg-transparent outline-none placeholder:text-muted" /></label>
          <button type="button" aria-pressed={rings} onClick={() => onCrowd(!rings)} className={chip}>Aglomerație</button>
          {rings && site && !debug && <span className="shrink-0 self-center text-xs text-white/80">date simulate</span>}
          {rings && debug && LEVEL_IDS.map((l) => <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(level === l ? null : l)} className={chip}>{LEVELS[l].label}</button>)}
        </div>
        </>}
        {sky.data && query.trim().length > 1 && found.length === 0 && <p role="status" className="self-start rounded-2xl bg-canvas/90 px-3 py-2 text-sm">Niciun loc găsit aici.</p>}
        {found.length > 0 && (
          <ul className="w-64 overflow-hidden rounded-2xl bg-canvas/90 ring-1 ring-white/20 ring-inset">
            {found.map((s) => (
              <li key={s.slug}><button type="button" onClick={() => { setSelected(s.slug); onQuery('') }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold hover:bg-white/10">
                {hasLogo(s.slug) && <span aria-hidden className="size-7 shrink-0 rounded-md bg-white" style={logoStyle(s.slug)} />}{s.name}
              </button></li>
            ))}
          </ul>
        )}
      </div>
      {document.fullscreenEnabled && <button type="button" aria-label={full ? 'Ieși din ecran complet' : 'Ecran complet'} title={full ? 'Ieși din ecran complet' : 'Ecran complet'} onClick={() => void (full ? document.exitFullscreen() : box.current?.requestFullscreen())} className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-canvas/85 text-ink ring-1 ring-white/20 ring-inset hover:bg-canvas [&_svg]:size-5">{full ? <Minimize aria-hidden /> : <Maximize aria-hidden />}</button>}
      {spot && (
        <aside className="absolute bottom-3 left-3 max-w-80 rounded-3xl bg-canvas/85 p-4 text-sm ring-1 ring-white/20 ring-inset max-sm:right-18">
          {hasLogo(spot.slug) && <span aria-hidden className="float-right ml-3 size-14 rounded-xl bg-white" style={logoStyle(spot.slug)} />}
          <h2 className="text-base font-bold">{spot.name}</h2>
          <p className="text-muted">{CATEGORIES[spot.category].label}{spot.open_hours && ` · ${spot.open_hours}`}</p>
          {spot.description && <p className="mt-2 line-clamp-3">{spot.description}</p>}
          {spot.program && (
            <ul data-scroll className="mt-2 max-h-44 space-y-1 overflow-y-auto overscroll-contain">
              {spot.program.map((p) => <li key={p.when} className="flex gap-2"><span className="w-24 shrink-0 text-muted">{p.when}</span><span className="font-semibold">{p.what}</span></li>)}
            </ul>
          )}
          {product && chosen && <StandNote product={product} chosen={chosen} options={options} onPick={(slug) => { setFrom(from ?? spot.slug); setSelected(slug) }} />}
          {trip && <p className="mt-2 font-semibold text-primary">{trip.minutes} min pe jos din {start?.name}</p>}
          {trip && <CrowdNote trip={trip} short={short} onShort={setShort} />}
          {spot.planet && spot.planet.artists.length > 0 && <p className="mt-2 text-muted">Cu {spot.planet.artists.slice(0, 3).map((a) => a.name).join(', ')}</p>}
          {spot.planet && spot.planet.slug !== planet && THEMES[spot.planet.slug] && <button type="button" onClick={() => go(spot.planet!.slug)} className="mt-3 mr-2 rounded-full bg-white/15 px-3 py-1.5 font-semibold">Deschide harta ei</button>}
          <button type="button" onClick={() => setFrom(spot.slug)} className="mt-3 rounded-full bg-primary px-3 py-1.5 font-semibold text-on-primary">Pornesc de aici</button>
        </aside>
      )}
      {site && <p className="pointer-events-none absolute right-18 bottom-3 rounded-full bg-canvas/60 px-2 text-xs text-white/80">© contribuitorii OpenStreetMap</p>}
      {rounded && !full && ['top left', 'top right', 'bottom left', 'bottom right'].map((c) => {
        const [y, x] = c.split(' ')
        return <span key={c} aria-hidden className="pointer-events-none absolute size-6" style={{ [y]: 0, [x]: 0, background: `radial-gradient(circle at ${x === 'left' ? 'right' : 'left'} ${y === 'top' ? 'bottom' : 'top'}, transparent 23.5px, var(--color-canvas) 24px)` }} />
      })}
      {debug && <output className="pointer-events-none absolute top-3 right-3 rounded-full bg-canvas/75 px-3 py-1.5 text-xs tabular-nums text-muted max-sm:hidden">
        {stats.fps} cadre/s · {stats.calls} apeluri · {Math.round(stats.triangles / 1000)}k triunghiuri
      </output>}
    </div>
  )
}
