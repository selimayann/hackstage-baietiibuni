// Owner: Onete. MARTE, la Timișoara: Parcul Rozelor, cu Teatrul de Vară, pe malul Begăi. Aleile, rondurile și râul sunt la locul lor real.
// Evenimentul e demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri. Coordonatele sunt în unități 3D (vezi terrain.ts).
import type { Spot3D } from '../planets'
import raw from './amurg.json'
import { obstacles } from './obstacles'
import { citySite, door, frame, maker, row, standsOf, type Lane } from './site'
import type { Terrain, V } from './terrain'

export const terrain = raw as unknown as Terrain
/** Teatrul de Vară: scoica se uită spre nord-vest, peste piața cu scaune. */
const STAGE = { at: [21, 7] as V, ry: -2.64 }
export const onStage = frame(STAGE.at, STAGE.ry)
/** Ponton pe Bega. */
export const FLOAT = { at: [-24.6, 55.4] as V, ry: -2.72 }
const onFloat = frame(FLOAT.at, FLOAT.ry)
export const blocked = obstacles(terrain, { open: ['theatre'] })

export const LANES: Lane[] = [
  { at: [[-12.5, -37], onStage(8, 42), onStage(9, 12)], w: 2.6 },
  { at: [onFloat(0, 13), onFloat(0, 9.4)], w: 3 },
  // scurtături până la locurile de lângă alei
  { at: [[-121.6, 25.4], [-115.2, 24]], w: 2 },
  { at: [[-120.6, 32.3], [-145.8, 35.2]], w: 2 },
  { at: [[93.8, -52.6], [113.4, -63.5]], w: 2 },
]
export const AREAS = {
  main: [[16.5, -0.5], [7.5, 2], [-7, -13], [-15.5, -23], [-11.5, -30], [-2, -37.5], [8, -40], [16, -39.5], [19, -26], [21, -14]] as V[],
  float: [[-15, 16], [13, 16], [17, 25], [12, 34], [-14, 34], [-18, 25]].map(([x, z]) => onFloat(x, z)),
}
/** Rondurile cu trandafiri: centrul și raza. */
export const ROSES: [V, number][] = [[[-37, -6], 14], [[45, -48], 17]]

const soon = [{ when: 'În curând', what: 'Invitații și programul pe ore' }]
const spot = maker('mar')
const LANDMARKS: Spot3D[] = [
  spot('scena', 'Main Stage · Teatrul de Vară', 'evenimente', STAGE.at, 'marsStage', { ry: STAGE.ry, scale: 0.48, door: door(onStage(9, 12)), major: true, view: STAGE.ry, program: [{ when: '4 septembrie', what: 'PHOENIX' }, ...soon], description: 'Scoica albă din Parcul Rozelor. Concertul începe la apus, cu tot parcul în jur.' }),
  spot('bega', 'Scena de pe Bega', 'evenimente', FLOAT.at, 'smallStage', { scale: 0.88, ry: FLOAT.ry, door: door(onFloat(0, 13)), major: true, view: FLOAT.ry, program: soon, description: 'Ponton pe apă. Publicul stă pe malul înverzit.' }),
  spot('rozariu', 'Rozariul', 'activitati', [45, -48], 'marker', { high: 8, major: true, description: 'Rondul mare de trandafiri, luminat seara. Aici sunt și pergolele albe.' }),
  spot('rozariu-mic', 'Rondul cu trandafiri', 'activitati', [-37, -6], 'marker', { high: 8, description: 'Bănci, umbră și liniște între concerte.' }),
  spot('poarta-nord', 'Arcul de iederă', 'intrari', [9, -58], 'ringGate', { ry: Math.PI + 0.45, scale: 0.66, major: true, view: 2.9, description: 'Intrarea principală, dinspre strada cu vile.' }),
  spot('poarta-vest', 'Poarta de Vest', 'intrari', [-88, -15.5], 'ringGate', { ry: -1.3, scale: 0.6, major: true, view: -1.9, description: 'Intrarea dinspre centru.' }),
  spot('poarta-est', 'Poarta Podului', 'intrari', [104, -24], 'ringGate', { ry: 2.0, scale: 0.6, major: true, view: 2.2, description: 'Intrarea dinspre podul Michelangelo.' }),
  spot('roata', 'Roata panoramică', 'entertainment', [-106, 22], 'bigWheel', { scale: 0.74, ry: 2.9, major: true, view: 2.9, description: 'Pe terenul de lângă parc. De sus se vede Bega.' }),
  spot('carusel', 'Parcul de distracții', 'entertainment', [-153, 36], 'rides', { scale: 0.42, view: 2.8 }),
  spot('foc', 'Focul de tabără', 'activitati', [-88, 56], 'garden', { scale: 0.55, major: true, description: 'Pături și povești, pe malul râului.' }),
  spot('vaporas', 'Vaporașul pe Bega', 'activitati', [70, 10], 'dock', { ry: 0.45, scale: 0.8, major: true, view: 2.7, description: 'Pleacă la fiecare 20 de minute, de la debarcader.' }),
  spot('merch', 'Merch oficial', 'shopping', [76, -62], 'merchTent', { scale: 0.75, ry: 2.6, major: true, description: 'Tricouri, viniluri și postere MARTE.' }),
  spot('medical-parc', 'Prim ajutor Parc', 'medical', [44, -14], 'medical', { scale: 0.9, major: true, open_hours: 'non-stop' }),
  spot('medical-mal', 'Prim ajutor Mal', 'medical', [-52, 12], 'medical', { scale: 0.9, open_hours: 'non-stop' }),
  spot('wc-est', 'Toalete Est', 'toalete', [84, -22], 'toiletBlock', { scale: 0.55, ry: 2.7 }),
  spot('wc-vest', 'Toalete Vest', 'toalete', [-74, -8], 'toiletBlock', { scale: 0.5, ry: 2.9 }),
  spot('wc-mal', 'Toalete Mal', 'toalete', [-66, 46], 'toiletBlock', { scale: 0.5, ry: 2.7 }),
  spot('info-nord', 'Info și brățări', 'info', [28, -62], 'info', { scale: 0.9, description: 'Aici îți iei brățara și o încarci cu bani.' }),
  spot('info-vest', 'Info Vest', 'info', [-96, -8], 'info', { scale: 0.9, description: 'Hartă, obiecte pierdute și încărcarea brățării.' }),
  spot('tramvai', 'Stația de tramvai', 'info', [118, -66], 'bus', { ry: 1.0, description: 'Tramvaiele spre gară și spre centru.' }),
]
const STANDS = [
  // pe mal, lângă debarcader
  ...row([22, 24.4], [56, 11.6], -5.4, 'mbmmcm'), ...row([78, -0.5], [100, -17], -5.4, 'mmb'),
  // aleea dinspre oraș
  ...row([-64, -33.5], [-40, -43], 5.6, 'mcmb'), ...row([30, -71], [54, -84], 5.4, 'bmcm'),
  // târgul dintre ronduri
  ...row([-56, 21], [-30, 24.4], 5.2, 'sssm'), ...row([64, -34], [88, -45], 5, 'smsb'),
]
export const amurgSite = citySite({
  slug: 'amurg', prefix: 'mar', title: 'Harta MARTE, Timișoara', hint: 'Caută: trandafiri, Bega…', terrain, blocked, lanes: LANES, landmarks: LANDMARKS,
  stands: standsOf('mar', STANDS, {
    mancare: ['Pleșcoi la grătar', 'Pljeskavica', 'Langoși', 'Burgeri la plită', 'Clătite bănățene', 'Pizza la tavă', 'Tacos', 'Cartofi încărcați', 'Gulaș', 'Falafel', 'Înghețată', 'Kürtős', 'Porumb copt'],
    cafea: ['Cafea la asfințit', 'Limonadă de trandafiri', 'Espresso'], shopping: ['Viniluri', 'Săpun de trandafiri', 'Ceramică', 'Postere', 'Bijuterii'],
  }),
  quiet: ['vaporas', 'rozariu', 'medical-parc', 'merch', 'foc'],
  zones: [
    { slug: 'scena', name: 'Main Stage', at: [2, -22], r: 21, level: 'danger', live: 'fata-scenei', area: AREAS.main },
    { slug: 'bega', name: 'Scena de pe Bega', at: onFloat(0, 24), r: 17, level: 'busy', live: 'scena-plajei', area: AREAS.float },
    { slug: 'rozariu', name: 'Rozariul', at: [45, -48], r: 18, level: 'ok', live: 'curtea-cu-nuci' },
    { slug: 'mal', name: 'Malul Begăi', at: [46, 14], r: 16, level: 'busy', live: 'faleza' },
    { slug: 'poarta-est', name: 'Poarta Podului', at: [104, -24], r: 12, level: 'ok', live: 'intrarea-nord' },
  ],
})
