// Owner: Onete. Locurile NIBIRU pe harta 3D. Pozițiile sunt în pixeli din planul oficial 2026 (1500 × 1214), mutate în sistemul
// hărții (x − 66, y − 320). Standurile vin din stands.json, reperele sunt așezate aici.
import type { CrowdSpot } from '../scene'
import type { Spot3D } from '../planets'
import type { Planet } from '../../../../api/types'
import { PROGRAM } from './program'
import stands from './stands.json'

export const OX = 66
export const OY = 320
const at = (x: number, y: number) => ({ x: x - OX, y: y - OY })
const PI = Math.PI

/** Muzeul Planetelor: [x, y, raza în unități]. Primul loc, cel din mijloc, e al planetei NIBIRU. */
export const EXHIBITS: [number, number, number][] = [[485, 710, 8.6], [275, 748, 8], [242, 862, 6], [378, 883, 5.6], [473, 808, 5.4], [406, 692, 4.4], [557, 733, 5], [521, 640, 4.4], [440, 640, 3.8], [553, 825, 4.6], [300, 955, 4.6], [470, 975, 4.6], [395, 1050, 4.6]]
const SEATS: Record<string, number> = { valuri: 0, zenit: 1, brumar: 2, amurg: 3, crivat: 4, uranus: 5, terra: 6, venus: 7, mercur: 8 }
/** Centrele parcărilor. În realitate sunt mai departe de poartă; le-am adus lângă calea ferată, ca să încapă pe hartă. */
export const PARKS: [number, number][] = [[-250, 478], [-250, 135]]

/** Planetele din aplicație, ca exponate: apeși pe una și vezi festivalul ei. */
function exhibits(planets: Planet[]): Spot3D[] {
  const free = EXHIBITS.map((_, i) => i).filter((i) => !Object.values(SEATS).includes(i))
  return planets.filter((p) => p.slug !== 'beach-please').flatMap((p): Spot3D[] => { // Beach, Please! e doar în galaxia din site
    const seat = SEATS[p.slug] ?? free.shift()
    if (seat === undefined) return []
    const [x, y, r] = EXHIBITS[seat]
    return [{
      slug: `planeta-${p.slug}`, name: p.name, category: 'entertainment', ...at(x, y), model: 'exhibit', scale: r / 5, planet: { ...p, r },
      description: p.slug === 'valuri' ? `Ești aici. ${p.tagline}` : `${p.city}. ${p.tagline}`,
    }]
  })
}

/** Reperele. Arena, Central Stage, Berăria, Promenada, campingul și padelul au slug-urile de la început: de ele se leagă evenimentele și rezervările. */
const LANDMARKS: Spot3D[] = [
  { slug: 'faleza-valurilor', name: 'Promenada NIBIRU', category: 'activitati', ...at(702, 396), model: 'starShade', major: true, description: 'Inima stațiunii: magazine, restaurante și concerte mici, de la Poarta de acces 1 până la Central Stage.' },
  { slug: 'scena-dunelor', name: 'NIBIRU Arena', category: 'evenimente', ...at(743, 1052), model: 'arena', scale: 0.9, ry: PI, major: true, program: PROGRAM.arena, description: 'Scena centrală a stațiunii, cu două platforme VIP.' },
  { slug: 'scena-plajei', name: 'NIBIRU Central Stage', category: 'evenimente', ...at(1150, 380), model: 'centralStage', ry: -0.62, scale: 0.84, major: true, program: PROGRAM.central, description: 'Concertele de seară de pe Promenada NIBIRU.' },
  { slug: 'curtea-cu-nuci', name: 'Berăria NIBIRU by Ursus', category: 'evenimente', ...at(254, 440), model: 'beerGarden', scale: 0.95, view: 2.6, major: true, program: PROGRAM.berarie, description: '1000 de locuri și muzică live în fiecare seară.' },
  { slug: 'space-theater', name: 'NIBIRU Space Theater', category: 'entertainment', ...at(901, 680), model: 'spaceTheater', major: true, view: PI / 2 - 0.5, description: 'Scena în formă de scoică din grădină, cu gradene rotunde.' },
  { slug: 'the-fool', name: 'The Fool Stand-up Comedy', category: 'entertainment', ...at(945, 778), model: 'foolHall', scale: 0.9, major: true },
  { slug: 'hype-play', name: 'Hype Play', category: 'activitati', ...at(990, 962), model: 'hypePlay', scale: 0.92, major: true },
  { slug: 'parc-distractii', name: 'Parcul de distracții', category: 'entertainment', ...at(405, 318), model: 'rides', scale: 0.86, view: 1.1, major: true },
  { slug: 'roata-panoramica', name: 'Roata panoramică', category: 'entertainment', ...at(425, 497), model: 'bigWheel', scale: 0.78, major: true },
  { slug: 'muzeul-planetelor', name: 'Muzeul Planetelor', category: 'entertainment', ...at(415, 760), model: 'museum', major: true, description: 'Planetele din galaxia WAVEZ, mari cât o casă. Apasă pe una ca să vezi festivalul ei.' },
  { slug: 'magazin-lidl', name: 'Magazinul Lidl', category: 'shopping', ...at(1245, 519), model: 'lidlStore', view: -0.5, major: true },
  { slug: 'tiroliana-lidl', name: 'Tiroliana Lidl', category: 'activitati', ...at(1010, 360), model: 'ziplineNorth', major: true },
  { slug: 'tiroliana-lidl-parc', name: 'Tiroliana Lidl, spre parc', category: 'activitati', ...at(497, 585), model: 'ziplineSouth' },
  { slug: 'roller-rink', name: 'Roller Rink by Energy Games', category: 'activitati', ...at(243, 602), model: 'umbrellaRink', major: true },
  { slug: 'terenuri-padel', name: 'Terenurile de padel by Lidl', category: 'activitati', ...at(642, 499), model: 'padel', scale: 0.46 },
  { slug: 'baschet', name: 'Terenul de baschet by BT', category: 'activitati', ...at(580, 497), model: 'basket', scale: 0.92 },
  { slug: 'balon', name: 'Balonul din parc', category: 'activitati', ...at(258, 1018), model: 'balloon' },
  { slug: 'domuri', name: 'Domurile din grădină', category: 'activitati', ...at(722, 682), model: 'domes' },
  { slug: 'camping-pescarusul', name: 'Camping NIBIRU', category: 'info', ...at(430, 118), model: 'campingField', scale: 0.92, view: 0.35, major: true },
  { slug: 'parcare-1', name: 'Parcarea 1', category: 'info', ...at(...PARKS[0]), model: 'parkingSouth', major: true, description: 'Parcarea principală. De aici mergi pe jos peste calea ferată, până la Poarta de acces 1.' },
  { slug: 'parcare-2', name: 'Parcarea 2', category: 'info', ...at(...PARKS[1]), model: 'parkingNorth', major: true, description: 'A doua parcare, pentru când prima e plină.' },
  { slug: 'autogara', name: 'Autogara', category: 'info', ...at(-18, 455), model: 'busStation', ry: -PI / 2, scale: 0.78 },
  { slug: 'plaja', name: 'Plaja Costinești', category: 'activitati', ...at(1364, 760), model: 'beachBar', ry: PI / 2, scale: 0.8, major: true, view: 1.2, description: 'Faleza, șezlongurile și barul de pe nisip. Pe hartă e adusă aproape, ca în planul oficial; pe teren mai ai de mers câteva minute.' },
  { slug: 'epava', name: 'Epava Evanghelia', category: 'activitati', ...at(1488, 1010), model: 'wreck', ry: -0.95, major: true, view: 0.9, description: 'Cargobotul eșuat în 1968, simbolul stațiunii. Azi e rupt în două.' },
  { slug: 'poarta-vest', name: 'Poarta de acces 1', category: 'intrari', ...at(128, 318), model: 'entrance', ry: -PI / 2, scale: 0.85, view: -0.9, major: true },
  { slug: 'poarta-sud', name: 'Poarta de acces 2', category: 'intrari', ...at(1215, 1095), model: 'entrance', ry: 0, scale: 0.85, view: 0.4, major: true },
  { slug: 'uvip', name: 'Platforma UVIP', category: 'evenimente', ...at(622, 925), model: 'vip', ry: PI },
  { slug: 'vip', name: 'Platforma VIP', category: 'evenimente', ...at(864, 925), model: 'vip', ry: PI },
  { slug: 'spital', name: 'Spital', category: 'medical', ...at(160, 577), model: 'hospital', scale: 0.85 },
  { slug: 'caravana-medicala', name: 'Caravana cu medici', category: 'medical', ...at(1140, 945), model: 'medical', scale: 0.7 },
  { slug: 'wc-berarie', name: 'Toalete Berărie', category: 'toalete', ...at(160, 432), model: 'toiletBlock', ry: PI / 2, scale: 0.9 },
  { slug: 'wc-promenada', name: 'Toalete Promenadă', category: 'toalete', ...at(946, 360), model: 'toiletBlock', scale: 0.9 },
  { slug: 'wc-arena', name: 'Toalete Arenă', category: 'toalete', ...at(868, 862), model: 'toiletBlock', scale: 0.6 },
  { slug: 'help-desk', name: 'Help Desk', category: 'info', ...at(1150, 592), model: 'info', scale: 0.9 },
  { slug: 'atm-est', name: 'ATM', category: 'info', ...at(1128, 915), model: 'info', scale: 0.6 },
  { slug: 'pescarie-promo', name: 'The Bus', category: 'entertainment', ...at(430, 612), model: 'promoTruck', scale: 0.8 },
]

export function nibiruSpots(planets: Planet[]): Spot3D[] {
  // în stands.json pozițiile sunt deja aranjate: aproape de planul oficial, dar cu aleile libere și fără standuri lipite unul de altul
  const small = stands.map(({ turn, x, y, ...s }): Spot3D => ({
    ...s, ...at(x, y), ry: ((turn ?? 0) * PI) / 2, category: s.category as Spot3D['category'], model: 'namedStand', scale: s.category === 'shopping' ? 0.51 : 0.62,
  }))
  return [...LANDMARKS, ...exhibits(planets), ...small]
}

const zone = (slug: string, x: number, y: number, r: number, level: CrowdSpot['level'], area?: [number, number][]): CrowdSpot => ({ slug, x: (x - OX) / 10, y: (y - OY) / 6.4, size: r / 10, level, area: area?.map(([a, b]) => [a - OX, b - OY]) })
/** Dreptunghiul din fața unei scene, în pixeli din plan: jumătatea lățimii și distanțele de la scenă. */
export const front = (x: number, y: number, ry: number, half: number, from: number, to: number): [number, number][] =>
  [[-half, from], [half, from], [half * 1.15, to], [-half * 1.15, to]].map(([a, b]) => [x + a * Math.cos(ry) + b * Math.sin(ry), y - a * Math.sin(ry) + b * Math.cos(ry)])
/** Zona de pe hartă → zona din /live. Celelalte nu au senzor simulat: rămân „Liber”. */
export const LIVE_ZONE: Record<string, string> = { arena: 'fata-scenei', central: 'scena-plajei', berarie: 'curtea-cu-nuci', promenada: 'faleza', 'poarta-vest': 'intrarea-nord' }
/** Zonele de aglomerație ale NIBIRU. Nivelul de aici spune câți oameni desenăm; culoarea vine din /live. */
export const NIBIRU_ZONES: CrowdSpot[] = [
  zone('arena', 743, 910, 70, 'crowded', front(743, 1052, PI, 66, 52, 208)), zone('central', 1094, 488, 60, 'crowded', front(1150, 380, -0.62, 78, 36, 150)), zone('berarie', 254, 428, 52, 'crowded', front(254, 440, PI, 50, -36, 62)), zone('food-corner', 1030, 630, 62, 'ok'),
  zone('fashion-street', 790, 556, 70, 'ok'), zone('promenada', 560, 408, 60, 'ok'), zone('hype-play', 985, 905, 60, 'ok'), zone('poarta-sud', 1215, 1150, 34, 'ok'), zone('poarta-vest', 160, 320, 34, 'ok'),
]
