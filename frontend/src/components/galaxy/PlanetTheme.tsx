// Owner: Ayan. Culoarea de accent a aplicației (butoane, prețuri, linkuri active) e culoarea planetei pe care ești.
// Se schimbă pe toate paginile când alegi altă planetă. Fără planete de la server rămâne culoarea din temă.
import { useEffect } from 'react'
import { getPlanets } from '../../api/client'
import type { Planet } from '../../api/types'
import { PLANET_EVENT, chosenPlanet } from '../hud/people'
import { hexToRgb } from './planetGL'

const VARS = ['--color-primary', '--color-primary-hover', '--color-on-primary'] as const

function apply(color: string | undefined) {
  const root = document.documentElement.style
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) {
    VARS.forEach((v) => root.removeProperty(v))
    return
  }
  const [r, g, b] = hexToRgb(color)
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b // pe o culoare deschisă textul e închis, și invers
  root.setProperty('--color-primary', color)
  root.setProperty('--color-primary-hover', `color-mix(in oklab, ${color} 78%, white)`)
  root.setProperty('--color-on-primary', light > 0.42 ? '#0a0c05' : '#ffffff')
}

export default function PlanetTheme() {
  useEffect(() => {
    let planets: Planet[] = []
    const paint = (slug: string) => apply((planets.find((p) => p.slug === slug) ?? planets[0])?.color)
    let alive = true
    getPlanets().then((g) => { if (alive) { planets = g.planets; paint(chosenPlanet()) } }).catch(() => {})
    const on = (e: Event) => paint((e as CustomEvent<string>).detail || chosenPlanet())
    window.addEventListener(PLANET_EVENT, on)
    return () => { alive = false; window.removeEventListener(PLANET_EVENT, on); apply(undefined) }
  }, [])
  return null
}
