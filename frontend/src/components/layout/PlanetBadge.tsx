// Owner: Denis. Issue #137 (WAVEZ 2): planeta aleasă, în antet, cu link spre /planete.
// Alegerea o face pagina lui Robert: o ține în localStorage („wavez-planeta”) și anunță schimbarea cu
// evenimentul „wavez:planeta” pe window (slug-ul în `detail`). Citim aceleași două lucruri, fără să importăm din paginile lui.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getPlanets } from '../../api/client'
import type { Planet } from '../../api/types'

const STORAGE_KEY = 'wavez-planeta'
const PLANET_EVENT = 'wavez:planeta'
const DEFAULT_PLANET = 'valuri'

const readChosen = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) || DEFAULT_PLANET
  } catch {
    return DEFAULT_PLANET
  }
}

// O singură cerere pe sesiune: planetele se schimbă rar.
let planetsOnce: Promise<Planet[]> | null = null
const loadPlanets = () => (planetsOnce ??= getPlanets().then((g) => g.planets).catch(() => ((planetsOnce = null), [])))

export default function PlanetBadge() {
  const [slug, setSlug] = useState(readChosen)
  const [planets, setPlanets] = useState<Planet[]>([])

  useEffect(() => {
    let alive = true
    loadPlanets().then((p) => alive && setPlanets(p))
    const onChange = (e: Event) => setSlug((e as CustomEvent<string>).detail || readChosen())
    // Alegerea făcută în altă filă.
    const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && setSlug(readChosen())
    window.addEventListener(PLANET_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      alive = false
      window.removeEventListener(PLANET_EVENT, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const planet = planets.find((p) => p.slug === slug)
  // Până vin planetele (sau dacă serverul nu le are), nu arătăm nimic: antetul rămâne ca înainte.
  if (!planet) return null

  return (
    <Link
      to="/planete"
      aria-label={`Planeta: ${planet.name}, ${planet.city}. Schimbă planeta`}
      title="Schimbă planeta"
      // Sub 360 px antetul nu mai are loc (WCAG reflow la 320 px): planeta rămâne în meniu, la „Planete”.
      className="max-[359px]:hidden inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-full px-2 sm:min-h-11 sm:min-w-11 text-xs font-bold tracking-[0.15em] text-ink uppercase ring-1 ring-line-strong transition-colors hover:bg-subtle sm:px-3"
    >
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: planet.color, boxShadow: `0 0 10px ${planet.color}` }}
      />
      <span aria-hidden="true" className="hidden sm:inline">
        {planet.name}
      </span>
    </Link>
  )
}
