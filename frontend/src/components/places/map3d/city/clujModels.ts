// Owner: Onete. Clădirile și scenele din Cluj, desenate de noi după fotografii publice: stadionul, sala, cazinoul, pavilionul de pe lac.
import * as THREE from 'three'
import { seeded, type Hex, type Kit } from '../kit'
import type { Model } from '../models'
import { guest, SHIRTS, speakers, truss } from '../nibiru/models'
import { tree } from '../scenery'

const AMBER = '#ffb13d'
const ORANGE = '#ff6f3d'
const GOLD = '#ffe0a0'
const DARK = '#191424'
const STEEL = '#8a8fa8'
const STONE = '#f4eee2'
const BRONZE = '#8a5a3a'

/** Planul inelar al stadionului: elipsă puțin pătrată, pe axa lui reală. */
export const ARENA = { x: -80, z: 4, turn: 0.29, across: 52, along: 64 }
/** Un punct de pe stadion: unghiul, cât din rază (1 = fațada). */
export const onArena = (a: number, r: number): [number, number] => {
  const [c, s] = [Math.cos(a), Math.sin(a)]
  const e = 2 / 2.35
  const [u, v] = [Math.sign(c) * Math.abs(c) ** e * ARENA.across * r, Math.sign(s) * Math.abs(s) ** e * ARENA.along * r]
  const [ct, st] = [Math.cos(ARENA.turn), Math.sin(ARENA.turn)]
  return [ARENA.x + u * ct + v * st, ARENA.z - u * st + v * ct]
}
/** Acoperișul ondulat: înalt pe laturile lungi, coboară spre peluze. */
const crest = (a: number) => 15.5 + 4.5 * Math.cos(2 * a) + 1.2 * Math.cos(3 * a + 0.6)
/** Cele două despărțituri din inel, la colțuri. */
const GAPS = [1.02, 4.35]
const open = (a: number) => GAPS.some((g) => Math.abs(a - g) < 0.06)

export function clujArena(k: Kit, few: boolean) {
  const n = few ? 96 : 168
  const face = (from: number, to: number, profile: (a: number) => [number, number][], color: (i: number, row: number) => Hex, o?: { glow?: boolean; kind?: 'gloss' | 'metal' }) => {
    const bins = new Map<Hex, number[]>()
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]
      if (a < from || a > to || open((a + b) / 2)) continue
      const [p, q] = [profile(a), profile(b)]
      for (let j = 0; j + 1 < p.length; j++) {
        const c = color(i, j)
        const list = bins.get(c) ?? []
        const v = (ang: number, [r, y]: [number, number]) => { const [x, z] = onArena(ang, r); return [x, y, z] }
        const [s, t, u, w] = [v(a, p[j]), v(b, q[j]), v(b, q[j + 1]), v(a, p[j + 1])]
        list.push(...s, ...u, ...t, ...s, ...w, ...u, ...s, ...t, ...u, ...s, ...u, ...w) // două fețe: se vede și dinăuntru
        bins.set(c, list)
      }
    }
    for (const [c, at] of bins) k.geo(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), c, 0, 0, 0, o)
  }
  // terenul: pista roșie și gazonul acoperit pentru concert
  const oval = (r: number) => Array.from({ length: 72 }, (_, i) => onArena((i / 72) * Math.PI * 2, r))
  k.flat(oval(0.62), '#b5533f', 0.5)
  k.flat(oval(0.52), '#6d6a7c', 0.56, 0, { kind: 'paving' })
  // tribunele în trepte
  const ROWS = few ? 7 : 11
  const row = (i: number): [number, number] => [0.61 + i * (0.27 / ROWS), 1.6 + i * (9.6 / ROWS)]
  face(0, 7, () => Array.from({ length: ROWS }, (_, i) => [row(i), [row(i + 1)[0], row(i)[1]] as [number, number], row(i + 1)]).flat(), (i, j) => (i % 14 === 0 ? '#c9c4d6' : j % 3 === 2 ? '#3c4058' : '#5b6080'))
  face(0, 7, () => [[0.61, 0.4], row(0)], () => '#3c4058')
  // publicul din tribune
  const rand = seeded(41)
  for (let i = 0; i < (few ? 500 : 1500); i++) {
    const a = rand() * Math.PI * 2
    if (open(a) || Math.abs(a - 4.71) < 0.42) continue
    const [r, y] = row(Math.floor(rand() * ROWS))
    const [x, z] = onArena(a, r + 0.012)
    k.at(x, y, z, Math.atan2(ARENA.x - x, ARENA.z - z), 0.95, () => k.copy('fan', SHIRTS[Math.floor(rand() * SHIRTS.length)], fan))
  }
  // acoperișul argintiu din nervuri, apoi fațada care se strânge spre pământ
  face(0, 7, (a) => { const h = crest(a); return [[0.8, h - 0.6], [0.86, h + 0.9], [0.93, h + 0.7], [0.985, h - 1.4], [1.01, h - 4.2], [1, h * 0.45], [0.965, 2.4]] }, (i) => (i % 2 ? '#e3e6ee' : '#c6cbd8'), { kind: 'gloss' })
  face(0, 7, (a) => [[0.8, crest(a) - 0.6], [0.88, 11.2]], () => '#2c3046')
  face(0, 7, () => [[0.965, 2.4], [0.95, 0]], (i) => (i % 5 ? '#39405e' : '#ffd9a0'))
  face(0, 7, (a) => [[0.797, crest(a) - 0.75], [0.797, crest(a) - 0.35]], () => AMBER, { glow: true })
  face(0, 7, (a) => [[1.004, crest(a) * 0.45 - 0.2], [1.004, crest(a) * 0.45 + 0.2]], () => ORANGE, { glow: true })
  for (let i = 0; i < 18; i++) { const [x, z] = onArena((i / 18) * Math.PI * 2, 0.79); k.light(x, crest((i / 18) * Math.PI * 2) - 1, z, i % 2 ? AMBER : GOLD, 13) }
  // porțile: pasaje cu nume, în cele două despărțituri
  GAPS.forEach((a, i) => {
    const [x, z] = onArena(a, 0.99)
    const [p, q] = onArena(a, 1.2)
    k.at(x, 0, z, Math.atan2(p - x, q - z), 1, () => { for (const s of [-3.4, 3.4]) k.rbox(1, 7, 1.2, DARK, s); k.rbox(8, 2, 1.4, DARK, 0, 7, 0, 0.2); k.sign(i ? 'ACCES ARTIȘTI' : 'ACCES PUBLIC', 7, 1.5, 0, 7.25, 0.78, DARK, AMBER) })
  })
  const [x, z] = onArena(1.6, 0.7)
  k.lamp(x, 22, z, '#ffb46a', 1.8, 60)
}
const fan = (k: Kit) => { k.box(0.75, 1, 0.5, '#ffffff', 0, 0.25); k.box(0.42, 0.45, 0.42, '#e8b890', 0, 1.25) }

/** Main Stage: planeta Saturn deasupra, inele de lumină care ies din pământ și aripi de ecrane. Se uită spre +z. */
export const satStage: Model = (k) => {
  k.rbox(52, 2.6, 14, DARK, 0, 0, 0, 0.3)
  for (const y of [0.8, 1.8]) k.box(52.2, 0.22, 0.3, y > 1 ? AMBER : ORANGE, 0, y, 7.05, { glow: true })
  k.box(51, 0.12, 13, '#3a2a30', 0, 2.6, 0, { kind: 'gloss' })
  k.box(30, 19, 1, DARK, 0, 2.6, -5.4)
  k.screen(26, 13.5, 0, 5, -4.8, 0, ['MARTIN GARRIX', 'CALVIN HARRIS', 'SATURN'])
  // inelele planetei, ca niște arcuri peste scenă
  for (const [r, c, z] of [[17, GOLD, -4.2], [20, AMBER, -3], [23.4, ORANGE, -1.8]] as const) k.geo(new THREE.TorusGeometry(r, 0.42, 8, 64, Math.PI), c, 0, 2.6, z, { glow: true })
  k.geo(new THREE.TorusGeometry(21.6, 1.1, 8, 56, Math.PI), DARK, 0, 2.6, -3.4, { kind: 'metal' })
  k.planet(6.4, 0, 33, -3, { color: '#f0cf86', look: 'bands', ring: true, moons: 1, seed: 6 })
  for (const x of [-2.4, 2.4]) k.bar([x, 24, -3.2], [x * 0.6, 28, -3], 0.3, STEEL, { kind: 'metal' })
  k.light(0, 33, -1, GOLD, 60)
  for (const s of [-1, 1]) {
    ;[[19.5, 15, 8.4, 0.12], [27.4, 11.4, 7.4, 0.3], [33.8, 8, 6, 0.5]].forEach(([x, h, w, turn], i) => k.at(s * x, 0, i * 1.7, -s * turn, 1, () => {
      k.rbox(w, h, 1, DARK, 0, 2.2, -1, 0.2); k.screen(w - 0.8, h - 1, 0, 2.7, -0.42)
      k.box(w, 0.3, 0.3, [GOLD, AMBER, ORANGE][i], 0, h + 2.2, -0.5, { glow: true }); k.box(0.3, h, 0.3, [GOLD, AMBER, ORANGE][i], (s * w) / 2, 2.2, -0.5, { glow: true })
    }))
    truss(k, s * 15.4, 5, 21, 1.5)
    speakers(k, s * 15.4, 20, 6.8, 9)
    for (let i = 0; i < 4; i++) k.rbox(2.2, 1.6, 1.7, '#23203a', s * (5 + i * 2.8), 0, 8.6, 0.15)
    k.at(s * 17, 0, 34, 0, 1, () => { truss(k, 0, 0, 11, 1.4); speakers(k, 0, 10.4, 0.9, 4); k.box(4, 0.3, 0.3, AMBER, 0, 11.2, 0.8, { glow: true }) })
    for (const x of [9, 22]) { k.cyl(0.45, 0.55, 0.9, STEEL, s * x, 2.6, 5.6, 10); k.geo(new THREE.ConeGeometry(0.7, 4.2, 8), '#ff7a1f', s * x, 5.4, 5.6, { glow: true }); k.geo(new THREE.ConeGeometry(0.34, 2.8, 8), '#ffe27a', s * x, 4.8, 5.8, { glow: true }) }
  }
  // pupitrul DJ-ului, pe un disc
  k.cyl(5.4, 6, 1.6, DARK, 0, 2.6, 0.4, 40)
  k.geo(new THREE.TorusGeometry(5.6, 0.2, 8, 44).rotateX(Math.PI / 2), AMBER, 0, 4.2, 0.4, { glow: true })
  k.rbox(6.6, 1.7, 1.6, '#2c2238', 0, 4.2, 2.4, 0.2); k.box(6, 1, 0.1, GOLD, 0, 4.5, 3.25, { glow: true })
  k.performer('dj', 0, 4.3, 0.7, 2.1, '#f6f3fa')
  ;[-15, -10.5, 10.5, 15].forEach((x, i) => k.performer('dancer', x, 2.7, 2.6, 1.8, i % 2 ? AMBER : '#f6f3fa', i * 0.3 - 0.4))
  // regia
  k.at(0, 0, 44, 0, 1, () => { k.rbox(9, 0.9, 6, DARK); k.rbox(9.6, 0.5, 6.6, '#b4532a', 0, 5.4); for (const x of [-4, 4]) for (const z of [-2.4, 2.4]) k.cyl(0.13, 0.13, 4.8, STEEL, x, 0.7, z, 6); k.box(7, 0.7, 0.2, GOLD, 0, 1.9, -1.4, { glow: true }) })
  ;[-24, -15, -6, 6, 15, 24].forEach((x, i) => { k.beam(x, 20, 1, i % 2 ? AMBER : ORANGE, 78, i * 1.1, 0.07); k.light(x, 19, 2, i % 2 ? GOLD : ORANGE, 12) })
  ;[-18, -7, 7, 18].forEach((x, i) => k.beam(x, 22, 1, i % 2 ? GOLD : AMBER, 100, i * 1.7, 0.004))
  k.lamp(0, 15, 20, '#ff9a4a', 3.2, 72)
  k.firework(-26, 66, -10); k.firework(0, 78, -12); k.firework(26, 68, -10)
}

/** Sala: cutie argintie cu fața de sticlă. Acoperișul e decupat, ca să se vadă concertul dinăuntru. Ocupă 64 × 50. */
export function clujHall(k: Kit) {
  const [w, d, h] = [63, 48, 15]
  k.box(w, 0.4, d, '#4a4658', 0, 0.1, 0)
  for (const s of [-1, 1]) {
    k.rbox(w, h, 2, '#cfd4e0', 0, 0, s * (d / 2 - 1), 0.3, { kind: 'gloss' })
    for (let i = 0; i < 12; i++) k.bar([i * 5.4 - 30, 1, s * (d / 2 + 0.06)], [i * 5.4 - 27.6, h - 0.6, s * (d / 2 + 0.06)], 0.22, i % 3 ? '#9aa1b8' : '#f6f3fa')
    k.box(w, 0.4, 0.3, AMBER, 0, h * 0.55, s * (d / 2 + 0.1), { glow: true })
  }
  k.rbox(2, h, d, '#b9bfd0', -w / 2 + 1, 0, 0, 0.3, { kind: 'gloss' })
  // intrarea de sticlă, spre stadion
  k.rbox(3, h - 1, d - 3, '#2a3858', w / 2 - 1.5, 0, 0, 0.2, { kind: 'gloss' })
  for (let i = 0; i < 12; i++) k.box(0.2, h - 3, 2.6, i % 4 ? '#ffcf8a' : '#fff1d0', w / 2 + 0.05, 1, i * 3.6 - 19.8, { glow: true })
  k.rbox(6, 0.6, d - 8, '#f6f3fa', w / 2 + 2, 4.6, 0, 0.2)
  k.sign('BTarena', 20, 4, w / 2 + 0.3, h - 0.6, 0, DARK, GOLD, Math.PI / 2)
  k.sign('BTarena', 20, 4, 0, h - 0.2, d / 2 + 0.2, DARK, GOLD)
  // rama acoperișului și grinzile
  for (const s of [-1, 1]) { k.rbox(w, 1.4, 7, '#e3e6ee', 0, h, s * (d / 2 - 3.5), 0.3, { kind: 'gloss' }); k.rbox(7, 1.4, d, '#d5d9e4', s * (w / 2 - 3.5), h, 0, 0.3, { kind: 'gloss' }) }
  for (let i = 0; i < 4; i++) { const x = i * 14 - 21; k.bar([x, h + 0.8, -d / 2 + 6], [x, h + 0.8, d / 2 - 6], 0.22, STEEL, { kind: 'metal' }); for (let z = -15; z <= 15; z += 10) k.light(x, h, z, i % 2 ? '#b79bff' : GOLD, 9) }
  // tribunele pe trei laturi
  for (let i = 0; i < 6; i++) {
    for (const s of [-1, 1]) k.box(40, 1.4 + i * 1.5, 1.9, i % 2 ? '#4a3a6a' : '#5d4a86', 5, 0.4, s * (11.4 + i * 1.9))
    k.box(1.9, 1.4 + i * 1.5, 22, i % 2 ? '#4a3a6a' : '#5d4a86', 25.5 - (5 - i) * 1.5 + 1.2, 0.4, 0)
  }
  const rand = seeded(5)
  for (let i = 0; i < 260; i++) { const r = Math.floor(rand() * 6); const s = rand() > 0.5 ? 1 : -1; k.at(5 + (rand() - 0.5) * 38, 1.8 + r * 1.5, s * (11.4 + r * 1.9), s > 0 ? Math.PI - 0.5 : 0.5, 0.9, () => k.copy('fan', SHIRTS[i % SHIRTS.length], fan)) }
}
/** Scena din sală; se uită spre +z. */
export const hallStage: Model = (k) => {
  k.rbox(21, 2, 7.5, DARK, 0, 0.5, 0, 0.3)
  k.box(21.2, 0.25, 0.3, '#b79bff', 0, 2, 3.8, { glow: true })
  k.box(20, 10, 0.6, DARK, 0, 2.5, -3.2)
  k.screen(18.6, 8.6, 0, 3.2, -2.8, 0, ['SATURN'])
  for (const s of [-1, 1]) { speakers(k, s * 10, 12, 2.4, 6); k.box(0.35, 10.4, 0.35, '#b79bff', s * 9.9, 2.5, -2.7, { glow: true }); k.beam(s * 7, 13, 1, '#b79bff', 24, s, 0.1) }
  k.rbox(4.6, 1.4, 1.4, '#2c2238', 0, 2.5, 1.4, 0.2); k.performer('dj', 0, 2.5, 0, 1.7, GOLD); k.performer('singer', 5, 2.5, 1.6, 1.6, '#f6f3fa', -0.2)
  k.light(0, 8, 0, '#b79bff', 40)
  k.lamp(0, 11, 10, '#a98bff', 3, 34)
}

/** Scena Frunzelor: un copac uriaș de toamnă care luminează peste DJ. */
export const leafStage: Model = (k) => {
  const leaves = ['#ff8a2a', '#ffc53d', '#e8512a', '#ffa53d']
  k.cyl(15, 15.6, 1.8, '#7a5236', 0, 0, 0, 48, { kind: 'wood' })
  k.geo(new THREE.TorusGeometry(15.1, 0.2, 8, 64).rotateX(Math.PI / 2), AMBER, 0, 1.7, 0, { glow: true })
  const limb = (a: [number, number, number], b: [number, number, number], r: number) => k.bar(a, b, r, '#5f4130', { kind: 'wood' })
  k.cyl(1.7, 3.2, 13, '#5f4130', 0, 1.8, -6, 12, { kind: 'wood' })
  const rand = seeded(3)
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2
    const r = i % 2 ? 12.5 : 8
    const end: [number, number, number] = [Math.cos(a) * r, 16.5 + (i % 3) * 2.2, -6 + Math.sin(a) * r * 0.75]
    limb([0, 11 + (i % 3), -6], end, 0.62)
    k.as('leaf', () => k.geo(new THREE.IcosahedronGeometry(4.6 - (i % 3) * 0.6, 1).scale(1, 0.72, 1), leaves[i % 4], end[0], end[1] + 1, end[2]))
    for (let j = 0; j < 3; j++) { const [x, y, z] = [end[0] + (rand() - 0.5) * 6, end[1] - 2.2 - rand() * 2, end[2] + (rand() - 0.3) * 5]; k.ball(0.34, j % 2 ? GOLD : AMBER, x, y, z, 0, { glow: true }); k.bar([x, y, z], [x, y + 2.4, z], 0.03, GOLD) }
    k.light(end[0], end[1] - 1.5, end[2], i % 2 ? AMBER : ORANGE, 11)
  }
  k.as('leaf', () => k.geo(new THREE.IcosahedronGeometry(7, 2).scale(1, 0.7, 1), leaves[1], 0, 22, -6))
  for (const s of [-1, 1]) { k.at(s * 9.4, 0, 0, -s * 0.35, 1, () => { k.rbox(7, 9, 0.8, DARK, 0, 1.8, -1.6, 0.2); k.screen(6.2, 8, 0, 2.4, -1.1) }); speakers(k, s * 13.8, 11, 3, 6); k.cyl(0.2, 0.2, 11, STEEL, s * 13.8, 0, 2, 8) }
  k.rbox(6, 2, 2, '#7a5236', 0, 1.8, 3.4, 0.3, { kind: 'wood' }); k.box(5, 0.3, 0.1, AMBER, 0, 2.8, 4.45, { glow: true })
  k.performer('dj', 0, 2.2, 1.6, 1.9, '#f6f3fa')
  for (const x of [-5.5, 5.5]) k.performer('dancer', x, 1.9, 5, 1.7, x > 0 ? ORANGE : GOLD)
  for (const s of [-1, 1]) k.beam(s * 8, 14, 0, AMBER, 46, s, 0.08)
  k.light(0, 9, 2, AMBER, 46)
  k.lamp(0, 11, 12, '#ffa04a', 2.8, 52)
}

const arch = (k: Kit, w: number, h: number, x: number, y: number, z: number, ry = 0, lit: Hex = '#ffcf8a') => k.at(x, y, z, ry, 1, () => {
  k.box(w, h - w / 2, 0.12, lit, 0, 0, 0, { glow: true })
  k.geo(new THREE.CircleGeometry(w / 2, 12, 0, Math.PI), lit, 0, h - w / 2, 0.06, { glow: true })
})
/** Cazinoul din Parcul Central: corp alb cu cupolă de bronz și două colonade curbe. Fața e spre +z. */
export const casino: Model = (k) => {
  k.rbox(27, 0.9, 14, '#d8cfbe', 0, 0, -3, 0.2)
  k.rbox(15, 9.6, 11, STONE, 0, 0.9, -3.4, 0.2); k.box(16, 0.7, 12, '#ffffff', 0, 10.2, -3.4)
  k.geo(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(7.4, 3.6, 5.4), BRONZE, 0, 10.9, -3.4, { kind: 'metal' })
  k.box(5, 1, 3, STONE, 0, 14.1, -3.4); k.cyl(0.12, 0.12, 3.4, STEEL, 0, 15, -3.4, 6)
  for (const x of [-4.6, 0, 4.6]) { arch(k, 2.6, 6, x, 0.9, 2.25); k.box(2, 1.5, 0.12, '#ffcf8a', x, 8, 2.16, { glow: true }) }
  for (const x of [-7, -2.4, 2.4, 7]) { k.cyl(0.42, 0.5, 8.6, '#ffffff', x, 1, 3, 12); k.cyl(0.42, 0.5, 8.6, '#ffffff', x, 1, -9.4, 12) }
  for (const s of [-1, 1]) {
    k.rbox(6.4, 6, 8, STONE, s * 10.4, 0.9, -3, 0.2); k.box(7, 0.5, 8.6, '#ffffff', s * 10.4, 6.7, -3)
    k.geo(new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(3, 2.4, 3), BRONZE, s * 10.4, 7.1, -3, { kind: 'metal' })
    for (const x of [-1.6, 1.6]) arch(k, 1.7, 4, s * 10.4 + x, 0.9, 1.05)
    // colonada curbă și pavilionul din capăt
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * 1.35
      const [x, z] = [s * (13 + Math.sin(a) * 9), -1 + (1 - Math.cos(a)) * 13]
      const b = a + 1.35 / 8
      for (const o of [-1.1, 1.1]) k.cyl(0.26, 0.3, 4.4, '#ffffff', x + s * o * Math.cos(a), 0.6, z - o * Math.sin(a), 8)
      if (i < 8) { const [p, q] = [s * (13 + Math.sin(b) * 9), -1 + (1 - Math.cos(b)) * 13]; k.at((x + p) / 2, 5, (z + q) / 2, -Math.atan2(q - z, p - x), 1, () => { k.box(Math.hypot(p - x, q - z) + 0.5, 0.7, 3.2, STONE); k.box(Math.hypot(p - x, q - z) + 0.5, 0.2, 3.7, BRONZE, 0, 0.7) }) }
    }
    const [x, z] = [s * 22, 10.6]
    k.rbox(4.6, 6, 4.6, STONE, x, 0.4, z, 0.2); k.box(5.4, 0.5, 5.4, '#ffffff', x, 6.3, z)
    k.geo(new THREE.ConeGeometry(3.4, 1.7, 4).rotateY(Math.PI / 4), BRONZE, x, 7.6, z)
    arch(k, 1.8, 4, x, 0.6, z + 2.36); arch(k, 1.8, 4, x - s * 2.36, 0.6, z, (-s * Math.PI) / 2)
    k.light(s * 16, 4, 3, GOLD, 12)
  }
  k.light(0, 5, 5, GOLD, 26)
  k.lamp(0, 7, 12, '#ffc27a', 1.5, 30)
}

/** Pavilionul de pe lac: clădire lungă, cu geamuri înalte și fronton cu fereastră rotundă. */
export const lakeHouse: Model = (k) => {
  k.rbox(23, 1, 13, '#cfc4b0', 0, 0, 0, 0.2)
  k.rbox(21, 5, 9.6, '#e9dcc2', 0, 1, -0.6, 0.2); k.box(22.4, 0.5, 11, '#ffffff', 0, 6, -0.2)
  for (const s of [-1, 1]) { k.rbox(7, 3.6, 8, '#e9dcc2', s * 7, 6.5, -0.6, 0.2); k.box(7.8, 0.4, 8.8, BRONZE, s * 7, 10.1, -0.6); for (let i = 0; i < 3; i++) k.box(1.4, 2.2, 0.12, '#ffd08a', s * 7 + i * 2.1 - 2.1, 7.1, 3.46, { glow: true }) }
  k.rbox(7.4, 8.4, 9.6, '#f3e8d0', 0, 3.6, 0, 0.2)
  k.geo(new THREE.CylinderGeometry(3.7, 3.7, 10, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), BRONZE, 0, 12, 0, { kind: 'metal' })
  k.geo(new THREE.CircleGeometry(2.7, 24, 0, Math.PI), '#ffdf9e', 0, 9.6, 4.9, { glow: true }); k.box(5.4, 1.6, 0.12, '#ffdf9e', 0, 8, 4.84, { glow: true })
  for (let i = 0; i < 9; i++) arch(k, 1.5, 3.6, i * 2.3 - 9.2, 1.1, 4.26)
  // terasa
  for (let i = 0; i < 6; i++) { const x = i * 3.8 - 9.5; k.cyl(0.8, 0.8, 0.12, '#ffffff', x, 1.8, 8.6, 12); k.cyl(0.1, 0.1, 1.8, STEEL, x, 0, 8.6, 6); k.geo(new THREE.ConeGeometry(1.7, 0.8, 8, 1, true), i % 2 ? '#e8512a' : '#ffc53d', x, 4.2, 8.6); k.cyl(0.07, 0.07, 2.4, STEEL, x, 1.8, 8.6, 5); k.at(x + 1.3, 0.1, 8.8, -1.6, 1, () => k.copy('guest', SHIRTS[i % 5], guest)) }
  k.light(0, 5, 6, GOLD, 24); k.lamp(0, 6, 8, '#ffb45a', 1.4, 24)
}

/** Foișorul din parc, cu o trupă de jazz. */
export const kiosk: Model = (k) => {
  k.cyl(4.6, 4.8, 1.2, '#d8cfbe', 0, 0, 0, 8)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.18, 0.22, 4.4, '#ffffff', Math.cos(a) * 4, 1.2, Math.sin(a) * 4, 8); k.ball(0.26, GOLD, Math.cos(a) * 4, 5.2, Math.sin(a) * 4, 0, { glow: true }) }
  k.cyl(0.3, 5.4, 2.6, BRONZE, 0, 5.6, 0, 8); k.cyl(0.5, 0.5, 1, '#ffffff', 0, 8, 0, 8); k.ball(0.4, GOLD, 0, 9.4, 0, 0, { glow: true })
  k.performer('singer', 0, 1.2, 1.8, 1.4, ORANGE); k.performer('guitar', -1.9, 1.2, 0.4, 1.4, '#f6f3fa', 0.3); k.performer('guitar', 1.9, 1.2, 0.2, 1.4, GOLD, -0.3)
  k.light(0, 4.6, 1, GOLD, 16)
}

/** Intrarea: inelul lui Saturn ca o poartă, cu turnichete dedesubt. */
export const ringGate: Model = (k) => {
  for (const s of [-1, 1]) { k.rbox(2.2, 6, 2.6, DARK, s * 9, 0, 0, 0.3); k.box(0.2, 5, 1.6, AMBER, s * 7.85, 0.5, 0, { glow: true }) }
  for (const [r, t, c, glow] of [[9.4, 0.55, '#e6cf8f', false], [10.6, 0.22, AMBER, true], [8.4, 0.22, ORANGE, true]] as const) k.geo(new THREE.TorusGeometry(r, t, 8, 48, Math.PI), c, 0, 3.4, 0, { glow, kind: glow ? undefined : 'metal' })
  k.planet(2.4, 0, 17.4, 0, { color: '#f0cf86', look: 'bands', ring: true, moons: 0, seed: 6 })
  k.rbox(13, 2.6, 1.2, DARK, 0, 8.2, 0, 0.2); k.sign('SATURN FESTIVAL', 12.4, 2, 0, 8.5, 0.68, DARK, GOLD)
  for (let i = 0; i < 5; i++) { const x = i * 3.2 - 6.4; k.rbox(0.7, 1.7, 1.8, STEEL, x, 0, 0, 0.1, { kind: 'metal' }); k.box(0.4, 0.14, 1.2, '#3ddc84', x, 1.7, 0, { glow: true }); if (i < 4) k.at(x + 1.6, 0.1, 3 + (i % 3) * 1.8, Math.PI, 1, () => k.copy('guest', SHIRTS[i % 5], guest)) }
  k.light(0, 9, 1, AMBER, 26)
}

/** Fântâna din fața cazinoului. */
export const fountain = (k: Kit) => {
  k.cyl(4.2, 4.5, 0.9, STONE, 0, 0, 0, 32); k.cyl(3.8, 3.8, 0.1, '#5ad8f2', 0, 0.85, 0, 32, { kind: 'gloss' })
  k.cyl(0.5, 0.9, 2.2, STONE, 0, 0.8, 0, 12); k.cyl(1.8, 0.6, 0.6, STONE, 0, 2.8, 0, 20); k.cyl(0.1, 0.3, 2.6, '#dff6ff', 0, 3.2, 0, 8, { glow: true })
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.bar([Math.cos(a) * 1.6, 3.3, Math.sin(a) * 1.6], [Math.cos(a) * 3, 1, Math.sin(a) * 3], 0.07, '#bfeeff', { glow: true }) }
  k.light(0, 3, 0, '#9fe8ff', 16)
}
/** Hidrobiciclete în formă de lebădă. */
export const swan = (k: Kit) => {
  k.geo(new THREE.SphereGeometry(1, 14, 8).scale(1.1, 0.7, 1.9), '#ffffff', 0, 0.7, 0, { kind: 'gloss' })
  k.bar([0, 0.9, 1.5], [0, 2.6, 2.1], 0.24, '#ffffff'); k.bar([0, 2.6, 2.1], [0, 3.1, 1.6], 0.22, '#ffffff'); k.ball(0.36, '#ffffff', 0, 3.1, 1.7, 1); k.bar([0, 3, 2], [0, 2.8, 2.6], 0.12, '#ff8a2a')
  for (const x of [-0.45, 0.45]) { k.cyl(0.3, 0.34, 0.9, x > 0 ? '#e8512a' : '#5ad8f2', x, 1.1, -0.1, 8); k.ball(0.28, '#e8b890', x, 2.2, -0.1, 0) }
}
/** Copac mic în ghiveci, pentru piața din fața sălii. */
export const planter = (k: Kit, color: Hex, r: () => number) => { k.rbox(2.6, 1, 2.6, '#8a7468', 0, 0, 0, 0.2); k.at(0, 0.8, 0, r() * 6, 0.5, () => tree(k, 'round', color, r)) }

/** Cortul de merch, cu inelul festivalului pe acoperiș. */
export const merchTent: Model = (k) => {
  k.rbox(13, 0.4, 9, '#8a5a3a', 0, 0, 0, 0.1, { kind: 'wood' })
  k.rbox(12, 5, 5.4, '#2c2238', 0, 0.4, -1.4, 0.2); k.box(10.6, 2.2, 0.12, GOLD, 0, 2, 1.34, { glow: true })
  for (let i = 0; i < 6; i++) k.box(1.1, 1.4, 0.2, [ORANGE, '#f6f3fa', AMBER][i % 3], i * 1.8 - 4.5, 2.4, 1.5)
  for (let i = 0; i < 8; i++) k.box(1.62, 0.2, 4, i % 2 ? '#f6f3fa' : ORANGE, i * 1.62 - 5.67, 5, 2.4, { rx: 0.22 })
  k.rbox(13, 0.6, 7, '#b4532a', 0, 5.6, -1.6, 0.2); k.sign('MERCH OFICIAL', 9, 1.6, 0, 6.2, 1.9, DARK, GOLD)
  k.planet(1.5, 0, 10, -1.4, { color: '#f0cf86', look: 'bands', ring: true, moons: 0, seed: 6 })
  for (const x of [-3.6, 0.4, 3.2]) k.at(x, 0.4, 4.4, Math.PI, 1, () => k.copy('guest', SHIRTS[Math.round(x + 4) % 5], guest))
  k.light(0, 4, 3, GOLD, 16)
}
export const CLUJ_MODELS = { merchTent, satStage, hallStage, leafStage, casino, lakeHouse, kiosk, ringGate }
