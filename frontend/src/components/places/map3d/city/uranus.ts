// Owner: Onete. URANUS, la Oradea: festivalul dintre zidurile Cetății. Steaua, palatul și aleile din șanț sunt la locul lor real.
// Evenimentul e demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri. Coordonatele sunt în unități 3D (vezi terrain.ts).
import type { Spot3D } from '../planets'
import { obstacles } from './obstacles'
import { citySite, door, frame, maker, row, standsOf, type Lane } from './site'
import type { Terrain, V } from './terrain'
import raw from './uranus.json'

export const terrain = raw as unknown as Terrain
/** Main Stage: în bastionul de sud-est, cu fața spre palat. */
const STAGE = { at: [122, 38] as V, ry: -1.76 }
const onStage = frame(STAGE.at, STAGE.ry)
const YARD = { at: [17.6, 17] as V, ry: Math.PI + 0.12 }
const inYard = frame(YARD.at, YARD.ry)
/** Porțile prin ziduri: podul dinspre oraș și ieșirea spre șanțul de est. */
export const GATES: V[] = [[-60.8, -35], [88.5, -18.5], [88.2, 59.5]]
export const blocked = obstacles(terrain, { gates: [...GATES, [-50, -31.5], [-20, -13], [-7, -8.5], [41, -4], [52.5, -7.5]] })

export const LANES: Lane[] = [
  { at: [[70, 12], [84, 20], onStage(10, 34), onStage(11, 12)], w: 2.6 },
  { at: [[-37, 18], [-60, 12], [-84, 30]], w: 2.8 },
  { at: [[16, 63], [14, 78], [12, 94]], w: 2.8 },
  { at: [[-35, -79], [-41, -87], [-45, -93]], w: 2.6 },
  { at: [[96, 36], [100, 50], [95, 58.5], [88, 59.5], [82, 65], [80, 83.8]], w: 2.4 },
  // pasajele reale prin corpul porții și prin palat, spre curte
  { at: [[-60.8, -35], [-50, -31.5]], w: 2.6 },
  { at: [[-20, -13], [-7, -8.5]], w: 2.2 },
  { at: [[41, -4], [52.5, -7.5]], w: 2.2 },
  // pe lângă stradă, de la o poartă la alta
  { at: [[-71.7, -141], [-70.5, -130], [-72, -112], [-76, -88]], w: 2.4 },
  { at: [[-103, -6], [-110, 6.9], [-122.8, 24.1], [-136, 44.1], [-140.3, 53.9], [-142.2, 60.7]], w: 2.4 },
  { at: [[132.5, -19], [133, -29]], w: 2.2 },
  // scurtături până la locurile de lângă alei
  { at: [[11.3, -2.4], [7.6, 11]], w: 2 },
  { at: [[12.4, 90.8], [-9.3, 87.1]], w: 2 },
  { at: [[46.1, -62.8], [71.4, -81.6]], w: 2 },
  { at: [[-84, 30], [-76.2, 42.4]], w: 2 },
  { at: [[67.9, 27.2], [74.2, 35.6]], w: 2 },
  { at: [[85.8, 23.1], [102.3, 14.4]], w: 2 },
  { at: [[53.4, -48.9], [81.1, -64.4]], w: 2 },
  { at: [[-84, 30], [-95.6, 38.3]], w: 2 },
  { at: [[59.2, -30], [68.2, -32.8]], w: 2 },
]
export const AREAS = {
  main: [[-13, 7], [14, 7], [17, 16], [17, 34], [13, 50], [-9, 50], [-13, 36], [-15, 16]].map(([x, z]) => onStage(x, z)),
  yard: [[2, -28], [33, -28], [38, -8], [42, 6], [30, 13], [4, 12], [-8, 4], [-6, -8]] as V[],
}

const soon = [{ when: 'În curând', what: 'Restul trupelor și programul pe ore' }]
const spot = maker('ura')
const LANDMARKS: Spot3D[] = [
  spot('scena', 'Main Stage · Bastionul', 'evenimente', STAGE.at, 'uranusStage', { ry: STAGE.ry, scale: 0.5, door: door(onStage(11, 12)), major: true, view: STAGE.ry, program: [{ when: '12–14 iunie', what: 'IRIS, Cargo, VITA DE VIE' }, ...soon], description: 'Rock între ziduri de 400 de ani. Scena e în colțul de sud-est al stelei.' }),
  spot('curte', 'Scena din curte', 'evenimente', YARD.at, 'smallStage', { ry: YARD.ry, scale: 0.9, door: door(inYard(8, 12)), major: true, view: YARD.ry, program: soon, description: 'Concerte acustice în curtea palatului, sub balcoane.' }),
  spot('palat', 'Palatul din cetate', 'activitati', [-24, 2], 'marker', { door: door([-21, -13.4]), high: 22, major: true, view: -0.4, description: 'Cinci aripi în jurul unei curți. Muzeul e deschis până la 22.' }),
  spot('biserica', 'Biserica din cetate', 'activitati', [50, 0], 'marker', { high: 30, description: 'Turnul alb se vede din toată steaua.' }),
  spot('zid', 'Plimbarea pe ziduri', 'activitati', [-10, 87], 'marker', { high: 12, major: true, description: 'Urcă pe bastionul de sud: de aici se vede apusul.' }),
  spot('foc', 'Focul de tabără', 'activitati', [12, 102], 'garden', { scale: 0.46, description: 'În bastionul de sud, cu pături și chitare.' }),
  spot('roata', 'Roata panoramică', 'entertainment', [-92, 28], 'bigWheel', { scale: 0.62, ry: -0.7, major: true, view: -0.5, description: 'În bastionul de vest. De sus se vede forma de stea.' }),
  spot('carusel', 'Parcul de distracții', 'entertainment', [-46, -100], 'rides', { scale: 0.36, view: 0.4 }),
  spot('turnir', 'Arena cavalerilor', 'activitati', [72, -82], 'marker', { high: 10, major: true, description: 'Lupte cu spade și tir cu arcul, în bastionul de nord-est.' }),
  spot('poarta-vest', 'Poarta Cetății', 'intrari', [-93, -15], 'ringGate', { ry: -0.85, scale: 0.7, major: true, view: -0.8, description: 'Intrarea principală, pe podul dinspre oraș.' }),
  spot('poarta-est', 'Poarta de Est', 'intrari', [139, -35], 'ringGate', { ry: 1.9, scale: 0.62, major: true, view: 1.6, description: 'Intrarea dinspre cartier, prin șanțul cetății.' }),
  spot('poarta-nord', 'Poarta de Nord', 'intrari', [-66, -139], 'ringGate', { ry: Math.PI + 1.0, scale: 0.6, major: true, view: 3.4, description: 'Intrarea prin parcul din șanț.' }),
  spot('poarta-sud', 'Poarta de Sud', 'intrari', [14, 144], 'ringGate', { ry: 0.5, scale: 0.6, major: true, description: 'Intrarea dinspre parcare.' }),
  spot('merch', 'Merch oficial', 'shopping', [-74, 46], 'merchTent', { scale: 0.7, ry: 0.2, major: true, description: 'Tricouri negre, veste și postere URANUS.' }),
  spot('medical-est', 'Prim ajutor Bastion', 'medical', [76, 38], 'medical', { scale: 0.9, major: true, open_hours: 'non-stop' }),
  spot('medical-vest', 'Prim ajutor Vest', 'medical', [-58, 4], 'medical', { scale: 0.9, open_hours: 'non-stop' }),
  spot('wc-est', 'Toalete Bastion', 'toalete', [105, 13], 'toiletBlock', { scale: 0.5, ry: -0.2 }),
  spot('wc-nord', 'Toalete Nord', 'toalete', [84, -66], 'toiletBlock', { scale: 0.55, ry: 1.6 }),
  spot('wc-vest', 'Toalete Vest', 'toalete', [-98, 40], 'toiletBlock', { scale: 0.5, ry: 0.2 }),
  spot('wc-sud', 'Toalete Sud', 'toalete', [42, 100], 'toiletBlock', { scale: 0.5, ry: 0.8 }),
  spot('info-vest', 'Info și brățări', 'info', [-80, -38], 'info', { scale: 1, description: 'Aici îți iei brățara și o încarci cu bani.' }),
  spot('info-est', 'Info Est', 'info', [122, -38], 'info', { scale: 0.9, description: 'Hartă, obiecte pierdute și încărcarea brățării.' }),
  spot('autobuz', 'Stația de autobuz', 'info', [-121, 12], 'bus', { ry: 0.95, description: 'Autobuzele spre gară și spre Băile Felix.' }),
]
const STANDS = [
  // sub zidul de nord
  ...row([-26, -76], [42, -64], -6, 'mbmmcmbm'),
  // Târgul Meșterilor, între palat și ziduri
  ...row([64, -32], [70, -6], -6, 'smsm'), ...row([-36, 18.5], [-56, 12.6], 6, 'mcb'), ...row([20, 60], [60, 33], -6.4, 'sssmb'),
  // în șanțul de sud-est
  ...row([104, 79], [140, 71], -5.4, 'mbm'), ...row([8, 66], [13, 84], 6, 'mb'),
]
export const uranusSite = citySite({
  slug: 'uranus', prefix: 'ura', title: 'Harta URANUS, Oradea', hint: 'Caută: cetate, gulaș…', terrain, blocked, lanes: LANES, landmarks: LANDMARKS,
  stands: standsOf('ura', STANDS, {
    mancare: ['Gulaș la ceaun', 'Langoși', 'Kürtős', 'Cârnați de Bihor', 'Burgeri la plită', 'Friptură la proțap', 'Papanași', 'Pizza la tavă', 'Cartofi încărcați', 'Falafel', 'Porumb copt', 'Înghețată', 'Clătite'],
    cafea: ['Cafea de specialitate', 'Limonadă'], shopping: ['Fierăria', 'Pielărie', 'Ceramică neagră', 'Viniluri rock', 'Bijuterii de argint', 'Lumânări'],
  }),
  quiet: ['medical-est', 'merch', 'zid'],
  zones: [
    { slug: 'scena', name: 'Main Stage', at: onStage(0, 28), r: 22, level: 'danger', live: 'fata-scenei', area: AREAS.main },
    { slug: 'curte', name: 'Curtea palatului', at: [16, -8], r: 20, level: 'crowded', live: 'scena-plajei', area: AREAS.yard },
    { slug: 'nord', name: 'Aleea de sub ziduri', at: [8, -72], r: 18, level: 'busy', live: 'faleza' },
    { slug: 'bastion-vest', name: 'Bastionul de Vest', at: [-80, 32], r: 17, level: 'ok', live: 'curtea-cu-nuci' },
    { slug: 'poarta-vest', name: 'Poarta Cetății', at: [-93, -15], r: 12, level: 'ok', live: 'intrarea-nord' },
  ],
})
