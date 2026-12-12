// Owner: Onete. Locurile NIBIRU pe harta 3D. Pozițiile sunt în pixeli din planul oficial 2026 (1500 × 1214), mutate în sistemul
// hărții (x − 220, y − 320). Standurile vin din stands.json, reperele sunt așezate aici.
import type { CrowdSpot } from '../scene'
import type { Spot3D } from '../planets'
import stands from './stands.json'

export const OX = 220
export const OY = 320
const at = (x: number, y: number) => ({ x: x - OX, y: y - OY })
const PI = Math.PI

type Show = { when: string; what: string }
/** Programul anunțat pentru 2027, pe scurt. */
const PROGRAM: Record<string, Show[]> = {
  arena: [
    { when: '29 iun', what: 'Leo de la Roșiori @ Balkan Fire' }, { when: '7–11 iul', what: 'BEACH, PLEASE! Festival' }, { when: '15–18 iul', what: 'Galaxia Festival: Becky G, Lucenzo' },
    { when: '22–25 iul', what: 'Nebula X Festival' }, { when: '31 iul – 2 aug', what: 'Rock Days' }, { when: '6–8 aug', what: 'K-Pop Days' },
    { when: '13–16 aug', what: 'STARDUST' }, { when: '24–26 aug', what: 'Popcorn Days' }, { when: '27–30 aug', what: 'RETROGRADE' },
  ],
  central: [{ when: '24 iun, 22:00', what: 'Irina Rimes' }, { when: '27 iun, 22:00', what: 'Alex Velea' }, { when: '28 iun, 22:00', what: 'Smiley' }, { when: '30 iun, 22:00', what: 'Theo Rose' }],
  berarie: [{ when: '24 iun, 22:00', what: 'BDLP' }, { when: '25 iun, 22:00', what: 'Luis Gabriel' }, { when: '26 iun, 22:00', what: 'Iuly Neamțu' }, { when: '27 iun, 22:00', what: 'Tzancă Uraganu' }],
}

const LANDMARKS: Spot3D[] = [
  { slug: 'nibiru-arena', name: 'NIBIRU Arena', category: 'evenimente', ...at(743, 1040), model: 'arena', ry: PI, major: true, program: PROGRAM.arena, description: 'Scena centrală a stațiunii, cu două platforme VIP.' },
  { slug: 'central-stage', name: 'NIBIRU Central Stage', category: 'evenimente', ...at(1165, 388), model: 'centralStage', ry: -0.62, scale: 0.82, major: true, program: PROGRAM.central, description: 'Concertele de seară de pe Promenada NIBIRU.' },
  { slug: 'beraria-nibiru', name: 'Berăria NIBIRU', category: 'evenimente', ...at(254, 440), model: 'beerGarden', scale: 0.95, major: true, program: PROGRAM.berarie, description: '1000 de locuri și muzică live în fiecare seară.' },
  { slug: 'space-theater', name: 'NIBIRU Space Theater', category: 'entertainment', ...at(893, 680), model: 'spaceTheater', major: true },
  { slug: 'the-fool', name: 'The Fool Stand-up Comedy', category: 'entertainment', ...at(945, 778), model: 'foolHall', scale: 0.9, major: true },
  { slug: 'hype-play', name: 'Hype Play', category: 'activitati', ...at(960, 958), model: 'hypePlay', major: true },
  { slug: 'parc-distractii', name: 'Parcul de distracții', category: 'entertainment', ...at(405, 322), model: 'rides', scale: 0.86, major: true },
  { slug: 'roata-panoramica', name: 'Roata panoramică', category: 'entertainment', ...at(388, 516), model: 'ferris', scale: 0.72, major: true },
  { slug: 'muzeul-planetelor', name: 'Muzeul Planetelor', category: 'entertainment', ...at(415, 760), model: 'museum', major: true },
  { slug: 'magazin-lidl', name: 'Magazinul Lidl', category: 'shopping', ...at(1243, 505), model: 'lidlStore', major: true },
  { slug: 'tiroliana-lidl', name: 'Tiroliana Lidl', category: 'activitati', ...at(1010, 360), model: 'ziplineNorth', major: true },
  { slug: 'tiroliana-lidl-parc', name: 'Tiroliana Lidl, spre parc', category: 'activitati', ...at(497, 585), model: 'ziplineSouth' },
  { slug: 'roller-rink', name: 'Roller Rink by Energy Games', category: 'activitati', ...at(243, 602), model: 'umbrellaRink', major: true },
  { slug: 'padel', name: 'Terenurile de padel by Lidl', category: 'activitati', ...at(642, 499), model: 'padel', scale: 0.46 },
  { slug: 'baschet', name: 'Terenul de baschet by BT', category: 'activitati', ...at(580, 497), model: 'basket', scale: 0.92 },
  { slug: 'balon', name: 'Balonul din parc', category: 'activitati', ...at(258, 1018), model: 'balloon' },
  { slug: 'domuri', name: 'Domurile', category: 'activitati', ...at(775, 680), model: 'domes', scale: 0.9 },
  { slug: 'camping', name: 'Camping NIBIRU', category: 'info', ...at(430, 112), model: 'campingField', major: true },
  { slug: 'gara', name: 'Gara Costinești', category: 'info', ...at(2, 1010), model: 'station', scale: 0.8 },
  { slug: 'epava', name: 'Epava Evanghelia', category: 'activitati', ...at(1440, 1035), model: 'wreck', ry: -0.85, major: true },
  { slug: 'poarta-vest', name: 'Poarta de acces 1', category: 'intrari', ...at(128, 318), model: 'entrance', ry: PI / 2, scale: 0.85, major: true },
  { slug: 'poarta-sud', name: 'Poarta de acces 2', category: 'intrari', ...at(1215, 1095), model: 'entrance', ry: 0, scale: 0.85, major: true },
  { slug: 'uvip', name: 'Platforma UVIP', category: 'evenimente', ...at(634, 950), model: 'vip', ry: PI },
  { slug: 'vip', name: 'Platforma VIP', category: 'evenimente', ...at(851, 935), model: 'vip', ry: PI },
  { slug: 'spital', name: 'Spital', category: 'medical', ...at(160, 577), model: 'hospital', scale: 0.85 },
  { slug: 'caravana-medicala', name: 'Caravana cu medici', category: 'medical', ...at(1140, 945), model: 'medical', scale: 0.7 },
  { slug: 'wc-berarie', name: 'Toalete Berărie', category: 'toalete', ...at(160, 432), model: 'toiletBlock', ry: PI / 2, scale: 0.9 },
  { slug: 'wc-promenada', name: 'Toalete Promenadă', category: 'toalete', ...at(950, 360), model: 'toiletBlock', scale: 0.9 },
  { slug: 'wc-arena', name: 'Toalete Arenă', category: 'toalete', ...at(864, 872), model: 'toiletBlock', scale: 0.6 },
  { slug: 'help-desk', name: 'Help Desk', category: 'info', ...at(1150, 592), model: 'info', scale: 0.9 },
  { slug: 'atm-est', name: 'ATM', category: 'info', ...at(1128, 915), model: 'info', scale: 0.6 },
  { slug: 'pescarie-promo', name: 'The Bus', category: 'entertainment', ...at(430, 612), model: 'promoTruck', scale: 0.8 },
]

const BARS: [number, number][] = [[474, 333], [1001, 420], [1114, 532], [628, 644], [608, 782], [649, 860], [901, 754], [970, 575], [1129, 776]]
const BIG: Partial<Record<Spot3D['model'], number>> = { hypePlay: 66, rides: 62, arena: 0, museum: 0, beerGarden: 72, spaceTheater: 44, foolHall: 44, ferris: 30, padel: 30, basket: 34, umbrellaRink: 38, lidlStore: 48, ziplineNorth: 12, ziplineSouth: 10, toiletBlock: 34, campingField: 0, promoTruck: 22 }

/** Standurile reale stau și la 2 metri unul de altul; le depărtăm puțin, ca firmele să se citească. */
function spread(list: Spot3D[]): Spot3D[] {
  const size = (s: Spot3D) => (s.category === 'shopping' ? 9 : 11.5)
  const out = list.map((s) => ({ ...s }))
  for (let step = 0; step < 90; step++) {
    out.forEach((a, i) => {
      for (const b of out.slice(i + 1)) {
        const [dx, dy] = [b.x - a.x || 0.1, (b.y - a.y) * 1.15 || 0.1]
        const d = Math.hypot(dx, dy)
        const over = size(a) + size(b) - d
        if (over <= 0) continue
        const [mx, my] = [(dx / d) * over * 0.3, (dy / d) * over * 0.3]
        a.x -= mx; a.y -= my; b.x += mx; b.y += my
      }
      for (const l of LANDMARKS) {
        const room = (BIG[l.model] ?? 20) + size(a) * 0.8
        const d = Math.hypot(a.x - l.x, a.y - l.y)
        if (d < room) { a.x += ((a.x - l.x) / (d || 1)) * (room - d) * 0.5; a.y += ((a.y - l.y) / (d || 1)) * (room - d) * 0.5 }
      }
    })
  }
  return out
}

/** Standurile de pe latura de est și cele din strada centrală se uită spre alee, nu spre sud. */
const facing = (x: number) => (x > 1105 ? -PI / 2 : x > 590 && x < 662 ? PI / 2 : 0)

export function nibiruSpots(): Spot3D[] {
  const small = [
    ...stands.filter((s) => s.slug !== 'the-bus').map((s) => ({ ...s, ...at(s.x, s.y), ry: s.y > 620 ? facing(s.x) : 0 })),
    ...BARS.map(([x, y], i) => ({ slug: `bar-${i + 1}`, name: 'Bar', category: 'nightlife', ...at(x, y), ry: y > 620 ? facing(x) : 0 })),
  ].map((s): Spot3D => ({ ...s, category: s.category as Spot3D['category'], model: 'namedStand', scale: s.category === 'shopping' ? 0.62 : 0.74 }))
  return [...LANDMARKS, ...spread(small)]
}

const zone = (slug: string, x: number, y: number, r: number, level: CrowdSpot['level']): CrowdSpot => ({ slug, x: (x - OX) / 10, y: (y - OY) / 6.4, size: r / 10, level })
/** Zonele de aglomerație ale NIBIRU. Nivelurile sunt de exemplu, până le leagă backendul de date live. */
export const NIBIRU_ZONES: CrowdSpot[] = [
  zone('arena', 743, 895, 76, 'busy'), zone('central', 1075, 455, 66, 'busy'), zone('berarie', 254, 440, 60, 'crowded'), zone('food-corner', 1030, 630, 62, 'ok'),
  zone('fashion-street', 790, 556, 70, 'ok'), zone('promenada', 560, 408, 60, 'ok'), zone('hype-play', 985, 905, 60, 'ok'), zone('poarta-sud', 1190, 1060, 40, 'ok'),
]
