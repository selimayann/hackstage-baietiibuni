// Owner: Onete. Ce are fiecare planetă pe harta 3D: culorile luminilor, cerul și ce plutește în aer. Locurile și terenul sunt în folderul ei.
import type { PlaceCategory, Planet, PlanetLook, Zone } from '../../../api/types'
import { worldOf } from '../plan'
import type { ModelName } from './models'
import { nibiruSpots } from './nibiru/places'
import { loadSite, type FestivalSite } from './sites'

export type TreeKind = 'round' | 'palm' | 'pine' | 'snowPine' | 'bare'
/** Un loc de pe harta 3D. `x`, `y` sunt în pixeli din desen. */
export interface Spot3D {
  slug: string
  name: string
  category: PlaceCategory
  x: number
  y: number
  model: ModelName
  ry?: number
  scale?: number
  /** scenele, intrările și reperele: numele lor se vede primul */
  major?: boolean
  description?: string | null
  open_hours?: string | null
  /** din ce parte o privim când zburăm la ea, în radiani (0 = dinspre sud) */
  view?: number
  /** pe unde intră omul, în pixeli din desen; fără ea, drumul duce la mijlocul locului */
  door?: [number, number]
  /** cât de sus stă pinul, în unități; fără el, după clădire */
  high?: number
  program?: { when: string; what: string }[]
  /** o planetă din Muzeul Planetelor, cu raza ei în unități */
  planet?: Planet & { r: number }
}

export interface PlanetTheme {
  accent: string
  accent2: string
  roof: string
  /** cerul noaptea: sus, la orizont */
  night: [string, string]
  day: [string, string]
  particles?: { color: string; count: number; fall: number }
  /** planeta de pe porți și de pe scene, ca în galaxia din aplicație */
  globe?: { name: string; color: string; look: PlanetLook; ring?: boolean }
}

export const THEMES: Record<string, PlanetTheme> = {
  // Costinești, vara
  valuri: { accent: '#ff4fa3', accent2: '#8b5cf6', roof: '#ff7a59', night: ['#04020f', '#1d0b38'], day: ['#5cb8f0', '#e6f4ff'], particles: { color: '#ffc6e0', count: 110, fall: -0.5 } },
  'beach-please': { accent: '#3dff5a', accent2: '#d21fd6', roof: '#7a1fc8', night: ['#05020c', '#2a0b3e'], day: ['#5cb8f0', '#e6f4ff'], particles: { color: '#a8ffb4', count: 110, fall: -0.5 } },
  // București, o noapte caldă de septembrie
  zenit: { accent: '#ff9a3d', accent2: '#ff4f6d', roof: '#c9683a', night: ['#0b0718', '#4a2030'], day: ['#6bb0e6', '#ffe9d0'], particles: { color: '#ffd08a', count: 120, fall: -0.6 }, globe: { name: 'JUPITER', color: '#e8944a', look: 'bands' } },
  // Cluj-Napoca, toamna
  brumar: { accent: '#ffb13d', accent2: '#ff6f4d', roof: '#b4532a', night: ['#110c22', '#51304a'], day: ['#8fbbe0', '#ffe6c2'], particles: { color: '#f0a132', count: 260, fall: 2.4 }, globe: { name: 'SATURN', color: '#f0cf86', look: 'bands', ring: true } },
  // Timișoara, la apus
  amurg: { accent: '#ff5f45', accent2: '#ffb13d', roof: '#a8382c', night: ['#16081c', '#7a2c3c'], day: ['#f2a37a', '#ffe3c0'], particles: { color: '#ff8a9a', count: 160, fall: 0.9 }, globe: { name: 'MARTE', color: '#ef5b3f', look: 'rock' } },
  // Iași, iarna
  crivat: { accent: '#5ac8ff', accent2: '#b79bff', roof: '#3f74b8', night: ['#060d24', '#274a7c'], day: ['#9fd0f2', '#f3faff'], particles: { color: '#ffffff', count: 900, fall: 5 }, globe: { name: 'NEPTUN', color: '#6db9ff', look: 'ice' } },
  // Sibiu, martie
  mercur: { accent: '#ffd9a0', accent2: '#9fb4d8', roof: '#b4604a', night: ['#0a0b18', '#39364e'], day: ['#86b6e2', '#f3ead8'], particles: { color: '#e8e2d4', count: 90, fall: -0.4 }, globe: { name: 'MERCUR', color: '#b6b0a8', look: 'rock' } },
  // Craiova, de Ziua Pământului
  terra: { accent: '#4ade80', accent2: '#4fb4ff', roof: '#3a8a5a', night: ['#04101a', '#12484a'], day: ['#69bdf0', '#eafbe6'], particles: { color: '#ffd0e4', count: 220, fall: 1.1 }, globe: { name: 'TERRA', color: '#4ade80', look: 'swirl' } },
  // Poiana Brașov, mai
  venus: { accent: '#ffc76b', accent2: '#ff7ab0', roof: '#b8683a', night: ['#0e0a20', '#4c2c4e'], day: ['#63b3ee', '#f2f8ea'], particles: { color: '#ffe2a0', count: 160, fall: -0.5 }, globe: { name: 'VENUS', color: '#f0c36b', look: 'swirl' } },
  // Oradea, iunie
  uranus: { accent: '#5eead4', accent2: '#8b7bff', roof: '#b4532a', night: ['#040e1c', '#16465a'], day: ['#6cc0ee', '#eef8ec'], particles: { color: '#a8fff0', count: 130, fall: -0.6 }, globe: { name: 'URANUS', color: '#5eead4', look: 'ice' } },
}

/** Cum se numesc locurile astea în components/livemap/zones.ts. */
const LIVE_NAMES: Record<string, string> = { 'scena-dunelor': 'nibiru-arena', 'scena-plajei': 'central-stage', 'camping-pescarusul': 'camping' }
const sites = new Map<string, FestivalSite | null>()
/** Locurile pentru harta cu oameni (/familie, /prieteni): pe NIBIRU toate, în orașe pinii sunt zonele din GET /zones, cu slug-ul lor.
 * Orașul se încarcă la prima cerere: până atunci pagina arată mesajul din `Suspense`. */
export function spotsFor(planet: string, zones: Zone[], planets: Planet[]): Spot3D[] {
  if (planet === 'valuri') return nibiruSpots(planets).map((s) => ({ ...s, slug: LIVE_NAMES[s.slug] ?? s.slug }))
  if (!THEMES[planet]) return []
  if (!sites.has(planet)) throw loadSite(planet).then((s) => sites.set(planet, s ?? null), () => sites.set(planet, null))
  const pins = zones.filter((z) => z.planet === planet).map((z): Spot3D => {
    const [x, y] = worldOf([z.x * 10, z.y * 6.4])
    return { slug: z.slug, name: z.name, category: /poarta|intrarea/.test(z.slug) ? 'intrari' : /scena/.test(z.slug) ? 'evenimente' : 'activitati', x: x / 0.24 + 500, y: y / 0.24 + 320, model: 'marker', major: true, high: 9 }
  })
  return [...pins, ...(sites.get(planet)?.spots() ?? []).map((s) => ({ ...s, major: false }))]
}
