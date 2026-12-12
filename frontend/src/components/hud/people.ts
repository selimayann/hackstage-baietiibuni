// Owner: Robert. WAVEZ 2: ajutoare pentru interfața HUD. Datele vin din serverul de locație al lui Ayan
// (src/api/client.ts și src/api/location.ts); aici sunt doar textele de afișat, punctul de întâlnire ținut
// pe telefon (vizibil fără semnal) și planeta aleasă.
import { getPlanets as fetchGalaxy } from '../../api/client'
import type { MeetingPoint, PlaceSource, Planet } from '../../api/types'

export const SOURCE_LABEL: Record<PlaceSource, string> = {
  gps: 'GPS',
  manual: 'ales de el',
  relay: 'prin alt telefon',
  beacon: 'placa din zonă',
  gate: 'poartă',
}

export function seenAgo(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'loc necunoscut'
  const min = Math.round((now - new Date(iso).getTime()) / 60_000)
  if (min < 1) return 'văzut acum'
  if (min < 60) return `văzut acum ${min} min`
  const h = Math.floor(min / 60)
  return h < 24 ? `văzut acum ${h} h` : 'văzut de mult'
}

// ------------------------------------------------------------------ punctul de întâlnire, și fără semnal

const MEET_KEY = 'wavez-intalnire'

export function rememberMeetingPoint(groupId: string, point: MeetingPoint | null) {
  const all = readMeetings()
  if (point) all[groupId] = point
  else delete all[groupId]
  localStorage.setItem(MEET_KEY, JSON.stringify(all))
}

export function readMeetings(): Record<string, MeetingPoint> {
  try {
    return JSON.parse(localStorage.getItem(MEET_KEY) ?? '{}') as Record<string, MeetingPoint>
  } catch {
    return {}
  }
}

// ------------------------------------------------------------------ planeta aleasă

const PLANET_KEY = 'wavez-planeta'
export const PLANET_EVENT = 'wavez:planeta'

export function chosenPlanet(): string {
  return localStorage.getItem(PLANET_KEY) ?? 'valuri'
}

export function choosePlanet(slug: string) {
  localStorage.setItem(PLANET_KEY, slug)
  window.dispatchEvent(new CustomEvent(PLANET_EVENT, { detail: slug }))
}

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })
export const planetDates = (p: { starts_at: string; ends_at: string }) => (p.starts_at === p.ends_at ? fmt(p.starts_at) : `${fmt(p.starts_at)} – ${fmt(p.ends_at)}`)

// ------------------------------------------------------------------ pentru pastila planetei din antet (Denis)

export type { Planet }

/** Planetele galaxiei, ca listă (pastila din antet le folosește pentru culoare). Date de la server. */
export async function getPlanets(): Promise<Planet[]> {
  return (await fetchGalaxy()).planets
}
