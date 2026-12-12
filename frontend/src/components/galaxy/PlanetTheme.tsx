// Owner: Ayan. Culoarea de accent a aplicației e culoarea planetei pe care ești: butoanele, meniul (pastila și punctele),
// etichetele, bifele, linkurile și conturul de focus.
// Se schimbă pe toate paginile când alegi altă planetă. Fără planete de la server rămâne culoarea din temă.
import { useEffect } from 'react'
import { getPlanets } from '../../api/client'
import type { Planet } from '../../api/types'
import { PLANET_EVENT, chosenPlanet } from '../hud/people'
import { hexToRgb } from './planetGL'

const VARS = ['--color-primary', '--color-primary-hover', '--color-on-primary', '--color-accent', '--color-accent-hover', '--color-on-accent',
  '--color-pop-coral', '--color-pop-lime', '--color-success', '--color-success-soft', '--color-wave', '--color-link', '--color-link-hover', '--color-focus'] as const

function apply(color: string | undefined) {
  const root = document.documentElement.style
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) {
    VARS.forEach((v) => root.removeProperty(v))
    return
  }
  const [r, g, b] = hexToRgb(color)
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b // pe o culoare deschisă textul e închis, și invers
  const hover = `color-mix(in oklab, ${color} 78%, white)`
  const on = light > 0.42 ? '#0a0c05' : '#ffffff'
  // linkurile stau pe fundal închis: o variantă mai deschisă a culorii, ca să se citească
  const link = `color-mix(in oklab, ${color} 70%, white)`
  const set: Record<(typeof VARS)[number], string> = {
    '--color-primary': color, '--color-primary-hover': hover, '--color-on-primary': on,
    '--color-accent': color, '--color-accent-hover': hover, '--color-on-accent': on,
    '--color-pop-coral': color, // meniul folosește coral pentru pastila paginii active și puncte
    // fostul verde-lime al temei (etichete, puncte „live”, bife) merge și el pe culoarea planetei
    '--color-pop-lime': color, '--color-success': color, '--color-success-soft': `color-mix(in oklab, ${color} 14%, #07080a)`,
    '--color-wave': link, '--color-link': link, '--color-link-hover': hover, '--color-focus': link,
  }
  for (const v of VARS) root.setProperty(v, set[v])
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
