// Owner: Onete. NEPTUN, la Iași: festivalul de iarnă din jurul Palatului Culturii și din Grădina Palas. Aleile și clădirile sunt la locul lor real.
// Evenimentul e demo: scenele, tarabele și serviciile sunt puse de noi, fără parteneri. Coordonatele sunt în unități 3D (vezi terrain.ts).
import type { Spot3D } from '../planets'
import raw from './crivat.json'
import { obstacles } from './obstacles'
import { citySite, door, frame, maker, row, standsOf, type Lane } from './site'
import type { Terrain, V } from './terrain'

export const terrain = raw as unknown as Terrain
/** Palatul: x de-a lungul lui, spre est; z spre grădină. Turnul e în mijloc, la z = -22. */
export const PALACE = { at: [-1.5, 0.5] as V, ry: 0.374 }
export const inPalace = frame(PALACE.at, PALACE.ry)
const STAGE = { at: inPalace(14, 38), ry: 0.374 }
const onStage = frame(STAGE.at, STAGE.ry)
const DOME = { at: [64, 34] as V, ry: 0.5 }
const inDome = frame(DOME.at, DOME.ry)
export const blocked = obstacles(terrain, { gates: [[43, -31.5]] })

export const LANES: Lane[] = [
  { at: [onStage(17, 34), onStage(17, 16)], w: 2.4 },
  { at: [[86, 41], inDome(14, 16), inDome(5, 14)], w: 2.4 },
  // scurtături până la locurile de lângă alei
  { at: [[25.4, -51.7], [4.7, -53.9]], w: 2 },
  { at: [[51.4, -4.1], [62.8, -8.7]], w: 2 },
  { at: [[70.7, 90.5], [67.3, 78.6]], w: 2 },
  { at: [[49.3, -46.1], [46, -52.6], [50.7, -60.2], [56.9, -60.2]], w: 2.2 },
  { at: [[41.2, -32.8], [44.8, -30.3]], w: 2.2 },
  // aleea dintre Palat și derdeluș
  { at: [[51.4, -4.1], [53.5, -18], [53, -33.4]], w: 2.2 },
]
export const AREAS = {
  main: [[-18, 8], [18, 8], [25, 18], [23, 44], [12, 50], [-14, 50], [-25, 36], [-25, 18]].map(([x, z]) => onStage(x, z)),
  dome: [[-9, 11], [9, 11], [12, 20], [8, 27], [-9, 26]].map(([x, z]) => inDome(x, z)),
}

const soon = [{ when: 'În curând', what: 'Restul artiștilor și programul pe ore' }]
const spot = maker('nep')
const LANDMARKS: Spot3D[] = [
  spot('scena', 'Main Stage · Grădina Palas', 'evenimente', STAGE.at, 'neptuneStage', { ry: STAGE.ry, scale: 0.62, door: door(onStage(17, 16)), major: true, view: STAGE.ry, program: [{ when: '3–5 decembrie', what: 'Smiley, INNA, Irina Rimes' }, ...soon], description: 'Scena de gheață, cu Palatul Culturii în spate. În public sunt sobe și pături.' }),
  spot('palat', 'Palatul Culturii', 'activitati', inPalace(0, -27), 'marker', { high: 46, major: true, view: 3.5, description: 'Muzeele rămân deschise până la miezul nopții. Pe fațadă sunt proiecții de lumini.' }),
  spot('amfiteatru', 'Amfiteatrul Palas', 'evenimente', DOME.at, 'smallStage', { ry: DOME.ry, door: door(inDome(5, 14)), major: true, view: 0.5, program: soon, description: 'Scena mică: colinde, acustic și povești.' }),
  spot('patinoar', 'Patinoarul', 'activitati', [-34, -46], 'rink', { scale: 1.35, major: true, description: 'Pe gazonul din fața Palatului. Patinele se închiriază la intrare.' }),
  spot('brad', 'Bradul cel mare', 'activitati', [4, -54], 'marker', { high: 36, major: true, description: 'Se aprinde în fiecare seară la ora 18.' }),
  spot('targ', 'Târgul de iarnă', 'activitati', [-2, -80], 'marker', { high: 10, major: true, description: 'Căsuțe de lemn, vin fiert și daruri, în Piața Palatului.' }),
  spot('derdelus', 'Derdelușul', 'activitati', [76, -14], 'sledding', { scale: 0.95, ry: 0.7, major: true, description: 'Dealul alb de lângă Palat. Săniile sunt gratis.' }),
  spot('roata', 'Roata panoramică', 'entertainment', [54, -53], 'bigWheel', { scale: 0.66, ry: 0.4, major: true, description: 'De sus se văd Palatul și toate luminile orașului.' }),
  spot('carusel', 'Caruselul', 'entertainment', [-75, -24], 'rides', { scale: 0.4, view: 0.4 }),
  spot('foc', 'Focul de tabără', 'activitati', [-58, 60], 'garden', { scale: 0.55, major: true, description: 'Lemne, pături și ciocolată caldă.' }),
  spot('poarta-nord', 'Poarta de Nord', 'intrari', [-62, -103], 'ringGate', { ry: Math.PI + 0.5, scale: 0.66, major: true, view: 3.4, description: 'Intrarea dinspre bulevardul Ștefan cel Mare.' }),
  spot('poarta-est', 'Poarta de Est', 'intrari', [94, 48], 'ringGate', { ry: 1.45, scale: 0.66, major: true, view: 1.2, description: 'Intrarea dinspre Palas.' }),
  spot('poarta-sud', 'Poarta de Sud', 'intrari', [42, 126], 'ringGate', { ry: 0.36, scale: 0.66, major: true, description: 'Intrarea dinspre parcare și tramvaie.' }),
  spot('poarta-vest', 'Poarta de Vest', 'intrari', [-96, 44], 'ringGate', { ry: -1.5, scale: 0.62, major: true, view: -1.1, description: 'Intrarea dinspre Palas Rezidențial.' }),
  spot('merch', 'Merch oficial', 'shopping', [66, 74], 'merchTent', { scale: 0.8, ry: -0.8, major: true, description: 'Căciuli, mănuși și fulare NEPTUN.' }),
  spot('medical-gradina', 'Prim ajutor Grădină', 'medical', [72, 92], 'medical', { scale: 1.1, major: true, open_hours: 'non-stop' }),
  spot('medical-piata', 'Prim ajutor Piață', 'medical', [28, -92], 'medical', { open_hours: 'non-stop' }),
  spot('wc-piata', 'Toalete Piață', 'toalete', [-72, -68], 'toiletBlock', { scale: 0.6, ry: 0.9 }),
  spot('wc-gradina', 'Toalete Grădină', 'toalete', [60, 116], 'toiletBlock', { scale: 0.6, ry: 0.36 }),
  spot('wc-vest', 'Toalete Vest', 'toalete', [-84, 18], 'toiletBlock', { scale: 0.55, ry: 1.3 }),
  spot('info-nord', 'Info și brățări', 'info', [-44, -108], 'info', { scale: 1.1, description: 'Aici îți iei brățara și o încarci cu bani.' }),
  spot('info-sud', 'Info Sud', 'info', [26, 118], 'info', { description: 'Hartă, obiecte pierdute și încărcarea brățării.' }),
  spot('tramvai', 'Stația de tramvai', 'info', [-106, 0], 'bus', { ry: 1.5, description: 'Tramvaiele spre gară și spre Copou.' }),
]
const STANDS = [
  // târgul din Piața Palatului
  ...row([-22, -77], [14, -76], -6, 'mscmsb'), ...row([-26, -94.5], [20, -94.5], -6, 'smcsms'), ...row([-52, -57], [-65, -38], 6, 'cms'),
  // Grădina Palas
  ...row([36, 78], [42, 92], -6, 'mb'), ...row([45, 78], [57, 108], -5.6, 'cmbm'), ...row([20, 134], [34, 129], -6, 'mb'),
  // aleea din vest
  ...row([-91, 60], [-64, 50], 6, 'mcb'),
]
export const crivatSite = citySite({
  slug: 'crivat', prefix: 'nep', title: 'Harta NEPTUN, Iași', hint: 'Caută: patinoar, ceai…', terrain, blocked, lanes: LANES, landmarks: LANDMARKS,
  stands: standsOf('nep', STANDS, {
    mancare: ['Ciorba fierbinte', 'Poale-n brâu', 'Sarmale', 'Kürtős', 'Castane coapte', 'Cârnați la grătar', 'Tochitură', 'Gogoși', 'Raclette', 'Plăcinte', 'Vafe belgiene', 'Porumb copt'],
    cafea: ['Ciocolată caldă', 'Ceainăria', 'Vin fiert fără alcool', 'Cafea de iarnă'], shopping: ['Mănuși și fulare', 'Globuri de sticlă', 'Lumânări', 'Turtă dulce', 'Ceramică', 'Lână de casă', 'Jucării de lemn'],
  }),
  quiet: ['brad', 'amfiteatru', 'medical-gradina', 'merch', 'foc', 'targ'],
  zones: [
    { slug: 'scena', name: 'Main Stage', at: onStage(0, 28), r: 25, level: 'danger', live: 'fata-scenei', area: AREAS.main },
    { slug: 'amfiteatru', name: 'Amfiteatrul Palas', at: inDome(0, 18), r: 13, level: 'busy', live: 'scena-plajei', area: AREAS.dome },
    { slug: 'targ', name: 'Târgul de iarnă', at: [-4, -85], r: 22, level: 'busy', live: 'faleza' },
    { slug: 'patinoar', name: 'Patinoarul', at: [-34, -46], r: 18, level: 'ok', live: 'curtea-cu-nuci' },
    { slug: 'poarta-sud', name: 'Poarta de Sud', at: [42, 126], r: 12, level: 'ok', live: 'intrarea-nord' },
  ],
})
