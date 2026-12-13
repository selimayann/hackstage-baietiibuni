// Owner: Onete. Reperele NIBIRU, desenate de noi după planul real al locului. Siglele partenerilor vin din logos.ts.
import * as THREE from 'three'
import { seeded, type Hex, type Kit } from '../kit'
import type { Look, Model } from '../models'
import { brandColor, hasLogo } from './logos'
import { ON_SCREEN } from './program'

const DARK = '#191527'
const STEEL = '#6a6f8c'
const PINK = '#ff4fa3'
const VIOLET = '#7c3aed'
const GOLD = '#ffc53d'
const WHITE = '#f6f3fa'
const WOOD = '#9a6a3c'

const ring = (k: Kit, r: number, tube: number, color: Hex, x: number, y: number, z: number, glow = true, seg = 64) => k.geo(new THREE.TorusGeometry(r, tube, 10, seg), color, x, y, z, { glow })
/** Grindă de scenă: patru țevi și zăbrele în zigzag. */
const truss = (k: Kit, x: number, z: number, h: number, w = 1.3) => k.as('metal', () => {
  const c = '#aab0c8'
  const e = w / 2
  for (const a of [-e, e]) for (const b of [-e, e]) k.bar([x + a, 0, z + b], [x + a, h, z + b], 0.11, c)
  const step = Math.max(1.6, w * 1.3)
  for (let y = 0, s = 1; y < h - 0.5; y += step, s = -s) {
    const top = Math.min(h, y + step)
    for (const b of [-e, e]) k.bar([x - e * s, y, z + b], [x + e * s, top, z + b], 0.07, c)
    for (const a of [-e, e]) k.bar([x + a, y, z - e * s], [x + a, top, z + e * s], 0.07, c)
  }
})
/** Tobele, cu toboșarul în spate. */
const drums = (k: Kit, x: number, y: number, z: number, scale: number, ry = 0) => k.at(x, y, z, ry, scale, () => {
  k.rbox(4, 0.4, 3, '#2b2544', 0, 0, 0, 0.1)
  k.geo(new THREE.CylinderGeometry(0.75, 0.75, 0.8, 18).rotateX(Math.PI / 2), '#f6f3fa', 0, 1.1, 0.6)
  for (const [a, b, r] of [[-1, 0.3, 0.42], [1, 0.3, 0.42], [-0.45, 0.2, 0.34], [0.45, 0.2, 0.34]]) k.cyl(r, r, 0.5, PINK, a, 1.5, b, 14)
  for (const a of [-1.5, 1.5]) { k.cyl(0.04, 0.04, 2.2, STEEL, a, 0.4, 0.5, 6); k.cyl(0.6, 0.6, 0.05, GOLD, a, 2.5, 0.5, 16) }
  k.performer('dj', 0, 0.5, -0.8, 1, '#f6f3fa')
})
/** Șir de boxe atârnate, curbat ca o banană. */
const speakers = (k: Kit, x: number, top: number, z: number, n: number) => {
  for (let i = 0; i < n; i++) k.rbox(2.5, 1.15, 1.9, '#23203a', x, top - i * 1.22, z - (i / n) ** 2 * 1.6, 0.15, { rx: (i / n) * 0.45 })
}
/** Acoperiș boltit de scenă, lat de `w`, cu înălțimea `rise`. Întoarce raza și unghiul, pentru muchiile luminoase. */
const vault = (k: Kit, w: number, rise: number, depth: number, y: number, z: number, color: Hex) => {
  const r = (w * w / 4 + rise * rise) / (2 * rise)
  const a = Math.asin(w / 2 / r)
  for (const d of [0, 0.9]) k.geo(new THREE.CylinderGeometry(r - d, r - d, depth, 48, 1, true, Math.PI - a, a * 2).rotateX(Math.PI / 2), color, 0, y + rise - r, z, { kind: 'gloss' })
  return (at: number, tube: number, c: Hex, glow = true, off = 0.2) => k.geo(new THREE.TorusGeometry(r + off, tube, 8, 56, a * 2).rotateZ(Math.PI / 2 - a), c, 0, y + rise - r, at, { glow, kind: glow ? 'plain' : 'metal' })
}
/** Dom geodezic. */
const geodesic = (k: Kit, r: number, color: Hex, line: Hex, x = 0, z = 0) => {
  const g = new THREE.IcosahedronGeometry(r, 2)
  g.scale(1, 0.86, 1)
  k.geo(g, color, x, r * 0.18, z)
  const edges = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(r * 1.01, 1)).attributes.position
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < edges.count; i += 2) {
    a.fromBufferAttribute(edges, i); b.fromBufferAttribute(edges, i + 1)
    if (a.y < -0.1 && b.y < -0.1) continue
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const tube = new THREE.CylinderGeometry(0.1, 0.1, a.distanceTo(b), 4)
    tube.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
    k.geo(tube, line, x + mid.x, r * 0.18 + mid.y * 0.86, z + mid.z)
  }
}

/** NIBIRU Arena: cea mai mare scenă. Boltă luminoasă, portal rotund cu planeta, pereți LED cu artiștii, boxe, lasere și artificii. */
const arena: Model = (k) => {
  const black = '#16121f'
  k.rbox(58, 2.6, 18, black, 0, 0, 0, 0.3)
  for (const y of [0.5, 1.3, 2.1]) k.box(58.2, 0.18, 0.3, y > 2 ? GOLD : PINK, 0, y, 9, { glow: true })
  k.as('gloss', () => k.box(57, 0.12, 17.4, '#2a2440', 0, 2.6, 0))
  k.box(58, 33, 1, black, 0, 1, -8)
  // portalul rotund
  k.geo(new THREE.CylinderGeometry(11.6, 11.6, 1.6, 64, 1, true).rotateX(Math.PI / 2), '#2b1a4a', 0, 16, -6.2, { kind: 'metal' })
  ring(k, 11.8, 0.55, GOLD, 0, 16, -5.2)
  ring(k, 10.6, 0.22, PINK, 0, 16, -5.2)
  for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; k.ball(0.32, i % 3 ? '#ffe9b8' : PINK, Math.cos(a) * 13, 16 + Math.sin(a) * 13, -5.6, 0, { glow: true }) }
  k.screen(21, 19, 0, 6.5, -6.6, 0, ON_SCREEN.arena)
  // pereții LED în trepte
  for (const s of [-1, 1]) {
    ;[[14.8, 5.6, 25], [20.4, 4.6, 21], [25.4, 4.6, 16]].forEach(([x, w, h], i) => {
      k.box(w + 0.5, h + 0.6, 0.7, '#0b0912', s * x, 2.6, -6.6 + i * 1.1)
      k.screen(w, h, s * x, 2.9, -6.2 + i * 1.1)
    })
    // scările aurii
    for (let i = 0; i < 7; i++) k.box(5.4, 0.9, 1.1, i % 2 ? '#b8842a' : GOLD, s * 9.6, 2.6 + i * 0.75, 2 - i * 1, { kind: 'metal' })
    for (let i = 0; i < 7; i++) k.box(5.4, 0.12, 0.14, '#fff1c4', s * 9.6, 3.5 + i * 0.75, 2.56 - i * 1, { glow: true })
    for (const z of [-7, 8]) truss(k, s * 28.4, z, 33, 2)
    speakers(k, s * 25.6, 28, 9.4, 11)
    // aripile cu ecranele mari
    k.at(s * 40, 0, 4.5, -s * 0.36, 1, () => {
      k.rbox(23, 19, 1.2, black, 0, 2.2, 0, 0.3)
      k.screen(21.4, 12.6, 0, 7, 0.75, 0, ON_SCREEN.arena)
      k.box(21.4, 3, 0.2, '#0b0912', 0, 3, 0.65)
      for (let i = 0; i < 9; i++) k.ball(0.5, i % 2 ? GOLD : '#fff6e0', i * 2.4 - 9.6, 4.5, 0.9, 0, { glow: true })
      for (const y of [2, 21.2]) k.box(23.2, 0.3, 0.3, y > 9 ? PINK : GOLD, 0, y, 0.8, { glow: true })
      for (const x of [-11, 11]) truss(k, x, -1.6, 23, 1.5)
      k.sign('NIBIRU', 15, 4.4, 0, 9.6, -0.72, '#2a1650', '#ffffff', Math.PI)
      for (const y of [5, 17]) k.box(20, 0.3, 0.2, y > 9 ? PINK : VIOLET, 0, y, -0.75, { glow: true })
      k.bar([-11, 23, -1.6], [11, 23, -1.6], 0.35, '#aab0c8', { kind: 'metal' })
    })
    // blocurile de bas și gardul
    for (let i = 0; i < 6; i++) k.rbox(2.3, 1.7, 1.8, '#23203a', s * (5.6 + i * 3.4), 0, 11.4, 0.15)
    // turnurile de sunet din public
    k.at(s * 21, 0, 37, 0, 1, () => { truss(k, 0, 0, 13, 1.6); speakers(k, 0, 12, 1, 5); k.box(4.6, 0.3, 0.3, PINK, 0, 13.2, 0.9, { glow: true }); k.light(0, 13, 1, PINK, 8) })
  }
  // bolta
  const edge = vault(k, 62, 8.5, 20, 30, 0.5, '#241b3d')
  edge(10.6, 0.45, PINK); edge(10.9, 0.2, GOLD, true, -1.5); edge(-9.8, 0.45, '#8b5cf6'); edge(4, 0.22, '#8b5cf6'); edge(-3, 0.22, '#8b5cf6')
  for (const z of [3, 8]) { k.bar([-29, 28.6, z], [29, 28.6, z], 0.3, '#aab0c8', { kind: 'metal' }); for (let i = -9; i <= 9; i++) k.cyl(0.3, 0.55, 1, '#37324f', i * 3, 27.3, z, 8) }
  // coroana: planeta NIBIRU deasupra bolții
  k.at(0, 45.5, 3, 0, 1, () => {
    k.ball(4.6, '#b13cff', 0, 0, 0, 2, { glow: true })
    k.geo(new THREE.TorusGeometry(7.6, 0.45, 8, 64).rotateX(1.25), PINK, 0, 0, 0, { rz: 0.35, glow: true })
    k.geo(new THREE.TorusGeometry(9, 0.2, 8, 64).rotateX(1.25), GOLD, 0, 0, 0, { rz: 0.35, glow: true })
    k.light(0, 0, 0, '#c45bff', 46)
  })
  k.rbox(34, 5, 1, black, 0, 34.8, 10.9, 0.3)
  k.sign('NIBIRU ARENA', 32, 4.4, 0, 35.1, 11.5, black)
  // spatele, văzut dinspre sat: schelă, ecran și firmă
  k.screen(34, 13, 0, 8, -8.7, Math.PI, ON_SCREEN.arena)
  k.sign('NIBIRU ARENA', 32, 4.6, 0, 23.6, -8.8, black, '#ffffff', Math.PI)
  for (const x of [-26, -20, 20, 26]) truss(k, x, -10, 27, 1.5)
  for (const [x, c] of [[-30, VIOLET], [-37, '#e8e6f0'], [30, PINK], [37, '#e8e6f0']] as const) { k.rbox(4, 4.2, 11, c, x, 0.8, -17, 0.3); for (const z of [-21, -13]) k.geo(new THREE.CylinderGeometry(0.8, 0.8, 4.2, 14).rotateZ(Math.PI / 2), '#15131c', x, 0.8, z) }
  // pasarela și scena mică
  k.rbox(4.4, 2.2, 17, black, 0, 0, 16, 0.2)
  for (const s of [-1, 1]) k.box(0.2, 0.25, 17, PINK, s * 2.3, 1.9, 16, { glow: true })
  k.cyl(5, 5, 2.2, black, 0, 0, 25, 40)
  k.geo(new THREE.TorusGeometry(5.1, 0.2, 8, 48).rotateX(Math.PI / 2), PINK, 0, 2.1, 25, { glow: true })
  // artistul, dansatorii și DJ-ul
  k.performer('singer', 0, 2.2, 25, 2.1, '#ff4fa3')
  ;[-7.5, -4.2, 4.2, 7.5].forEach((x, i) => k.performer('dancer', x, 2.7, 5.4 + (i % 3) * 0.8, 1.8, i % 2 ? '#5ad8f2' : '#f6f3fa', i * 0.2 - 0.3))
  k.performer('guitar', -13.5, 2.7, 3.6, 1.9, '#2b2544', 0.3); k.performer('guitar', 13.5, 2.7, 3.6, 1.9, '#c8202f', -0.3)
  k.performer('dj', 0, 5, -2.6, 2, '#d6ff3d')
  k.rbox(8, 2.4, 3, black, 0, 2.6, -2.6, 0.2)
  k.rbox(7.4, 2.6, 1.2, '#2b1a4a', 0, 5, -0.8, 0.2); k.box(7, 0.3, 0.2, '#7ee2ff', 0, 6.2, -0.15, { glow: true })
  for (const x of [-2.2, 2.2]) k.cyl(0.8, 0.8, 0.12, '#7ee2ff', x, 7.6, -0.8, 20, { glow: true })
  // regia
  k.at(0, 0, 45, 0, 1, () => { k.rbox(9, 1, 6, black); k.rbox(9.6, 0.5, 6.6, '#2b2544', 0, 5.6); for (const x of [-4.2, 4.2]) for (const z of [-2.6, 2.6]) k.cyl(0.14, 0.14, 5, STEEL, x, 0.8, z, 8); k.box(7, 0.8, 0.2, '#7ee2ff', 0, 2, -1.4, { glow: true }) })
  ;[-27, -21, -15, -9, 9, 15, 21, 27].forEach((x, i) => { k.beam(x, 30, 9, i % 2 ? PINK : '#9d6bff', 74, i * 1.1, 0.07); k.light(x, 29, 10, i % 2 ? PINK : GOLD, 12) })
  ;[-18, -6, 6, 18].forEach((x, i) => { k.beam(x, 34, 8, i % 2 ? '#7ee2ff' : '#7dffb0', 95, i * 1.7, 0.004); k.beam(x, 34, 8, i % 2 ? '#7dffb0' : '#ff4fa3', 95, i * 1.7 + 0.5, 0.004) })
  k.light(0, 16, -3, VIOLET, 60)
  k.lamp(0, 15, 20, '#ff5ab8', 3.4, 72)
  k.lamp(0, 12, -24, '#8b5cf6', 1.5, 50)
  k.firework(-22, 72, -14); k.firework(22, 78, -14)
}

/** Platforma VIP de lângă arenă, pe două niveluri. */
const vip: Model = (k) => {
  const rail = (w: number, d: number, y: number, z: number) => k.as('metal', () => { for (const h of [0.6, 1.2]) { for (const s of [-1, 1]) { k.bar([-w / 2, y + h, z + s * d / 2], [w / 2, y + h, z + s * d / 2], 0.06, GOLD); k.bar([s * w / 2, y + h, z - d / 2], [s * w / 2, y + h, z + d / 2], 0.06, GOLD) } } })
  k.rbox(12, 3.4, 15, '#3a1f5c', 0, 0, 0, 0.4)
  k.box(12.1, 0.25, 15.1, PINK, 0, 3.1, 0, { glow: true })
  k.as('wood', () => k.box(11.6, 0.14, 14.6, '#b98a5e', 0, 3.4))
  rail(11.4, 14.4, 3.4, 0)
  k.rbox(9, 3, 8.6, '#4b2a73', 0, 3.5, -2.6, 0.3)
  k.box(9.1, 0.25, 8.7, GOLD, 0, 6.2, -2.6, { glow: true })
  rail(8.6, 8.2, 6.5, -2.6)
  for (const x of [-2.4, 2.4]) for (const z of [-4.4, -1.2]) { k.cyl(0.7, 0.7, 0.8, WHITE, x, 6.5, z, 16); k.rbox(2.6, 0.7, 0.9, PINK, x, 6.5, z - 1.2, 0.25); k.rbox(2.6, 1.2, 0.3, PINK, x, 6.5, z - 1.7, 0.14) }
  for (const x of [-3.6, 0, 3.6]) { k.rbox(2.6, 0.8, 1.2, GOLD, x, 3.5, 5.4, 0.25); k.cyl(0.1, 0.1, 3.4, WHITE, x, 3.5, 4, 8); k.cyl(0.1, 2, 0.9, x ? PINK : WHITE, x, 6.7, 4, 16) }
  k.sign('VIP', 4, 1.8, 0, 1, 7.6, '#3a1f5c', '#ffd27a')
  k.light(0, 8, 0, PINK, 18)
}

/** Castelul violet, cu arcuri, turnuri și planeta în vârf. La NIBIRU e Central Stage, la Beach, Please! e The Essence. */
export const castleStage = (title: string): Model => (k) => {
  k.rbox(50, 2.2, 16, DARK, 0, 0, 0, 0.3)
  for (const y of [0.8, 1.8]) k.box(50.1, 0.2, 0.3, y > 1 ? PINK : '#8ea0ff', 0, y, 8, { glow: true })
  k.box(34, 22, 0.8, '#1b1630', 0, 2, -6)
  k.screen(24, 14, 0, 3, -5.2, 0, ON_SCREEN.central)
  // arcurile, unul în altul
  for (const [r, tube, c, z, glow] of [[18.5, 1.3, '#5f6cc0', 1, false], [16.6, 0.4, PINK, 2, true], [15.4, 1, '#8f7be0', 0, false], [14.2, 0.35, '#8ea0ff', 1, true], [13.2, 0.8, '#b79bff', -2, false]] as const) k.geo(new THREE.TorusGeometry(r, tube, 12, 60, Math.PI), c, 0, 2.2, z, { glow, kind: 'gloss' })
  for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; k.ball(0.36, i % 2 ? '#fff1c4' : PINK, Math.cos(a) * 18.5, 2.2 + Math.sin(a) * 18.5, 2.5, 0, { glow: true }) }
  // razele din spate
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; k.bar([Math.cos(a) * 20, 2 + Math.sin(a) * 20, -5], [Math.cos(a) * (i % 2 ? 25 : 29), 2 + Math.sin(a) * (i % 2 ? 25 : 29), -5], 0.4, i % 2 ? PINK : '#8ea0ff', { glow: true }) }
  k.ball(4, '#b13cff', 0, 29.4, 1, 2, { glow: true })
  k.geo(new THREE.TorusGeometry(6.4, 0.38, 8, 56).rotateX(1.3), PINK, 0, 29.4, 1, { rz: 0.3, glow: true })
  for (const s of [-1, 1]) {
    for (const [x, h, r] of [[20.6, 21, 2.2], [25, 16, 1.9], [28.6, 11.5, 1.5]]) {
      k.cyl(r, r * 1.12, h, '#5f6cc0', s * x, 0, 1, 24)
      k.cyl(r * 1.25, r * 1.1, 1, '#8ea0ff', s * x, h - 0.4, 1, 24)
      k.cyl(0.02, r * 1.35, r * 2.2, '#7c3aed', s * x, h + 0.5, 1, 24, { kind: 'gloss' })
      k.ball(0.5, GOLD, s * x, h + r * 2.2 + 0.7, 1, 1, { glow: true })
      for (let y = 4; y < h - 2; y += 4) k.rbox(0.9, 1.8, 0.4, '#ffd98a', s * x, y, 1 + r * 1.02, 0.18, { glow: true })
      k.light(s * x, h + r * 2, 1, '#b79bff', 12)
    }
    k.at(s * 34, 0, 4, -s * 0.3, 1, () => { k.rbox(11, 12, 1, DARK, 0, 1.4, 0, 0.25); k.screen(10, 8.6, 0, 3.8, 0.65, 0, ON_SCREEN.central); k.box(11, 0.25, 0.3, PINK, 0, 13.2, 0.5, { glow: true }); for (const x of [-5, 5]) truss(k, x, -1.2, 14) })
    speakers(k, s * 16.6, 18, 7.2, 8)
  }
  k.performer('singer', 0, 2.2, 5.6, 2, '#ffd84a')
  for (const [i, x] of [-9.5, -5.5, 5.5, 9.5].entries()) k.performer(i % 3 ? 'dancer' : 'guitar', x, 2.2, 3 + (i % 2) * 1.4, 1.75, ['#2b2544', '#ff4fa3', '#5ad8f2', '#c8202f'][i])
  drums(k, 0, 2.2, -1.6, 1.7)
  k.sign(title, 26, 3, 0, 22.2, 1, '#2a1650')
  for (const x of [-13, -6, 6, 13]) k.beam(x, 17, 4, x % 4 ? PINK : '#8ea0ff', 60, x, 0.07)
  for (const x of [-9, 9]) { k.beam(x, 18, 4, '#7ee2ff', 75, x, 0.004); k.beam(x, 18, 4, '#7dffb0', 75, x + 0.6, 0.004) }
  k.light(0, 12, 2, PINK, 46)
  k.lamp(0, 12, 16, '#b06bff', 2.8, 60)
}

const centralStage = castleStage('NIBIRU CENTRAL STAGE')

/** Berăria NIBIRU: mese lungi sub beculețe, remorci cu bere pe margini și scenă mică. */
const beerGarden: Model = (k) => {
  k.as('wood', () => {
    k.box(27, 0.25, 31, '#a5713f')
    for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) {
      const [x, z] = [c * 4.7 - 9.4, r * 3 - 11.5]
      k.box(3.6, 0.16, 1, '#e0b070', x, 1.2, z)
      for (const s of [-1, 1]) { k.box(3.6, 0.14, 0.4, '#c08a4c', x, 0.75, z + s * 0.95); k.box(0.14, 1, 1.6, '#7a5230', x + s * 1.4, 0.25, z) }
    }
  })
  for (let i = 0; i < 26; i++) k.cyl(0.13, 0.11, 0.35, i % 4 ? GOLD : '#fff6e0', ((i * 37) % 22) - 11 + ((i * 7) % 3) * 0.3, 1.36, Math.floor(i / 4) * 3 - 11.4, 8, { glow: i % 4 > 0 })
  for (let r = 0; r < 6; r++) for (let i = 0; i <= 20; i++) {
    const [x, z] = [i * 1.26 - 12.6, r * 5.4 - 13.4]
    k.ball(0.19, '#ffd98a', x, 6.4 - Math.sin(((i % 5) / 5) * Math.PI) * 1, z, 0, { glow: true })
    if (i % 5 === 0) { k.cyl(0.1, 0.13, 6.5, WOOD, x, 0, z, 8); k.light(x, 6, z, '#ffc861', 6) }
  }
  ;[['ursus-beer-station', '#b3202c'], ['tuborg', '#2f7a3a'], ['ursus-cooler', '#b3202c'], ['ursus-remix', '#8f1a28']].forEach(([slug, c], i) => {
    const s = i % 2 ? 1 : -1
    k.at(s * 15.6, 0, i < 2 ? -9 : 1.5, -s * Math.PI / 2, 1, () => {
      k.rbox(8, 3.5, 3.4, c, 0, 0.7, 0, 0.4, { kind: 'gloss' })
      k.rbox(6.4, 1.6, 0.3, '#ffe2a6', 0, 1.9, 1.65, 0.1, { glow: true })
      k.box(7, 0.2, 1.2, WOOD, 0, 1.7, 2.2)
      for (const x of [-2.4, 2.4]) k.geo(new THREE.CylinderGeometry(0.6, 0.6, 3.5, 14).rotateX(Math.PI / 2), '#15131c', x, 0.6, 0)
      k.rbox(3.4, 3.4, 0.4, WHITE, 0, 4.2, 1.2, 0.15)
      k.logo(slug, 3, 0, 4.4, 1.45)
    })
  })
  k.rbox(20, 1.2, 6, DARK, 0, 0.2, 15, 0.2)
  k.box(20, 9, 0.6, DARK, 0, 1.2, 17.8)
  k.screen(16, 6.4, 0, 2.6, 17.4, Math.PI, ON_SCREEN.berarie)
  k.as('wood', () => k.box(20.2, 9.2, 0.3, '#8a5a34', 0, 1.2, 18.2))
  const edge = vault(k, 22, 3, 7.4, 10, 15, '#8f1a28')
  edge(11.2, 0.22, GOLD); edge(18.8, 0.22, GOLD)
  for (const s of [-1, 1]) { truss(k, s * 10, 12, 10.4); speakers(k, s * 8, 9, 11.4, 4) }
  k.rbox(19, 3, 0.5, '#b3202c', 0, 13.1, 11.3, 0.2)
  k.sign('BERĂRIA NIBIRU', 18, 2.6, 0, 13.3, 11, '#b3202c', '#ffffff', Math.PI)
  k.performer('singer', 0, 1.4, 13.2, 1.5, '#ffd84a', Math.PI); k.performer('guitar', -4.6, 1.4, 14.2, 1.5, '#2f5bd6', Math.PI + 0.3); k.performer('guitar', 4.6, 1.4, 14.2, 1.5, '#f6f3fa', Math.PI - 0.3)
  drums(k, 0, 1.4, 15.8, 1.2, Math.PI)
  k.light(0, 5, 12, '#ff8a3d', 28)
  k.lamp(0, 8, 2, '#ffb056', 2, 34)
}

/** Space Theater: scoica scenei, deschisă spre gradenele rotunde din fața ei, ca în planul oficial. */
const spaceTheater: Model = (k) => {
  // curtea pavată și gradenele, pe cercuri în jurul scenei
  k.as('paving', () => k.geo(new THREE.CircleGeometry(19.4, 48, -0.92, 1.84).rotateX(-Math.PI / 2), '#ecd9b0', -4, 0.24, 0))
  for (let r = 0; r < 5; r++) {
    const [radius, rise] = [10.6 + r * 1.75, 0.35 + r * 0.42]
    const arc = new THREE.Shape()
    arc.absarc(0, 0, radius + 0.75, -0.82, 0.82, false)
    arc.absarc(0, 0, radius - 0.75, 0.82, -0.82, true)
    k.geo(new THREE.ExtrudeGeometry(arc, { depth: rise, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2), r % 2 ? '#cdbfe6' : '#e6dcf4', -4, 0.2, 0)
    const seats = Math.floor((radius * 1.56) / 1.35)
    for (let i = 0; i < seats; i++) {
      const a = -0.78 + ((i + 0.5) / seats) * 1.56
      if (Math.abs(a) < 0.075) continue // culoarul din mijloc
      k.at(-4 + Math.cos(a) * radius, rise + 0.2, Math.sin(a) * radius, -a - Math.PI / 2, 1, () => {
        k.box(0.9, 0.4, 0.7, r % 2 ? '#ff6fae' : '#8f7be0')
        k.box(0.9, 0.85, 0.16, r % 2 ? '#e0559a' : '#7a66cc', 0, 0, -0.4)
        if ((i * 7 + r * 3) % 5 < 2) k.at(0, 0.35, 0, 0, 1, () => k.copy('sitter', SHIRTS[(i + r) % 5], sitter))
      })
    }
  }
  // scena și cele trei scoici, una în alta
  k.geo(new THREE.CylinderGeometry(8.4, 8.7, 1.1, 40, 1, false, 0, Math.PI).rotateY(Math.PI).scale(0.86, 1, 1), '#2b2544', -2.5, 0.55, 0)
  for (const [i, [r, c]] of ([[10.4, '#5b2fa8'], [8.9, '#c2327f'], [7.4, '#3a1f6e']] as const).entries()) {
    k.geo(new THREE.SphereGeometry(r, 26, 10, -Math.PI / 2, Math.PI, 0, Math.PI / 2).scale(0.86, 1, 1), c, -4.4 + (2 - i) * 0.9, 0.2, 0, { kind: 'gloss' })
    k.geo(new THREE.TorusGeometry(r, 0.2, 8, 40, Math.PI).rotateY(Math.PI / 2), i === 1 ? GOLD : PINK, -4.4 + (2 - i) * 0.9, 0.2, 0, { glow: true })
  }
  k.screen(8, 4, -7.4, 1.8, 0, Math.PI / 2)
  for (const s of [-1, 1]) k.rbox(1.1, 3.4, 1.4, DARK, -2, 1.1, s * 6, 0.15)
  k.performer('singer', -4, 1.15, 0, 1, '#ffd84a', Math.PI / 2)
  k.sign('SPACE THEATER', 12, 1.9, -2.2, 10.9, 0, '#2a1650', '#ffffff', Math.PI / 2)
  k.sign('SPACE THEATER', 12, 1.9, -2.6, 10.9, 0, '#2a1650', '#ffffff', -Math.PI / 2)
  for (const s of [-1, 1]) k.cyl(0.12, 0.12, 2.6, DARK, -2.4, 8.4, s * 4.4, 6)
  k.light(0, 5, 0, '#b58cff', 24)
}

/** The Fool: sala de stand-up, cu intrarea ca un cort de circ roz. */
const foolHall: Model = (k) => {
  k.rbox(20, 6.4, 13, '#3b1a52', 0, 0, 0, 0.5)
  const edge = vault(k, 21, 4, 13.6, 6, 0, '#ff2f92')
  // frontonul închide bolta, iar marginea aurie stă chiar pe el
  const r = (21 * 21 / 4 + 16) / 8
  const half = Math.asin(21 / 2 / r)
  for (const s of [-1, 1]) {
    const front = new THREE.Shape(); front.absarc(0, 10 - r, r - 0.1, Math.PI / 2 - half, Math.PI / 2 + half, false)
    k.geo(new THREE.ShapeGeometry(front, 40).rotateY(s < 0 ? Math.PI : 0), '#5a2080', 0, 0, s * 6.85)
    edge(s * 6.9, 0.22, GOLD)
  }
  for (let i = 0; i < 10; i++) k.rbox(1.05, 4.3, 0.3, i % 2 ? PINK : WHITE, i * 2 - 9, 0.2, 6.5, 0.1)
  // ușa: arcele au același centru și stau lipite de perete
  k.geo(new THREE.CircleGeometry(3.5, 40, 0, Math.PI), '#3b1a52', 0, 0.2, 6.72)
  for (const [radius, c] of [[2.5, PINK], [3.3, GOLD]] as const) k.geo(new THREE.TorusGeometry(radius, 0.17, 8, 40, Math.PI), c, 0, 0.2, 6.78, { glow: true })
  k.geo(new THREE.CircleGeometry(1.9, 30, 0, Math.PI), '#ffd98a', 0, 0.2, 6.76, { glow: true })
  // firma, pe toată lățimea, și masca deasupra ei
  k.rbox(20.4, 1.7, 0.5, '#3b1a52', 0, 4.6, 6.7, 0.12)
  k.sign('THE FOOL', 7.6, 1.5, -5.4, 4.7, 7, '#3b1a52')
  k.sign('STAND-UP', 7.6, 1.5, 5.4, 4.7, 7, '#3b1a52')
  k.rbox(3.5, 3.5, 0.4, GOLD, 0, 5, 7.05, 0.25)
  k.logo('the-fool', 3.2, 0, 5.15, 7.29)
  for (const [x, z, c] of [[-12.6, 2, PINK], [-13.6, 5.4, GOLD], [-12, 8, '#5ad8f2'], [12.6, 6, PINK]] as const) { k.cyl(0.1, 0.1, 3, WHITE, x, 0, z, 8); k.cyl(0.1, 1.9, 0.9, c, x, 2.7, z, 16); k.cyl(0.8, 0.8, 0.2, WHITE, x, 1, z, 16) }
  k.light(0, 4, 8, PINK, 20)
}

/** Magazinul Lidl: hala cu vitrină, banda colorată și totemul. */
const lidlStore: Model = (k) => {
  k.rbox(23, 6, 17, '#eef0f6', 0, 0, 0, 0.4)
  k.rbox(23.5, 1.7, 17.5, '#0050aa', 0, 4.6, 0, 0.3, { kind: 'gloss' })
  k.box(23.6, 0.3, 17.6, '#ffe500', 0, 4.3, 0, { glow: true })
  k.box(16, 3.2, 0.2, '#9fe3ff', -1, 0.4, 8.55, { glow: true })
  for (let i = 0; i <= 8; i++) k.box(0.18, 3.3, 0.3, '#39405e', i * 2 - 9, 0.4, 8.6)
  for (const [x, z] of [[-6, -3], [2, -4], [7, 2]]) k.rbox(3, 1, 2, '#c9ccd8', x, 6.3, z, 0.2, { kind: 'metal' })
  k.rbox(6.4, 6.4, 0.6, WHITE, 4, 5, 9, 0.25)
  k.logo('lidl', 5.9, 4, 5.3, 9.35)
  for (const x of [-9, -7, -5]) k.rbox(1.2, 1, 1.8, '#c9ccd8', x, 0, 10.4, 0.2, { kind: 'metal' })
  k.light(0, 3, 10, '#9fe3ff', 18)
}

/** Hype Play: domul, toboganele curcubeu și traseele gonflabile. */
const hypePlay: Model = (k) => {
  geodesic(k, 5.2, '#d9d6ea', PINK, -8, -26)
  const colors = [PINK, '#ffc53d', '#5ad8f2', VIOLET, '#ff7a59', '#7ee2a8']
  k.rbox(16, 6.6, 3, '#1a12ff', -3, 0, -16, 0.4, { kind: 'gloss' })
  for (const s of [-1, 1]) truss(k, s * 7.4 - 3, -18, 9)
  colors.forEach((c, i) => {
    // toboganul: o fâșie care coboară în valuri, cu margini
    const y = (t: number) => 6.2 * (1 - t) + Math.sin(t * 13) * 0.55 * (1 - t * 0.6)
    for (let n = 0; n < 16; n++) { const [a, b] = [n / 16, (n + 1) / 16]; const len = Math.hypot(1.15, y(b) - y(a)); k.box(1.85, 0.3, len + 0.06, c, i * 2.1 - 8.2, (y(a) + y(b)) / 2, -14 + (a + b) * 9.2, { rx: -Math.atan2(y(b) - y(a), 1.15), kind: 'gloss' }) }
    for (const e of [-1, 1]) k.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, n) => new THREE.Vector3(i * 2.1 - 8.2 + e * 0.95, y(n / 16) + 0.45, -14 + (n / 16) * 18.4))), 32, 0.16, 6), WHITE)
  })
  k.rbox(7.4, 7.4, 0.8, '#0000ff', -3, 6.8, -14.6, 0.3)
  k.logo('hype-play', 6.9, -3, 7, -14.1)
  // sala de jocuri, cu acoperiș boltit și turnul de cățărat
  k.rbox(18, 4.6, 11, '#2a1bd6', -3, 0, 12, 0.4, { kind: 'gloss' })
  k.geo(new THREE.CylinderGeometry(5.6, 5.6, 18.2, 30, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.42, 1), '#7ee2a8', -3, 4.5, 12, { kind: 'gloss' })
  k.box(14, 2.6, 0.2, '#9fe3ff', -3, 0.8, 17.6, { glow: true })
  for (const [i, c] of [PINK, GOLD, '#5ad8f2', '#7ee2a8'].entries()) k.rbox(3.6, 2.8, 3.6, c, 5.6, i * 2.8, -24, 0.3, { ry: i * 0.3, kind: 'gloss' })
  // traseul gonflabil, pe dreapta
  k.at(15, 0, -2, 0.14, 1, () => {
    k.rbox(7.8, 1.1, 41, '#2f5bff', 0, 0, 0, 0.5, { kind: 'gloss' })
    for (let i = 0; i < 10; i++) {
      const z = i * 4 - 18
      for (const s of [-1, 1]) { k.cyl(0.65, 0.65, 2.4, i % 2 ? '#ffd84a' : PINK, s * 3.3, 0.6, z, 16, { kind: 'gloss' }); k.ball(0.66, i % 2 ? '#ffd84a' : PINK, s * 3.3, 3, z, 1, { kind: 'gloss' }) }
      if (i % 3 === 0) k.geo(new THREE.TorusGeometry(3, 0.6, 12, 26, Math.PI), '#ff7a59', 0, 1, z, { kind: 'gloss' })
      else if (i % 3 === 1) k.ball(1.3, '#5ad8f2', i % 2 ? -1 : 1, 1.8, z, 1)
      else k.box(6, 1.4, 0.9, '#7ee2a8', 0, 1, z)
    }
  })
  k.light(-3, 5, -8, PINK, 30)
  k.light(15, 4, 0, '#5ad8f2', 24)
}

const umbrellaRink: Model = (k) => {
  k.cyl(9.4, 9.6, 0.35, '#3a2a1c', 0, 0, 0, 48)
  k.disc(8.8, '#f0b73c', 0, 0.38, 0, { kind: 'gloss' })
  k.geo(new THREE.TorusGeometry(9.1, 0.16, 8, 60).rotateX(Math.PI / 2), PINK, 0, 1, 0, { glow: true })
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.cyl(0.12, 0.12, 5.4, WHITE, Math.cos(a) * 8.4, 0, Math.sin(a) * 8.4, 8); k.light(Math.cos(a) * 8.4, 5, Math.sin(a) * 8.4, '#ffe0a3', 5) }
  // cupola din fâșii
  for (let i = 0; i < 12; i++) k.geo(new THREE.ConeGeometry(9.6, 3.4, 6, 1, true, (i / 12) * Math.PI * 2, Math.PI / 6), i % 2 ? '#ff8a1f' : WHITE, 0, 7, 0)
  k.ball(0.8, GOLD, 0, 9, 0, 1, { glow: true })
  for (let i = 0; i < 7; i++) { const a = i * 0.9; k.cyl(0.25, 0.22, 1.3, [PINK, '#5ad8f2', '#7ee2a8'][i % 3], Math.cos(a) * (4 + (i % 3)), 0.4, Math.sin(a) * (4 + (i % 3)), 10); k.ball(0.3, '#f0c9a8', Math.cos(a) * (4 + (i % 3)), 2, Math.sin(a) * (4 + (i % 3)), 0) }
  k.rbox(4.4, 4.4, 0.4, '#3a2a1c', 0, 3.2, 9.4, 0.2)
  k.logo('energy-games-roller-rink', 4, 0, 3.4, 9.65)
}

const horse = (w: Kit, x: number, y: number, z: number, ry: number, c: Hex) => w.at(x, y, z, ry, 1, () => {
  w.ball(0.55, c, 0, 0, 0, 1); w.ball(0.5, c, 0, 0.05, 0.6, 1); w.bar([0, 0.2, 0.9], [0, 1, 1.25], 0.24, c); w.ball(0.28, c, 0, 1.05, 1.45, 0)
  for (const [a, b] of [[-0.25, -0.3], [0.25, -0.3], [-0.25, 0.8], [0.25, 0.8]]) w.bar([a, -0.2, b], [a, -0.95, b + 0.25], 0.1, c)
  w.rbox(0.6, 0.25, 0.6, PINK, 0, 0.4, 0.1, 0.1)
})
const carousel: Model = (k) => {
  k.cyl(7.2, 7.6, 0.9, VIOLET, 0, 0, 0, 48, { kind: 'gloss' })
  k.geo(new THREE.TorusGeometry(7.3, 0.16, 8, 60).rotateX(Math.PI / 2), GOLD, 0, 0.85, 0, { glow: true })
  k.wheel(0, 0.9, 0, 0.45, (w) => {
    w.cyl(1.6, 1.6, 6, GOLD, 0, 0, 0, 20, { kind: 'metal' })
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; w.rbox(0.9, 4, 0.1, '#ffe9b8', Math.cos(a) * 1.6, 1, Math.sin(a) * 1.6, 0.04, { ry: -a + Math.PI / 2, glow: true }) }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const r = i % 2 ? 5.8 : 3.9
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
      w.cyl(0.07, 0.07, 6, GOLD, x, 0, z, 8, { kind: 'metal' })
      horse(w, x, 1.6 + (i % 3) * 0.45, z, -a, [WHITE, '#ffc6e0', '#b79bff'][i % 3])
    }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; w.geo(new THREE.ConeGeometry(7.6, 3, 4, 1, true, a, Math.PI / 8), i % 2 ? PINK : WHITE, 0, 7.6, 0); w.ball(0.24, '#ffe9b8', Math.cos(a) * 7.5, 6, Math.sin(a) * 7.5, 0, { glow: true }) }
    w.cyl(7.5, 7.5, 0.5, GOLD, 0, 5.7, 0, 40, { kind: 'metal' })
    w.ball(0.7, GOLD, 0, 9.3, 0, 1, { glow: true })
  }, 'y')
  k.light(0, 4, 0, '#ffd98a', 20)
}
const bumperCars: Model = (k) => {
  k.rbox(19, 0.6, 11, '#2b2544', 0, 0, 0, 0.2)
  k.box(18, 0.1, 10, '#4a5470', 0, 0.6, 0, { kind: 'gloss' })
  for (const x of [-9, 0, 9]) for (const z of [-5, 5]) k.cyl(0.22, 0.22, 5.4, GOLD, x, 0, z, 10, { kind: 'metal' })
  for (const z of [-5.2, 5.2]) k.rbox(19, 0.9, 0.4, PINK, 0, 0.6, z, 0.15)
  k.rbox(20, 1.2, 12, VIOLET, 0, 5.4, 0, 0.4, { kind: 'gloss' })
  for (const z of [-6.05, 6.05]) for (let i = 0; i < 16; i++) k.ball(0.24, i % 2 ? GOLD : '#ffffff', i * 1.24 - 9.3, 6, z, 0, { glow: true })
  ;[[-6, -2], [-3, 2], [0, -2.6], [3, 1.6], [6.4, -1.4], [6, 3]].forEach(([x, z], i) => k.at(x, 0.6, z, i * 1.3, 1, () => {
    const c = [PINK, '#5ad8f2', GOLD, '#7ee2a8', '#ff7a59', '#8ea0ff'][i]
    k.rbox(1.9, 0.4, 2.6, '#1b1826', 0, 0, 0, 0.18); k.rbox(1.6, 0.7, 2.2, c, 0, 0.25, 0, 0.3, { kind: 'gloss' }); k.rbox(1.3, 0.8, 0.35, '#1b1826', 0, 0.8, -0.7, 0.12); k.cyl(0.04, 0.04, 4, STEEL, 0, 0.6, -0.9, 6)
  }))
  k.sign('MAȘINUȚE', 10, 1.8, 0, 6.5, 6, '#2a1650')
  k.light(0, 3, 0, PINK, 18)
}
const flyTower: Model = (k) => {
  truss(k, 0, 0, 30, 2.4)
  k.cyl(3, 3.6, 1.2, DARK, 0, 0, 0, 28)
  k.wheel(0, 14, 0, 0.5, (w) => {
    // inelul cu scaune zburătoare
    w.geo(new THREE.TorusGeometry(2.6, 0.5, 10, 32).rotateX(Math.PI / 2), PINK, 0, 9, 0, { glow: true })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const [c, s] = [Math.cos(a), Math.sin(a)]
      w.bar([c * 2.6, 9, s * 2.6], [c * 6.6, 3, s * 6.6], 0.05, WHITE)
      w.rbox(0.8, 0.9, 0.8, [GOLD, PINK, '#5ad8f2'][i % 3], c * 6.7, 2.2, s * 6.7, 0.2)
      w.ball(0.28, '#f0c9a8', c * 6.7, 3.3, s * 6.7, 0)
    }
  }, 'y')
  for (let y = 4; y < 30; y += 3) k.light(0, y, 0, y % 2 ? PINK : '#8ea0ff', 7)
  k.ball(1.2, GOLD, 0, 31, 0, 1, { glow: true })
}
const pendulum: Model = (k) => {
  k.rbox(12, 0.8, 8, DARK, 0, 0, 0, 0.3)
  for (const s of [-1, 1]) for (const z of [-2.4, 2.4]) k.bar([s * 5, 0.5, z], [0, 15, z * 0.5], 0.36, VIOLET, { kind: 'gloss' })
  k.geo(new THREE.CylinderGeometry(1.1, 1.1, 3.4, 24).rotateX(Math.PI / 2), GOLD, 0, 15, 0, { kind: 'metal' })
  k.wheel(0, 15, 0, 1.2, (w) => {
    w.bar([0, 4, 0], [0, -11, 0], 0.4, WHITE, { kind: 'metal' })
    for (let i = 0; i < 6; i++) w.ball(0.26, i % 2 ? PINK : GOLD, 0.45, -1.5 - i * 1.6, 0, 0, { glow: true })
    w.geo(new THREE.TorusGeometry(3, 0.55, 12, 36).rotateX(Math.PI / 2), PINK, 0, -11.4, 0, { kind: 'gloss' })
    w.geo(new THREE.TorusGeometry(3.6, 0.12, 8, 40).rotateX(Math.PI / 2), '#ffe9b8', 0, -11.4, 0, { glow: true })
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; w.rbox(0.7, 1.4, 0.7, i % 2 ? GOLD : '#5ad8f2', Math.cos(a) * 3.2, -11.3, Math.sin(a) * 3.2, 0.2) }
    w.ball(1, GOLD, 0, 4.2, 0, 1)
  }, 'z', 1.15)
  k.light(0, 15, 0, PINK, 12)
}
/** Roata cea mare: jante albe, spițe, 18 cabine închise și lumini care se schimbă pe rază. */
const bigWheel: Model = (k) => {
  const R = 15
  k.rbox(15, 1, 9, DARK, 0, 0, 0, 0.3)
  for (const s of [-1, 1]) for (const x of [-1, 1]) k.bar([x * 6.6, 0.8, s * 3.6], [0, 18.5, s * 2], 0.5, WHITE, { kind: 'gloss' })
  k.geo(new THREE.CylinderGeometry(1.5, 1.5, 5, 30).rotateX(Math.PI / 2), PINK, 0, 18.5, 0, { glow: true })
  k.wheel(0, 18.5, 0, 0.12, (w) => {
    for (const z of [-1.3, 1.3]) {
      w.geo(new THREE.TorusGeometry(R, 0.24, 8, 80), WHITE, 0, 0, z, { kind: 'gloss' })
      w.geo(new THREE.TorusGeometry(R - 1.2, 0.14, 8, 80), WHITE, 0, 0, z)
      w.geo(new THREE.TorusGeometry(R * 0.55, 0.1, 6, 60), '#8ea0ff', 0, 0, z, { glow: true })
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      const [c, s] = [Math.cos(a), Math.sin(a)]
      for (const z of [-1.3, 1.3]) w.bar([c, s, z], [c * R, s * R, z], 0.08, WHITE, { kind: 'metal' })
      for (let n = 3; n < R; n += 1.5) w.ball(0.16, n % 2 ? PINK : '#8ea0ff', c * n, s * n, 1.45, 0, { glow: true })
      w.bar([c * R, s * R, -1.3], [c * R, s * R, 1.3], 0.12, WHITE)
      w.ball(1.15, [PINK, '#b79bff', WHITE][i % 3], c * (R + 0.2), s * (R + 0.2), 0, 1, { kind: 'gloss' })
      w.geo(new THREE.CylinderGeometry(1.19, 1.19, 0.7, 16).rotateX(Math.PI / 2), '#22304f', c * (R + 0.2), s * (R + 0.2), 0, { kind: 'gloss' })
    }
  })
  k.light(0, 18.5, 0, PINK, 36)
}
const rides: Model = (k) => {
  k.as('paving', () => k.disc(22, '#7d6aa8', 0, 0.3, 0))
  k.at(-3, 0, 4, 0, 0.9, () => carousel(k, {} as Look))
  k.at(-5, 0, -11, 0, 0.82, () => bumperCars(k, {} as Look))
  k.at(14.5, 0, -8, 0, 0.8, () => pendulum(k, {} as Look))
  k.at(11, 0, 6, 0, 0.8, () => flyTower(k, {} as Look))
  k.lamp(0, 12, 0, '#ff9ad8', 1.6, 34)
}

/** Muzeul Planetelor: aleea cu stele din jurul planetei NIBIRU și firma. Planetele sunt locuri separate (`exhibit`). */
const museum: Model = (k) => {
  k.at(16.8, 0, -12, 0, 1, () => {
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; k.cyl(0.1, 0.14, 0.9, DARK, Math.cos(a) * 9.4, 0, Math.sin(a) * 9.4, 8); k.ball(0.26, i % 2 ? '#b79bff' : PINK, Math.cos(a) * 9.4, 1, Math.sin(a) * 9.4, 0, { glow: true }) }
  })
  k.lamp(16.8, 14, 4, '#b58cff', 1.6, 46)
  k.sign('MUZEUL PLANETELOR', 11, 1.7, 2.4, 1.6, -1.4, '#2a1650')
  for (const s of [-1, 1]) k.cyl(0.16, 0.16, 2.2, DARK, 2.4 + s * 4.6, 0, -1.5, 8)
}

/** Balonul roz, legat cu frânghii. */
const balloon: Model = (k) => {
  const outline = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI; return new THREE.Vector2(Math.max(1.6, Math.sin(a) * 10 * (a > 1.9 ? 1 - (a - 1.9) * 0.16 : 1)), Math.cos(a) * 10.6) }).toReversed()
  for (let i = 0; i < 16; i++) k.geo(new THREE.LatheGeometry(outline, 3, (i / 16) * Math.PI * 2, Math.PI / 8), i % 2 ? PINK : '#ffd3e8', 0, 22, 0, { kind: 'gloss' })
  k.geo(new THREE.TorusGeometry(1.7, 0.2, 8, 24).rotateX(Math.PI / 2), GOLD, 0, 11.6, 0, { glow: true })
  k.rbox(2.8, 1.9, 2.8, WOOD, 0, 6, 0, 0.3, { kind: 'wood' })
  k.geo(new THREE.TorusGeometry(1.5, 0.16, 8, 4).rotateX(Math.PI / 2), '#5a3a20', 0, 7.9, 0, { ry: Math.PI / 4 })
  for (const a of [-1, 1]) for (const b of [-1, 1]) { k.bar([a * 1.2, 7.8, b * 1.2], [a * 1.2, 11.6, b * 1.2], 0.05, WHITE); k.bar([a * 1.3, 6.4, b * 1.3], [a * 9, 0.4, b * 9], 0.06, WHITE); k.rbox(1, 0.8, 1, DARK, a * 9, 0, b * 9, 0.15) }
  k.light(0, 13, 0, '#ffb36b', 18)
}

/** Un dom din grădină: intrare cu ramă, podea de lemn și fotolii moi în față. */
const gardenDome = (k: Kit) => {
  k.cyl(5, 5.2, 0.35, '#b98a5e', 0, 0.1, 0, 32, { kind: 'wood' })
  geodesic(k, 4.3, '#f3ecdf', '#caa45a')
  k.box(2.5, 2.7, 1.6, '#f3ecdf', 0, 0.3, 3.6)
  k.box(1.8, 2.2, 0.1, '#ffd08a', 0, 0.35, 4.42, { glow: true })
  k.box(2.8, 0.25, 1.9, '#caa45a', 0, 3, 3.6)
  k.light(0, 2, 5, '#ffe0a3', 13)
}
/** Domurile din grădină; originea e domul din stânga, ca pinul să stea pe el. */
const domes: Model = (k) => { k.at(0, 0, 0, 0.75, 1, () => gardenDome(k)); k.at(23.2, 0, 0.6, -1.3, 1, () => gardenDome(k)) }
const hospital: Model = (k) => {
  k.rbox(18, 4.8, 23, '#f1f3f9', 0, 0, 0, 0.4, { kind: 'house' })
  k.rbox(18.5, 0.7, 23.5, '#e23a4e', 0, 4.6, 0, 0.2)
  k.rbox(6, 0.4, 4, WHITE, 0, 3.4, 13, 0.15)
  for (const x of [-2.6, 2.6]) k.cyl(0.16, 0.16, 3.4, STEEL, x, 0, 14.6, 8)
  k.at(-6, 0, 15, 0.4, 1, () => { k.rbox(2.4, 2.4, 5.2, WHITE, 0, 0.5, 0, 0.35, { kind: 'gloss' }); k.box(2.45, 0.4, 5.1, '#e23a4e', 0, 1.3, 0); k.box(1, 0.3, 0.4, '#5a9bff', 0, 2.9, 1.2, { glow: true }) })
  for (const [w, h] of [[4, 1.3], [1.3, 4]]) k.box(w, h, 0.6, '#ff3b4e', 0, 8.4 - h / 2, 8, { glow: true })
  k.box(0.3, 3, 0.3, STEEL, 0, 4.6, 8)
  k.box(4, 3, 0.2, '#ffd98a', 0, 0, 11.6, { glow: true })
  k.light(0, 8, 8, '#ff5566', 14)
}
const toiletBlock: Model = (k) => {
  k.box(14, 1, 8, '#d7d3e6')
  for (const z of [-2, 2]) for (let i = 0; i < 6; i++) { k.rbox(1.9, 2.9, 2, '#2f86c9', i * 2.2 - 5.5, 1, z, 0.15, { kind: 'gloss' }); k.rbox(2.05, 0.35, 2.15, WHITE, i * 2.2 - 5.5, 3.8, z, 0.12); k.box(0.3, 0.12, 0.05, '#7ee2a8', i * 2.2 - 5.5, 2.5, z + 1.03, { glow: true }) }
  k.sign('WC', 3.4, 1.8, 0, 4.2, 3.2, '#0e7bd0')
}
const entrance: Model = (k) => {
  for (const s of [-1, 1]) {
    truss(k, s * 9.4, 0, 14, 2.2)
    k.rbox(1.5, 13, 1.5, DARK, s * 9.4, 0, 0, 0.2)
    k.box(0.4, 11, 0.2, PINK, s * 9.4, 1, 1.2, { glow: true })
    k.light(s * 9.4, 13, 0, PINK, 13)
  }
  k.geo(new THREE.TorusGeometry(9.4, 0.8, 12, 48, Math.PI).scale(1, 0.55, 1), VIOLET, 0, 13.6, 0, { kind: 'gloss' })
  k.geo(new THREE.TorusGeometry(9.4, 0.24, 8, 48, Math.PI).scale(1, 0.55, 1), PINK, 0, 13.6, 0.9, { glow: true })
  k.ball(2.3, '#b13cff', 0, 15.6, 0, 2, { glow: true })
  k.geo(new THREE.TorusGeometry(3.7, 0.22, 8, 40).rotateX(1.3), GOLD, 0, 15.6, 0, { rz: 0.3, glow: true })
  k.rbox(16, 3.6, 1.2, DARK, 0, 9.2, 0, 0.3)
  k.sign('NIBIRU', 13, 3.1, 0, 9.45, 0.75, PINK)
  k.sign('NIBIRU', 13, 3.1, 0, 9.45, -0.75, PINK, '#ffffff', Math.PI)
  for (const s of [-1, 1]) {
    // casa de bilete, lipită de gard
    k.at(s * 15.5, 0, 1.5, 0, 1, () => {
      k.rbox(7.4, 4.4, 5, '#3a1f5c', 0, 0, 0, 0.3); k.rbox(8, 0.5, 5.8, PINK, 0, 4.4, 0.2, 0.2)
      for (const x of [-1.8, 1.8]) { k.rbox(2.4, 1.6, 0.2, '#ffe0a3', x, 1.7, 2.5, 0.08, { glow: true }); k.box(2.6, 0.2, 0.8, WHITE, x, 1.5, 2.9) }
      k.sign(s < 0 ? 'BILETE' : 'CHECK-IN', 5.4, 1.2, 0, 5, 2.7, '#3a1f5c')
      k.light(0, 3, 3.6, '#ffe0a3', 8)
    })
    for (let i = 0; i < 2; i++) { const z = 6 + i * 4.4; k.cyl(0.1, 0.14, 8.5, WHITE, s * 10, 0, z, 8); k.box(0.08, 5.4, 1.9, i % 2 ? VIOLET : PINK, s * 10, 2.8, z + 1.1) }
  }
  // culoarele de așteptare
  for (const x of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) for (const y of [0.7, 1.4]) k.bar([x, y, 4], [x, y, 11.5], 0.08, '#cfd3e2', { kind: 'metal' })
  for (const x of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) for (const z of [4, 7.7, 11.5]) k.cyl(0.1, 0.1, 1.5, '#cfd3e2', x, 0, z, 6)
  for (let i = 0; i < 16; i++) k.at((i % 5) * 3 - 6, 0, 4.4 + i * 0.44, Math.PI, 1, () => k.copy('guest', SHIRTS[i % 5], guest))
  for (const x of [-6, -3, 0, 3, 6]) { k.rbox(0.7, 2.2, 2.6, '#e8e6f0', x, 0, 0, 0.2, { kind: 'metal' }); k.box(0.5, 0.15, 1.7, '#7ee2a8', x, 2.2, 0, { glow: true }) }
}
/** Tirolianele Lidl: turnuri, cablu și oameni care coboară. `at` e turnul de sus. */
export const zipline = (dx: number, dz: number, high: Hex = '#0050aa', low: Hex = '#ffe500'): Model => (k) => {
  const turn = Math.atan2(dx, dz)
  const tower = (x: number, z: number, h: number, roof: Hex) => k.at(x, 0, z, turn, 1, () => {
    for (const a of [-2, 2]) for (const b of [-2, 2]) k.bar([a * 1.25, 0, b * 1.25], [a, h + 4.4, b], 0.24, '#8a5a34', { kind: 'wood' })
    for (let y = 3; y < h - 1; y += 4.5) for (const s of [-2.3, 2.3]) { k.bar([-2.3, y, s], [2.3, y + 3.4, s], 0.1, '#8a5a34'); k.bar([s, y, -2.3], [s, y + 3.4, 2.3], 0.1, '#8a5a34') }
    k.rbox(5.6, 0.5, 5.6, '#b98a5e', 0, h, 0, 0.1, { kind: 'wood' })
    for (const s of [-2.6, 2.6]) for (const y of [0.9, 1.6]) { k.bar([s, h + y, -2.6], [s, h + y, 2.6], 0.07, WHITE); k.bar([-2.6, h + y, -2.6], [2.6, h + y, -2.6], 0.07, WHITE) }
    k.geo(new THREE.ConeGeometry(4.4, 2.2, 4).rotateY(Math.PI / 4), roof, 0, h + 5.5, 0)
    // scara
    for (let i = 0; i < h / 0.9; i++) k.box(1.7, 0.14, 0.7, '#b98a5e', i % 12 < 6 ? (i % 6) * 0.1 : 0, i * 0.9, -3.4)
    for (const s of [-0.9, 0.9]) k.bar([s, 0, -3.5], [s, h + 1, -3.3], 0.09, STEEL)
  })
  tower(0, 0, 19, high)
  tower(dx, dz, 5, low)
  k.bar([0, 23, 0], [dx, 8.8, dz], 0.08, WHITE, { glow: true })
  k.at(0, 0, 0, turn, 1, () => k.sign('TIROLIANA', 5.4, 1.2, 0, 17.2, 2.9, high))
  // plasa de sosire
  k.at(dx, 0, dz, turn, 1, () => k.rbox(6, 0.8, 5, '#2f5bd6', 0, 0, 6, 0.3, { kind: 'gloss' }))
  for (const s of [0.16, 0.22]) k.rider([0, 22.2, 0], [dx, 8.2, dz], s, (m) => { m.cyl(0.4, 0.3, 1.1, s > 0.2 ? PINK : '#ffe500', 0, -1.8, 0, 10); m.ball(0.4, WHITE, 0, -0.4, 0, 1); for (const x of [-0.2, 0.2]) m.bar([x, -1.7, 0], [x, -2.5, 0.7], 0.13, '#39405e'); m.bar([0, -0.6, 0], [0, 0.8, 0], 0.06, WHITE) })
  k.light(0, 24, 0, '#fff1c4', 12)
}
const beachBasket: Model = (k) => {
  k.rbox(14, 0.2, 11, '#c4602c', 0, 0, 0, 0.08)
  k.rbox(3.2, 3.2, 0.3, WHITE, 0, 3, -6, 0.12)
  k.cyl(0.14, 0.14, 3.2, STEEL, 0, 0, -6, 8)
  k.logo('bt', 2.9, 0, 3.15, -5.8)
  for (const z of [-5.3, 5.3]) k.box(13.6, 0.06, 0.22, WHITE, 0, 0.2, z)
  for (const x of [-6.7, 0, 6.7]) k.box(0.22, 0.06, 10.6, WHITE, x, 0.2)
  k.geo(new THREE.RingGeometry(1.7, 1.95, 20).rotateX(-Math.PI / 2), WHITE, 0, 0.28, 0)
  for (const s of [-1, 1]) { k.cyl(0.16, 0.16, 4, STEEL, s * 7, 0, 0, 5); k.box(0.2, 1.6, 2.6, WHITE, s * 6.6, 3.6); k.geo(new THREE.TorusGeometry(0.5, 0.1, 4, 10).rotateX(Math.PI / 2), '#ff7a59', s * 6, 3.8, 0) }
}
/** Epava Evanghelia: un singur cargobot ruginit, frânt la mijloc. Prova stă dreaptă, pupa s-a lăsat în apă. */
const wreck: Model = (k) => {
  const L = 46
  const rust: Hex[] = ['#4a2a22', '#6e3a28', '#8c4a2c', '#a35d36', '#7d4a3a']
  // carena, felie cu felie: u de la pupa (0) la prova (1)
  const wide = (u: number) => 4.3 * Math.min(1, Math.sqrt(Math.max(0, u + 0.03) * 5)) * (u > 0.62 ? Math.sqrt(Math.max(0, 1 - ((u - 0.62) / 0.385) ** 2)) : 1)
  const deck = (u: number) => 5.6 + 2.4 * Math.max(0, u - 0.6) ** 1.4 * 4 + 1.2 * Math.max(0, 0.16 - u) * 6
  const hull = (from: number, to: number, torn: number) => {
    const n = k.lite ? 10 : 18
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      const at: number[] = []
      const point = (a: number, b: number) => {
        // marginea ruptă e zimțată, nu tăiată drept
        const edge = (torn > 0 ? a === n : a === 0) ? Math.sin(b * 2.6 + s) * 0.022 : 0
        const u = from + ((to - from) * a) / n + edge
        const v = b / 4
        at.push((u - 0.5) * L + Math.max(0, u - 0.8) * v * 14, v * deck(u) - 1, s * wide(u) * (0.35 + 0.65 * Math.sqrt(v)))
      }
      const ring = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
      for (const c of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) point(ring[c][0], ring[c][1])
      if (j === 2 && (i * 5 + (s > 0 ? 2 : 0)) % 11 === 4) continue // găuri în tablă
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
      g.computeVertexNormals()
      k.geo(g, j === 0 ? rust[0] : (i * 7 + j * 3 + (s > 0 ? 4 : 0)) % 13 === 0 ? rust[2] : j === 3 ? '#75483a' : rust[1], 0, 0, 0, { kind: 'leaf' })
    }
    // puntea, puțin sub bord, cu magaziile deschise
    const side = (s: number): [number, number][] => Array.from({ length: n + 1 }, (_, a) => { const u = from + ((to - from) * a) / n; return [(u - 0.5) * L, s * wide(u) * 0.94] })
    const mid = deck((from + to) / 2)
    k.flat([...side(1), ...side(-1).reverse()], '#8a6a55', Math.min(mid, 5.8) - 1.5, 0)
    // coastele dezgolite la ruptură
    const end = ((torn > 0 ? to : from) - 0.5) * L
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.bar([end + torn * (0.5 + i * 0.9), -0.6, s * 2.4], [end + torn * (0.2 + i * 0.7), 2.8 - i * 0.7, s * 3.9], 0.13, rust[0])
  }
  const hatch = (u: number) => { k.box(4.4, 0.5, 4, rust[3], (u - 0.5) * L, 4.1); k.box(3.7, 0.1, 3.3, '#1b1416', (u - 0.5) * L, 4.58) }
  const mast = (u: number, h: number, lean: number) => { const x = (u - 0.5) * L; k.bar([x, 4, 0], [x + lean, 4 + h, 0], 0.24, rust[1]); k.bar([x, 5, 0], [x + 5, 4 + h * 0.6, 1.6], 0.12, rust[0]); k.bar([x + lean, 4 + h, 0], [x + 5, 4 + h * 0.6, 1.6], 0.05, '#3a2a24') }
  // prova, cu teuga înălțată
  k.at(1.6, 0, 0, -0.07, 1, () => {
    hull(0.47, 1, -1)
    hatch(0.6); hatch(0.74); mast(0.67, 9, 0.6)
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const u = 0.82 + i * 0.03; k.cyl(0.06, 0.06, 1.1, rust[1], (u - 0.5) * L + 1, deck(u) - 1.1, s * wide(u) * 0.9, 5) }
  })
  // pupa, cu puntea de comandă: răsucită și scufundată
  k.at(-1.8, -1.5, 1.4, 0.16, 1, () => {
    hull(0, 0.44, 1)
    k.box(9, 2.8, 6.2, '#b7a493', -11, 4); k.box(6.4, 2.4, 5.2, '#a99482', -11.4, 6.8); k.box(4, 1.9, 6.4, '#c2b1a0', -10, 9.2)
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { k.box(1, 0.9, 0.1, '#20181a', i * 2 - 14, 5, s * 3.12); if (i < 3) k.box(0.9, 0.8, 0.1, '#20181a', i * 1.7 - 13, 7.6, s * 2.62) }
    k.box(0.1, 0.9, 5.4, '#20181a', -7.98, 9.8)
    for (const [x, y, z, w] of [[-9, 4, 3.14, 1.6], [-13, 6.9, 2.64, 1.3], [-12.4, 4.2, -3.14, 2]]) k.box(w, 1.7, 0.06, rust[3], x, y, z)
    k.cyl(1.1, 1.25, 4, rust[2], -13, 9.2, 0, 18); k.cyl(1.13, 1.13, 0.8, '#2b2023', -13, 12.3, 0, 18)
    mast(0.36, 7, -1.4)
  })
  // valurile sparte la ruptură și bucăți de tablă
  for (const [x, z, r] of [[-0.4, 3.6, 2.2], [1.4, -3.4, 1.8], [-2.6, -2.6, 1.5]]) k.geo(new THREE.RingGeometry(r * 0.55, r, 20).rotateX(-Math.PI / 2), '#dff3fb', x, -0.82, z, { kind: 'grass' })
  for (const [x, z, a] of [[0.4, 5, 0.5], [-1.6, -5.4, -0.4]]) k.box(2.4, 0.16, 1.4, rust[2], x, -0.9, z, { rx: a, rz: 0.3 })
}
const SHIRTS = ['#ff7a59', '#5ad8f2', '#ffd84a', '#f8fafc', '#a78bfa']
/** Un om care stă pe loc: la coadă, la bar. */
const guest = (k: Kit) => { k.box(0.46, 0.78, 0.26, '#39405e'); k.cyl(0.4, 0.28, 0.9, '#ffffff', 0, 0.75, 0, 6); k.ball(0.29, '#f0c9a8', 0, 1.9, 0, 0) }
/** Un om așezat pe jos sau pe bancă. */
const sitter = (k: Kit) => { k.cyl(0.4, 0.3, 0.85, '#ffffff', 0, 0.15, 0, 6); k.ball(0.28, '#f0c9a8', 0, 1.25, 0, 0); k.box(0.5, 0.22, 1, '#39405e', 0, 0.1, 0.55) }
/** Parcarea: rânduri marcate, mașini, lămpi, barieră și totemul cu P. Ocupă 78 × 64 unități. */
const CARS = ['#e8e8ee', '#c9ced8', '#2b2f3a', '#b3202c', '#2f5bd6', '#7d8494', '#f4f4f6', '#14395e', '#d98a1f', '#3f6f5a']
const car = (k: Kit) => {
  const side = new THREE.Shape([[-1.95, 0.35], [-1.95, 0.85], [-1.45, 0.98], [-0.95, 1.5], [0.45, 1.5], [1.05, 1.02], [1.85, 0.88], [1.98, 0.6], [1.9, 0.35]].map(([x, y]) => new THREE.Vector2(x, y)))
  k.geo(new THREE.ExtrudeGeometry(side, { depth: 1.5, bevelEnabled: !k.lite, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 1 }).translate(0, 0, -0.75), '#ffffff', 0, 0, 0, { kind: 'gloss' })
  const glass = new THREE.Shape([[-1.28, 1.02], [-0.88, 1.43], [0.4, 1.43], [0.86, 1.04]].map(([x, y]) => new THREE.Vector2(x, y)))
  k.geo(new THREE.ExtrudeGeometry(glass, { depth: 1.74, bevelEnabled: false }).translate(0, 0, -0.87), '#1a2233', 0, 0, 0, { kind: 'gloss' })
  for (const x of [-1.2, 1.2]) k.geo(new THREE.CylinderGeometry(0.38, 0.38, 1.76, k.lite ? 6 : 10).rotateX(Math.PI / 2), '#17151d', x, 0.38, 0)
}
const parkingLot = (seed: number): Model => (k) => {
  const rand = seeded(seed)
  const [w, d] = [78, 64]
  k.as('asphalt', () => k.box(w, 0.3, d, '#6d7088'))
  for (const [x, z, a, b] of [[0, -d / 2, w, 0.5], [0, d / 2, w, 0.5], [-w / 2, 0, 0.5, d]]) k.box(a, 0.6, b, '#d9d5e4', x, 0, z)
  for (let row = 0; row < 5; row++) {
    const z = row * 12.4 - 24.8
    for (const s of [-1, 1]) for (let i = 0; i <= 28; i++) {
      const x = i * 2.5 - 37
      k.strip(0.14, 3.9, '#f6f3fa', x, 0.33, z + s * 2.2)
      if (i === 28 || rand() < 0.13) continue
      k.at(x + 1.25, 0.3, z + s * 2.15, (s > 0 ? -1 : 1) * Math.PI / 2 * (rand() > 0.2 ? 1 : -1), 1, () => k.copy('car', CARS[Math.floor(rand() * CARS.length)], car))
    }
    k.strip(70, 0.14, '#f6f3fa', -2, 0.33, z)
    for (const x of [-34, -12, 10, 31]) { k.cyl(0.12, 0.18, 7.4, '#aab0c8', x, 0.3, z, 8, { kind: 'metal' }); k.rbox(0.5, 0.2, 3, '#fff1d0', x, 7.5, z, 0.08, { glow: true }); k.light(x, 7.3, z, '#ffe6b8', 15) }
    // săgețile de sens
    if (row < 4) for (const x of [-22, 0, 22]) { k.strip(2.4, 0.3, WHITE, x, 0.34, z + 6.2); k.geo(new THREE.CircleGeometry(0.8, 3).rotateX(-Math.PI / 2), WHITE, x + 1.6, 0.34, z + 6.2) }
  }
  // intrarea, spre est
  k.at(36, 0, 0, 0, 1, () => {
    k.rbox(2.4, 3, 2.4, PINK, 0, 0.3, 3.2, 0.3); k.rbox(1.9, 1.1, 1.9, '#9fe3ff', 0, 1.7, 3.25, 0.1, { glow: true })
    k.bar([0, 1.6, 1.6], [0, 1.6, -4.6], 0.14, '#ff3b4e', { glow: true })
  })
  k.cyl(0.35, 0.45, 11.5, '#cfd3e2', 37, 0, -9, 12, { kind: 'metal' })
  k.rbox(6, 6, 1.3, '#1f6fe0', 37, 11, -9, 0.5)
  for (const r of [0, Math.PI]) k.at(37, 14, -9, r, 1, () => { k.box(0.8, 4, 0.2, WHITE, -0.9, -2, 0.68, { glow: true }); k.geo(new THREE.TorusGeometry(0.95, 0.38, 8, 20, Math.PI).rotateZ(-Math.PI / 2), WHITE, 0, 0.7, 0.68, { glow: true }); for (const y of [-0.63, 1.27]) k.box(1, 0.76, 0.2, WHITE, -0.4, y, 0.68, { glow: true }) })
}
/** Autogara: peronul acoperit în spate, autobuzele trase la rând în față, spre drum (+z). */
const busStation: Model = (k) => {
  k.as('asphalt', () => k.box(46, 0.25, 17, '#6d7088', 0, 0, 3))
  k.as('paving', () => k.box(46, 0.6, 6, '#cfc9dc', 0, 0, -6.5))
  k.box(46, 0.1, 0.35, '#ffe500', 0, 0.6, -3.7)
  for (let x = -20; x <= 20; x += 8) { k.cyl(0.18, 0.18, 4.8, WHITE, x, 0.5, -8, 10); k.bar([x, 5.2, -8], [x, 5.6, -3.6], 0.14, WHITE); if (x < 20) k.rbox(4.6, 0.5, 1.1, WOOD, x + 4, 0.95, -8, 0.12, { kind: 'wood' }) }
  k.rbox(44, 0.35, 6, VIOLET, 0, 5.5, -6, 0.15, { kind: 'gloss' })
  k.box(44, 0.16, 0.2, PINK, 0, 5.5, -2.95, { glow: true })
  k.rbox(12, 2, 0.4, DARK, 0, 5.9, -3.2, 0.15)
  k.sign('AUTOGARĂ', 10, 1.6, 0, 6.1, -2.95, DARK)
  for (const [i, c] of [PINK, WHITE, VIOLET].entries()) k.at(i * 14 - 14, 0.2, -1, 0, 1, () => {
    k.rbox(11.4, 3.3, 3, c, 0, 0.55, 0, 0.45, { kind: 'gloss' }); k.rbox(10.8, 1.3, 3.06, '#1a2233', 0, 2, 0, 0.2, { kind: 'gloss' }); k.rbox(0.3, 1.8, 2.5, '#1a2233', 5.65, 1.6, 0, 0.1, { kind: 'gloss' })
    for (const x of [-3.6, 3.6]) k.geo(new THREE.CylinderGeometry(0.62, 0.62, 3.1, 14).rotateX(Math.PI / 2), '#17151d', x, 0.62, 0)
    for (const z of [-0.9, 0.9]) k.ball(0.22, '#fff1d0', 5.75, 1.1, z, 0, { glow: true })
  })
  for (let i = 0; i < 12; i++) k.at(i * 3.6 - 20, 0.6, -5 - (i % 3), i, 1, () => k.copy('guest', SHIRTS[i % 5], guest))
  for (const x of [-14, 0, 14]) k.light(x, 5, -5, '#ffe0a3', 14)
}
/** Corturile campingului: iglu, cort clasic și clopot. Pânza ia culoarea instanței. */
const igloo = (k: Kit) => {
  k.dome(1.7, '#ffffff', 0, 0, 0, 0.95, 12)
  k.geo(new THREE.CircleGeometry(0.75, 10, 0, Math.PI), '#2b2340', 0, 0.02, 1.62, { rx: -0.4 })
  k.box(2, 0.06, 1.3, '#4a4460', 0, 0, 2)
}
const ridge = (k: Kit) => {
  for (const s of [-1, 1]) k.geo(new THREE.PlaneGeometry(3.6, 2.5), '#ffffff', 0, 1.02, s * 0.76, { rx: -s * 0.66 })
  k.geo(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-1.5, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(0, 2.05)])), '#e9e2f2', -1.78, 0, 0, { ry: Math.PI / 2 })
  k.geo(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.6, 0), new THREE.Vector2(0.6, 0), new THREE.Vector2(0, 1.5)])), '#ffcf7a', 1.8, 0, 0, { ry: Math.PI / 2, glow: true })
  k.geo(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-1.5, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(0, 2.05)])), '#e9e2f2', 1.76, 0, 0, { ry: Math.PI / 2 })
}
const bellTent = (k: Kit, x: number, z: number) => k.at(x, 0, z, 0, 1, () => {
  k.cyl(4.4, 4.4, 0.3, '#b98a5e', 0, 0, 0, 20, { kind: 'wood' })
  k.geo(new THREE.CylinderGeometry(3.5, 3.6, 1.5, 18, 1, true), '#f6ead2', 0, 1.05, 0)
  k.geo(new THREE.ConeGeometry(4.1, 3.6, 18, 1, true), '#fff6e4', 0, 3.6, 0)
  k.geo(new THREE.CircleGeometry(1.1, 12, 0, Math.PI).scale(1, 1.7, 1), '#ffcf7a', 0, 0.35, 3.75, { rx: -0.1, glow: true })
  k.ball(0.22, GOLD, 0, 5.5, 0, 0, { glow: true })
  k.light(0, 1.6, 4, '#ffc27a', 9)
})
const campingField: Model = (k) => {
  const rand = seeded(8)
  const cloth = [PINK, '#b79bff', '#ff9a5a', '#5ad8f2', '#ffd84a', '#7ee2a8', '#f6f3fa']
  // aleile: una lungă pe mijloc și trei scurte
  k.as('paving', () => { k.box(118, 0.14, 3.4, '#e9d9b4'); for (const x of [-33.6, 33.6]) k.box(3, 0.16, 38, '#e9d9b4', x, 0, 0); k.box(3, 0.16, 20, '#e9d9b4', 0, 0, -9) })
  for (const s of [-1, 1]) for (let block = 0; block < 4; block++) {
    const cx = [-48, -19, 19, 48][block]
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
      const [x, z] = [cx + i * 4.5 - 9 + (rand() - 0.5) * 0.7, s * (5.2 + r * 5.2) + (rand() - 0.5) * 0.6]
      if ((block === 1 && s > 0) || (block === 2 && s < 0) || rand() < 0.08) continue
      const c = cloth[Math.floor(rand() * cloth.length)]
      const classic = (r + block) % 3 === 1
      k.at(x, 0.05, z, classic ? Math.PI / 2 * -s + (rand() - 0.5) * 0.2 : (s > 0 ? Math.PI : 0) + (rand() - 0.5) * 0.5, 1, () => k.copy(classic ? 'ridge' : 'igloo', c, classic ? ridge : igloo))
    }
  }
  // glamping: corturi clopot pe platforme
  for (const [x, z] of [[7, -7.2], [16.4, -7.2], [25.8, -7.2], [11.7, -16], [21.1, -16]]) bellTent(k, x, z)
  // focul de tabără, cu bușteni și oameni
  k.at(-19, 0, 11, 0, 1, () => {
    k.disc(7.6, '#d9b98a', 0, 0.18, 0, { kind: 'sand' })
    for (let i = 0; i < 9; i++) { const a = i * 0.7; k.ball(0.45, '#8d8798', Math.cos(a) * 1.5, 0.3, Math.sin(a) * 1.5, 0) }
    for (let i = 0; i < 4; i++) k.bar([Math.cos(i * 1.57) * 1, 0.2, Math.sin(i * 1.57) * 1], [0, 1.5, 0], 0.16, '#5a3a20')
    k.geo(new THREE.ConeGeometry(0.8, 2.4, 8), '#ff8a2a', 0, 1.4, 0, { glow: true }); k.geo(new THREE.ConeGeometry(0.42, 1.5, 8), '#ffe27a', 0, 1.2, 0.2, { glow: true })
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.at(Math.cos(a) * 5, 0, Math.sin(a) * 5, -a - Math.PI / 2, 1, () => { k.geo(new THREE.CylinderGeometry(0.42, 0.42, 3.2, 10).rotateZ(Math.PI / 2), '#8a5a34', 0, 0.42, 0, { kind: 'wood' }); for (const x of [-0.8, 0.7]) k.at(x, 0.65, 0.1, 0, 1, () => k.copy('sitter', SHIRTS[(i + (x > 0 ? 2 : 0)) % 5], sitter)) }) }
    k.light(0, 1.6, 0, '#ff9a3d', 30)
  })
  // dușuri și toalete, rulote, hamace
  for (const x of [-61, 61]) k.at(x, 0, 0, 0, 1, () => { k.rbox(4.4, 3.6, 15, '#f6f3fa', 0, 0, 0, 0.2); k.rbox(5.2, 0.4, 16, VIOLET, 0, 3.6, 0, 0.15); for (let i = 0; i < 5; i++) k.box(0.1, 2.5, 1.4, '#2f86c9', x > 0 ? -2.25 : 2.25, 0.2, i * 2.8 - 5.6); k.at(x > 0 ? -2.4 : 2.4, 0, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2, 1, () => k.sign('DUȘURI', 5, 1.1, 0, 4, 0.2, VIOLET)) })
  for (const [i, x] of [-57, -48, 48, 57].entries()) k.at(x, 0, 24.5, 0, 1, () => { k.rbox(6, 2.8, 2.6, WHITE, 0, 0.5, 0, 0.5, { kind: 'gloss' }); k.box(6.04, 0.5, 2.64, cloth[i], 0, 1.1, 0); k.rbox(1.6, 0.9, 2.66, '#1a2233', -1, 1.9, 0, 0.1); for (const a of [-1.8, 1.8]) k.geo(new THREE.CylinderGeometry(0.45, 0.45, 2.7, 10).rotateX(Math.PI / 2), '#17151d', a, 0.45, 0); k.box(4, 0.1, 2.4, cloth[(i + 2) % 7], 0, 3, 2.4, { rx: 0.14 }) })
  // ghirlandele
  for (const z of [-2.4, 2.4]) for (let i = 0; i <= 52; i++) {
    const x = i * 2.2 - 57
    k.ball(0.2, i % 2 ? '#ffd98a' : PINK, x, 4.2 - Math.sin(((i % 4) / 4) * Math.PI) * 0.7, z, 0, { glow: true })
    if (i % 4 === 0) { k.cyl(0.08, 0.1, 4.3, WOOD, x, 0, z, 6); k.light(x, 4, z, '#ffc861', 7) }
  }
  // intrarea dinspre festival
  for (const x of [-7, 7]) k.cyl(0.3, 0.36, 7.4, '#8a5a34', x, 0, 21, 10, { kind: 'wood' })
  k.rbox(16, 2.4, 0.5, '#8a5a34', 0, 5.2, 21, 0.2, { kind: 'wood' })
  k.sign('CAMPING NIBIRU', 14.4, 1.9, 0, 5.45, 21.3, VIOLET)
}
/** Barul de pe plajă: acoperiș de stuf, terasă, fotolii moi. Marea e spre +z. */
const beachBar: Model = (k) => {
  k.as('wood', () => k.box(24, 0.5, 13, '#c99a66'))
  const hut = (x: number, r: number) => { for (let i = 0; i < 6; i++) { const a = i * 1.047; k.cyl(0.16, 0.16, 4, '#8a5a34', x + Math.cos(a) * r * 0.8, 0.4, -2 + Math.sin(a) * r * 0.8, 8) } k.geo(new THREE.ConeGeometry(r * 1.2, 3.6, 18, 3, true), '#d9b26a', x, 6, -2, { kind: 'leaf' }); k.geo(new THREE.ConeGeometry(r * 0.7, 2.2, 14), '#c79c52', x, 7.6, -2, { kind: 'leaf' }) }
  hut(0, 5.4); hut(-8.8, 3.6); hut(8.8, 3.6)
  k.cyl(3, 3, 1.5, '#f6f3fa', 0, 0.5, -2, 24); k.cyl(3.4, 3.4, 0.22, '#8a5a34', 0, 2, -2, 24, { kind: 'wood' })
  for (let i = 0; i < 8; i++) { const a = i * 0.785; k.cyl(0.36, 0.3, 1.2, PINK, Math.cos(a) * 4.4, 0.5, -2 + Math.sin(a) * 4.4, 10); if (i % 2) k.at(Math.cos(a) * 4.4, 1.5, -2 + Math.sin(a) * 4.4, -a - Math.PI / 2, 1, () => k.copy('sitter', SHIRTS[i % 5], sitter)) }
  for (let i = 0; i < 14; i++) { const a = i * 0.449; k.ball(0.18, '#ffd98a', Math.cos(a) * 5.6, 4.2, -2 + Math.sin(a) * 5.6, 0, { glow: true }) }
  for (let i = 0; i < 10; i++) k.geo(new THREE.SphereGeometry(0.95, 10, 7).scale(1, 0.62, 1), [PINK, '#5ad8f2', '#ffd84a', WHITE][i % 4], i * 2.4 - 10.8, 1, 4.6 - (i % 2) * 1.5)
  k.sign('BEACH BAR', 8, 1.5, 0, 4.4, 3.2, '#0e7f9a')
  k.light(0, 3.4, -2, '#ffb056', 26)
}
const promoTruck: Model = (k) => {
  k.rbox(7, 3.4, 3, VIOLET, 0, 0.6, 0, 0.35, { kind: 'gloss' })
  k.rbox(2.2, 2.6, 2.8, WHITE, 4.5, 0.6, 0, 0.4, { kind: 'gloss' })
  k.box(5, 1.6, 0.2, '#ffd98a', -0.5, 1.6, 1.55, { glow: true })
  for (const x of [-2.4, 2.4, 4.8]) k.geo(new THREE.CylinderGeometry(0.6, 0.6, 3.2, 10).rotateX(Math.PI / 2), '#0b0f1c', x, 0.6, 0)
}

/** Umbrar în stea, ca pe planul oficial al promenadei. */
export const starShade = (k: Kit) => {
  const rim = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; const r = i % 2 ? 1.3 : 2.7; return [Math.cos(a) * r, i % 2 ? 3.3 : 2.9, Math.sin(a) * r] })
  const faces = rim.flatMap((p, i) => { const q = rim[(i + 1) % 10]; return [0, 4.3, 0, ...q, ...p, 0, 4.2, 0, ...p, ...q] })
  k.geo(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(faces, 3)), '#f3dcae')
  k.cyl(0.12, 0.16, 4.3, '#b98a5e', 0, 0, 0, 8, { kind: 'wood' })
  k.ball(0.22, PINK, 0, 4.4, 0, 0, { glow: true })
  for (const a of [0.6, 2.7, 4.8]) k.at(0, 0, 0, a, 1, () => k.rbox(1.6, 0.5, 0.6, '#b98a5e', 0, 0, 1.2, 0.1, { kind: 'wood' }))
}
/** Arcada „NIBIRU FESTIVAL CITY” de la începutul promenadei. */
export const festivalArch = (k: Kit) => {
  const [W, H, w, h] = [7.8, 8.8, 5.5, 5] // marginea din afară și golul
  const shape = new THREE.Shape()
  shape.absellipse(0, 0, W, H, 0, Math.PI, false); shape.lineTo(-w, 0)
  shape.absellipse(0, 0, w, h, Math.PI, 0, true); shape.lineTo(W, 0)
  k.geo(new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false, curveSegments: 40 }), '#4a1f86', 0, 0, -1.2)
  for (const z of [-1.25, 1.25]) {
    for (const [a, b, c] of [[W, H, PINK], [w, h, PINK]] as const) k.geo(new THREE.TorusGeometry(1, 0.03, 6, 48, Math.PI).scale(a, b, 4), c, 0, 0, z, { glow: true })
    const turn = z < 0 ? Math.PI : 0
    k.sign('NIBIRU', 5.6, 1.7, 0, 6.5, z * 1.05, '#4a1f86', '#ffffff', turn)
    k.sign('FESTIVAL CITY', 5, 0.95, 0, 5.4, z * 1.05, '#4a1f86', '#ffffff', turn)
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.rbox(2.36, 0.5, 2.6, i % 2 ? WHITE : PINK, s * 6.65 - s * i * 0.06, 0.2 + i * 0.8, 0, 0.1)
  k.light(0, 4, 0, PINK, 14)
}
/** Astronautul uriaș de lângă arcadă. */
export const astronaut = (k: Kit) => {
  const [suit, joint] = ['#e6def5', '#c93a8c']
  for (const s of [-1, 1]) {
    k.rbox(1.3, 0.8, 1.9, joint, s * 0.85, 0, 0.2, 0.3)
    k.cyl(0.62, 0.7, 2.5, suit, s * 0.85, 0.7, 0, 14); k.cyl(0.74, 0.74, 0.35, joint, s * 0.85, 1.8, 0, 14)
  }
  k.rbox(3, 2.9, 2, suit, 0, 3, 0, 0.6); k.rbox(2.2, 2.6, 0.9, '#5b2a96', 0, 3.2, -1.3, 0.25); k.rbox(1.4, 0.9, 0.2, '#5b2a96', 0, 4, 1, 0.08)
  for (const [x, c] of [[-0.4, PINK], [0, GOLD], [0.4, '#5ad8f2']] as const) k.ball(0.13, c, x, 4.45, 1.12, 0, { glow: true })
  k.bar([-1.4, 5.3, 0], [-2.5, 3.6, 0.5], 0.5, suit); k.bar([-2.5, 3.6, 0.5], [-2.3, 2.3, 1.1], 0.44, suit); k.ball(0.52, joint, -2.3, 2.1, 1.2, 1)
  k.bar([1.4, 5.3, 0], [2.7, 5.6, 0.4], 0.5, suit); k.bar([2.7, 5.6, 0.4], [3, 7.2, 0.7], 0.44, suit); k.ball(0.52, joint, 3, 7.5, 0.8, 1)
  k.ball(1.45, suit, 0, 7.1, 0, 2); k.geo(new THREE.SphereGeometry(1.25, 24, 16).scale(1, 0.85, 0.75), '#ff4fa3', 0, 7.1, 0.75, { kind: 'gloss' })
  k.cyl(1, 1, 0.3, joint, 0, 5.75, 0, 18)
}
/** Racheta din muzeu, pe rampa ei de lansare. */
export const rocket = (k: Kit) => {
  k.cyl(4.2, 4.6, 0.6, '#3a2a5c', 0, 0, 0, 32); k.geo(new THREE.TorusGeometry(4.3, 0.14, 8, 40).rotateX(Math.PI / 2), PINK, 0, 0.6, 0, { glow: true })
  const hull = [[0.9, 0], [1.5, 1], [1.8, 3], [1.65, 5.4], [1.2, 7.2]].map(([x, y]) => new THREE.Vector2(x, y))
  k.geo(new THREE.LatheGeometry(hull, 28), WHITE, 0, 2, 0, { kind: 'gloss' })
  const nose = [[1.2, 0], [0.75, 1.2], [0.25, 2.1], [0, 2.3]].map(([x, y]) => new THREE.Vector2(x, y))
  k.geo(new THREE.LatheGeometry(nose, 28), PINK, 0, 9.2, 0, { kind: 'gloss' })
  k.cyl(1.72, 1.79, 0.5, '#7c3aed', 0, 6.2, 0, 28); k.cyl(1.1, 0.8, 0.9, '#39405e', 0, 1.2, 0, 20); k.cyl(0.7, 0.2, 0.6, GOLD, 0, 0.6, 0, 16, { glow: true })
  for (const [y, r] of [[5, 0.55], [7.7, 0.4]]) { k.geo(new THREE.TorusGeometry(r, 0.12, 8, 24), GOLD, 0, y, y > 6 ? 1.55 : 1.82); k.geo(new THREE.CircleGeometry(r, 24), '#5ad8f2', 0, y, y > 6 ? 1.57 : 1.84, { glow: true }) }
  const fin = new THREE.Shape([new THREE.Vector2(1.3, 3.4), new THREE.Vector2(3.1, 1), new THREE.Vector2(3.1, 0), new THREE.Vector2(1, 1)])
  for (let i = 0; i < 4; i++) k.at(0, 0.6, 0, Math.PI / 4 + (i * Math.PI) / 2, 1, () => k.geo(new THREE.ExtrudeGeometry(fin, { depth: 0.26, bevelEnabled: false }), '#7c3aed', 0, 0, -0.13, { kind: 'gloss' }))
  k.light(0, 2, 2.5, GOLD, 9)
}

export { bellTent, guest, igloo, ridge, sitter, SHIRTS, speakers, truss }
export const NIBIRU_MODELS = {
  starShade, arena, vip, centralStage, beerGarden, spaceTheater, foolHall, lidlStore, hypePlay, umbrellaRink, rides, museum, balloon, domes, hospital, toiletBlock, entrance,
  ziplineNorth: zipline(47, 56), ziplineSouth: zipline(28, 27), basket: beachBasket, wreck, campingField, promoTruck, beachBar,
  bigWheel, parkingNorth: parkingLot(12), parkingSouth: parkingLot(5), busStation,
  /** o planetă din muzeu: motorul o desenează, aici e doar soclul */
  exhibit: (k) => { k.cyl(2.6, 3.2, 0.9, '#3a2a5c', 0, 0, 0, 32); k.geo(new THREE.TorusGeometry(2.9, 0.14, 8, 40).rotateX(Math.PI / 2), PINK, 0, 0.9, 0, { glow: true }) },
} satisfies Record<string, Model>

/** Remorca sau căsuța unui stand, cu numele lui pe firmă. Culoarea ține de categorie și de nume. */
const PALETTE: Record<string, Hex[]> = {
  mancare: ['#d9412f', '#e8862e', '#c2243f', '#2b2544', '#b5532a', '#e0a526'], cafea: ['#6b4a35', '#2f6b52', '#8a5a3a'], shopping: ['#a83279', '#5b3fa8', '#d94f8c', '#2b2544', '#3d66d8'],
  nightlife: ['#7a1f5c', '#1f4f8a', '#c8202f', '#2b2544'], entertainment: ['#7c3aed', '#ff4fa3', '#2f86c9'], activitati: ['#2f8f7a', '#3d66d8', '#7c3aed'], medical: ['#e8e6f0'], info: ['#0e6fb8'], intrari: ['#ff4fa3'],
}
export function drawStand(k: Kit, name: string, category: string, slug: string) {
  const n = [...name].reduce((a, c) => a + c.charCodeAt(0), 0)
  const list = k.brand?.stands ?? PALETTE[category] ?? PALETTE.info
  const c = brandColor(slug) ?? list[n % list.length]
  const logo = hasLogo(slug)
  const small = category === 'shopping'
  const [w, d, h] = small ? [6.4, 4.8, 4.1] : [7, 4.4, 4 + (n % 3) * 0.25]
  const type = small ? (n % 2 ? 1 : 2) : n % 3
  if (type === 0) {
    // rulotă
    k.rbox(w, h - 0.5, d - 0.4, c, 0, 0.7, 0, 0.55, { kind: 'gloss' })
    k.rbox(w + 0.05, 0.35, d - 0.3, WHITE, 0, 1.25, 0, 0.1)
    for (const x of [-1.9, 1.9]) k.geo(new THREE.CylinderGeometry(0.62, 0.62, d - 0.3, 16).rotateX(Math.PI / 2), '#15131c', x, 0.62, 0)
    k.bar([w / 2, 0.9, 0], [w / 2 + 0.4, 0.8, 0], 0.1, STEEL)
  } else if (type === 1) {
    // container cu pereți cutați
    k.rbox(w, h, d, c, 0, 0.1, 0, 0.12)
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) k.box(0.1, h - 0.5, 0.26, '#15131c', s * (w / 2 + 0.02), 0.3, i * 0.54 - 1.9)
    k.rbox(w + 0.5, 0.3, d + 0.5, '#2b2544', 0, h, 0, 0.1)
  } else {
    // chioșc din lemn, cu panou colorat
    k.rbox(w, h, d, '#a5713f', 0, 0, 0, 0.14, { kind: 'wood' })
    k.rbox(w + 0.8, 0.5, d + 1, c, 0, h - 0.1, 0, 0.2)
  }
  k.rbox(w - 1.5, 1.6, 0.25, '#ffe0a3', 0, 1.7, d / 2 - 0.05, 0.1, { glow: true })
  k.rbox(w - 0.9, 0.22, 1, WOOD, 0, 1.45, d / 2 + 0.4, 0.08, { kind: 'wood' })
  for (let i = -1; i <= 1; i++) k.cyl(0.16, 0.14, 0.4, [WHITE, GOLD, PINK][i + 1], i * 1.5, 1.67, d / 2 + 0.4, 8)
  // marchiza în dungi
  for (let i = 0; i < 6; i++) k.box(w / 6, 0.14, 1.9, i % 2 ? WHITE : c, -w / 2 + (i + 0.5) * (w / 6), h - 0.75, d / 2 + 0.75, { rx: 0.32 })
  const top = h + 0.35
  if (logo) {
    k.rbox(4.3, 4.3, 0.5, '#f6f3fa', 0, top, 0.6, 0.18)
    for (const s of [0, Math.PI]) k.logo(slug, 3.95, 0, top + 0.17, s ? 0.33 : 0.87, s)
  } else k.sign(name, w, 1.8, 0, top, d / 2 + 0.1, brandColor(slug) ?? '#2b2544')
  k.light(0, 2.4, d / 2 + 1, '#ffc861', 6)
  // două măsuțe în fața celor cu mâncare
  if (!small) for (const x of [-2.2, 2.2]) { k.cyl(0.62, 0.62, 0.1, WHITE, x, 1.15, d / 2 + 1.9, 16); k.cyl(0.07, 0.07, 1.15, STEEL, x, 0, d / 2 + 1.9, 6) }
}
