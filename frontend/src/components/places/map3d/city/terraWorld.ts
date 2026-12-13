// Owner: Onete. Terenul TERRA: parcul cu lac din Craiova, cu podul suspendat, castelul și debarcaderul desenate de noi.
import * as THREE from 'three'
import { seeded, type Kit } from '../kit'
import { flowers } from '../nibiru/world'
import { points, type V } from './terrain'
import { AREAS, LANES, SEATS, blocked, terrain } from './terra'
import { cityWorld } from './world'

const WARM = '#ffd08a'
const STONE = '#c9bda4'
const WOOD = '#9a6a3c'

/** Podul suspendat: patru turnuri de zidărie, cabluri și tiranți. */
function bridge(k: Kit) {
  const x = 173
  const [z0, z1] = [-1.5, 19.5]
  k.box(3, 0.4, z1 - z0 + 5, WOOD, x, 1.5, (z0 + z1) / 2, { kind: 'wood' })
  for (const z of [z0, z1]) {
    for (const s of [-1, 1]) { k.box(1.9, 12, 1.9, STONE, x + s * 2.6, 0, z); k.box(2.4, 0.6, 2.4, '#e6dcc6', x + s * 2.6, 12, z); k.geo(new THREE.CylinderGeometry(0.1, 1.6, 2, 4).rotateY(Math.PI / 4), '#b0563c', x + s * 2.6, 13.6, z); k.ball(0.4, WARM, x + s * 2.6, 15, z, 0, { glow: true }) }
    k.geo(new THREE.TorusGeometry(2.2, 0.5, 6, 16, Math.PI), STONE, x, 7.6, z); k.box(5, 1.2, 1.2, STONE, x, 9.8, z); k.light(x, 9, z, WARM, 20)
    k.box(4, 1.5, 4.4, STONE, x, 0, z + (z < 5 ? -2.4 : 2.4))
  }
  const h = (f: number) => 11.6 - Math.sin(f * Math.PI) * 7.6
  for (const s of [-1, 1]) {
    for (let i = 0; i < 18; i++) { const [a, b] = [i / 18, (i + 1) / 18]; const [za, zb] = [z0 + (z1 - z0) * a, z0 + (z1 - z0) * b]; k.bar([x + s * 2.2, h(a), za], [x + s * 2.2, h(b), zb], 0.14, '#3a3f4a'); k.bar([x + s * 1.7, 1.7, zb], [x + s * 2.2, h(b), zb], 0.05, '#3a3f4a'); if (i % 2) { k.ball(0.22, WARM, x + s * 2.2, h(a), za, 0, { glow: true }); k.light(x + s * 2.2, h(a), za, WARM, 6) } }
    k.bar([x + s * 2.4, 11.6, z0], [x + s * 2.4, 0.6, z0 - 9], 0.14, '#3a3f4a'); k.bar([x + s * 2.4, 11.6, z1], [x + s * 2.4, 0.6, z1 + 9], 0.14, '#3a3f4a')
    k.bar([x + s * 1.5, 2.9, z0], [x + s * 1.5, 2.9, z1], 0.1, WOOD)
  }
}
/** Castelul: turnuri neregulate, creneluri și iederă, pe o movilă. */
function castle(k: Kit) {
  k.at(167.8, 0, -37.4, 0.58, 1.25, () => {
    k.dome(10, '#7a9a52', 0, -0.4, 0, 0.3)
    const tower = (x: number, z: number, r: number, h: number, roof: boolean) => {
      k.cyl(r, r * 1.12, h, STONE, x, 1, z, 10)
      if (roof) k.cyl(0.05, r * 1.35, r * 2.2, '#8a4a3a', x, h + 1, z, 10)
      else for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(0.7, 0.9, 0.7, STONE, x + Math.cos(a) * r * 0.9, h + 1, z + Math.sin(a) * r * 0.9) }
      for (let i = 0; i < 3; i++) k.at(x, 3 + i * (h / 3.4), z, i * 1.3 + 0.2, 1, () => k.box(0.6, 1.3, 0.16, WARM, 0, 0, r * 1.06, { glow: true }))
      for (let i = 0; i < 6; i++) k.as('leaf', () => k.geo(new THREE.IcosahedronGeometry(0.7, 0), '#4f8a44', x + Math.cos(i * 0.5) * r * 1.05, 1.6 + i * 1.1, z + Math.sin(i * 0.5) * r * 1.05))
    }
    tower(-3.6, -2.6, 2.4, 15, true); tower(3.6, -2.4, 1.9, 10.5, false); tower(3.4, 3, 1.5, 7.6, true); tower(-3.4, 3, 1.7, 8.6, false)
    k.box(6, 7, 5, '#bfb297', 0, 1, 0); k.geo(new THREE.TorusGeometry(1.5, 0.4, 6, 14, Math.PI), STONE, 0, 3.4, 2.6); k.box(2.2, 2.4, 0.2, WARM, 0, 1.2, 2.56, { glow: true })
    k.light(0, 6, 5, '#ffb46a', 34); k.light(-3.6, 12, 2, WARM, 18)
  })
}
/** Debarcaderul și bărcile. */
function pier(k: Kit) {
  const p = points(terrain.shapes.pier[0])
  k.flat(p, '#b98a5a', 0.9, 0.7, { kind: 'wood' })
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 5) return; k.bar([a[0], 2, a[1]], [b[0], 2, b[1]], 0.1, '#ffffff'); const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let j = 0; j < n; j++) { const [x, z] = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]; k.cyl(0.1, 0.1, 1.2, '#ffffff', x, 0.9, z, 5); if (j % 2) { k.ball(0.3, WARM, x, 2.4, z, 0, { glow: true }); k.light(x, 2.4, z, WARM, 7) } } })
  k.at(48.5, 0.9, -11.6, 0.43, 1, () => {
    k.rbox(13, 4.6, 5, '#fbf3e2', 0, 0, 0, 0.2); k.geo(new THREE.CylinderGeometry(0.6, 4.2, 3, 4).rotateY(Math.PI / 4).scale(2.3, 1, 1), '#4f8a6a', 0, 6.1, 0)
    for (let i = 0; i < 6; i++) k.box(1.3, 2.4, 0.14, WARM, i * 2.1 - 5.2, 1, 2.56, { glow: true })
    for (let i = 0; i < 5; i++) { k.cyl(0.05, 1.5, 0.7, ['#ff8fc0', '#ffe27a', '#4ade80'][i % 3], i * 3.6 - 8, 2.4, 4.6, 8); k.cyl(0.05, 0.05, 2.4, '#ffffff', i * 3.6 - 8, 0, 4.6, 5) }
    k.light(0, 3, 4, WARM, 22)
  })
}
const swan = (k: Kit) => { k.geo(new THREE.SphereGeometry(1.3, 12, 8).scale(1, 0.6, 1.6), '#ffffff', 0, 0.5, 0); k.bar([0, 0.8, 1.6], [0, 2.8, 2], 0.28, '#ffffff'); k.ball(0.45, '#ffffff', 0, 2.9, 2.2, 1); k.bar([0, 2.85, 2.5], [0, 2.75, 3], 0.12, '#ff9a3a'); k.ball(0.35, '#ff8fc0', 0.4, 1.4, -0.2, 0); k.ball(0.35, '#38bdf8', -0.4, 1.4, -0.2, 0) }
const rowboat = (k: Kit) => { k.rbox(1.5, 0.7, 4, WOOD, 0, 0, 0, 0.3, { kind: 'wood' }); k.ball(0.36, '#ffe27a', 0, 1.2, 0.6, 0); k.ball(0.36, '#ff7a6a', 0, 1.2, -0.8, 0); for (const s of [-1, 1]) k.bar([s * 0.6, 0.8, 0], [s * 2.2, 0.1, 0.5], 0.07, '#e6dcc6') }

export const terraWorld = cityWorld({
  terrain, blocked,
  colors: { grass: '#8fb458', park: '#6fa648', earth: '#6a4a36', path: '#ead9b8', leaves: ['#5fa044', '#79b64e', '#478a3e', '#9cc45a', '#3f7f4a'], water: '#3f9fc0', walls: ['#f0dcc0', '#e8c8a8', '#f4ead8', '#dcd0c4', '#ecd2b8'], roofs: ['#b0563c', '#c2683c', '#96483a'], plaza: '#dccbab', sport: '#8cc060' },
  trees: ['round'],
  plazas: [], lanes: LANES, clear: [AREAS.main, AREAS.theatre, [[-72, 44], [-40, 44], [-42, 62], [-70, 62]]], wild: 900, dense: 60,
  view: { x: 54, z: 24, half: 172, turn: -0.12 },
  extra: (k, few) => {
    bridge(k); castle(k); pier(k)
    // gradenele Teatrului de Vară
    for (let r = 0; r < 5; r++) for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + (i - 5.5) * 0.105; const d = 12 + r * 2.2; k.at(SEATS[0] + Math.cos(a) * d, 0, 62 + Math.sin(a) * d, -a - Math.PI / 2, 1, () => k.box(2.2, 0.5 + r * 0.6, 0.9, r % 2 ? '#c08a58' : '#a87444', 0, 0, 0, { kind: 'wood' })) }
    // rondul cu flori și straturile de pe alei
    const rand = seeded(12)
    const C = ['#ff5a7a', '#ffd23f', '#ffffff', '#ff8fc0', '#ff8a3a', '#b98aff']
    for (const [r, n] of [[1.6, 8], [5.6, 34], [10.8, 60]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; if (few && i % 2) continue; if (r > 2 && Math.abs(Math.sin(a * 4 + 0.6)) < 0.16) continue; k.at(-32 + Math.cos(a) * r, 0.1, -14 + Math.sin(a) * r, rand() * 6, 1.3, () => k.copy('flowers', C[Math.floor(i / 4) % 6], flowers)) }
    k.cyl(0.3, 0.4, 4, '#ffffff', -32, 0, -14, 8); k.ball(0.9, '#bfffd8', -32, 4.8, -14, 1, { glow: true }); k.light(-32, 4.8, -14, '#8affc0', 24)
    for (let i = 0; i < (few ? 50 : 150); i++) { const [x, z] = [(rand() - 0.5) * 60 + 139, 84 + rand() * 3]; if (Math.abs(x - 139) > 24) k.at(x, 0.1, z, rand() * 6, 1.4, () => k.copy('flowers', C[i % 6], flowers)) }
    // lebede și bărci pe lac
    ;([[[30, 14], [60, 2], swan], [[96, -6], [150, 4], rowboat], [[26, 30], [40, 36], swan], [[70, -10], [110, -2], swan], [[190, 14], [222, 24], rowboat]] as [V, V, (k: Kit) => void][]).forEach(([a, b, draw], i) => k.rider([a[0], -0.7, a[1]], [b[0], -0.7, b[1]], 0.03 + i * 0.006, draw, true))
    // baloane cu aer cald peste poiană
    for (const [i, [x, y, z]] of ([[205, 34, 70], [86, 42, 66], [-120, 36, 6]] as const).entries()) {
      k.wheel(x, y, z, 0.05, (q) => { q.geo(new THREE.SphereGeometry(6, 18, 14).scale(1, 1.15, 1), ['#4ade80', '#ffd23f', '#38bdf8'][i], 0, 0, 0); q.geo(new THREE.TorusGeometry(6.02, 0.5, 6, 26).rotateX(Math.PI / 2), '#ffffff', 0, 0, 0); q.cyl(1.4, 1.1, 1.6, WOOD, 0, -10, 0, 8, { kind: 'wood' }); for (let j = 0; j < 4; j++) q.bar([Math.cos(j * 1.57) * 1.2, -8.4, Math.sin(j * 1.57) * 1.2], [Math.cos(j * 1.57) * 3.4, -5.2, Math.sin(j * 1.57) * 3.4], 0.07, '#e6dcc6') }, 'y')
      k.light(x, y - 8, z, '#ffc27a', 22)
    }
  },
})
