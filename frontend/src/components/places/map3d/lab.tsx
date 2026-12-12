// Owner: Onete. Pagina de laborator a hărții 3D, doar pentru dezvoltare: nu e legată de rute și nu intră în build.
// npm run dev -- --port 5174, apoi http://localhost:5174/src/components/places/map3d/lab.html
import { StrictMode, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { getPlanets, getZones } from '../../../api/client'
import type { CrowdLevel } from '../../../api/types'
import '../../../index.css'
import { LEVEL_IDS, LEVELS } from '../../festival/levels'
import { CATEGORIES, GROUPS } from '../categories'
import { useLoad } from '../useLoad'
import Map3D from './Map3D'
import { NIBIRU_ZONES } from './nibiru/places'
import { spotsFor, THEMES } from './planets'

function Lab() {
  const [planet, setPlanet] = useState(() => new URLSearchParams(location.search).get('planeta') ?? 'valuri')
  const [selected, setSelected] = useState<string | null>(null)
  const [minutes, setMinutes] = useState<number | null>(null)
  const [from, setFrom] = useState<string | null>(null)
  const [group, setGroup] = useState<string | null>(null)
  const [level, setLevel] = useState<CrowdLevel | null>(null)
  const [rings, setRings] = useState(false)
  const [stats, setStats] = useState({ fps: 0, calls: 0, triangles: 0 })
  const { data, error } = useLoad('lab', async () => {
    const [galaxy, ...zones] = await Promise.all([getPlanets(), ...Object.keys(THEMES).map((p) => getZones(p))])
    return { galaxy, zones: zones.flat() }
  })

  const spots = useMemo(() => (data ? spotsFor(planet, data.zones) : []), [data, planet])
  const crowd = useMemo(() => (planet === 'valuri' ? NIBIRU_ZONES : data?.zones.filter((z) => z.planet === planet))?.map((z) => ({ ...z, level: level ?? z.level })), [data, planet, level])
  const categories = GROUPS.find((g) => g.id === group)?.categories
  const spot = spots.find((s) => s.slug === selected)
  const start = spots.find((s) => s.slug === from)
  const go = (slug: string) => {
    setPlanet(slug)
    setSelected(null)
    setFrom(null)
    history.replaceState(null, '', `?planeta=${slug}`)
  }
  const chip = 'shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold bg-canvas/75 text-ink ring-1 ring-white/20 ring-inset backdrop-blur aria-pressed:bg-primary aria-pressed:text-on-primary'

  if (error !== undefined) return <p className="p-6 text-danger">Backendul nu răspunde pe :8000.</p>
  return (
    <main className="relative h-dvh overflow-hidden">
      {data && <Map3D planet={planet} spots={spots} shown={(s) => !categories || categories.includes(s.category)} selected={selected} onSelect={setSelected} crowd={crowd} rings={rings} from={from} onRoute={setMinutes} onStats={setStats} className="size-full" />}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-3 [&>*]:pointer-events-auto">
        <nav aria-label="Planete" className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {data?.galaxy.planets.filter((p) => THEMES[p.slug]).map((p) => <button key={p.slug} type="button" aria-pressed={p.slug === planet} onClick={() => go(p.slug)} className={chip}>{p.name} · {p.city}</button>)}
        </nav>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {GROUPS.map((g) => <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(group === g.id ? null : g.id)} className={chip}>{g.label}</button>)}
        </div>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          <button type="button" aria-pressed={rings} onClick={() => setRings(!rings)} className={chip}>Aglomerație</button>
          {rings && LEVEL_IDS.map((l) => <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(level === l ? null : l)} className={chip}>{LEVELS[l].label}</button>)}
        </div>
      </div>
      {spot && (
        <aside className="absolute bottom-3 left-3 max-w-80 rounded-3xl bg-canvas/85 p-4 text-sm ring-1 ring-white/20 backdrop-blur ring-inset max-sm:right-18">
          <h2 className="text-base font-bold">{spot.name}</h2>
          <p className="text-muted">{CATEGORIES[spot.category].label}{spot.open_hours && ` · ${spot.open_hours}`}</p>
          {spot.description && <p className="mt-2 line-clamp-3">{spot.description}</p>}
          {spot.program && (
            <ul className="mt-2 max-h-44 space-y-1 overflow-y-auto">
              {spot.program.map((p) => <li key={p.when} className="flex gap-2"><span className="w-24 shrink-0 text-muted">{p.when}</span><span className="font-semibold">{p.what}</span></li>)}
            </ul>
          )}
          {minutes !== null && <p className="mt-2 font-semibold text-primary">{minutes} min pe jos din {start?.name}</p>}
          <button type="button" onClick={() => setFrom(spot.slug)} className="mt-3 rounded-full bg-primary px-3 py-1.5 font-semibold text-on-primary">Pornesc de aici</button>
        </aside>
      )}
      {planet === 'valuri' && <p className="pointer-events-none absolute right-18 bottom-3 rounded-full bg-canvas/60 px-2 text-xs text-white/80">© contribuitorii OpenStreetMap</p>}
      <output className="pointer-events-none absolute top-3 right-3 rounded-full bg-canvas/75 px-3 py-1.5 text-xs tabular-nums text-muted max-sm:hidden">
        {stats.fps} cadre/s · {stats.calls} apeluri · {Math.round(stats.triangles / 1000)}k triunghiuri
      </output>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Lab /></StrictMode>)
