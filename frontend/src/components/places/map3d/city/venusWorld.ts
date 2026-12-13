// Owner: Onete. Terenul VENUS: Poiana Brașov, cu muntele, pârtia, telescaunul și telegondola desenate de noi.
import * as THREE from 'three'
import type { Kit } from '../kit'
import type { V } from './terrain'
import { AREAS, LANES, LIFT, PISTE, blocked, terrain } from './venus'
import { cityWorld } from './world'

const WARM = '#ffd08a'
const WOOD = '#9a6a3c'
const GREY = '#8a90a4'
const smooth = THREE.MathUtils.smoothstep
/** Postăvarul: urcă spre est și spre sud-est, de unde se termină publicul. */
const relief = (x: number, z: number) => {
  const run = (x - 60) * 0.5 + (z + 84) * 0.866
  const a = smooth(x, 132, 235)
  const b = smooth(run, 84, 225) * smooth(x, 8, 110)
  const bumps = (Math.sin(x * 0.07 + z * 0.05) + Math.sin(z * 0.11 - x * 0.03)) * 1.6
  const h = 1 - (1 - a * 0.86) * (1 - b)
  return h * 58 + bumps * smooth(h, 0.05, 0.3)
}
/** O linie pe cablu: stâlpi, cablu și cabine care urcă și coboară. */
function cable(k: Kit, a: V, b: V, high: number, kind: 'chair' | 'cabin') {
  const up = (f: number): [number, number, number] => { const [x, z] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; return [x, ends[0] + (ends[1] - ends[0]) * f, z] }
  const ends = [high, relief(...b) + high]
  const ry = Math.atan2(b[0] - a[0], b[1] - a[1])
  const [sx, sz] = [Math.cos(ry) * 1.9, -Math.sin(ry) * 1.9]
  for (const s of [-1, 1]) { const [p, q] = [up(0), up(1)]; k.bar([p[0] + sx * s, p[1], p[2] + sz * s], [q[0] + sx * s, q[1], q[2] + sz * s], 0.1, '#3a3f4a') }
  for (let i = 1; i < 6; i++) { const [x, y, z] = up(i / 6); const g = relief(x, z); k.cyl(0.35, 0.7, y - g, GREY, x, g, z, 8); k.at(x, y, z, ry, 1, () => k.box(5, 0.4, 0.8, GREY, 0, -0.1, 0)); k.ball(0.3, WARM, x, y + 0.6, z, 0, { glow: true }) }
  for (const f of [0, 1]) {
    const [x, y, z] = up(f)
    const g = relief(x, z)
    k.at(x, 0, z, ry + (f ? Math.PI : 0), 1, () => { k.box(10, high + 1.4, 11, '#f4ead6', 0, g - 1, -5, { kind: 'house' }); k.geo(new THREE.CylinderGeometry(0.2, 9.4, 5, 4).rotateY(Math.PI / 4), '#8a4a3a', 0, g + high + 2.8, -5); k.box(8, high - 1.6, 0.3, '#22304f', 0, g, 0.6); k.geo(new THREE.CylinderGeometry(2.2, 2.2, 0.5, 20), '#ff8f6a', 0, y - 0.2, 1) })
    k.light(x, y, z, WARM, 22)
  }
  const draw = kind === 'cabin'
    ? (q: Kit) => { q.bar([0, 0, 0], [0, -1.8, 0], 0.1, GREY); q.rbox(2.4, 2.6, 2.4, '#ff8f6a', 0, -4.4, 0, 0.5, { kind: 'gloss' }); q.rbox(2.46, 1.1, 2.46, '#22304f', 0, -3.4, 0, 0.3, { kind: 'gloss' }) }
    : (q: Kit) => { q.bar([0, 0, 0], [0, -2.6, 0], 0.08, GREY); q.rbox(2.4, 0.2, 0.9, '#ff8f6a', 0, -3, 0, 0.06); q.rbox(2.4, 0.9, 0.16, '#ff8f6a', 0, -2.8, -0.45, 0.06); for (const s of [-1, 1]) { q.ball(0.34, s > 0 ? '#ffe27a' : '#8fd3ff', s * 0.6, -1.9, 0, 0); q.box(0.5, 0.7, 0.4, s > 0 ? '#c084fc' : '#ff5a7a', s * 0.6, -2.8, 0) } }
  for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; const [p, q] = [up(0.02), up(0.98)]; const [f, t] = s > 0 ? [p, q] : [q, p]; k.rider([f[0] + sx * s, f[1], f[2] + sz * s], [t[0] + sx * s, t[1], t[2] + sz * s], 0.022, draw) }
}
/** Belvederea: platformă de lemn pe pârtie, cu inima luminată. */
function lookout(k: Kit) {
  const [x, z] = [178, 32]
  const y = relief(x, z) + 3.4
  k.at(x, 0, z, -0.95, 1, () => {
    k.box(17, 0.6, 11, WOOD, 0, y, 0, { kind: 'wood' })
    for (const a of [-7.6, 0, 7.6]) for (const b of [-4.6, 4.6]) k.bar([a, y - 13, b], [a, y, b], 0.35, '#7a5236')
    for (const a of [-8.3, 8.3]) k.box(0.2, 1.3, 11, WOOD, a, y + 0.6, 0); k.box(17, 0.2, 0.2, WOOD, 0, y + 1.8, 5.4); k.box(17, 0.2, 0.2, WOOD, 0, y + 1.1, 5.4)
    const heart = Array.from({ length: 25 }, (_, i): [number, number, number] => { const t = (i / 24) * Math.PI * 2; return [0.24 * 16 * Math.sin(t) ** 3, y + 6.4 + 0.24 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)), -3.6] })
    heart.slice(1).forEach((p, i) => k.bar(heart[i], p, 0.3, '#ff7a9a', { glow: true })); k.light(0, y + 6, -3, '#ff7a9a', 34)
    for (let i = 0; i < 6; i++) { k.ball(0.4, ['#ffe27a', '#8fd3ff', '#ff5a7a'][i % 3], i * 2.6 - 6.4, y + 2.6, 3.6, 0); k.cyl(0.34, 0.4, 1.5, ['#c084fc', '#4ade80', '#ffffff'][i % 3], i * 2.6 - 6.4, y + 0.6, 3.6, 6) }
  })
}

export const venusWorld = cityWorld({
  terrain, blocked,
  colors: { grass: '#9dbb5e', park: '#7fa852', earth: '#6c5548', path: '#e6d4b4', leaves: ['#7aae4a', '#93c05a', '#5f9a44'], pines: ['#2f6a4a', '#3a7a52', '#27583f', '#4a8a56'], water: '#4fa3c4', walls: ['#f4e6cc', '#e6cfa8', '#dcb88c', '#f0dcc0'], roofs: ['#8a4a3a', '#6f4436', '#a0563c', '#5f4a44'], plaza: '#dccbab' },
  trees: ['pine', 'pine', 'round'],
  plazas: [], lanes: LANES, clear: [AREAS.main, AREAS.dawn], wild: 260, dense: 1500,
  relief, piste: PISTE, view: { x: 34, z: -22, half: 158, turn: 0.16 },
  extra: (k) => {
    cable(k, ...LIFT, 11, 'chair'); cable(k, [-96, 112], [-14, 157], 11, 'cabin'); lookout(k)
    // becuri pe marginea pârtiei, până sus
    for (const side of [0, 1]) for (let i = 0; i < 16; i++) { const f = i / 15; const [x, z] = side ? [119 + f * 117, -30 + f * 146] : [58 + f * 136, -32 + f * 186]; const y = relief(x, z); k.cyl(0.08, 0.12, 4, '#5a4638', x, y, z, 5); k.ball(0.45, i % 2 ? '#ffb9a0' : WARM, x, y + 4.3, z, 0, { glow: true }); k.light(x, y + 4.3, z, i % 2 ? '#ff9a8a' : WARM, 12) }
  },
})
