// Owner: Robert. Pe Acasă: pe ce planetă ești (WAVEZ 2). Pe VALURI nu arătăm nimic, e planeta de acum;
// pe alta, spunem clar că programul ei vine și lăsăm drumul înapoi.
import { Orbit } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getPlanets } from '../../api/client'
import type { Planet } from '../../api/types'
import { PLANET_EVENT, choosePlanet, chosenPlanet } from './people'

export default function PlanetBanner({ className = '' }: { className?: string }) {
  const [slug, setSlug] = useState(chosenPlanet)
  const [planet, setPlanet] = useState<Planet | null>(null)
  useEffect(() => {
    const on = (e: Event) => setSlug((e as CustomEvent<string>).detail)
    window.addEventListener(PLANET_EVENT, on)
    return () => window.removeEventListener(PLANET_EVENT, on)
  }, [])
  useEffect(() => {
    getPlanets().then((g) => setPlanet(g.planets.find((p) => p.slug === slug) ?? null)).catch(() => setPlanet(null))
  }, [slug])
  if (!planet || planet.slug === 'valuri') return null
  return (
    <div className={`mx-auto max-w-[1680px] px-[var(--m)] ${className}`}>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border p-4" style={{ borderColor: planet.color }}>
        <Orbit size={20} aria-hidden="true" style={{ color: planet.color }} />
        <p className="flex-1 text-sm">
          <strong style={{ color: planet.color }}>Ești pe planeta {planet.name}</strong> ({planet.city}).{' '}
          {planet.events_count > 0 ? <Link to={`/evenimente?planet=${planet.slug}`} className="font-bold text-link underline">Vezi programul ei</Link> : 'Programul ei se anunță în curând.'}
        </p>
        <button type="button" onClick={() => { choosePlanet('valuri'); setSlug('valuri') }} className="text-sm font-bold text-link underline">Înapoi pe VALURI</button>
        <Link to="/planete" className="text-sm font-bold text-link underline">Alte planete</Link>
      </div>
    </div>
  )
}
