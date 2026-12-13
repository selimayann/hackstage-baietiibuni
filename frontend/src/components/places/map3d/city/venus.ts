// Owner: Onete. VENUS, la Poiana Brașov: festivalul de la baza pârtiei Bradul. Pârtia, lacul, pădurile și drumurile sunt la locul lor real.
// Evenimentul e demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri. Coordonatele sunt în unități 3D (vezi terrain.ts).
import type { Spot3D } from '../planets'
import { obstacles } from './obstacles'
import { citySite, door, frame, maker, row, standsOf, type Lane } from './site'
import type { Terrain, V } from './terrain'
import raw from './venus.json'

const real = raw as unknown as Terrain
/** Căsuța de lângă scenă lipsește: ar sta în aripa cu ecrane. */
export const terrain: Terrain = { ...real, houses: real.houses.filter(([x, z]) => Math.hypot(x / 10 - 80, z / 10 + 98.6) > 2) }
const STAGE = { at: [62, -80.6] as V, ry: 0.53 }
const onStage = frame(STAGE.at, STAGE.ry)
const DAWN = { at: [-62, 0] as V, ry: 1.1 }
const inDawn = frame(DAWN.at, DAWN.ry)
export const PISTE: V[] = [[60, -34], [118, -32], [165, 24], [236, 118], [236, 158], [196, 158], [112, 40]]
/** Telescaunul, de la baza pârtiei până sus. */
export const LIFT: [V, V] = [[42, -45], [140, 92]]
export const blocked = obstacles(terrain)

export const LANES: Lane[] = [
  { at: [[72, -122], [88, -108], [90, -84], [104, -52], [121, -14]], w: 2.6 },
  { at: [[89, -86], onStage(22, 20), onStage(19, 13)], w: 2.6 },
  { at: [[-72, 8], inDawn(-5, 12), inDawn(-9, 8)], w: 2.2 },
  { at: [[-34, 35], [-38, 24], inDawn(6, 28)], w: 2.2 },
  // scurtături până la locurile de lângă alei
  { at: [[34.9, -33.5], [41.6, -44.4]], w: 2 },
  { at: [[-44, -96.7], [-32.7, -93.4]], w: 2 },
  { at: [[-83.9, -117.4], [-84, -110.8]], w: 2 },
  { at: [[-149.7, -83], [-147.8, -72.2]], w: 2 },
  { at: [[48.5, -19.3], [39, -11.9]], w: 2 },
  { at: [[-23.7, 45.5], [-26.2, 54.5]], w: 2 },
  { at: [[43.8, -78.2], [37.8, -84.2]], w: 2 },
  { at: [[100.9, -59.1], [108.4, -61.1]], w: 2 },
  { at: [[91.6, -80.4], [100.3, -82.9]], w: 2 },
  { at: [[-55.4, 40.9], [-60, 33.3]], w: 2 },
]
export const AREAS = {
  main: [[-19, 10], [17, 10], [23, 20], [21, 34], [17, 60], [-17, 60], [-23, 34], [-23, 18]].map(([x, z]) => onStage(x, z)),
  dawn: [[-9, 9], [9, 9], [13, 18], [8, 30], [-9, 30], [-13, 18]].map(([x, z]) => inDawn(x, z)),
}
const soon = [{ when: 'În curând', what: 'Restul artiștilor și programul pe ore' }]
const spot = maker('ven')
const LANDMARKS: Spot3D[] = [
  spot('scena', 'Main Stage · Pârtia Bradul', 'evenimente', STAGE.at, 'venusStage', { ry: STAGE.ry, scale: 0.78, door: door(onStage(19, 13)), major: true, view: STAGE.ry, program: [{ when: '20–21 mai', what: 'Billie Eilish' }, ...soon], description: 'Scoica aurie, la baza pârtiei. Dealul e tribuna: se vede de oriunde.' }),
  spot('zori', 'Scena Zorilor', 'evenimente', DAWN.at, 'smallStage', { ry: DAWN.ry, scale: 1.1, door: door(inDawn(-9, 8)), major: true, view: DAWN.ry, program: soon, description: 'Se cântă până la răsărit, la marginea pădurii.' }),
  spot('telescaun', 'Telescaunul', 'activitati', LIFT[0], 'marker', { high: 18, major: true, view: 0.6, description: 'Urcă la belvedere și vezi scena de sus.' }),
  spot('belvedere', 'Belvederea', 'activitati', [178, 32], 'marker', { door: door([41.6, -44.4]), high: 62, major: true, view: -0.7, description: 'Platformă de lemn, la jumătatea pârtiei. Urci cu telescaunul.' }),
  spot('telegondola', 'Telegondola', 'activitati', [-96, 110], 'marker', { door: door([-91, 99]), high: 18, major: true, view: 0.4, description: 'Cabinele spre vârf merg toată ziua.' }),
  spot('lac', 'Lacul Miorița', 'activitati', [-133, -126], 'marker', { door: door([-131, -105]), high: 18, major: true, view: 0.4, description: 'Terasă pe apă și șezlonguri pe mal.' }),
  spot('yoga', 'Poiana de yoga', 'activitati', [-28, -92], 'yoga', { scale: 1.1, description: 'Dimineața de la 8, cu fața spre munte.' }),
  spot('roata', 'Roata panoramică', 'entertainment', [-84, -100], 'bigWheel', { scale: 0.85, ry: 0.6, major: true, view: 0.5, description: 'De sus se vede toată Poiana.' }),
  spot('carusel', 'Parcul de distracții', 'entertainment', [-146, -62], 'rides', { scale: 0.6, view: 0.4 }),
  spot('foc', 'Focul de tabără', 'activitati', [34, -8], 'garden', { scale: 0.6, major: true, description: 'Povești și chitare, între brazi.' }),
  spot('camping', 'Camping', 'info', [-30, 68], 'camping', { major: true, scale: 1.1, ry: 0.4, description: 'Corturi sub brazi. Noaptea sunt 8 grade: ia o pătură.' }),
  spot('poarta-nord', 'Poarta Lacului', 'intrari', [-85, -141], 'ringGate', { ry: 2.36, scale: 0.75, major: true, view: 2.6, description: 'Intrarea dinspre lac și dinspre autobuz.' }),
  spot('poarta-est', 'Poarta Pârtiei', 'intrari', [77, -128], 'ringGate', { ry: 2.35, scale: 0.75, major: true, view: 2.2, description: 'Cea mai apropiată intrare de scena mare.' }),
  spot('poarta-sud', 'Poarta Telegondolei', 'intrari', [-92, 84], 'ringGate', { ry: 0.05, scale: 0.75, major: true, description: 'Intrarea dinspre parcarea mare.' }),
  spot('merch', 'Merch oficial', 'shopping', [34, -88], 'merchTent', { scale: 0.9, ry: 0.9, major: true, description: 'Hanorace groase și postere VENUS.' }),
  spot('medical-partie', 'Prim ajutor Pârtie', 'medical', [112, -62], 'medical', { scale: 1.1, major: true, open_hours: 'non-stop' }),
  spot('medical-vest', 'Prim ajutor Poiană', 'medical', [-92, 34], 'medical', { scale: 1.1, open_hours: 'non-stop' }),
  spot('wc-partie', 'Toalete Pârtie', 'toalete', [104, -84], 'toiletBlock', { scale: 0.65, ry: -1.0 }),
  spot('wc-lac', 'Toalete Lac', 'toalete', [-106, -78], 'toiletBlock', { scale: 0.65, ry: -1.4 }),
  spot('wc-camping', 'Toalete Camping', 'toalete', [-62, 30], 'toiletBlock', { scale: 0.65, ry: 0.6 }),
  spot('info-nord', 'Info și brățări', 'info', [-100, -138], 'info', { scale: 1.1, description: 'Aici îți iei brățara și o încarci cu bani.' }),
  spot('info-est', 'Info Pârtie', 'info', [58, -134], 'info', { scale: 1.1, description: 'Hartă, obiecte pierdute și încărcarea brățării.' }),
  spot('autobuz', 'Stația de autobuz', 'info', [-118, -62], 'bus', { ry: 1.5, description: 'Autobuzul 20 spre Brașov, toată noaptea.' }),
]
const STANDS = [
  // lângă scena mare
  ...row([96, -74], [121, -18], -6, 'mbmbmcm'), ...row([22, -67], [40, -76], -6, 'mbm'),
  // aleea dintre brazi
  ...row([12, -44], [13, 2], 6, 'smsms'),
  // Poiana
  ...row([-30, 45], [2, 55.5], -6, 'mbmc'), ...row([-112, -108], [-124, -66], 6, 'msmb'), ...row([-66, -110], [-26, -137], -6, 'smcs'),
]
export const venusSite = citySite({
  slug: 'venus', prefix: 'ven', title: 'Harta VENUS, Brașov', hint: 'Caută: telescaun, papanași…', terrain, blocked, lanes: LANES, landmarks: LANDMARKS,
  stands: standsOf('ven', STANDS, {
    mancare: ['Bulz la grătar', 'Kürtős', 'Papanași', 'Gulaș de cerb', 'Burgeri la plită', 'Cartofi cu brânză', 'Pizza la tavă', 'Ciorbă în pâine', 'Vafe cu afine', 'Cârnați la grătar', 'Falafel', 'Clătite', 'Porumb copt', 'Plăcintă cu afine', 'Tacos'],
    cafea: ['Cafea de munte', 'Ceai de brad', 'Ciocolată caldă'], shopping: ['Lână de casă', 'Căciuli', 'Miere de brad', 'Lemn cioplit', 'Postere', 'Bijuterii'],
  }),
  quiet: ['poarta-est', 'roata', 'medical-partie', 'merch', 'foc'],
  zones: [
    { slug: 'scena', name: 'Main Stage', at: onStage(0, 34), r: 30, level: 'danger', live: 'fata-scenei', area: AREAS.main },
    { slug: 'zori', name: 'Scena Zorilor', at: inDawn(0, 18), r: 15, level: 'busy', live: 'scena-plajei', area: AREAS.dawn },
    { slug: 'alee', name: 'Aleea dintre brazi', at: [13, -22], r: 15, level: 'ok', live: 'faleza' },
    { slug: 'camping', name: 'Camping', at: [-30, 70], r: 20, level: 'ok', live: 'camping' },
    { slug: 'poarta-nord', name: 'Poarta Lacului', at: [-85, -141], r: 13, level: 'busy', live: 'intrarea-nord' },
  ],
})
