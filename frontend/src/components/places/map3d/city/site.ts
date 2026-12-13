// Owner: Onete. Din locurile unui oraș (în unități 3D) în forma comună a festivalurilor din sites.ts.
// Evenimentele sunt demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri.
import type { PlaceCategory } from '../../../../api/types'
import type { Spot3D } from '../planets'
import type { Blocked } from './obstacles'
import { PLANS } from '../plans'
import type { CrowdSpot } from '../scene'
import type { FestivalSite } from '../sites'
import { onPodium } from '../stageShape'
import { gpsAt, planLines, spotAt, type Terrain, type V } from './terrain'

export type Lane = { at: V[]; w: number }
/** Sistemul unei scene sau al unei clădiri întoarse cu `ry`: z e în fața ei. */
export const frame = ([ax, az]: V, ry: number) => (x: number, z: number): V => [ax + x * Math.cos(ry) + z * Math.sin(ry), az - x * Math.sin(ry) + z * Math.cos(ry)]
export const door = (p: V): [number, number] => { const q = spotAt(...p); return [q.x, q.y] }
/** Cum se construiește un loc: slug-ul primește prefixul orașului. */
export const maker = (prefix: string) => (slug: string, name: string, category: PlaceCategory, [x, z]: V, model: Spot3D['model'], more: Partial<Spot3D> = {}): Spot3D => ({ slug: `${prefix}-${slug}`, name, category, ...spotAt(x, z), model, ...more })

interface Stand { kind: PlaceCategory; at: V; ry: number }
const KINDS: Record<string, PlaceCategory> = { m: 'mancare', s: 'shopping', c: 'cafea', b: 'nightlife' }
/** Un șir de tarabe de-a lungul unei alei, cu fața spre ea: `m` mâncare, `s` cumpărături, `c` cafea, `b` bar. `off` e distanța de la mijlocul aleii, cu semn. */
export const row = (from: V, to: V, off: number, kinds: string): Stand[] => {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
  const long = Math.hypot(dx, dz)
  const [nx, nz] = [(-dz / long) * Math.sign(off), (dx / long) * Math.sign(off)]
  return [...kinds].map((c, i) => {
    const f = kinds.length > 1 ? i / (kinds.length - 1) : 0.5
    return { kind: KINDS[c], at: [from[0] + dx * f + nx * Math.abs(off), from[1] + dz * f + nz * Math.abs(off)], ry: Math.atan2(-nx, -nz) }
  })
}
/** Tarabele, pe rând, cu numele lor; barurile se numerotează. */
export function standsOf(prefix: string, stands: Stand[], names: Partial<Record<PlaceCategory, string[]>>): Spot3D[] {
  const count: Partial<Record<PlaceCategory, number>> = {}
  const spot = maker(prefix)
  return stands.map(({ kind, at, ry }) => {
    const n = (count[kind] = (count[kind] ?? 0) + 1)
    return spot(`${kind}-${n}`, kind === 'nightlife' ? `Bar ${n}` : (names[kind]![n - 1] ?? `${names[kind]![(n - 1) % names[kind]!.length]} 2`), kind, at, 'namedStand', { ry, scale: kind === 'shopping' ? 0.6 : 0.66 })
  })
}

interface CityZone { slug: string; name: string; at: V; r: number; level: CrowdSpot['level']; /** zona NIBIRU de la care ia aglomerația simulată */ live?: string; area?: V[] }
interface CityOptions {
  slug: string
  prefix: string
  title: string
  hint: string
  terrain: Terrain
  lanes: Lane[]
  landmarks: Spot3D[]
  stands: Spot3D[]
  /** reperele mari care rămân fără nume pe planul 2D, ca să nu se calce */
  quiet?: string[]
  zones: CityZone[]
  blocked?: Blocked
}
export function citySite(o: CityOptions): FestivalSite {
  const id = (slug: string) => `${o.prefix}-${slug}`
  return {
    slug: o.slug, title: o.title, hint: o.hint, plan: PLANS[o.slug]!, pace: o.terrain.meters / 1.73, blocked: o.blocked,
    spots: () => [...o.landmarks, ...o.stands],
    gps: (s) => gpsAt(o.terrain, (s.x - 500) * 0.24, (s.y - 320) * 0.24),
    named: o.landmarks.filter((s) => s.major && !o.quiet?.some((q) => id(q) === s.slug)).map((s) => s.slug),
    overview: o.landmarks.map((s) => s.slug),
    lines: () => planLines(o.terrain, o.lanes, onPodium(o.landmarks)),
    zones: o.zones.map(({ slug, name, at, r, level, area }) => {
      const { x, y } = spotAt(...at)
      return { slug: id(slug), name, x: x / 10, y: y / 6.4, size: r / 2.4, level, area: area?.map(door) }
    }),
    live: Object.fromEntries(o.zones.flatMap((z) => (z.live ? [[id(z.slug), z.live]] : []))),
  }
}
