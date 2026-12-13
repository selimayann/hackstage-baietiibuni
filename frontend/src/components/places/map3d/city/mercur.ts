// Owner: Onete. MERCUR, la Sibiu: concertul din Piața Mare, cu Piața Mică și Piața Huet. Casele și străzile sunt la locul lor real.
// Evenimentul e demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri. Coordonatele sunt în unități 3D (vezi terrain.ts).
import type { Spot3D } from '../planets'
import raw from './mercur.json'
import { obstacles } from './obstacles'
import { citySite, door, frame, maker, row, standsOf, type Lane } from './site'
import type { Terrain, V } from './terrain'

export const terrain = raw as unknown as Terrain
/** Main Stage: cu spatele la biserica din Piața Mare. */
const STAGE = { at: [-13.6, -13.4] as V, ry: 0.617 }
const onStage = frame(STAGE.at, STAGE.ry)
const HUET = { at: [-112, -66] as V, ry: -1.45 }
const inHuet = frame(HUET.at, HUET.ry)
export const blocked = obstacles(terrain, { open: ['tower'] })

export const LANES: Lane[] = [
  { at: [onStage(36, 27), onStage(24, 22), onStage(16, 14)], w: 2.2 },
  // pe sub Turnul Sfatului și pe străduțele dintre piețe
  { at: [[15, -81], [30, -79]], w: 2 },
  { at: [[-59, -41], [-65.5, -36], [-73, -33], [-82, -34], [-105, -43], [-109, -38]], w: 2.4 },
  { at: [[-105, -43], [-124, -49.5], inHuet(6, 12), inHuet(4.5, 8.5)], w: 2 },
  { at: [[-83, 8], [-124, -14.5], [-109, -38]], w: 2.6 },
  { at: [inHuet(6, 12), [-124, -70], [-125, -78]], w: 2 },
  // scurtături până la locurile de lângă alei
  { at: [[-25.2, -78.3], [-30.2, -82.6]], w: 2 },
]
export const AREAS = {
  main: [[-17, 10], [15, 10], [24, 20], [28, 34], [17, 49], [-12, 52], [-28, 40], [-28, 20]].map(([x, z]) => onStage(x, z)),
  huet: [[-6, 8], [6, 8], [8, 16], [7, 30], [-5, 30], [-8, 16]].map(([x, z]) => inHuet(x, z)),
}

const soon = [{ when: 'În curând', what: 'Invitații și programul pe ore' }]
const spot = maker('mer')
const LANDMARKS: Spot3D[] = [
  spot('scena', 'Main Stage · Piața Mare', 'evenimente', STAGE.at, 'mercuryStage', { ry: STAGE.ry, scale: 0.6, door: door(onStage(16, 14)), major: true, view: STAGE.ry, program: [{ when: '14 martie', what: 'Alternosfera' }, ...soon], description: 'O seară scurtă și aproape de scenă, între casele cu ochi.' }),
  spot('huet', 'Scena din Piața Huet', 'evenimente', HUET.at, 'smallStage', { ry: HUET.ry, scale: 0.72, door: door(inHuet(4.5, 8.5)), major: true, view: -0.6, program: soon, description: 'Acustic și povești, la poalele Catedralei.' }),
  spot('turn', 'Turnul Sfatului', 'activitati', [25.4, -82], 'marker', { high: 46, major: true, view: 0.5, description: 'Urcă în vârf: se vede toată piața. Pe sub el treci în Piața Mică.' }),
  spot('catedrala', 'Catedrala din Huet', 'activitati', [-137, -98], 'marker', { door: door([-125, -78]), high: 66, major: true, view: 0.3, description: 'Cel mai înalt turn din oraș, luminat toată noaptea.' }),
  spot('palat', 'Palatul Brukenthal', 'activitati', [-84, 28], 'marker', { door: door([-76.5, 19]), high: 24, major: true, view: 1.6, description: 'Muzeul rămâne deschis până la miezul nopții.' }),
  spot('pod', 'Podul Minciunilor', 'activitati', [-9, -107], 'marker', { high: 8, major: true, view: 0.4, description: 'Se spune că scârțâie dacă minți pe el. Încearcă.' }),
  spot('roata', 'Roata mică', 'entertainment', [-34, -86], 'bigWheel', { scale: 0.4, ry: 0.7, major: true, view: 0.6, description: 'În Piața Mică, deasupra acoperișurilor.' }),
  spot('poarta-sud', 'Poarta Bălcescu', 'intrari', [-66, 122], 'ringGate', { ry: -0.6, scale: 0.62, major: true, view: -0.4, description: 'Intrarea principală, dinspre strada pietonală.' }),
  spot('poarta-est', 'Poarta de Est', 'intrari', [76, 11.5], 'ringGate', { ry: 2.08, scale: 0.46, major: true, view: 1.5, description: 'Intrarea dinspre teatru.' }),
  spot('poarta-nord', 'Poarta de Nord', 'intrari', [2, -134], 'ringGate', { ry: Math.PI - 0.3, scale: 0.6, major: true, view: 3, description: 'Intrarea dinspre Orașul de Jos.' }),
  spot('poarta-vest', 'Poarta Huet', 'intrari', [-100, -1.3], 'ringGate', { ry: -2.07, scale: 0.46, major: true, view: -1, description: 'Intrarea dinspre Piața Huet.' }),
  spot('merch', 'Merch oficial', 'shopping', [-48, 18], 'merchTent', { scale: 0.62, ry: 1.2, major: true, description: 'Tricouri, viniluri și postere MERCUR.' }),
  spot('medical', 'Prim ajutor', 'medical', [47, 18], 'medical', { scale: 0.8, major: true, open_hours: 'non-stop' }),
  spot('wc-piata', 'Toalete Piața Mare', 'toalete', [-25, 64], 'toiletBlock', { scale: 0.42, ry: 2.4 }),
  spot('wc-mica', 'Toalete Piața Mică', 'toalete', [-50, -62], 'toiletBlock', { scale: 0.42, ry: 0.9 }),
  spot('info-sud', 'Info și brățări', 'info', [-44, 88], 'info', { scale: 0.8, description: 'Aici îți iei brățara și o încarci cu bani.' }),
  spot('info-nord', 'Info Nord', 'info', [10, -112], 'info', { scale: 0.8, description: 'Hartă, obiecte pierdute și încărcarea brățării.' }),
  spot('autobuz', 'Stația de autobuz', 'info', [100, 3], 'bus', { scale: 0.8, ry: 2.4, description: 'Autobuzele spre gară și spre Dumbrava.' }),
]
const STANDS = [
  // Piața Mare, pe lângă palate
  ...row([-70, 24], [-38, 64], -6.5, 'mbmcms'), ...row([6, 57], [52, 27], -5, 'mbmmb'), ...row([42, -28], [52, 4], 5.5, 'smc'),
  // Piața Mică
  ...row([-56, -46], [-14, -94], 6, 'msmcsm'), ...row([-32, -100], [-12, -101], 4.6, 'sb'),
]
export const mercurSite = citySite({
  slug: 'mercur', prefix: 'mer', title: 'Harta MERCUR, Sibiu', hint: 'Caută: Piața Mare, kürtős…', terrain, blocked, lanes: LANES, landmarks: LANDMARKS,
  stands: standsOf('mer', STANDS, {
    mancare: ['Cârnați de Sibiu', 'Kürtős', 'Bulz ciobănesc', 'Langoși', 'Brânză topită', 'Clătite', 'Burgeri la plită', 'Supă în pâine', 'Vafe belgiene', 'Covrigi calzi'],
    cafea: ['Cafea lungă', 'Ceai de munte', 'Ciocolată caldă'], shopping: ['Mărțișoare', 'Ceramică', 'Linguri de lemn', 'Miere de salcâm', 'Postere'],
  }),
  quiet: ['roata', 'pod', 'catedrala', 'medical', 'merch', 'palat'],
  zones: [
    { slug: 'scena', name: 'Piața Mare', at: onStage(0, 29), r: 26, level: 'danger', live: 'fata-scenei', area: AREAS.main },
    { slug: 'mica', name: 'Piața Mică', at: [-28, -76], r: 18, level: 'busy', live: 'faleza' },
    { slug: 'huet', name: 'Piața Huet', at: inHuet(0, 18), r: 13, level: 'ok', live: 'scena-plajei', area: AREAS.huet },
    { slug: 'poarta-sud', name: 'Poarta Bălcescu', at: [-62, 116], r: 12, level: 'ok', live: 'intrarea-nord' },
  ],
})
