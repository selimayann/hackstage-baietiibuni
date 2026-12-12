// Owner: Onete. SATURN, la Cluj-Napoca: Main Stage pe Cluj Arena, sala BTarena și Parcul Central. Clădirile, aleile și lacul sunt la locul lor real.
// Evenimentul e demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri. Coordonatele sunt în unități 3D (vezi terrain.ts).
import type { Spot3D } from '../planets'
import type { CrowdSpot } from '../scene'
import type { FestivalSite } from '../sites'
import { PLANS } from '../plans'
import raw from './cluj.json'
import { gpsAt, middle, planLines, points, spotAt, type Terrain, type V } from './terrain'

export const terrain = raw as unknown as Terrain
const at = spotAt
export const HALL = { at: middle(points(terrain.shapes.hall[0])), ry: 0.585 }
/** un loc din sală, în sistemul ei: x spre intrare */
const inHall = (x: number, z: number): V => [HALL.at[0] + x * Math.cos(HALL.ry) + z * Math.sin(HALL.ry), HALL.at[1] - x * Math.sin(HALL.ry) + z * Math.cos(HALL.ry)]
/** Axa stadionului: `v` pe lung, spre sud, `u` pe lat. */
const onPitch = (u: number, v: number): V => [-80 + u * 0.958 + v * 0.286, 4 - u * 0.286 + v * 0.958]
export const LEAF = { at: [146, -98] as V, ry: -1.05 }
const inLeaf = (x: number, z: number): V => [LEAF.at[0] + x * Math.cos(LEAF.ry) + z * Math.sin(LEAF.ry), LEAF.at[1] - x * Math.sin(LEAF.ry) + z * Math.cos(LEAF.ry)]

/** Aleile noastre, pe lângă cele reale: intrarea publicului pe stadion, în sală și la Scena Frunzelor. */
export const LANES: { at: V[]; w: number }[] = [
  { at: [[-27, 47], [-36, 48.5], [-50, 40], [-62, 30], onPitch(12, 12), onPitch(11, -12)], w: 2.4 },
  { at: [[-129, 68.5], inHall(34, 0), inHall(22, 0), inHall(-13, 0)], w: 2.4 },
  { at: [inLeaf(24, 28), inLeaf(20, 62), [100, -32.5]], w: 3.4 },
]
export const AREAS = {
  main: [[-17, -19], [17, -19], [25, -4], [28, 12], [23, 27], [12, 34], [-12, 34], [-23, 27], [-28, 12], [-25, -4]].map(([u, v]) => onPitch(u, v)),
  hall: [[-19, -9.5], [19, -9.5], [19, 9.5], [-19, 9.5]].map(([x, z]) => inHall(x, z)),
  leaf: [[-15, 19], [15, 19], [21, 44], [17, 62], [-17, 62], [-20, 44]].map(([x, z]) => inLeaf(x, z)),
}

const door = (p: V): [number, number] => { const q = at(...p); return [q.x, q.y] }
const soon = [{ when: 'În curând', what: 'Restul artiștilor și programul pe ore' }]
const spot = (slug: string, name: string, category: Spot3D['category'], [x, z]: V, model: Spot3D['model'], more: Partial<Spot3D> = {}): Spot3D => ({ slug: `sat-${slug}`, name, category, ...at(x, z), model, ...more })
const LANDMARKS: Spot3D[] = [
  spot('scena', 'Main Stage · Cluj Arena', 'evenimente', onPitch(0, -32), 'satStage', { ry: 0.29, scale: 0.84, door: door(onPitch(11, -12)), major: true, view: 0.29, program: [{ when: '15–17 octombrie', what: 'Martin Garrix, Calvin Harris' }, ...soon], description: 'Scena mare, pe gazonul stadionului, cu planeta Saturn deasupra. Publicul intră pe la Acces public, în sud-est.' }),
  spot('sala', 'BTarena', 'evenimente', inHall(-24, 0), 'hallStage', { door: door(inHall(-13, 0)), ry: HALL.ry + Math.PI / 2, major: true, view: 0.9, program: soon, description: 'Scena a doua, la cald. Pe hartă, acoperișul e decupat ca să vezi înăuntru.' }),
  spot('frunze', 'Scena Frunzelor', 'evenimente', LEAF.at, 'leafStage', { door: door(inLeaf(24, 28)), ry: LEAF.ry, major: true, view: LEAF.ry, program: soon, description: 'Scena din Parcul Central, sub un copac uriaș de lumini.' }),
  spot('cazino', 'Cazinoul din parc', 'activitati', [155, -21], 'casino', { ry: -1.43, scale: 0.82, major: true, view: -1.2, description: 'Clădirea albă cu cupole: expoziții, ateliere și un loc liniștit, cu scaune.' }),
  spot('foisor', 'Foișorul de jazz', 'evenimente', [106, -11], 'kiosk', { major: true, program: [{ when: 'În fiecare seară', what: 'Jazz și acustic, fără amplificare mare' }] }),
  spot('lac', 'Pavilionul de pe lac', 'activitati', [72, 30], 'lakeHouse', { ry: 1.32, scale: 0.86, major: true, view: 1.1, description: 'Terasă pe Lacul Chios. De aici pleacă și lebedele, adică hidrobicicletele.' }),
  spot('roata', 'Roata panoramică', 'entertainment', [-15, -27], 'bigWheel', { scale: 0.72, major: true, description: 'În Parcul Stadion, între Cluj Arena și Parcul Central.' }),
  spot('carusel', 'Parcul de distracții', 'entertainment', [-7, 7], 'rides', { scale: 0.42, view: 0.4 }),
  spot('felinare', 'Aleea Felinarelor', 'activitati', [150, -2], 'marker', { major: true, description: 'Promenada de pe malul lacului, cu felinare colorate și târg de toamnă.' }),
  spot('foc', 'Focul de tabără', 'activitati', [66, -74], 'garden', { scale: 0.62, major: true, description: 'Pături, ceai cald și povești, pe gazonul mare.' }),
  spot('poarta-vest', 'Poarta de Vest', 'intrari', [-192, 63], 'ringGate', { ry: -1.1, scale: 0.8, major: true, view: -0.8, description: 'Intrarea dinspre BTarena și malul Someșului.' }),
  spot('poarta-nord', 'Poarta de Nord', 'intrari', [4, -78], 'ringGate', { ry: Math.PI - 0.16, scale: 0.62, major: true, view: 2.7, description: 'Intrarea dinspre podul peste Someș.' }),
  spot('poarta-est', 'Poarta de Est', 'intrari', [222, -17], 'ringGate', { ry: 1.4, scale: 0.7, major: true, view: 1.1, description: 'Intrarea dinspre centrul orașului.' }),
  spot('merch', 'Merch oficial', 'shopping', [-118, 92], 'merchTent', { scale: 0.85, ry: 0.5, major: true, description: 'Hanorace, șepci și fulare SATURN.' }),
  spot('medical-vest', 'Prim ajutor Arenă', 'medical', [-14, 58], 'medical', { scale: 1.1, major: true, open_hours: 'non-stop' }),
  spot('medical-parc', 'Prim ajutor Parc', 'medical', [184, -22], 'medical', { open_hours: 'non-stop' }),
  spot('wc-sala', 'Toalete BTarena', 'toalete', [-150, 116], 'toiletBlock', { scale: 0.6, ry: 0.585 }),
  spot('wc-arena', 'Toalete Arenă', 'toalete', [-2, 46], 'toiletBlock', { scale: 0.6, ry: 0.5 }),
  spot('wc-parc', 'Toalete Parc', 'toalete', [182, -62], 'toiletBlock', { scale: 0.6 }),
  spot('wc-lac', 'Toalete Lac', 'toalete', [40, 2], 'toiletBlock', { scale: 0.5, ry: 0.5 }),
  spot('info-vest', 'Info și brățări', 'info', [-176, 50], 'info', { scale: 1.1, description: 'Aici îți iei brățara și o încarci cu bani.' }),
  spot('info-parc', 'Info Parc', 'info', [51, 12], 'info', { description: 'Hartă, obiecte pierdute și încărcarea brățării.' }),
  spot('autobuz', 'Stația de autobuz', 'info', [31, 74], 'bus', { ry: -1.25, description: 'Autobuzele spre gară și spre cartiere.' }),
]
const NAMES: Record<string, string[]> = {
  mancare: ['Supă cremă de dovleac', 'Kürtős', 'Langoși', 'Varză à la Cluj', 'Burgeri la plită', 'Raclette', 'Gulaș', 'Tacos', 'Pizza la tavă', 'Cartofi încărcați', 'Plăcinte cu mere', 'Ramen', 'Castane coapte', 'Porumb copt', 'Vafe belgiene', 'Pui crocant', 'Mici', 'Falafel'],
  shopping: ['Târgul de lână', 'Miere și dulceață', 'Ceramică', 'Vinyluri', 'Căciuli și fulare', 'Lumânări', 'Postere', 'Bijuterii'],
  cafea: ['Ceainăria', 'Cafea de specialitate', 'Ciocolată caldă', 'Cidru cald'],
}
/** Un șir de tarabe de-a lungul unei alei, cu fața spre ea. `off` e distanța de la mijlocul aleii, cu semn. */
const row = (from: V, to: V, off: number, kinds: string): { kind: string; at: V; ry: number }[] => {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
  const long = Math.hypot(dx, dz)
  const [nx, nz] = [(-dz / long) * Math.sign(off), (dx / long) * Math.sign(off)]
  return [...kinds].map((c, i) => {
    const f = kinds.length > 1 ? i / (kinds.length - 1) : 0.5
    return { kind: { m: 'mancare', s: 'shopping', c: 'cafea', b: 'nightlife' }[c]!, at: [from[0] + dx * f + nx * Math.abs(off), from[1] + dz * f + nz * Math.abs(off)], ry: Math.atan2(-nx, -nz) }
  })
}
const STANDS = [
  // Piața Gustului, între stadion și sală
  ...row([-153, 52], [-112, 79], -6.5, 'mmbmcmmb'), ...row([-122, 73], [-106, 84], 6.5, 'mbm'),
  // pe aleea canalului
  ...row([60, -1], [92, -20.5], 5.4, 'mcmbmm'),
  // târgul de toamnă, pe malul lacului
  ...row([64, 7.4], [94, 4.5], -5.4, 'sscss'), ...row([118, 1.8], [146, -0.8], -5.4, 'smsbsc'),
  // lângă Scena Frunzelor
  ...row([92, -110.5], [116, -119.5], 6, 'bmmb'),
]
function clujStands(): Spot3D[] {
  const count: Record<string, number> = {}
  return STANDS.map(({ kind, at: p, ry }): Spot3D => {
    const n = (count[kind] = (count[kind] ?? 0) + 1)
    return spot(`${kind}-${n}`, kind === 'nightlife' ? `Bar ${n}` : NAMES[kind][n - 1], kind as Spot3D['category'], p, 'namedStand', { ry, scale: kind === 'shopping' ? 0.6 : 0.66 })
  })
}
export const clujSpots = (): Spot3D[] => [...LANDMARKS, ...clujStands()]

const zone = (slug: string, name: string, p: V, r: number, level: CrowdSpot['level'], area?: V[]): CrowdSpot & { name: string } => {
  const { x, y } = at(...p)
  return { slug: `sat-${slug}`, name, x: x / 10, y: y / 6.4, size: r / 2.4, level, area: area?.map(([a, b]) => { const q = at(a, b); return [q.x, q.y] }) }
}
export const clujSite: FestivalSite = {
  slug: 'brumar', title: 'Harta SATURN, Cluj-Napoca', hint: 'Caută: BTarena, ceai…', plan: PLANS.brumar!,
  spots: clujSpots,
  gps: (s) => gpsAt(terrain, (s.x - 500) * 0.24, (s.y - 320) * 0.24),
  named: LANDMARKS.filter((s) => s.major && !['sat-foc', 'sat-medical-vest', 'sat-merch', 'sat-felinare', 'sat-foisor'].includes(s.slug)).map((s) => s.slug),
  overview: LANDMARKS.map((s) => s.slug),
  lines: () => planLines(terrain, LANES),
  zones: [
    zone('scena', 'Main Stage', onPitch(0, 6), 27, 'danger', AREAS.main), zone('sala', 'BTarena', HALL.at, 22, 'crowded', AREAS.hall), zone('frunze', 'Scena Frunzelor', inLeaf(0, 40), 24, 'crowded', AREAS.leaf),
    zone('piata', 'Piața Gustului', [-132, 66], 19, 'busy'), zone('felinare', 'Aleea Felinarelor', [122, 2], 17, 'ok'), zone('poarta-vest', 'Poarta de Vest', [-192, 63], 12, 'ok'), zone('lac', 'Malul lacului', [72, 12], 12, 'ok'),
  ],
  live: { 'sat-scena': 'fata-scenei', 'sat-sala': 'scena-plajei', 'sat-frunze': 'curtea-cu-nuci', 'sat-piata': 'faleza', 'sat-poarta-vest': 'intrarea-nord' },
}
