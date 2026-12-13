// Owner: Onete. Scenele planetelor din orașe: aceeași structură (podium, ecrane, boxe, regie), cu semnul fiecărei planete deasupra.
// Toate se uită spre +z și ocupă la scara 1 cât scena SATURN: 74 de unități pe lat, publicul de la z = 11.
import * as THREE from 'three'
import { seeded, type Hex, type Kit, type Role } from '../kit'
import type { Look, Model } from '../models'
import { speakers, truss } from '../nibiru/models'

const DARK = '#191424'
const STEEL = '#8a8fa8'
const WHITE = '#f6f3fa'

interface Rig {
  acts: string[]
  /** podeaua și cadrele */
  body?: Hex
  deck?: Hex
  /** a treia culoare, deschisă */
  light?: Hex
  band?: [Role, number, number][]
  fire?: boolean
  /** aripile de ecrane, pe fiecare parte */
  wings?: number
  wall?: [number, number]
  /** înălțimea turnurilor cu boxe */
  tower?: number
}
function rig(k: Kit, { accent: a, accent2: b }: Look, { acts, body = DARK, deck = '#2c2836', light = '#ffe9c8', band = [['singer', 0, 4.6], ['guitar', -5, 3], ['guitar', 5, 3], ['dj', 0, -1]], fire, wings = 3, wall = [26, 13.5], tower = 21 }: Rig) {
  const [w, h] = wall
  k.rbox(52, 2.6, 14, body, 0, 0, 0, 0.3)
  for (const y of [0.8, 1.8]) k.box(52.2, 0.22, 0.3, y > 1 ? a : b, 0, y, 7.05, { glow: true })
  k.box(51, 0.12, 13, deck, 0, 2.6, 0, { kind: 'gloss' })
  k.box(w + 3, h + 4.5, 1, body, 0, 2.6, -5.4); k.screen(w, h, 0, 5, -4.8, 0, acts)
  for (const s of [-1, 1]) {
    ;[[19.5, 15, 8.4, 0.12], [27.4, 11.4, 7.4, 0.3], [33.8, 8, 6, 0.5]].slice(0, wings).forEach(([x, high, wide, turn], i) => k.at(s * x, 0, i * 1.7, -s * turn, 1, () => {
      k.rbox(wide, high, 1, body, 0, 2.2, -1, 0.2); k.screen(wide - 0.8, high - 1, 0, 2.7, -0.42)
      k.box(wide, 0.3, 0.3, [light, a, b][i], 0, high + 2.2, -0.5, { glow: true })
    }))
    truss(k, s * 15.4, 5, tower, 1.5); speakers(k, s * 15.4, tower - 1, 6.8, tower > 18 ? 9 : 6)
    for (let i = 0; i < 4; i++) k.rbox(2.2, 1.6, 1.7, '#23203a', s * (5 + i * 2.8), 0, 8.6, 0.15)
    k.at(s * 17, 0, 34, 0, 1, () => { truss(k, 0, 0, 11, 1.4); speakers(k, 0, 10.4, 0.9, 4); k.box(4, 0.3, 0.3, a, 0, 11.2, 0.8, { glow: true }) })
    if (fire) for (const x of [9, 22]) { k.cyl(0.45, 0.55, 0.9, STEEL, s * x, 2.6, 5.6, 10); k.geo(new THREE.ConeGeometry(0.7, 4.2, 8), '#ff7a1f', s * x, 5.4, 5.6, { glow: true }); k.geo(new THREE.ConeGeometry(0.34, 2.8, 8), '#ffe27a', s * x, 4.8, 5.8, { glow: true }) }
  }
  k.rbox(6.6, 1.5, 1.6, body, 0, 2.6, -1.4, 0.2); k.box(6, 0.9, 0.1, light, 0, 2.9, -0.55, { glow: true })
  band.forEach(([role, x, z], i) => k.performer(role, x, 2.7, z, role === 'dj' ? 2.1 : 1.9, [WHITE, a, light, b][i % 4], x > 0 ? -0.25 : x < 0 ? 0.25 : 0))
  // regia
  k.at(0, 0, 44, 0, 1, () => { k.rbox(9, 0.9, 6, body); k.rbox(9.6, 0.5, 6.6, '#3a3348', 0, 5.4); for (const x of [-4, 4]) for (const z of [-2.4, 2.4]) k.cyl(0.13, 0.13, 4.8, STEEL, x, 0.7, z, 6); k.box(7, 0.7, 0.2, light, 0, 1.9, -1.4, { glow: true }) })
  ;[-24, -15, -6, 6, 15, 24].forEach((x, i) => { k.beam(x, 20, 1, i % 2 ? a : b, 78, i * 1.1, 0.07); k.light(x, 19, 2, i % 2 ? light : a, 12) })
  ;[-18, -7, 7, 18].forEach((x, i) => k.beam(x, 22, 1, i % 2 ? light : a, 100, i * 1.7, 0.004))
  k.lamp(0, 15, 20, a, 3 * Math.min(1, k.size), 80 * k.size)
  k.firework(-26, 66, -10); k.firework(0, 78, -12); k.firework(26, 68, -10)
}
const torus = (k: Kit, r: number, t: number, c: Hex, at: [number, number, number], o: { arc?: number; rx?: number; ry?: number; rz?: number; glow?: boolean } = {}) =>
  k.geo(new THREE.TorusGeometry(r, t, 8, 64, o.arc ?? Math.PI * 2), c, ...at, { rx: o.rx, ry: o.ry, rz: o.rz, glow: o.glow ?? true, kind: o.glow === false ? 'metal' : undefined })
const legs = (k: Kit, y: number) => { for (const x of [-2.6, 2.6]) k.bar([x * 1.6, 17, -4.2], [x * 0.6, y, -3.4], 0.36, STEEL, { kind: 'metal' }) }

/** JUPITER: globul uriaș cu Pata Roșie, sori concentrici în spate și cele patru luni mari pe orbită. */
const jupiterStage: Model = (k, look) => {
  rig(k, look, { acts: ['THE WEEKND', 'DUA LIPA', 'JUPITER'], fire: true, band: [['singer', 0, 4.6], ['dancer', -7, 3.4], ['dancer', 7, 3.4], ['dancer', -12, 2], ['dancer', 12, 2], ['dj', 0, -1]] })
  k.planet(11, 0, 31, -6, { color: '#e8944a', look: 'bands', ring: false, moons: 0, seed: 1 }); legs(k, 22)
  for (const [r, c, z] of [[19, '#ffe0b0', -7.4], [22.5, look.accent, -7.8], [26, look.accent2, -8.2]] as const) torus(k, r, 0.42, c, [0, 22, z], { arc: Math.PI * 1.16, rz: -0.25 })
  for (let i = 0; i < 22; i++) { const a = (i / 21) * Math.PI * 1.1 - 0.15; k.bar([Math.cos(a) * 27.5, 22 + Math.sin(a) * 27.5, -8.6], [Math.cos(a) * (i % 2 ? 31 : 34), 22 + Math.sin(a) * (i % 2 ? 31 : 34), -8.6], 0.3, i % 2 ? look.accent2 : look.accent, { glow: true }) }
  k.wheel(0, 31, -6, 0.22, (w) => [['#ffe9a8', 16, 0], ['#dfe6f2', 17.5, 1.7], ['#b9a68a', 19, 3.3], ['#8d8478', 20.5, 4.7]].forEach(([c, r, a], i) => w.ball(1.3 + (i % 2) * 0.35, c as Hex, Math.cos(a as number) * (r as number), 0, Math.sin(a as number) * (r as number), 1)), 'y')
  k.light(0, 31, 6, look.accent, 70)
}

/** Cristal de gheață, din două piramide. */
const crystal = (k: Kit, r: number, h: number, x: number, z: number, lean: number, c: Hex, lit = false) => {
  k.geo(new THREE.ConeGeometry(r, h, 5).translate(0, h / 2, 0).toNonIndexed(), c, x, 1, z, { rz: -lean, kind: 'gloss' })
  if (lit) k.geo(new THREE.ConeGeometry(r * 0.35, h * 0.8, 5).translate(0, h * 0.4, 0), '#dff6ff', x, 1, z + r * 0.75, { rz: -lean, glow: true })
}
/** NEPTUN: coroană de cristale de gheață, cu planeta prinsă între ele și zăpadă pe margini. */
const neptuneStage: Model = (k, look) => {
  rig(k, look, { acts: ['SMILEY', 'INNA', 'IRINA RIMES', 'NEPTUN'], light: '#e6f7ff', body: '#16213c', deck: '#bfe4f7' })
  ;[[0.02, 5, 27, 0], [-9, 5, 31, -0.2], [9, 5, 31, 0.2], [-17, 5, 27, -0.36], [17, 5, 27, 0.36], [-25, 4.6, 22, -0.5], [25, 4.6, 22, 0.5], [-32, 4, 16, -0.66], [32, 4, 16, 0.66]].forEach(([x, r, h, lean], i) => crystal(k, r, h, x, Math.abs(x) < 20 ? -11.2 : -8.4, lean, i % 3 ? '#9fdcf8' : '#cdb9ff', true))
  for (const s of [-1, 1]) for (const [x, r, h] of [[38, 2, 8], [41.5, 1.4, 5], [35.6, 1.2, 4]]) crystal(k, r, h, s * x, 2, s * 0.2, '#b8e8fb', true)
  k.planet(7, 0, 34, -10, { color: '#6db9ff', look: 'ice', ring: false, moons: 1, seed: 4 })
  torus(k, 10.5, 0.3, '#e6f7ff', [0, 34, -10], { rx: 1.35, rz: 0.2 }); torus(k, 12, 0.16, look.accent2, [0, 34, -10], { rx: 1.35, rz: 0.2 })
  for (const x of [-22, -8, 8, 22]) k.rbox(9, 0.5, 2, '#ffffff', x, 2.5, 6.2, 0.24)
  k.light(0, 34, 0, '#bfeaff', 60)
}

/** Bolovan roșu. */
const boulder = (k: Kit, r: number, x: number, y: number, z: number, c: Hex, seed: number) => k.geo(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.8 + (seed % 3) * 0.12, 0.9).rotateY(seed).toNonIndexed(), c, x, y, z)
/** MARTE: scoica albă a Teatrului de Vară, între stânci roșii, cu planeta roșie răsărind deasupra ei. */
const marsStage: Model = (k, look) => {
  // scoica adevărată: boltă albă, deschisă spre public
  for (let i = 0; i < 6; i++) k.geo(new THREE.CylinderGeometry(25 - i * 2.1, 26.2 - i * 2.1, 3.4, 44, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), i % 2 ? '#efe4d8' : '#ffffff', 0, 1.6, 5.4 - i * 3.2, { kind: 'gloss' })
  // treptele dintre arcuri și fundul scoicii, ca bolta să fie închisă și din spate
  for (let i = 0; i < 5; i++) for (const ry of [0, Math.PI]) k.geo(new THREE.RingGeometry(22.8 - i * 2.1, 26.2 - i * 2.1, 44, 1, 0, Math.PI), '#e8dccf', 0, 1.6, 3.75 - i * 3.2, { ry })
  for (const ry of [0, Math.PI]) k.geo(new THREE.CircleGeometry(15.8, 40, 0, Math.PI), ry ? '#e8dccf' : '#3a1f28', 0, 1.6, -12.2 - (ry ? 0.05 : 0), { ry })
  torus(k, 25.4, 0.4, look.accent, [0, 1.6, 7.2], { arc: Math.PI }); torus(k, 26.6, 0.18, look.accent2, [0, 1.6, 7], { arc: Math.PI })
  rig(k, look, { acts: ['PHOENIX', 'MARTE'], body: '#2a1520', deck: '#6a4438', light: '#ffd9a8', wings: 0, wall: [16.5, 8.2], tower: 16.5, band: [['singer', 0, 4.8], ['guitar', -5.6, 3.6], ['guitar', 5.6, 3.6], ['guitar', -10, 1.4], ['dj', 0, -1]] })
  const rand = seeded(12)
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const r = 2 + rand() * 3.4; boulder(k, r, s * (28 + rand() * 11), r * 0.4 + (i < 4 ? i * 2.2 : 0), -11 + rand() * 7, ['#a8432c', '#c25a38', '#8a3424', '#d06a44'][i % 4], i) }
  for (const s of [-1, 1]) { k.at(s * 31, 0, 4, -s * 0.35, 1, () => { k.rbox(9, 13, 1, '#2a1520', 0, 4, 0, 0.2); k.screen(8, 12, 0, 4.5, 0.58) }); k.light(s * 32, 6, 3, look.accent, 22) }
  k.planet(7.6, 0, 35, -9, { color: '#ef5b3f', look: 'rock', ring: false, moons: 2, seed: 3 })
  k.light(0, 35, 0, look.accent, 60)
}

/** VENUS: o scoică de petale aurii, ca la nașterea zeiței, cu planeta drept perlă. */
const venusStage: Model = (k, look) => {
  rig(k, look, { acts: ['BILLIE EILISH', 'VENUS'], body: '#33203a', deck: '#e9b7a0', light: '#fff0d0' })
  for (let i = 0; i < 11; i++) {
    const a = (i / 10 - 0.5) * 2.5
    const long = 30 - Math.abs(i - 5) * 1.5
    const tip: [number, number, number] = [Math.sin(a) * long, 4 + Math.cos(a) * long, -9]
    k.geo(new THREE.SphereGeometry(1, 18, 12).scale(3.9, long / 2, 0.8), i % 2 ? '#ffb9a0' : '#ffd79a', tip[0] / 2, 4 + (tip[1] - 4) / 2, -8.6 - (i % 2) * 0.5, { rz: -a, kind: 'gloss' })
    k.bar([Math.sin(a) * 5, 4 + Math.cos(a) * 5, -7.7], [tip[0] * 0.97, 4 + (tip[1] - 4) * 0.97, -7.9], 0.16, i % 2 ? look.accent2 : look.accent, { glow: true })
    k.ball(0.8, '#fff0d0', tip[0], tip[1], -8.4, 1, { glow: true }); k.light(tip[0], tip[1], -8, i % 2 ? look.accent2 : look.accent, 12)
  }
  k.planet(6, 0, 26.5, -5.4, { color: '#f0c36b', look: 'swirl', ring: false, moons: 0, seed: 7 }); legs(k, 21)
  k.light(0, 26, 2, '#ffe2a0', 60)
}

/** MERCUR: mică și aproape de public. Discul de crom și inelele înclinate ale orbitei celei mai scurte. */
const mercuryStage: Model = (k, look) => {
  rig(k, look, { acts: ['ALTERNOSFERA', 'MERCUR'], body: '#23252f', deck: '#8d93a4', light: '#fff2d8', wings: 1, wall: [28, 14], band: [['singer', 0, 4.8], ['guitar', -5.6, 3.4], ['guitar', 5.6, 3.4], ['dj', 0, -1]] })
  k.planet(6, 0, 30, -5, { color: '#b6b0a8', look: 'rock', ring: false, moons: 0, seed: 8 }); legs(k, 25)
  torus(k, 8.6, 0.7, '#d7dbe6', [0, 30, -5], { glow: false, rx: 1.2, rz: 0.35 }); torus(k, 9.7, 0.2, look.accent, [0, 30, -5], { rx: 1.2, rz: 0.35 })
  torus(k, 11, 0.36, '#b9bfd0', [0, 30, -5], { glow: false, rx: 1.75, rz: -0.3 }); torus(k, 11.8, 0.16, look.accent2, [0, 30, -5], { rx: 1.75, rz: -0.3 })
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.rbox(1.1, 16 - i * 2.2, 1.1, i % 2 ? '#c9cede' : '#9aa1b8', s * (25.5 + i * 2.1), 1, -3 + i * 0.9, 0.3, { kind: 'gloss' })
  k.light(0, 30, 2, look.accent, 50)
}

/** TERRA: globul verde-albastru într-un arc viu de frunze și flori, pe podium de lemn. */
const terraStage: Model = (k, look) => {
  rig(k, look, { acts: ['THEO ROSE', 'ALEX VELEA', 'TERRA'], body: '#1c3328', deck: '#a87a4e', light: '#f0ffd8', band: [['singer', -3, 4.6], ['singer', 3, 4.6], ['dancer', -9, 3], ['dancer', 9, 3], ['dj', 0, -1]] })
  const rand = seeded(22)
  const [G, P] = [['#3f9a58', '#5cb85f', '#2f7f4c', '#8fce5a'], ['#ff8fc0', '#ffe27a', '#ffffff', '#ff7a6a']]
  for (let i = 0; i <= 30; i++) {
    const a = (i / 30) * Math.PI
    const [x, y] = [Math.cos(a) * 25, 3 + Math.sin(a) * 25]
    k.as('leaf', () => k.geo(new THREE.IcosahedronGeometry(2.3 + rand() * 1.5, 1), G[i % 4], x, y, -7 + rand() * 2))
    for (let j = 0; j < 3; j++) k.ball(0.55, P[(i + j) % 4], x + (rand() - 0.5) * 4, y + (rand() - 0.5) * 4, -4.4 + rand(), 0, { glow: j === 0 })
    if (i % 3 === 0) k.light(x, y, -4, i % 2 ? look.accent : '#fff0a8', 11)
  }
  k.planet(8, 0, 33, -5, { color: '#4ade80', look: 'swirl', ring: false, moons: 1, seed: 6 }); legs(k, 25)
  torus(k, 12, 0.2, '#bfffd8', [0, 33, -5], { rx: 1.3, rz: 0.4 })
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.as('leaf', () => k.geo(new THREE.IcosahedronGeometry(1.7, 1), G[i % 4], s * (16.4 + i * 2.3), 0.9, 8.4))
  k.light(0, 33, 4, look.accent, 60)
}

/** URANUS: planeta culcată pe o parte, cu inelele în picioare, peste flăcări de rock. */
const uranusStage: Model = (k, look) => {
  rig(k, look, { acts: ['IRIS', 'CARGO', 'VITA DE VIE', 'URANUS'], wings: 2, body: '#14222e', deck: '#2c4a52', light: '#e0fffa', fire: true })
  k.planet(7.4, 0, 33, -4, { color: '#5eead4', look: 'ice', ring: false, moons: 0, seed: 5 }); legs(k, 25)
  ;[[12, 0.55, '#d8fff8'], [14, 0.25, look.accent], [15.6, 0.4, look.accent2], [17, 0.16, '#e0fffa']].forEach(([r, t, c]) => torus(k, r as number, t as number, c as Hex, [0, 33, -4], { ry: 0.62, rz: 0.12 }))
  for (const s of [-1, 1]) {
    // aripi ca două chitare încrucișate
    for (let i = 0; i < 6; i++) k.bar([s * (14 + i * 2.2), 2.6, -6.6], [s * (17 + i * 2.9), 25 - i * 2.2, -7.4], 0.5, i % 2 ? '#2c4a52' : '#3f6a74', { kind: 'metal' })
    for (let i = 0; i < 6; i++) { k.ball(0.6, look.accent, s * (17 + i * 2.9), 25.4 - i * 2.2, -7.4, 0, { glow: true }); k.light(s * (17 + i * 2.9), 25.4 - i * 2.2, -7.4, look.accent, 11) }
  }
  k.light(0, 33, 3, look.accent, 60)
}

/** Scena mică dintr-un oraș: podium rotund, arc luminos și planeta în miniatură. Publicul de la z = 6. */
const smallStage: Model = (k, look) => {
  const g = look.globe!
  k.cyl(8.4, 8.8, 1.5, DARK, 0, 0, 0, 40); torus(k, 8.5, 0.18, look.accent, [0, 1.4, 0], { rx: Math.PI / 2 })
  k.rbox(13, 7.4, 0.8, DARK, 0, 1.5, -5.2, 0.2); k.screen(12, 6.4, 0, 2, -4.7, 0, [g.name])
  for (const [r, c] of [[8.6, look.accent], [9.6, look.accent2]] as const) { torus(k, r, 0.24, c, [0, 1.5, -4.4], { arc: Math.PI }); for (const s of [-r, r]) k.bar([s, 0, -4.4], [s, 1.5, -4.4], 0.24, c, { glow: true }) }
  k.planet(2, 0, 13.4, -4.4, { color: g.color, look: g.look, ring: !!g.ring, moons: 0, seed: 5 })
  for (const s of [-1, 1]) { truss(k, s * 10.4, -0.6, 9, 1.1); speakers(k, s * 10.4, 8, 1.2, 4); k.beam(s * 6, 9, -3, s > 0 ? look.accent : look.accent2, 34, s, 0.08) }
  k.performer('singer', 0, 1.5, 3.2, 1.5, WHITE); k.performer('guitar', -3.2, 1.5, 1.6, 1.5, look.accent, 0.3); k.performer('guitar', 3.2, 1.5, 1.6, 1.5, look.accent2, -0.3)
  k.light(0, 6, 0, look.accent, 34); k.lamp(0, 8, 8, look.accent, 2, 30)
}

export const STAGE_MODELS = { jupiterStage, neptuneStage, marsStage, venusStage, mercuryStage, terraStage, uranusStage, smallStage }
