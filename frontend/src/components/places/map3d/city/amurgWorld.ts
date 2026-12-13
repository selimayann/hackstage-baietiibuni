// Owner: Onete. Terenul MARTE: parcul, vilele și Bega, cu rondurile de trandafiri și pergolele desenate de noi.
import * as THREE from 'three'
import { seeded, type Kit } from '../kit'
import { SHIRTS } from '../nibiru/models'
import { flowers } from '../nibiru/world'
import { AREAS, FLOAT, LANES, ROSES, blocked, terrain } from './amurg'
import type { V } from './terrain'
import { cityWorld } from './world'

const PINKS = ['#ff5a7a', '#ff8fb0', '#e8324a', '#ffd0dc', '#ffb27a', '#fff3ea']
/** Tufă de trandafiri. */
const rose = (k: Kit) => { k.as('leaf', () => k.geo(new THREE.IcosahedronGeometry(0.75, 1).scale(1, 0.75, 1), '#4f8a4a', 0, 0.5, 0)); for (let i = 0; i < 7; i++) { const a = i * 0.9; k.ball(0.22, '#ffffff', Math.cos(a) * 0.6, 0.7 + (i % 3) * 0.2, Math.sin(a) * 0.6, 0) } }
/** Pergolă albă cu trandafiri cățărători. */
const pergola = (k: Kit) => {
  for (const x of [-3, 0, 3]) for (const z of [-1.2, 1.2]) k.rbox(0.3, 3.6, 0.3, '#ffffff', x, 0, z, 0.05)
  for (const z of [-1.2, 1.2]) k.rbox(7.2, 0.25, 0.25, '#ffffff', 0, 3.6, z, 0.05)
  for (let i = 0; i < 9; i++) k.box(0.16, 0.2, 3.4, '#f3ece2', i * 0.8 - 3.2, 3.8, 0)
  for (let i = 0; i < 9; i++) k.ball(0.4, PINKS[i % 5], i * 0.8 - 3.2, 4 - (i % 3) * 0.4, i % 2 ? 1.4 : -1.4, 0)
  k.light(0, 3.2, 0, '#ffc0a0', 10)
}
/** Vaporașul care merge pe Bega. */
const boat = (k: Kit) => {
  k.rbox(3, 1.1, 10, '#f6f3fa', 0, 0, 0, 0.4, { kind: 'gloss' }); k.rbox(3.05, 0.3, 10.1, '#e8523a', 0, 0.7, 0, 0.1)
  for (const x of [-1.2, 1.2]) for (const z of [-3.4, 0, 3.4]) k.cyl(0.07, 0.07, 1.9, '#8a8fa8', x, 1.1, z, 6)
  k.rbox(3, 0.2, 8, '#ffffff', 0, 3, 0, 0.08); for (let i = 0; i < 6; i++) k.ball(0.28, SHIRTS[i % 5], i % 2 ? 0.7 : -0.7, 1.8, i * 1.2 - 3, 0)
  for (let i = 0; i < 6; i++) k.ball(0.14, '#ffd9a0', i % 2 ? 1.5 : -1.5, 2.9, i * 1.4 - 3.5, 0, { glow: true })
}

export const amurgWorld = cityWorld({
  terrain, blocked,
  colors: { grass: '#8a9c52', park: '#7a9a4e', earth: '#6e3428', path: '#ecd3b0', leaves: ['#7a9a3e', '#5f8a3e', '#a0a044', '#c98a3a', '#4f7d3c'], water: '#5d88a2', walls: ['#f0d8b8', '#e8c0a0', '#f4e8d4', '#dcb498', '#e6d2c4', '#f0c8b4'], roofs: ['#a8483a', '#b85a44', '#8f3f34'], plaza: '#d9b894', sport: '#8aa850' },
  trees: ['round'],
  plazas: [], lanes: LANES, clear: [AREAS.main, AREAS.float, [[8, -2], [22, -8], [36, 4], [32, 19], [16, 20]]], wild: 560, dense: 90,
  view: { x: 2, z: -2, half: 138, turn: 2.72 },
  extra: (k, few) => {
    const rand = seeded(31)
    for (const [[x, z], r] of ROSES) {
      k.disc(r * 0.3, '#5f8a3e', x, 0.5, z, { kind: 'grass' }); k.cyl(1.5, 2, 1, '#f4eadc', x, 0.3, z, 20); k.cyl(0.4, 0.5, 3, '#f4eadc', x, 1.2, z, 10); k.ball(0.8, '#ffc890', x, 4.8, z, 1, { glow: true }); k.light(x, 4.8, z, '#ff9a7a', 26)
      for (const [f, n] of [[0.42, 14], [0.66, 26], [0.8, 32], [1.12, 40]] as const) for (let i = 0; i < n; i++) {
        if (few && i % 2) continue
        const a = (i / n) * Math.PI * 2
        if (Math.abs(Math.sin(a * 2)) < 0.16) continue // rămân libere cele patru alei
        k.at(x + Math.cos(a) * r * f, 0.1, z + Math.sin(a) * r * f, rand() * 6, 0.9 + rand() * 0.35, () => k.copy('rose', PINKS[Math.floor(rand() * PINKS.length)], rose))
      }
    }
    for (const [x, z, ry] of [[45, -66.5, 0], [62.5, -50, 1.5], [28, -42, 1.2], [-37, -22.5, 0.2], [-53.5, -6, 1.5], [64, -18, 0.4]] as const) k.at(x, 0, z, ry, 1, () => pergola(k))
    // straturi de flori de-a lungul malului
    for (let i = 0; i < (few ? 60 : 160); i++) { const f = rand(); k.at(-60 + f * 150, 0.1, 55 - f * 68 + rand() * 1.6, rand() * 6, 1.2, () => k.copy('flowers', PINKS[i % PINKS.length], flowers)) }
    // pontonul scenei de pe apă și vaporașele
    k.at(FLOAT.at[0], 0, FLOAT.at[1], FLOAT.ry, 1, () => { k.cyl(9.4, 9.4, 1, '#9a6a3c', 0, -1, 0, 36, { kind: 'wood' }); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.ball(0.35, '#ffb27a', Math.cos(a) * 9, 0.4, Math.sin(a) * 9, 0, { glow: true }) } })
    ;([[[96, -5], [30, 34]], [[-60, 78], [-130, 100]], [[200, -80], [150, -38]]] as V[][]).forEach(([a, b], i) => k.rider([a[0], -0.8, a[1]], [b[0], -0.8, b[1]], 0.035 + i * 0.008, boat, true))
    // lampioane roșii, ca doi sateliți deasupra pieței
    for (const [i, [x, z]] of ([[-17, -32], [24, -30], [-5, -2], [0, -46]] as const).entries()) { k.cyl(0.12, 0.18, 9, '#3a1f28', x, 0, z, 6); k.ball(1.3, i % 2 ? '#ff7a4a' : '#ffb27a', x, 9.6, z, 1, { glow: true }); k.light(x, 9.6, z, '#ff7a4a', 26) }
  },
})
