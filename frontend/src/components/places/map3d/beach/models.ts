// Owner: Onete. Reperele Beach, Please!, desenate de noi după planul oficial și fotografii publice din 2025 și 2026.
import * as THREE from 'three'
import type { Hex, Kit } from '../kit'
import type { Model } from '../models'
import { bellTent, castleStage, guest, igloo, ridge, SHIRTS, sitter, speakers, truss, zipline } from '../nibiru/models'

const BLACK = '#12101c'
const GREEN = '#3dff5a'
const MAGENTA = '#d21fd6'
const PURPLE = '#7a1fc8'
const PINK = '#ff5ac8'
const WHITE = '#f6f3fa'
const STEEL = '#6a6f8c'
const ACTS = ['BEACH, PLEASE!'] // pe ecrane ajung artiștii din Site.brand

/** Triunghiul verde cu vârful în jos, semnul festivalului, cu sigla pe el. */
const badge = (k: Kit, w: number, x: number, y: number, z: number, ry = 0) => k.at(x, y, z, ry, 1, () => {
  const h = w * 0.82
  const tri = (s: number) => new THREE.Shape([new THREE.Vector2((-w / 2) * s, h * 0.5 * s), new THREE.Vector2((w / 2) * s, h * 0.5 * s), new THREE.Vector2(0, -h * 0.5 * s)])
  k.geo(new THREE.ExtrudeGeometry(tri(1.2), { depth: 0.5, bevelEnabled: false }), BLACK, 0, h / 2, -0.55)
  k.geo(new THREE.ShapeGeometry(tri(1)), '#5be846', 0, h / 2 + h * 0.03, 0)
  const edge = [[-w / 2, h * 1.03], [w / 2, h * 1.03], [0, h * 0.03]].map(([a, b]): [number, number, number] => [a * 1.06, b + (b > 1 ? 0.3 : -0.5), 0.06])
  edge.forEach((p, i) => k.bar(p, edge[(i + 1) % 3], w * 0.016, GREEN, { glow: true }))
  k.logo('beach-please', w * 1.05, 0, h * 0.02, 0.3)
})
/** Palmier de neon, ca pe afișul festivalului. */
const neonPalm = (k: Kit, x: number, z: number, h: number, color: Hex, lean = 1) => k.at(x, 0, z, 0, 1, () => {
  const top: [number, number, number] = [lean * h * 0.22, h, 0]
  k.cyl(0.9, 1.1, 0.5, BLACK, 0, 0, 0, 16)
  for (let i = 0; i < 6; i++) { const [a, b] = [i / 6, (i + 1) / 6]; k.bar([top[0] * a * a, h * a, 0], [top[0] * b * b, h * b, 0], 0.34 - i * 0.025, i % 2 ? PINK : MAGENTA, { glow: true }) }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const [c, s, r] = [Math.cos(a), Math.sin(a), h * 0.36]
    const mid: [number, number, number] = [top[0] + c * r * 0.6, h + h * 0.1, s * r * 0.6]
    k.bar(top, mid, 0.17, color, { glow: true })
    k.bar(mid, [top[0] + c * r, h - h * 0.1, s * r], 0.12, color, { glow: true })
  }
  k.light(top[0], h, 0, color, 12)
})
/** Cub LED de pe turnurile scenei: ecran în față, muchii de neon. */
const cube = (k: Kit, w: number, h: number, d: number, x: number, y: number, z: number, ry: number, line: Hex, side: Hex, screen = true) => k.at(x, y, z, ry, 1, () => {
  k.box(w, h, d, side, 0, 0, 0)
  if (screen) k.screen(w - 0.9, h - 0.9, 0, 0.45, d / 2 + 0.08, 0, w > 9 ? ACTS : undefined)
  else for (let i = 0; i < 4; i++) k.box((w - 1) / 4, h - 1.2, 0.15, [GREEN, BLACK, PINK, '#2fd6c8'][(i + Math.round(w)) % 4], (i - 1.5) * ((w - 1) / 4), 0.6, d / 2 + 0.05)
  // spatele se vede dinspre sat: două linii de lumină
  for (const y of [h * 0.25, h * 0.7]) k.box(w * 0.8, 0.22, 0.2, line, 0, y, -d / 2 - 0.05, { glow: true })
  for (const s of [-1, 1]) { k.box(0.28, h, 0.28, line, (s * w) / 2, 0, d / 2 + 0.1, { glow: true }); k.box(w + 0.28, 0.28, 0.28, line, 0, s > 0 ? h - 0.14 : -0.14, d / 2 + 0.1, { glow: true }) }
})

/** Main Stage: turnuri din cuburi LED, triunghiul verde deasupra, aripi în trepte, pasarela cheie și Golden Circle. */
const bpMain: Model = (k) => {
  k.rbox(88, 2.6, 18, BLACK, 0, 0, -1, 0.3)
  for (const y of [0.7, 1.5, 2.3]) k.box(88.2, 0.2, 0.3, y === 1.5 ? GREEN : MAGENTA, 0, y, 8.05, { glow: true })
  k.as('gloss', () => k.box(86, 0.12, 17, '#2a1a3c', 0, 2.6, -1))
  // peretele din mijloc, cu ecranul mare și portalul
  k.box(34, 25, 1, BLACK, 0, 2.6, -8.5)
  k.screen(29, 16, 0, 5, -7.8, 0, ACTS)
  for (const [w, h, c, z] of [[33, 20.5, MAGENTA, -7.4], [36.5, 23, GREEN, -5.6], [40, 25.5, MAGENTA, -3.8]] as const) {
    for (const s of [-1, 1]) k.box(0.45, h, 0.45, c, (s * w) / 2, 2.6, z, { glow: true })
    k.box(w + 0.45, 0.45, 0.45, c, 0, 2.6 + h, z, { glow: true })
  }
  k.rbox(44, 2.4, 15, BLACK, 0, 28.2, -2, 0.3)
  for (const z of [-9, 5.4]) k.box(44, 0.3, 0.3, GREEN, 0, 28.2, z, { glow: true })
  for (let i = -6; i <= 6; i++) k.cyl(0.35, 0.6, 1.1, '#37324f', i * 3.2, 27.1, 4, 8)
  badge(k, 19, 0, 30.5, 5.6)
  badge(k, 13, 0, 9, -9.6, Math.PI)
  badge(k, 19, 0, 30.5, 4.4, Math.PI)
  k.sign('BEACH, PLEASE!', 26, 3.2, 0, 22.4, -9.3, BLACK, '#5bff6e', Math.PI)
  for (const s of [-1, 1]) {
    // turnurile: cuburi puse unul peste altul, ușor răsucite
    cube(k, 15, 9, 9, s * 28, 2.6, -3, -s * 0.1, MAGENTA, '#4a1470')
    cube(k, 13, 8, 8, s * 27, 11.8, -3, -s * 0.22, GREEN, '#1b1430')
    cube(k, 14.5, 7, 8, s * 28.5, 20, -3.4, -s * 0.06, PINK, '#5c1a86')
    cube(k, 9, 6, 7, s * 27.4, 27.2, -3.4, -s * 0.3, GREEN, '#1b1430', false)
    cube(k, 5, 4.6, 5, s * 28.6, 33.4, -3.4, s * 0.2, MAGENTA, '#4a1470', false)
    cube(k, 11, 8, 8, s * 40, 2.6, -2, -s * 0.2, GREEN, '#1b1430', false)
    cube(k, 9.5, 7, 7, s * 39.4, 10.8, -2.4, -s * 0.34, MAGENTA, '#4a1470')
    cube(k, 7, 5.4, 6, s * 40.4, 18, -2.4, -s * 0.1, GREEN, '#1b1430', false)
    // aripile în trepte, ca pe planul oficial
    ;[[46, 12, 8.5], [53.5, 9, 7.5]].forEach(([x, h, w], i) => k.at(s * x, 0, 2 + i * 2, -s * (0.26 + i * 0.1), 1, () => { k.rbox(w, h, 1.2, '#2a1048', 0, 0, 0, 0.2); k.screen(w - 0.9, h - 2.8, 0, 1.8, 0.7); k.box(w, 0.3, 0.3, i ? MAGENTA : GREEN, 0, h, 0.6, { glow: true }) }))
    for (const z of [-9.4, 5]) truss(k, s * 20.8, z, 28.4, 1.8)
    speakers(k, s * 18.2, 26, 7, 10)
    for (let i = 0; i < 5; i++) k.rbox(2.3, 1.7, 1.8, '#23203a', s * (6.4 + i * 3), 0, 10.4, 0.15)
    neonPalm(k, s * 35, 8.6, 13, '#28c8ff', -s); neonPalm(k, s * 47.5, 10, 10, GREEN, s)
    // turnurile de sunet
    k.at(s * 21.5, 0, 46, 0, 1, () => { truss(k, 0, 0, 14, 1.6); speakers(k, 0, 13, 1, 5); k.box(4.6, 0.3, 0.3, GREEN, 0, 14.2, 0.9, { glow: true }); k.light(0, 14, 1, GREEN, 8) })
    // flăcările de pe marginea scenei
    for (const x of [11, 23, 34]) { k.cyl(0.5, 0.6, 1, STEEL, s * x, 2.6, 7, 10); k.geo(new THREE.ConeGeometry(0.75, 4.6, 8), '#ff7a1f', s * x, 5.7, 7, { glow: true }); k.geo(new THREE.ConeGeometry(0.36, 3, 8), '#ffe27a', s * x, 5, 7.2, { glow: true }); k.light(s * x, 5, 7, '#ff8a2a', 11) }
  }
  // pasarela în formă de cheie
  k.rbox(5, 2.2, 28, BLACK, 0, 0, 22, 0.2)
  k.box(3.4, 0.1, 27.6, '#2fbf46', 0, 2.2, 22, { kind: 'gloss' })
  for (const s of [-1, 1]) k.box(0.25, 0.28, 28, GREEN, s * 2.55, 1.95, 22, { glow: true })
  k.cyl(6, 6, 2.2, BLACK, 0, 0, 40, 40)
  k.disc(4.9, '#2fbf46', 0, 2.24, 40, { kind: 'gloss' })
  k.geo(new THREE.TorusGeometry(6.1, 0.22, 8, 48).rotateX(Math.PI / 2), GREEN, 0, 2.1, 40, { glow: true })
  // Golden Circle: gardul auriu din jurul pasarelei
  const arc = Array.from({ length: 25 }, (_, i): [number, number] => { const a = -0.16 + (i / 24) * (Math.PI + 0.32); return [Math.cos(a) * 17, 35 + Math.sin(a) * 14] })
  const rim: [number, number][] = [[17, 13], ...arc, [-17, 13]]
  rim.slice(1).forEach(([x, z], i) => { const [a, b] = rim[i]; for (const y of [0.55, 1.25]) k.bar([a, y, b], [x, y, z], 0.1, '#ffc53d', { kind: 'metal' }); k.cyl(0.1, 0.1, 1.4, '#ffc53d', x, 0, z, 6) })
  k.sign('GOLDEN CIRCLE', 8, 1.1, 0, 1.5, 49.3, BLACK, '#ffc53d')
  // regia
  k.at(0, 0, 54.6, 0, 1, () => { k.rbox(11, 1, 7, BLACK); k.rbox(11.6, 0.5, 7.6, PURPLE, 0, 6); for (const x of [-5, 5]) for (const z of [-3, 3]) k.cyl(0.14, 0.14, 5.4, STEEL, x, 0.8, z, 8); k.box(9, 0.8, 0.2, '#7ee2ff', 0, 2, -1.6, { glow: true }); badge(k, 4, 0, 6.6, 3.6) })
  // artiștii
  k.performer('singer', 0, 2.2, 40, 2.1, GREEN)
  k.performer('singer', -5.5, 2.7, 3, 1.9, WHITE, 0.2); k.performer('singer', 6.5, 2.7, 4, 1.9, PINK, -0.3)
  ;[-14, -10.5, 11, 14.5].forEach((x, i) => k.performer('dancer', x, 2.7, 2.6 + (i % 2) * 1.4, 1.8, i % 2 ? GREEN : '#28c8ff', i * 0.3 - 0.4))
  k.rbox(13, 3.4, 4, BLACK, 0, 2.6, -3.6, 0.3); k.box(12, 2.2, 0.2, MAGENTA, 0, 3.2, -1.5, { glow: true })
  k.performer('dj', 0, 6, -3.8, 2, '#f6f3fa'); k.rbox(6, 1.6, 1.4, '#2b1a4a', 0, 6, -2.2, 0.2)
  ;[-38, -28, -15, -6, 6, 15, 28, 38].forEach((x, i) => { k.beam(x, 29, 3, i % 2 ? MAGENTA : GREEN, 82, i * 1.1, 0.07); k.light(x, 28, 4, i % 2 ? PINK : GREEN, 12) })
  ;[-20, -8, 8, 20].forEach((x, i) => { k.beam(x, 31, 3, GREEN, 105, i * 1.7, 0.004); k.beam(x, 31, 3, i % 2 ? MAGENTA : GREEN, 105, i * 1.7 + 0.5, 0.004) })
  k.light(0, 14, -3, MAGENTA, 70)
  k.lamp(0, 16, 22, '#e05aff', 3.4, 78); k.lamp(0, 12, -24, '#5bff7a', 1.2, 46)
  k.firework(-30, 70, -16); k.firework(0, 82, -18); k.firework(30, 72, -16)
  // spatele: schele și tiruri
  for (const x of [-30, -15, 15, 30]) truss(k, x, -11, 24, 1.5)
  for (const [x, c] of [[-24, PURPLE], [-17, WHITE], [17, BLACK], [24, WHITE]] as const) { k.rbox(4, 4.2, 11, c, x, 0.8, -19, 0.3); for (const z of [-23, -15]) k.geo(new THREE.CylinderGeometry(0.8, 0.8, 4.2, 14).rotateZ(Math.PI / 2), '#15131c', x, 0.8, z) }
}

/** Platforma VIP: patru terase care coboară spre scenă, cu barul în spate. Ocupă 30 × 56. */
const bpVip: Model = (k) => {
  const levels = [[-21, 9.4], [-7, 7.2], [7, 5], [21, 2.8]]
  levels.forEach(([z, h], n) => {
    k.rbox(30, h, 14, n % 2 ? '#2a1250' : '#35176a', 0, 0, z, 0.25)
    k.box(30.1, 0.26, 0.3, n % 2 ? GREEN : MAGENTA, 0, h - 0.4, z + 7, { glow: true })
    for (const s of [-1, 1]) k.box(0.3, 0.26, 14, MAGENTA, s * 15, h - 0.4, z, { glow: true })
    k.as('wood', () => k.box(29.2, 0.12, 13.4, '#8a6a9a', 0, h, z))
    k.as('metal', () => {
      for (const y of [0.6, 1.2]) { k.bar([-14.6, h + y, z + 6.7], [14.6, h + y, z + 6.7], 0.06, WHITE); for (const s of [-1, 1]) k.bar([s * 14.6, h + y, z - 6.7], [s * 14.6, h + y, z + 6.7], 0.06, WHITE) }
      for (let x = -14.6; x <= 14.7; x += 3.65) k.bar([x, h, z + 6.7], [x, h + 1.2, z + 6.7], 0.06, WHITE)
    })
    // canapele, mese și oameni care se uită spre scenă
    for (let i = 0; i < 4; i++) {
      const x = i * 7 - 10.5
      if (n === 0) continue
      k.rbox(4.2, 0.6, 1.2, n % 2 ? MAGENTA : WHITE, x, h + 0.1, z - 2.4, 0.2); k.rbox(4.2, 1.4, 0.4, n % 2 ? MAGENTA : WHITE, x, h + 0.1, z - 3.1, 0.15)
      k.cyl(0.75, 0.75, 0.7, BLACK, x, h + 0.1, z - 0.6, 16); k.cyl(0.14, 0.14, 0.6, GREEN, x, h + 0.8, z - 0.6, 8, { glow: true })
      for (const s of [-1, 1]) k.at(x + s * 1.1, h + 0.6, z - 2.3, 0, 1, () => k.copy('sitter', SHIRTS[(i + n + s + 5) % 5], sitter))
      for (let g = 0; g < 2; g++) k.at(x + g * 1.7 - 1.4, h + 0.1, z + 3.6 + ((i + g) % 2), 0, 1, () => k.copy('guest', SHIRTS[(i * 2 + g + n) % 5], guest))
    }
    if (n) for (const s of [-1, 1]) neonPalm(k, s * 13.2, z - 4.6, h + 5.4, n % 2 ? '#28c8ff' : GREEN, -s)
    // scările dintre terase
    if (n < 3) for (let i = 0; i < 4; i++) k.box(3, 0.5, 0.8, '#b98ad0', 0, h - 0.6 - i * 0.55, z + 7.4 + i * 0.75)
  })
  // barul de sus
  k.rbox(26, 4.4, 5, BLACK, 0, 9.5, -24.6, 0.3)
  k.rbox(24, 1.9, 0.3, '#ffd98a', 0, 11.2, -22, 0.1, { glow: true })
  k.rbox(24, 1.2, 1.2, MAGENTA, 0, 9.5, -20.8, 0.2)
  for (let i = 0; i < 8; i++) { k.cyl(0.35, 0.35, 1, WHITE, i * 3 - 10.5, 9.5, -19.2, 12); k.at(i * 3 - 10.5, 10, -18.6, Math.PI, 1, () => k.copy('guest', SHIRTS[i % 5], guest)) }
  k.sign('ULTRA VIP', 15, 2.6, 0, 14.3, -22.4, BLACK, '#ffc53d')
  k.sign('VIP', 5, 1.7, 0, 0.6, 28.15, '#2a1250', '#ffffff')
  k.light(0, 14, -20, MAGENTA, 26); k.light(0, 8, 10, GREEN, 16)
}

/** Poarta festivalului: zid magenta cu uși luminate, triunghiuri verzi și culoarul Fast Lane. */
const bpGate: Model = (k) => {
  for (let i = -3; i <= 3; i++) {
    const x = i * 5.6
    k.rbox(2.6, 9.4, 4, i % 2 ? '#a81bb8' : MAGENTA, x, 0, 0, 0.2)
    for (const s of [0, Math.PI]) badge(k, 2.2, x + (s ? -0 : 0), 6.4, s ? -2.2 : 2.2, s)
    if (i === 3) continue
    k.rbox(3.2, 3.6, 3.8, '#8a16a0', x + 2.8, 5.8, 0, 0.1)
    k.box(3, 0.18, 0.2, GREEN, x + 2.8, 5.7, 2, { glow: true })
    k.rbox(0.6, 2.2, 2.4, '#e8e6f0', x + 2.8, 0, 0, 0.15, { kind: 'metal' }); k.box(0.4, 0.15, 1.6, GREEN, x + 2.8, 2.2, 0, { glow: true })
    k.light(x + 2.8, 4.4, 2, PINK, 8)
  }
  k.rbox(30, 4.2, 2.2, BLACK, 0, 9.4, 0, 0.3)
  for (const s of [1, -1]) k.sign('BEACH, PLEASE!', 26, 3.4, 0, 9.8, s * 1.15, BLACK, '#5bff6e', s > 0 ? 0 : Math.PI)
  badge(k, 9, 0, 13.8, 0.4)
  for (const s of [-1, 1]) neonPalm(k, s * 18.6, 2.4, 11, '#28c8ff', s)
  // culoarele de intrare și coada
  for (let i = 0; i <= 6; i++) for (const y of [0.7, 1.4]) k.bar([i * 5.6 - 16.8, y, 3], [i * 5.6 - 16.8, y, 11], 0.08, '#cfd3e2', { kind: 'metal' })
  for (let i = 0; i < 18; i++) k.at((i % 6) * 5.6 - 14, 0, 4.4 + Math.floor(i / 6) * 1.9 + (i % 2) * 0.5, Math.PI, 1, () => k.copy('guest', SHIRTS[i % 5], guest))
  // Fast Lane: covorul și arcada ei, pe dreapta
  k.box(5, 0.12, 10, MAGENTA, 14, 0.34, 7.5)
  for (const z of [4, 8, 12]) { for (const s of [-1, 1]) k.box(0.4, 5, 0.4, PURPLE, 14 + s * 2.5, 0, z); k.box(5.4, 0.5, 0.5, GREEN, 14, 5, z, { glow: true }) }
  k.sign('FAST LANE', 5, 1.1, 14, 5.5, 12.1, MAGENTA)
}

/** Magazinul oficial: hala verde de pe plan, cu sigla pe fațadă. */
const merchHall: Model = (k) => {
  k.rbox(24, 7, 17, '#1f8f3a', 0, 0, 0, 0.3)
  for (const s of [-1, 1]) k.box(25, 0.5, 9.8, s > 0 ? '#49d95f' : '#36b94c', 0, 8.3, s * 4.4, { rx: s * 0.3 })
  for (const s of [-1, 1]) k.geo(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-8.4, 0), new THREE.Vector2(8.4, 0), new THREE.Vector2(0, 2.7)])).rotateY((s * Math.PI) / 2), '#1f8f3a', s * 12, 6.9, 0)
  k.box(18, 3.6, 0.2, '#ffe9b8', 0, 0.4, 8.55, { glow: true })
  for (let i = 0; i <= 6; i++) k.box(0.22, 3.7, 0.3, BLACK, i * 3 - 9, 0.4, 8.62)
  k.box(24.4, 0.3, 0.3, GREEN, 0, 4.8, 8.7, { glow: true })
  k.sign('MERCH OFICIAL', 15, 1.8, 0, 5.1, 8.75, BLACK, '#5bff6e')
  badge(k, 7, 0, 9.4, 8.6)
  for (const [x, c] of [[-8, MAGENTA], [-5, BLACK], [5, GREEN], [8, WHITE]] as const) { k.cyl(0.08, 0.08, 2.4, STEEL, x, 0, 10.6, 6); k.rbox(1.7, 1.5, 0.3, c, x, 1, 10.6, 0.12) }
  k.light(0, 3, 10, '#ffe9b8', 18)
}

/** Colțul de relaxare: palmierii de neon, scaunul de plajă și casetofonul de pe afiș, plus fotolii moi. */
const chillZone: Model = (k) => {
  k.disc(15.5, '#eccf95', 0, 0.36, 0, { kind: 'sand' })
  neonPalm(k, -10, -6, 14, '#28c8ff', 1); neonPalm(k, 10, -6, 12, '#28c8ff', -1); neonPalm(k, 0, -11, 9, GREEN, 1)
  // scaunul de plajă uriaș
  k.at(-4.6, 0.4, 0, 0.3, 1, () => {
    for (const s of [-1, 1]) { k.bar([s * 1.9, 0, 2.2], [s * 1.9, 5, -2], 0.2, '#28c8ff'); k.bar([s * 1.9, 0, -2], [s * 1.9, 2.6, 2.4], 0.2, '#28c8ff') }
    for (let i = 0; i < 6; i++) k.box(3.5, 0.16, 1.15, i % 2 ? WHITE : PINK, 0, 2 + i * 0.48, 0.5 - i * 0.43, { rx: 0.84 })
    for (let i = 0; i < 3; i++) k.box(3.5, 0.16, 1, i % 2 ? PINK : WHITE, 0, 2.1 + i * 0.06, 1.1 + i * 0.7)
  })
  // casetofonul
  k.at(5, 0.4, 0.6, -0.3, 1, () => {
    k.rbox(8, 4.4, 2.4, '#5a2fc2', 0, 0, 0, 0.4, { kind: 'gloss' }); k.rbox(5.4, 0.4, 0.5, '#28c8ff', 0, 5.2, 0, 0.15)
    for (const s of [-1, 1]) { k.box(0.4, 1.1, 0.5, '#28c8ff', s * 2.6, 4.3, 0); k.geo(new THREE.CylinderGeometry(1.35, 1.35, 0.3, 24).rotateX(Math.PI / 2), BLACK, s * 2.4, 2, 1.25); k.geo(new THREE.TorusGeometry(1.35, 0.12, 8, 28), PINK, s * 2.4, 2, 1.42, { glow: true }); k.ball(0.45, '#28c8ff', s * 2.4, 2, 1.4, 1) }
    k.box(1.6, 1, 0.1, '#ffd98a', 0, 2.2, 1.25, { glow: true })
  })
  for (let i = 0; i < 13; i++) {
    const a = 0.1 + i * 0.245
    const [x, z] = [Math.cos(a) * (10 + (i % 2) * 2.4), Math.sin(a) * (10 + (i % 2) * 2.4)]
    k.ball(1.05, [MAGENTA, GREEN, PURPLE, '#28c8ff'][i % 4], x, 0.75, z, 1)
    if (i % 3) k.at(x, 1.1, z, a, 1, () => k.copy('sitter', SHIRTS[i % 5], sitter))
  }
  k.sign('CHILL ZONE', 8, 1.6, 0, 0.6, 7.2, BLACK, '#5bff6e')
  k.light(0, 6, 0, '#28c8ff', 26)
}

/** Heliportul pentru artiști, cu elicopterul pe el. */
const helipad: Model = (k) => {
  k.as('asphalt', () => k.cyl(13.5, 13.8, 0.4, '#5d6078', 0, 0, 0, 48))
  k.geo(new THREE.RingGeometry(10.6, 11.4, 48).rotateX(-Math.PI / 2), WHITE, 0, 0.44, 0)
  for (const x of [-3.4, 3.4]) k.strip(1.5, 10, WHITE, x, 0.45, 0)
  k.strip(6, 1.5, WHITE, 0, 0.45, 0)
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.ball(0.28, GREEN, Math.cos(a) * 12.6, 0.6, Math.sin(a) * 12.6, 0, { glow: true }) }
  k.at(0, 0.5, 0, 0.7, 1.25, () => {
    for (const s of [-1, 1]) { k.bar([s * 1.3, 0.2, -2.6], [s * 1.3, 0.2, 2.4], 0.12, STEEL); for (const z of [-1.3, 1.3]) k.bar([s * 1.3, 0.2, z], [s * 0.7, 1.2, z], 0.1, STEEL) }
    k.geo(new THREE.SphereGeometry(1, 20, 14).scale(1.45, 1.35, 2.5), BLACK, 0, 2.2, 0, { kind: 'gloss' })
    k.geo(new THREE.SphereGeometry(1, 18, 12).scale(1.28, 1.1, 1.5), '#7fd0ff', 0, 2.4, 1.2, { kind: 'gloss' })
    k.bar([0, 2.6, -1.8], [0, 3.2, -7.4], 0.32, BLACK); k.box(0.2, 2, 1.1, MAGENTA, 0, 2.8, -7.5); k.box(2.4, 0.14, 0.7, MAGENTA, 0, 3, -6.6)
    k.cyl(0.2, 0.3, 0.9, STEEL, 0, 3.4, 0, 8)
    k.wheel(0, 4.3, 0, 1.6, (w) => { for (const a of [0, Math.PI / 2]) w.box(11.4, 0.08, 0.42, '#39405e', 0, 0, 0, { ry: a }); w.ball(0.3, STEEL, 0, 0.05, 0, 0) }, 'y')
  })
  k.light(0, 2, 0, GREEN, 16)
}

/** Campingul de pe plan: corturi gata montate, glamping, case container, rulote și corturi-stea. Ocupă 118 × 44. */
const bpCamping: Model = (k) => {
  k.as('paving', () => { k.box(118, 0.14, 3.4, '#e9d9b4'); for (const x of [-30, 0, 30]) k.box(3, 0.16, 40, '#e9d9b4', x) })
  // corturile mari în stea, la capete de rânduri
  for (const [x, z, s] of [[-55, -15, 1.5], [-30, -19, 1], [-1.5, -18, 1], [30, -18, 1], [55, -18, 1], [55, 16, 1], [-1.5, 17, 1]]) k.at(x, 0, z, x, s, () => {
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.78; k.geo(new THREE.ConeGeometry(3.2, 4.4, 4).scale(1, 1, 0.5), PINK, Math.cos(a) * 1.5, 2.5, Math.sin(a) * 1.5, { ry: -a }) ; k.bar([0, 4.6, 0], [Math.cos(a) * 5, 0.1, Math.sin(a) * 5], 0.06, WHITE) }
    k.ball(0.3, GREEN, 0, 5, 0, 0, { glow: true }); k.light(0, 3, 0, PINK, 10)
  })
  // corturi pentru două persoane, rânduri drepte
  for (let r = 0; r < 4; r++) for (let i = 0; i < 10; i++) k.at(-51 + i * 2.1, 0.05, 4.6 + r * 4.2, Math.PI / 2, 0.62, () => k.copy('ridge', r % 2 ? '#f6f3fa' : '#ff8ad8', ridge))
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) k.at(-47 + i * 3.1, 0.05, -5 - r * 4.4, (i % 3) * 0.2, 0.8, () => k.copy('igloo', ['#f6f3fa', '#b79bff', '#7ee2a8'][(i + r) % 3], igloo))
  // case container, pe două rânduri
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) k.at(-25 + i * 4, 0.1, -6 - r * 5.4, 0, 1, () => { k.rbox(3.5, 2.7, 2.9, r % 2 ? '#2b2544' : BLACK, 0, 0, 0, 0.12); k.box(1, 1.9, 0.1, '#ffd98a', 0.8, 0.1, 1.48, { glow: true }); k.box(0.9, 0.9, 0.1, '#9fe3ff', -0.8, 1, 1.48, { glow: true }) })
  // glamping
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) bellTent(k, 6.8 + i * 8.6, -8 - r * 9)
  // rulotele
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) k.at(36 + i * 5, 0.1, -8 - r * 9, 0, 1, () => { k.rbox(2.7, 2.9, 6, WHITE, 0, 0.5, 0, 0.35, { kind: 'gloss' }); k.rbox(2.6, 1.8, 1.5, WHITE, 0, 0.5, 3.3, 0.3, { kind: 'gloss' }); k.box(2.2, 0.8, 0.1, '#1a2233', 0, 1.4, 4.05); k.box(2.75, 0.35, 5.4, i % 2 ? MAGENTA : '#5bbf4a', 0, 1.6, 0); for (const z of [-1.8, 2.8]) k.geo(new THREE.CylinderGeometry(0.5, 0.5, 2.8, 12).rotateZ(Math.PI / 2), '#15131c', 0, 0.5, z) })
  // barul campingului, dușurile și focul
  k.at(-17, 0, 11, 0, 1, () => { k.disc(8.4, '#d9b98a', 0, 0.18, 0, { kind: 'sand' }); for (let i = 0; i < 4; i++) k.bar([Math.cos(i * 1.57), 0.2, Math.sin(i * 1.57)], [0, 1.5, 0], 0.16, '#5a3a20'); k.geo(new THREE.ConeGeometry(0.8, 2.4, 8), '#ff8a2a', 0, 1.4, 0, { glow: true }); k.light(0, 1.6, 0, '#ff9a3d', 18); for (let i = 0; i < 9; i++) { const a = i * 0.7; k.at(Math.cos(a) * 5, 0.2, Math.sin(a) * 5, -a - Math.PI / 2, 1, () => k.copy('sitter', SHIRTS[i % 5], sitter)) } })
  k.at(15, 0, 12, 0, 1, () => { k.rbox(20, 3.6, 6, PURPLE, 0, 0, 0, 0.25); k.rbox(21, 0.4, 7, GREEN, 0, 3.6, 0, 0.12); k.box(16, 1.7, 0.2, '#ffd98a', 0, 1.2, 3.05, { glow: true }); k.sign('CAMPING BAR', 11, 1.6, 0, 4, 3.1, BLACK, '#5bff6e'); k.light(0, 3, 4, '#ffd98a', 14) })
  k.at(43, 0, 12, 0, 1, () => { for (let i = 0; i < 8; i++) { k.rbox(2, 3, 2.4, '#2f86c9', i * 2.4 - 8.4, 0.2, 0, 0.15); k.box(0.3, 0.12, 0.05, GREEN, i * 2.4 - 8.4, 2.6, 1.24, { glow: true }) } k.sign('DUȘURI ȘI WC', 9, 1.4, 0, 3.4, 0.9, '#0e7bd0') })
}

/** Gazonul din fața Main Stage: plăci de protecție și sârme cu becuri spre scenă. Coordonatele sunt ale modelului bpMain. */
export const stageFloor = (k: Kit) => {
  for (let r = 0; r < 7; r++) for (let i = -13; i <= 13; i++) if (Math.abs(i) < 13 - (r % 2)) k.strip(3.5, 2.1, (i + r) % 2 ? '#c9c6d4' : '#b9b5c8', i * 3.8 + (r % 2) * 1.9, 0.2, 13.4 + r * 2.5)
  for (let r = 0; r < 7; r++) for (const x of [-3.8, 0, 3.8]) k.strip(3.5, 1.9, (r + x) % 2 ? '#c9c6d4' : '#b9b5c8', x, 0.2, 48 + r * 2.2)
}

/** Flamingo gonflabil, mare cât o mașină. */
export const neonFloat = (k: Kit) => {
  k.geo(new THREE.TorusGeometry(2.2, 0.85, 12, 28).rotateX(Math.PI / 2), PINK, 0, 0.9, 0, { kind: 'gloss' })
  const neck: [number, number, number][] = [[0, 1.2, 2], [0, 3, 2.9], [0, 4.5, 2.3], [0, 4.9, 3.2]]
  neck.slice(1).forEach((p, i) => { k.bar(neck[i], p, 0.5 - i * 0.06, PINK, { kind: 'gloss' }); k.ball(0.46, PINK, ...p, 1) })
  k.bar([0, 4.9, 3.3], [0, 4.4, 4.2], 0.24, BLACK)
  for (const s of [-1, 1]) k.geo(new THREE.SphereGeometry(1, 12, 8).scale(0.4, 0.8, 1.5), '#ff8ad8', s * 2.5, 1.7, -0.4, { kind: 'gloss' })
}

export const BEACH_MODELS = {
  /** doar un loc pe hartă, fără clădire */
  marker: () => {},
  bpMain, bpVip, bpGate, bpEssence: castleStage('THE ESSENCE'), merchHall, chillZone, helipad, bpCamping,
  bpZipNorth: zipline(47, 56, MAGENTA, '#49d95f'), bpZipSouth: zipline(28, 27, MAGENTA, '#49d95f'),
} satisfies Record<string, Model>
