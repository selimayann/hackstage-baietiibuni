// Owner: Onete. Ce are fiecare planetă pe harta 3D: pământul, cerul, pomii și locurile.
// Coordonatele sunt cele din desenul 2D (1000 × 640), ca places.json, zones.json și rutele să se potrivească fără conversii.
import type { PlaceCategory, Zone } from '../../../api/types'
import type { MapPlace } from '../categories'
import { ALLEYS, PROMENADE, ROAD, type Curve } from '../route'
import type { ModelName } from './models'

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
}

export interface PlanetTheme {
  accent: string
  accent2: string
  roof: string
  ground: string
  patch: string
  earth: string
  path: string
  trees: { kinds: TreeKind[]; colors: string[]; count: number }
  /** cerul noaptea: sus, la orizont */
  night: [string, string]
  day: [string, string]
  /** apa de la marginea de jos: de la `shore` până la marginea plăcii sau până la `far` */
  water?: { color: string; shore: (x: number) => number; far?: number; sand?: [string, number] }
  bottom: number
  particles?: { color: string; count: number; fall: number }
  scenery?: 'city' | 'hills' | 'alps' | 'coast' | 'dunes'
  paths: { road?: Curve[]; alleys: Curve[]; plaza?: [number, number] }
}

const PI = Math.PI
/** Alei curbate din piața din mijloc până la fiecare loc. */
const spokes = (cx: number, cy: number, ends: [number, number][]): Curve[] =>
  ends.map(([x, y]) => [[cx, cy], [cx + (x - cx) * 0.3, cy + (y - cy) * 0.1], [cx + (x - cx) * 0.7, cy + (y - cy) * 0.75], [x, y]])

export const THEMES: Record<string, PlanetTheme> = {
  valuri: {
    accent: '#22d3ee', accent2: '#ff6fae', roof: '#ff7a59', ground: '#4f9a5f', patch: '#63b06c', earth: '#7a5a44', path: '#e6d3a8',
    trees: { kinds: ['round', 'round', 'palm', 'pine'], colors: ['#3f9a58', '#57b26a', '#2f8050'], count: 150 },
    night: ['#080b22', '#3a2a66'], day: ['#4fb3ee', '#d9f2ff'],
    water: { color: '#178aa8', shore: (x) => 560 + 9 * Math.sin(x / 88), sand: ['#f0cf94', 428] },
    bottom: 715, scenery: 'coast', particles: { color: '#ffe9a8', count: 90, fall: -0.5 },
    paths: { road: [ROAD], alleys: [PROMENADE, ...ALLEYS] },
  },
  zenit: {
    accent: '#ff9a3d', accent2: '#ffd84a', roof: '#c9683a', ground: '#82839a', patch: '#4f8f62', earth: '#4d4a5c', path: '#b9b4c4',
    trees: { kinds: ['round'], colors: ['#4d9a62', '#6cb274'], count: 110 },
    night: ['#100a1e', '#5a2d2a'], day: ['#6bb0e6', '#ffe9d0'],
    bottom: 640, scenery: 'city',
    paths: { alleys: spokes(480, 400, [[640, 360], [340, 230], [320, 420], [740, 499], [480, 60], [110, 330]]), plaza: [480, 400] },
  },
  brumar: {
    accent: '#ffb13d', accent2: '#ff6f4d', roof: '#b4532a', ground: '#a98a45', patch: '#bf9a4c', earth: '#5d4433', path: '#dcc49a',
    trees: { kinds: ['round', 'round', 'bare'], colors: ['#e2762c', '#f0a132', '#c94f2a', '#d9b23c'], count: 230 },
    night: ['#110c22', '#51304a'], day: ['#8fbbe0', '#ffe6c2'],
    bottom: 640, scenery: 'hills', particles: { color: '#f0a132', count: 150, fall: 2.4 },
    paths: { alleys: spokes(480, 390, [[280, 290], [680, 225], [620, 474], [200, 512], [860, 330], [480, 90]]), plaza: [480, 390] },
  },
  amurg: {
    accent: '#ff5f45', accent2: '#ffb13d', roof: '#a8382c', ground: '#b3684a', patch: '#c47a55', earth: '#6e3428', path: '#eec9a0',
    trees: { kinds: ['round', 'bare'], colors: ['#8a9a4a', '#b59a44', '#6f8a4c'], count: 150 },
    night: ['#1a0a1e', '#8a3440'], day: ['#f2a37a', '#ffe3c0'],
    water: { color: '#9c5470', shore: (x) => 468 + 10 * Math.sin(x / 70), far: 606 },
    bottom: 670, scenery: 'dunes',
    paths: { alleys: spokes(500, 350, [[500, 235], [220, 420], [780, 397], [500, 470], [120, 160], [880, 180]]), plaza: [500, 350] },
  },
  crivat: {
    accent: '#5ac8ff', accent2: '#b79bff', roof: '#3f74b8', ground: '#e3eef8', patch: '#d0e2f2', earth: '#5d7391', path: '#b3c6da',
    trees: { kinds: ['snowPine', 'snowPine', 'pine'], colors: ['#3c7a6a', '#2f6a66'], count: 150 },
    night: ['#060d24', '#274a7c'], day: ['#9fd0f2', '#f3faff'],
    bottom: 640, scenery: 'alps', particles: { color: '#ffffff', count: 700, fall: 6 },
    paths: { alleys: spokes(500, 330, [[660, 290], [320, 235], [300, 400], [700, 512], [480, 90], [870, 300]]), plaza: [500, 330] },
  },
}

/** Cum arată locurile NIBIRU (places.json). Cele fără rând aici primesc clădirea categoriei lor. */
const PLACES: Record<string, Partial<Spot3D>> = {
  'scena-dunelor': { model: 'mainStage', scale: 0.85, major: true },
  'scena-plajei': { model: 'shellStage', scale: 0.85, major: true, y: 462 },
  'faleza-valurilor': { model: 'umbrellas', scale: 0.85, major: true, y: 448 },
  'curtea-cu-nuci': { model: 'garden', scale: 0.8, major: true },
  'camping-pescarusul': { model: 'camping', scale: 0.82, major: true },
  'terenuri-padel': { model: 'padel', scale: 0.8, major: true },
  'intrarea-nord': { major: true },
  'intrarea-golden-circle': { scale: 0.6, ry: PI / 2, x: 968 },
  'intrarea-faleza': { scale: 0.6, ry: 0 },
  'intrarea-plaja-sud': { scale: 0.65, ry: PI / 2 },
  'receptia-campingului': { scale: 0.6, ry: PI / 2 },
  'terasa-trei-scoici': { y: 416, scale: 0.9 },
  'placinte-la-nisip': { y: 440, scale: 0.9 },
  'punct-medical-faleza': { y: 282 },
  'roata-orizont': { model: 'ferris', major: true, x: 692, y: 244, scale: 0.85 },
  'cinema-sub-stele': { model: 'cinema', scale: 0.9 },
  'sala-de-jocuri-pixel': { model: 'arcade' },
  'amfiteatrul-mic': { model: 'amphitheatre', scale: 0.6 },
  'scoala-de-surf-creasta': { model: 'surf' },
  'yoga-la-rasarit': { model: 'yoga' },
  'teren-de-volei-pe-plaja': { model: 'volley' },
  'barul-contracurent': { model: 'bar' },
  'clubul-geamandura': { model: 'club' },
  'parcarea-camp': { model: 'parking', scale: 0.8, y: 42 },
  'statia-de-autocar': { model: 'bus', y: 78 },
}

const BY_CATEGORY: Record<PlaceCategory, ModelName> = {
  evenimente: 'shellStage', mancare: 'stand', cafea: 'cafe', nightlife: 'bar', entertainment: 'arcade', activitati: 'yoga', shopping: 'shop',
  water: 'water', toalete: 'toilets', medical: 'medical', intrari: 'gate', info: 'info',
}

/** Zonele celorlalte planete (zones.json), cu clădirea lor. */
const ZONES: Record<string, Pick<Spot3D, 'category' | 'model'> & Partial<Spot3D>> = {
  'zenit-scena': { category: 'evenimente', model: 'bowl' },
  'zenit-curtea-luminilor': { category: 'entertainment', model: 'lightsCourt' },
  'zenit-terasa-de-sus': { category: 'mancare', model: 'terrace' },
  'zenit-poarta-de-est': { category: 'intrari', model: 'gate', scale: 1.2 },
  'brumar-scena': { category: 'evenimente', model: 'mainStage' },
  'brumar-hala-frunzelor': { category: 'entertainment', model: 'hall' },
  'brumar-aleea-felinarelor': { category: 'activitati', model: 'lanterns' },
  'brumar-poarta-de-vest': { category: 'intrari', model: 'gate', ry: 0.9, scale: 1.2 },
  'amurg-scena': { category: 'evenimente', model: 'mainStage' },
  'amurg-malul-lin': { category: 'activitati', model: 'dock', y: 452 },
  'amurg-piata-umbrelor': { category: 'mancare', model: 'umbrellas', scale: 1.3 },
  'amurg-poarta-podului': { category: 'intrari', model: 'bridge' },
  'crivat-scena': { category: 'evenimente', model: 'mainStage' },
  'crivat-cortul-cald': { category: 'entertainment', model: 'bigTent' },
  'crivat-dealul-alb': { category: 'activitati', model: 'sledding' },
  'crivat-poarta-de-jos': { category: 'intrari', model: 'gate', scale: 1.2 },
}

type Extra = [name: string, category: PlaceCategory, x: number, y: number, model?: ModelName, scale?: number]
/** Locurile mici de pe celelalte planete. Provizoriu aici: după ce ne place harta, trec în places.json. */
const EXTRAS: Record<string, Extra[]> = {
  zenit: [
    ['Grătarul de Nord', 'mancare', 430, 100], ['Covrigăria Orbita', 'mancare', 520, 490], ['Tacos la Colț', 'mancare', 180, 420], ['Cafeneaua Inel', 'cafea', 190, 310],
    ['Toalete Curte', 'toalete', 190, 190], ['Toalete Est', 'toalete', 880, 440], ['Prim ajutor Arenă', 'medical', 600, 455], ['Apă Curte', 'water', 440, 290],
    ['Apă Est', 'water', 830, 500], ['Info Arenă', 'info', 640, 540], ['Magazinul Arenei', 'shopping', 400, 560], ['Stația de metrou', 'info', 880, 560, 'bus'],
  ],
  brumar: [
    ['Dovleac la Cuptor', 'mancare', 450, 170], ['Supa Casei', 'mancare', 540, 300], ['Ceainăria Ceață', 'cafea', 820, 300], ['Roata Toamnei', 'entertainment', 820, 440, 'ferris'],
    ['Toalete Hală', 'toalete', 880, 210], ['Toalete Vest', 'toalete', 100, 380], ['Prim ajutor Parc', 'medical', 400, 500], ['Apă Scenă', 'water', 400, 330],
    ['Apă Alee', 'water', 740, 520], ['Info Parc', 'info', 320, 440], ['Târgul de Lână', 'shopping', 590, 560], ['Focul de tabără', 'activitati', 130, 200, 'garden', 0.6],
  ],
  amurg: [
    ['Plăcintăria Apus', 'mancare', 360, 300], ['Grill pe Mal', 'mancare', 660, 320], ['Cafea la Asfințit', 'cafea', 370, 430], ['Barul Roșu', 'nightlife', 880, 290, 'club'],
    ['Cinema pe Mal', 'entertainment', 190, 230, 'cinema', 1.3], ['Toalete Hală', 'toalete', 740, 180], ['Toalete Mal', 'toalete', 90, 340], ['Prim ajutor Hală', 'medical', 640, 420],
    ['Apă Scenă', 'water', 600, 270], ['Apă Mal', 'water', 300, 390], ['Info Pod', 'info', 440, 430], ['Atelierul de Lut', 'shopping', 860, 130],
  ],
  crivat: [
    ['Patinoarul', 'activitati', 480, 450, 'rink'], ['Ciorba Fierbinte', 'mancare', 480, 170], ['Kürtős și Scorțișoară', 'mancare', 820, 420], ['Ciocolata Caldă', 'cafea', 840, 250],
    ['Toalete Cort', 'toalete', 170, 220], ['Toalete Jos', 'toalete', 850, 540], ['Prim ajutor', 'medical', 590, 540], ['Ceai la liber', 'water', 430, 290],
    ['Apă Scenă', 'water', 800, 320], ['Info Iarnă', 'info', 610, 400], ['Mănuși și Fulare', 'shopping', 160, 330], ['Târgul de Iarnă', 'shopping', 330, 320],
  ],
}

/** Toate locurile unei planete, gata de desenat. */
export function spotsFor(planet: string, places: MapPlace[], zones: Zone[]): Spot3D[] {
  if (planet === 'valuri') {
    return places.flatMap((p) => {
      if (!p.map_xy) return []
      const at = { x: p.map_xy[0] * 10, y: p.map_xy[1] * 6.4 }
      return [{ slug: p.slug, name: p.name, category: p.category, description: p.description, open_hours: p.open_hours, model: BY_CATEGORY[p.category], ...at, ...PLACES[p.slug] }]
    })
  }
  const big = zones.filter((z) => z.planet === planet && ZONES[z.slug]).map((z) => ({ slug: z.slug, name: z.name, x: z.x * 10, y: z.y * 6.4, major: true, ...ZONES[z.slug] }))
  const small = (EXTRAS[planet] ?? []).map(([name, category, x, y, model, scale], i) => ({ slug: `${planet}-loc-${i}`, name, category, x, y, model: model ?? BY_CATEGORY[category], scale: scale ?? 1.25, major: !!model && model !== 'bus' }))
  return [...big, ...small]
}
