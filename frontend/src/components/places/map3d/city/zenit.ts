// Owner: Onete. JUPITER, la București: Arena Națională și Complexul Sportiv din jur. Aleile, parcul și blocurile sunt la locul lor real.
// Evenimentul e demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri. Coordonatele sunt în unități 3D (vezi terrain.ts).
import type { Spot3D } from '../planets'
import { oval } from './bowl'
import { obstacles } from './obstacles'
import { citySite, door, frame, maker, row, standsOf, type Lane } from './site'
import type { Terrain, V } from './terrain'
import raw from './zenit.json'

export const terrain = raw as unknown as Terrain
export const ARENA = { x: -0.8, z: 0.6, turn: 0.05, across: 57, along: 66 }
export const onArena = oval(ARENA)
/** Cele două pasaje prin tribune: publicul, în sud-est, și artiștii, în nord-vest. */
export const GAPS = [1.22, 4.28]
const onPitch = frame([ARENA.x, ARENA.z], ARENA.turn)
export const COURT = { at: [-99, 37] as V, ry: -1.38 }
const inCourt = frame(COURT.at, COURT.ry)
export const blocked = obstacles(terrain)

export const LANES: Lane[] = [
  { at: [onArena(GAPS[0], 1.1), onArena(GAPS[0], 0.46), onPitch(9, 16), onPitch(9, -8)], w: 2.6 },
  { at: [[-150, 56.4], inCourt(0, 42), inCourt(13, 30)], w: 2.6 },
  // scurtături până la locurile de lângă alei
  { at: [[-160.1, 113.6], [-159.1, 121.9]], w: 2 },
  { at: [[95.4, 20.5], [99.3, 27.1]], w: 2 },
  { at: [[-54, -101], [-43.2, -106.4]], w: 2 },
  { at: [[-51.6, 110.9], [-41.5, 110.4]], w: 2 },
]
export const AREAS = {
  main: [[-13, -20], [13, -20], [21, -9], [23.5, 8], [19, 20], [9, 27], [-9, 27], [-19, 20], [-23.5, 8], [-21, -9]].map(([u, v]) => onPitch(u, v)),
  court: [[-8, 11], [8, 11], [11, 26], [8, 40], [-8, 40], [-9, 26]].map(([x, z]) => inCourt(x, z)),
}

const soon = [{ when: 'În curând', what: 'Restul serii și programul pe ore' }]
const spot = maker('jup')
const LANDMARKS: Spot3D[] = [
  spot('scena', 'Main Stage · Arena Națională', 'evenimente', onPitch(0, -30), 'jupiterStage', { ry: ARENA.turn, scale: 0.8, door: door(onPitch(9, -8)), major: true, view: 0.05, program: [{ when: '18 septembrie', what: 'The Weeknd, Dua Lipa' }, ...soon], description: 'O singură noapte, pe gazonul stadionului, sub planeta Jupiter. Publicul intră pe la Acces public, în sud.' }),
  spot('curte', 'Curtea Luminilor', 'evenimente', COURT.at, 'smallStage', { ry: COURT.ry, scale: 1.1, door: door(inCourt(13, 30)), major: true, view: COURT.ry, program: [{ when: 'De la ora 16', what: 'DJ-i de încălzire' }], description: 'Scena mică din parcul complexului, deschisă și după concertul mare.' }),
  spot('roata', 'Roata panoramică', 'entertainment', [-158, 132], 'bigWheel', { scale: 0.8, major: true, description: 'Pe terenul de lângă Arenă. De sus se vede scena.' }),
  spot('carusel', 'Parcul de distracții', 'entertainment', [-146, 104], 'rides', { scale: 0.4, view: 0.2 }),
  spot('poarta-vest', 'Poarta de Vest', 'intrari', [-170, 44], 'ringGate', { ry: -1.28, scale: 0.8, major: true, view: -1, description: 'Intrarea principală, dinspre metrou și sensul giratoriu.' }),
  spot('poarta-nord', 'Poarta de Nord', 'intrari', [-66, -106], 'ringGate', { ry: Math.PI + 0.42, scale: 0.7, major: true, view: 2.9, description: 'Intrarea dinspre Centrul Național de Tenis.' }),
  spot('poarta-est', 'Poarta de Est', 'intrari', [124, 82.6], 'ringGate', { ry: 1.1, scale: 0.7, major: true, view: 0.9, description: 'Intrarea dinspre cartier.' }),
  spot('poarta-sud', 'Poarta de Sud', 'intrari', [24, 142], 'ringGate', { ry: 0.16, scale: 0.7, major: true, description: 'Intrarea dinspre parcare și autobuze.' }),
  spot('merch', 'Merch oficial', 'shopping', [-104, -8], 'merchTent', { scale: 0.85, ry: 1.2, major: true, description: 'Tricouri, șepci și postere JUPITER.' }),
  spot('medical-vest', 'Prim ajutor Vest', 'medical', [-89, 72], 'medical', { scale: 1.1, major: true, open_hours: 'non-stop' }),
  spot('medical-est', 'Prim ajutor Est', 'medical', [101, 30], 'medical', { open_hours: 'non-stop' }),
  spot('wc-vest', 'Toalete Vest', 'toalete', [-88, -5], 'toiletBlock', { scale: 0.55, ry: Math.PI / 2 }),
  spot('wc-est', 'Toalete Est', 'toalete', [91, 8], 'toiletBlock', { scale: 0.6, ry: Math.PI / 2 }),
  spot('wc-nord', 'Toalete Nord', 'toalete', [-40, -108], 'toiletBlock', { scale: 0.6, ry: -0.42 }),
  spot('wc-parc', 'Toalete Parc', 'toalete', [-118, 92], 'toiletBlock', { scale: 0.55 }),
  spot('info-vest', 'Info și brățări', 'info', [-160, 30], 'info', { scale: 1.1, description: 'Aici îți iei brățara și o încarci cu bani.' }),
  spot('info-sud', 'Info Sud', 'info', [34, 118], 'info', { description: 'Hartă, obiecte pierdute și încărcarea brățării.' }),
  spot('autobuz', 'Stația de autobuz', 'info', [10, 132], 'bus', { ry: 1.42, description: 'Autobuzele de noapte, după concert.' }),
]
const STANDS = [
  // aleea mare, de la Poarta de Vest la stadion
  ...row([-146, 36.2], [-112, 25.6], -6.4, 'mbmcm'), ...row([-112, 25.6], [-90, 18.6], 6.4, 'mmb'),
  // inelul din jurul stadionului
  ...row([-50, 72.5], [-20, 89], 7, 'mmbcm'), ...row([36, 84.5], [62, 67], 6.5, 'mbmm'), ...row([86, -34], [94, -14], 7.5, 'mbm'), ...row([22, -92], [46, -80], -7, 'mmbc'),
  // târgul de pe aleea din sud
  ...row([-158, 91], [-132, 92.6], 6, 'sss'), ...row([-46, 112], [-51.6, 92], 6.4, 'ssmb'),
]
export const zenitSite = citySite({
  slug: 'zenit', prefix: 'jup', title: 'Harta JUPITER, București', hint: 'Caută: Arena, burgeri…', terrain, blocked, lanes: LANES, landmarks: LANDMARKS,
  stands: standsOf('jup', STANDS, {
    mancare: ['Mici și muștar', 'Covrigi calzi', 'Burgeri la plită', 'Tacos', 'Shaorma la jar', 'Pizza la tavă', 'Cartofi încărcați', 'Hot dog XXL', 'Gogoși', 'Noodles', 'Pui crocant', 'Falafel', 'Clătite', 'Porumb copt', 'Înghețată', 'Wok', 'Langoși', 'Plăcinte'],
    cafea: ['Cafea de specialitate', 'Limonadă', 'Espresso Arenă'], shopping: ['Postere', 'Vinyluri', 'Șepci și eșarfe', 'Bijuterii', 'Tricouri pictate'],
  }),
  quiet: ['medical-vest', 'merch'],
  zones: [
    { slug: 'scena', name: 'Main Stage', at: onPitch(0, 4), r: 25, level: 'danger', live: 'fata-scenei', area: AREAS.main },
    { slug: 'curte', name: 'Curtea Luminilor', at: inCourt(0, 26), r: 20, level: 'crowded', live: 'curtea-cu-nuci', area: AREAS.court },
    { slug: 'vest', name: 'Aleea de Vest', at: [-106, 18], r: 16, level: 'busy', live: 'faleza' },
    { slug: 'est', name: 'Terasa de Est', at: [86, 0], r: 16, level: 'ok', live: 'scena-plajei' },
    { slug: 'poarta-vest', name: 'Poarta de Vest', at: [-170, 44], r: 13, level: 'ok', live: 'intrarea-nord' },
  ],
})
