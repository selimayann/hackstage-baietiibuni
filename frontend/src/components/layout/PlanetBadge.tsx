// Owner: Denis. Issue #137 (WAVEZ 2): planeta aleasă, în antet, cu link spre /planete.
// Folosim funcțiile lui Robert din components/hud/people.ts (alegerea, evenimentul de schimbare și culorile),
// ca pastila să aibă exact culoarea planetei de pe /planete.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PLANET_EVENT, chosenPlanet, getPlanets, type Planet } from '../hud/people'

// O singură cerere pe sesiune: planetele se schimbă rar.
let planetsOnce: Promise<Planet[]> | null = null
const loadPlanets = () => (planetsOnce ??= getPlanets().catch(() => ((planetsOnce = null), [] as Planet[])))

export default function PlanetBadge() {
  const [slug, setSlug] = useState(chosenPlanet)
  const [planets, setPlanets] = useState<Planet[]>([])

  useEffect(() => {
    let alive = true
    loadPlanets().then((p) => alive && setPlanets(p))
    const onChange = (e: Event) => setSlug((e as CustomEvent<string>).detail || chosenPlanet())
    // Alegerea făcută în altă filă.
    const onStorage = () => setSlug(chosenPlanet())
    window.addEventListener(PLANET_EVENT, onChange)
    window.addEventListener('storage', onStorage)
    return () => {
      alive = false
      window.removeEventListener(PLANET_EVENT, onChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const planet = planets.find((p) => p.slug === slug)
  // Până vin planetele, nu arătăm nimic: antetul rămâne ca înainte.
  if (!planet) return null

  return (
    <Link
      to="/planete"
      aria-label={`Planeta: ${planet.name}, ${planet.city}. Schimbă planeta`}
      title="Schimbă planeta"
      // Pe telefon: doar punctul, lipit de siglă (zonă de atingere 32 px). De la sm: pastila cu numele.
      // Sub 360 px antetul nu mai are loc (WCAG reflow la 320 px): planeta rămâne în meniu, la „Planete”.
      className="inline-flex size-8 items-center justify-center rounded-full text-xs font-bold tracking-[0.15em] text-ink uppercase transition-colors hover:bg-subtle max-[359px]:hidden sm:size-auto sm:min-h-11 sm:gap-2 sm:px-3 sm:ring-1 sm:ring-line-strong"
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
