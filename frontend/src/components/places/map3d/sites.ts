// Owner: Onete. Festivalurile cu hartă proprie, în afară de NIBIRU: locurile, zonele și drumurile lor, în aceeași formă.
// Fiecare se încarcă separat, doar când omul îi deschide harta.
import type { CrowdZone, Place } from '../../../api/types'
import { borrowed } from '../crowdRoute'
import { onPlan, worldOnPlan } from '../plan'
import type { Point } from '../route'
import type { Spot3D } from './planets'
import type { CrowdSpot } from './scene'
import { X, Z } from './scenery'

export interface FestivalSite {
  slug: string
  /** titlul paginii */
  title: string
  hint: string
  /** planul 2D: harta 3D fotografiată de sus */
  plan: string
  spots: () => Spot3D[]
  /** latitudinea și longitudinea unui loc */
  gps: (s: Spot3D) => [number, number]
  /** reperele cu nume scris pe planul 2D și ce se mai vede pe el fără filtre */
  named: string[]
  overview: string[]
  /** de câte ori e o unitate mai lungă decât la Costinești */
  pace?: number
  /** vezi World.blocked */
  blocked?: (a: Point, b: Point) => boolean
  /** aleile, pe desenul planului 2D */
  lines: () => Point[][]
  /** nivelul de aici spune câți oameni desenăm la început */
  zones: (CrowdSpot & { name: string })[]
  /** de la ce zonă NIBIRU ia fiecare aglomerația simulată */
  live: Record<string, string>
}
export type MapPlaceXY = Place & { map_xy: [number, number]; door_xy?: [number, number] }

/** Numele scurte, pentru butoanele planului 2D. */
export const SITE_NAMES: [string, string][] = [
  ['valuri', 'NIBIRU'], ['beach-please', 'BEACH, PLEASE!'], ['zenit', 'JUPITER · București'], ['brumar', 'SATURN · Cluj'], ['amurg', 'MARTE · Timișoara'],
  ['crivat', 'NEPTUN · Iași'], ['mercur', 'MERCUR · Sibiu'], ['terra', 'TERRA · Craiova'], ['venus', 'VENUS · Brașov'], ['uranus', 'URANUS · Oradea'],
]
const LOADERS: Record<string, () => Promise<FestivalSite>> = {
  'beach-please': () => import('./beach/site').then((m) => m.beachSite),
  brumar: () => import('./city/cluj').then((m) => m.clujSite),
  zenit: () => import('./city/zenit').then((m) => m.zenitSite),
  crivat: () => import('./city/crivat').then((m) => m.crivatSite),
  amurg: () => import('./city/amurg').then((m) => m.amurgSite),
  uranus: () => import('./city/uranus').then((m) => m.uranusSite),
  mercur: () => import('./city/mercur').then((m) => m.mercurSite),
  terra: () => import('./city/terra').then((m) => m.terraSite),
  venus: () => import('./city/venus').then((m) => m.venusSite),
}
export const hasSite = (planet: string) => planet in LOADERS
export const loadSite = (planet: string) => LOADERS[planet]?.()

/** Locurile pentru planul 2D și harta reală, în forma din GET /places. Barurile dau și apă rece, ca la NIBIRU. */
export const placesOf = (site: FestivalSite): MapPlaceXY[] => site.spots().map((s) => {
  const [lat, lng] = site.gps(s)
  const [x, y] = worldOnPlan(X(s.x), Z(s.y))
  const door = s.door && worldOnPlan(X(s.door[0]), Z(s.door[1]))
  const bar = s.category === 'nightlife'
  return { slug: s.slug, name: s.name, category: bar ? 'water' : s.category, lat, lng, map_xy: [x / 10, y / 6.4], door_xy: door && [door[0] / 10, door[1] / 6.4], description: bar ? 'Bar cu apă rece și răcoritoare.' : (s.description ?? undefined), open_hours: s.open_hours ?? undefined }
})
/** Zonele pe planul 2D, în procente, ca în GET /zones. */
export const planZones = (site: FestivalSite) => site.zones.map(({ slug, name, x, y, size }) => {
  const [px, py] = onPlan([x * 10 + 66, y * 6.4 + 320])
  return { slug, name, x: px / 10, y: py / 6.4, size: size * 0.53 }
})
/** Zonele cu nivelul de acum, în forma din GET /live. */
export const liveOf = (site: FestivalSite, live: CrowdZone[]): CrowdZone[] => borrowed(live, site.live).map((z) => ({ ...z, name: site.zones.find((b) => b.slug === z.slug)!.name }))
