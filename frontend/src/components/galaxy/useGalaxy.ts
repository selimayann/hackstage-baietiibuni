// Owner: Ayan. Starea galaxiei pentru Acasă: planetele de la server, planeta aleasă și favoritele.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getPlanets } from '../../api/client'
import type { Galaxy } from '../../api/types'
import { PLANET_EVENT, choosePlanet, chosenPlanet } from '../hud/people'
import { FAVORITES_EVENT, favoriteSlugs, toggleFavorite } from './favorites'

export function useGalaxy() {
  const [galaxy, setGalaxy] = useState<Galaxy | null>(null)
  const [failed, setFailed] = useState(false)
  const [current, setCurrent] = useState(chosenPlanet)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    getPlanets().then((g) => alive && setGalaxy(g)).catch(() => alive && setFailed(true))
    const onPlanet = (e: Event) => setCurrent((e as CustomEvent<string>).detail || chosenPlanet())
    const onFav = () => setTick((n) => n + 1)
    window.addEventListener(PLANET_EVENT, onPlanet)
    window.addEventListener(FAVORITES_EVENT, onFav)
    return () => {
      alive = false
      window.removeEventListener(PLANET_EVENT, onPlanet)
      window.removeEventListener(FAVORITES_EVENT, onFav)
    }
  }, [])

  const planets = useMemo(() => galaxy?.planets ?? [], [galaxy])
  // planeta aleasă poate să nu mai existe (ștearsă din editor): cădem pe prima, cea principală
  const here = planets.some((p) => p.slug === current) ? current : planets[0]?.slug ?? current
  const favorites = useMemo(() => {
    void tick
    const slugs = favoriteSlugs(planets)
    return slugs.includes(here) || !planets.length ? slugs : planets.filter((p) => slugs.includes(p.slug) || p.slug === here).map((p) => p.slug)
  }, [planets, here, tick])

  const choose = useCallback((slug: string) => { choosePlanet(slug); setCurrent(slug) }, [])
  const toggle = useCallback((slug: string) => { toggleFavorite(slug, planets) }, [planets])

  return { galaxy, planets, failed, current: here, favorites, choose, toggle }
}
