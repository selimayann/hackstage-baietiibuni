// Owner: Ayan. Planetele favorite: cele pe care le ai la îndemână pe Acasă (selectorul 3D).
// Se țin pe telefon (localStorage), ca să meargă și fără cont. Fără nicio alegere: planeta principală și cele cu bilete.
import type { Planet } from '../../api/types'

const KEY = 'wavez-planete-favorite'
export const FAVORITES_EVENT = 'wavez:favorite'
export const MAIN_PLANET = 'valuri' // identificator intern; numele afișat vine de la server

function stored(): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null
  } catch {
    return null
  }
}

/** Slug-urile favorite, în ordinea din galaxie. Planeta principală e mereu printre ele. */
export function favoriteSlugs(planets: Planet[]): string[] {
  const saved = stored()
  const wanted = new Set(saved ?? planets.filter((p) => p.status === 'live' || p.logo).map((p) => p.slug))
  wanted.add(MAIN_PLANET)
  return planets.filter((p) => wanted.has(p.slug)).map((p) => p.slug)
}

export function toggleFavorite(slug: string, planets: Planet[]): string[] {
  const now = new Set(favoriteSlugs(planets))
  if (now.has(slug) && slug !== MAIN_PLANET) now.delete(slug)
  else now.add(slug)
  const next = planets.filter((p) => now.has(p.slug)).map((p) => p.slug)
  localStorage.setItem(KEY, JSON.stringify(next))
  window.dispatchEvent(new CustomEvent(FAVORITES_EVENT))
  return next
}
