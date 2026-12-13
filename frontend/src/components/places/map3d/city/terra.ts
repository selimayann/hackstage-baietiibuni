// Owner: Onete. TERRA, la Craiova: festivalul din Parcul Nicolae Romanescu. Lacul, aleile și podul suspendat sunt la locul lor real.
// Evenimentul e demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri. Coordonatele sunt în unități 3D (vezi terrain.ts).
import type { Spot3D } from '../planets'
import { obstacles } from './obstacles'
import { citySite, door, frame, maker, row, standsOf, type Lane } from './site'
import type { Terrain, V } from './terrain'
import raw from './terra.json'

/** Gradenele Teatrului de Vară sunt în hartă ca o clădire; le desenăm noi. */
export const SEATS: V = [-55.5, 49]
export const terrain = { ...raw, blocks: raw.blocks.filter((b) => Math.hypot(b[1] / 10 - SEATS[0], b[2] / 10 - SEATS[1]) > 20) } as unknown as Terrain
const STAGE = { at: [139, 92] as V, ry: 0 }
const onStage = frame(STAGE.at, STAGE.ry)
const THEATRE = { at: [-55.3, 60.5] as V, ry: Math.PI }
const inTheatre = frame(THEATRE.at, THEATRE.ry)
export const blocked = obstacles(terrain, { open: ['pier'] })

export const LANES: Lane[] = [
  { at: [[78, 110], [94, 116], [108, 114], onStage(-17, 14)], w: 2.8 },
  { at: [[213, 112], [190, 112], [168, 108], onStage(19, 14)], w: 2.8 },
  { at: [[-74, 46], [-71, 56], inTheatre(9, 5)], w: 2 },
  // scurtături până la locurile de lângă alei
  { at: [[43.3, -23.6], [47.8, -10.7]], w: 2 },
  { at: [[-78.1, -36.3], [-71.7, -46.8]], w: 2 },
  { at: [[182.7, 110.7], [183.6, 101.7]], w: 2 },
  { at: [[75, 128.1], [83.8, 129.4]], w: 2 },
  { at: [[-191.3, -44], [-202.9, -41.2]], w: 2 },
  { at: [[1.6, -70.9], [13.5, -55.2]], w: 2 },
  { at: [[-88.4, 98.7], [-92.5, 111]], w: 2.2 },
  { at: [[172, 56.2], [172.5, 66], [176, 84], [175, 98], [168, 108]], w: 2.2 },
  { at: [[190, 112], [192.5, 122]], w: 2.2 },
]
export const AREAS = {
  main: [[-22, 10], [22, 10], [33, 20], [35, 36], [24, 52], [-22, 52], [-34, 38], [-32, 20]].map(([x, z]) => onStage(x, z)),
  theatre: [[-11, 8], [11, 8], [15, 20], [-15, 20]].map(([x, z]) => inTheatre(x, z)),
}
export const ISLAND: V = [69, 12]

const soon = [{ when: 'În curând', what: 'Invitații și programul pe ore' }]
const spot = maker('ter')
const LANDMARKS: Spot3D[] = [
  spot('scena', 'Main Stage · Poiana Lacului', 'evenimente', STAGE.at, 'terraStage', { ry: STAGE.ry, scale: 0.8, door: door(onStage(19, 14)), major: true, view: STAGE.ry, program: [{ when: '22 aprilie', what: 'Theo Rose, Alex Velea' }, ...soon], description: 'De Ziua Pământului, sub un arc de frunze, cu lacul în spate.' }),
  spot('teatru', 'Teatrul de Vară', 'evenimente', THEATRE.at, 'smallStage', { ry: THEATRE.ry, scale: 0.86, door: door(inTheatre(9, 5)), major: true, view: THEATRE.ry, program: soon, description: 'Scena a doua, cu gradene de lemn printre copaci.' }),
  spot('pod', 'Podul suspendat', 'activitati', [173, 9], 'marker', { high: 18, major: true, view: 0.8, description: 'Se leagănă puțin. Cel mai fotografiat loc din parc.' }),
  spot('castel', 'Castelul din parc', 'activitati', [167.8, -37], 'marker', { door: door([168.5, -31]), high: 28, major: true, view: 0.4, description: 'Ruina de poveste de pe deal, luminată seara.' }),
  spot('lac', 'Plimbarea cu barca', 'activitati', [48, -10], 'marker', { high: 10, major: true, view: 0.3, description: 'Bărci și lebede de închiriat, de la debarcader.' }),
  spot('insula', 'Insula cu foc de tabără', 'activitati', ISLAND, 'garden', { scale: 0.5, description: 'Treci podețul: pături, chitare și liniște.' }),
  spot('rond', 'Rondul cu flori', 'activitati', [-32, -14], 'marker', { high: 8, major: true, description: 'Opt alei se întâlnesc printre lalele.' }),
  spot('roata', 'Roata panoramică', 'entertainment', [-66, -56], 'bigWheel', { scale: 0.85, ry: 0.4, major: true, view: 0.3, description: 'De sus se vede tot lacul.' }),
  spot('carusel', 'Parcul de distracții', 'entertainment', [-126, -62], 'rides', { scale: 0.62, view: 0.4 }),
  spot('camping', 'Camping', 'info', [20, 118], 'camping', { major: true, scale: 1.1, description: 'Corturi la umbra stejarilor. Dușuri și apă caldă.' }),
  spot('poarta-vest', 'Intrarea Principală', 'intrari', [-196, -75], 'ringGate', { ry: -1.55, scale: 0.85, major: true, view: -1.1, description: 'Intrarea dinspre bulevardul Unirii.' }),
  spot('poarta-nord', 'Poarta de Nord', 'intrari', [18.5, -104], 'ringGate', { ry: Math.PI, scale: 0.7, major: true, view: 2.8, description: 'Intrarea dinspre oraș.' }),
  spot('poarta-est', 'Poarta de Est', 'intrari', [222, -13.5], 'ringGate', { ry: 1.3, scale: 0.7, major: true, view: 1, description: 'Intrarea dinspre hipodrom.' }),
  spot('poarta-sud', 'Poarta de Sud', 'intrari', [-84, 134], 'ringGate', { ry: 0.33, scale: 0.7, major: true, description: 'Intrarea dinspre parcare.' }),
  spot('merch', 'Merch oficial', 'shopping', [96, 84], 'merchTent', { scale: 1, ry: 0.5, major: true, description: 'Tricouri din bumbac organic și postere TERRA.' }),
  spot('medical-lac', 'Prim ajutor Poiană', 'medical', [184, 98], 'medical', { scale: 1.1, major: true, open_hours: 'non-stop' }),
  spot('medical-vest', 'Prim ajutor Vest', 'medical', [-104, 40], 'medical', { scale: 1.1, open_hours: 'non-stop' }),
  spot('wc-poiana', 'Toalete Poiană', 'toalete', [88, 130], 'toiletBlock', { scale: 0.7, ry: 1.2 }),
  spot('wc-est', 'Toalete Est', 'toalete', [194, 130], 'toiletBlock', { scale: 0.7, ry: -1.2 }),
  spot('wc-teatru', 'Toalete Teatru', 'toalete', [-92, 60], 'toiletBlock', { scale: 0.6, ry: 1.6 }),
  spot('wc-nord', 'Toalete Nord', 'toalete', [-22, -90], 'toiletBlock', { scale: 0.6 }),
  spot('info-vest', 'Info și brățări', 'info', [-180, -92], 'info', { scale: 1.2, description: 'Aici îți iei brățara și o încarci cu bani.' }),
  spot('info-nord', 'Info Nord', 'info', [30, -96], 'info', { scale: 1.1, description: 'Hartă, obiecte pierdute și încărcarea brățării.' }),
  spot('autobuz', 'Stația de autobuz', 'info', [-208, -40], 'bus', { ry: 1.57, description: 'Autobuzele spre gară și spre centru.' }),
]
const STANDS = [
  // aleea dinspre centru
  ...row([-34, -81], [-10, -67], -6, 'mbmc'), ...row([2, -60], [18, -40], -6, 'smm'),
  // între lac și poiană
  ...row([126, 65], [152, 54.6], -5.6, 'mbmm'), ...row([160, 55], [194, 58], 6, 'cmbmm'),
  // Târgul Verde
  ...row([50, 64], [70, 96], -6, 'smsss'), ...row([-50, 70.5], [-30, 66], 6, 'mcb'), ...row([-104, -67], [-88, -44], 5.6, 'msb'),
]
export const terraSite = citySite({
  slug: 'terra', prefix: 'ter', title: 'Harta TERRA, Craiova', hint: 'Caută: lac, podul…', terrain, blocked, lanes: LANES, landmarks: LANDMARKS,
  stands: standsOf('ter', STANDS, {
    mancare: ['Cârnați de casă', 'Plăcintă cu praz', 'Burgeri vegetali', 'Praz la ceaun', 'Pizza la tavă', 'Falafel', 'Salate de grădină', 'Clătite', 'Porumb copt', 'Tacos', 'Înghețată artizanală', 'Langoși', 'Cartofi copți', 'Supe de legume', 'Fructe'],
    cafea: ['Cafea de origine', 'Limonadă cu mentă', 'Ceai de tei'], shopping: ['Ceramică de Oboga', 'Răsaduri', 'Genți din pânză', 'Săpun natural', 'Miere de salcâm', 'Jucării de lemn'],
  }),
  quiet: ['medical-lac', 'merch', 'rond'],
  zones: [
    { slug: 'scena', name: 'Main Stage', at: onStage(0, 32), r: 32, level: 'danger', live: 'fata-scenei', area: AREAS.main },
    { slug: 'teatru', name: 'Teatrul de Vară', at: inTheatre(0, 14), r: 15, level: 'busy', live: 'scena-plajei', area: AREAS.theatre },
    { slug: 'targ', name: 'Târgul Verde', at: [62, 78], r: 17, level: 'busy', live: 'faleza' },
    { slug: 'camping', name: 'Camping', at: [20, 118], r: 20, level: 'ok', live: 'camping' },
    { slug: 'intrare', name: 'Intrarea Principală', at: [-194, -75], r: 13, level: 'ok', live: 'intrarea-nord' },
  ],
})
