// Owner: Onete. Terenul NEPTUN: centrul Iașiului sub zăpadă, cu Palatul Culturii desenat de noi după fotografii publice.
import * as THREE from 'three'
import { seeded, type Hex, type Kit } from '../kit'
import { AREAS, LANES, PALACE, blocked, terrain } from './crivat'
import type { V } from './terrain'
import { cityWorld } from './world'

const STONE = '#eadfc8'
const PALE = '#f7f0df'
const SLATE = '#56607a'
const SNOW = '#f6faff'
const WARM = '#ffd08a'
const DARK = '#191424'

/** Acoperiș de ardezie în pantă mare, cu zăpadă pe coamă și vârfuri de fier. */
function steep(k: Kit, w: number, d: number, h: number, x: number, y: number, z: number, top = 0.35) {
  const g = new THREE.CylinderGeometry(Math.SQRT1_2 * top, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).scale(w, h, d).toNonIndexed()
  g.deleteAttribute('normal')
  k.geo(g, SLATE, x, y + h / 2, z)
  k.box(w * top + 0.4, 0.5, d * top + 0.4, SNOW, x, y + h, z)
  k.box(w + 0.6, 0.45, d + 0.6, SNOW, x, y - 0.1, z)
  for (const s of [-1, 1]) { k.cyl(0.04, 0.16, 2.6, DARK, x + s * w * top * 0.5, y + h + 0.4, z, 5); k.ball(0.22, WARM, x + s * w * top * 0.5, y + h + 2.6, z, 0, { glow: true }) }
}
const lancet = (k: Kit, x: number, y: number, z: number, w: number, h: number, ry: number, c: Hex = WARM) => k.at(x, y, z, ry, 1, () => { k.box(w, h - w / 2, 0.14, c, 0, 0, 0, { glow: true }); k.geo(new THREE.CircleGeometry(w / 2, 10, 0, Math.PI), c, 0, h - w / 2, 0.08, { glow: true }) })

/** Palatul Culturii: aripi lungi, pavilioane la colțuri și turnul cu ceas. Fațada cu turnul e spre -z. */
function palace(k: Kit) {
  const [W, D, H] = [88, 40, 14]
  k.box(W + 3, 1.2, D + 3, '#cfc6b2', 0, 0, 0)
  // două curți interioare, ca în realitate: patru aripi și una în mijloc
  for (const z of [-D / 2 + 5, D / 2 - 5]) { k.box(W, H, 10, STONE, 0, 1, z, { kind: 'house' }); steep(k, W, 10, 4.6, 0, H + 1, z, 0.5) }
  for (const x of [-W / 2 + 5, 0, W / 2 - 5]) { k.box(10, H, D - 18, STONE, x, 1, 0, { kind: 'house' }); steep(k, 10, D - 18, 4.2, x, H + 1, 0, 0.5) }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 26; i++) { const x = i * 3.3 - 41.2; k.box(0.5, H, 0.5, PALE, x, 1, s * (D / 2 + 0.15)); lancet(k, x + 1.65, 2, s * (D / 2 + 0.1), 1.7, 4.2, s > 0 ? 0 : Math.PI); k.cyl(0.05, 0.22, 1.6, PALE, x, H + 1, s * (D / 2 + 0.15), 4) }
    k.box(W + 0.8, 0.5, 0.5, PALE, 0, 7.4, s * (D / 2 + 0.2)); k.box(W + 1, 0.6, 0.7, PALE, 0, H + 0.6, s * (D / 2 + 0.2))
    // pavilioanele de la colțuri
    for (const z of [-1, 1]) { const [x, q] = [s * (W / 2 - 4), z * (D / 2 - 3)]; k.box(12, H + 4, 11, PALE, x, 1, q, { kind: 'house' }); steep(k, 12.4, 11.4, 9, x, H + 5, q, 0.42); for (const a of [-1, 1]) for (const b of [-1, 1]) { k.cyl(0.7, 0.7, H + 5.4, STONE, x + a * 6, 1, q + b * 5.5, 8); k.cyl(0.02, 0.9, 2.6, SLATE, x + a * 6, H + 6.4, q + b * 5.5, 8) } }
  }
  // corpul din mijloc, spre grădină, cu ferestre înalte, și scara cea mare
  k.box(22, H + 4, 7, PALE, 0, 1, D / 2 - 1, { kind: 'house' }); steep(k, 22.4, 8, 8, 0, H + 5, D / 2 - 1, 0.55)
  for (let i = 0; i < 5; i++) lancet(k, i * 4 - 8, 3, D / 2 + 2.6, 2.4, 9, 0)
  for (let i = 0; i < 5; i++) k.box(20 + i * 1.6, 1.4 - i * 0.28, 1.4, i % 2 ? SNOW : '#d8cfbc', 0, 0, D / 2 + 3.4 + i * 1.3)
  // turnul cu ceas
  const z = -D / 2 - 2
  k.box(13, H + 8, 11, PALE, 0, 1, z, { kind: 'house' }); lancet(k, 0, 1.2, z - 5.6, 6, 10, Math.PI, '#ffe0a8')
  for (const s of [-1, 1]) { k.cyl(1.4, 1.5, H + 13, STONE, s * 6.6, 1, z - 5, 10); k.cyl(0.02, 1.8, 5, SLATE, s * 6.6, H + 14, z - 5, 10); k.ball(0.3, WARM, s * 6.6, H + 19.2, z - 5, 0, { glow: true }) }
  k.box(9, 16, 9, STONE, 0, H + 9, z); k.box(10, 0.8, 10, PALE, 0, H + 17, z); k.box(10.4, 1, 10.4, PALE, 0, H + 25, z)
  for (let i = 0; i < 4; i++) k.at(0, 0, z, (i * Math.PI) / 2, 1, () => {
    k.geo(new THREE.CylinderGeometry(2.6, 2.6, 0.3, 28).rotateX(Math.PI / 2), '#fff3d4', 0, H + 21.4, 4.6, { glow: true }); k.geo(new THREE.TorusGeometry(2.7, 0.25, 6, 28), SLATE, 0, H + 21.4, 4.7)
    k.box(0.24, 2, 0.1, DARK, 0, H + 21.4, 4.86); k.box(1.5, 0.24, 0.1, DARK, 0.7, H + 21.3, 4.86)
    for (const x of [-2, 2]) lancet(k, x, H + 10.4, 4.6, 1.5, 5, 0)
    k.cyl(0.02, 0.8, 4.6, SLATE, 4.8, H + 26, 4.8, 6)
  })
  steep(k, 9.4, 9.4, 14, 0, H + 26, z, 0.16); k.cyl(0.05, 0.2, 5, DARK, 0, H + 40, z, 6); k.ball(0.5, WARM, 0, H + 45, z, 1, { glow: true })
  // luminile proiectate pe fațade
  ;[-34, -20, 20, 34].forEach((x, i) => { k.light(x, 8, -D / 2 - 2, i % 2 ? '#8fd3ff' : '#b79bff', 34); k.light(x, 8, D / 2 + 2, i % 2 ? '#b79bff' : '#8fd3ff', 34) })
  k.light(0, H + 21, z - 6, WARM, 40); k.lamp(0, 14, -D / 2 - 16, '#9fb8ff', 2.2, 60)
}

/** Bradul mare: crengi în trepte, zăpadă, globuri și o stea. */
function bigTree(k: Kit, x: number, z: number) {
  k.cyl(1, 1.3, 4, '#6f4a30', x, 0, z, 8); k.cyl(6.4, 7, 0.8, '#8a5a3a', x, 0, z, 24, { kind: 'wood' })
  const rand = seeded(8)
  for (let i = 0; i < 8; i++) {
    const [r, y] = [8.6 - i * 1.05, 2.6 + i * 3]
    k.cyl(r * 0.36, r, 4.6, i % 2 ? '#2f6a56' : '#2a5c4c', x, y, z, 16); k.cyl(r * 0.3, r * 0.62, 1.6, SNOW, x, y + 2.9, z, 16)
    for (let j = 0; j < 16 - i; j++) { const a = (j / (16 - i)) * Math.PI * 2 + i * 0.3; const c = ['#ffd45a', '#ff5a76', '#8fd3ff', '#ffffff'][Math.floor(rand() * 4)]; k.ball(0.36, c, x + Math.cos(a) * r * 0.98, y + 0.3, z + Math.sin(a) * r * 0.98, 0, { glow: true }); if (j % 3 === 0) k.light(x + Math.cos(a) * r, y + 0.3, z + Math.sin(a) * r, c, 7) }
  }
  for (let i = 0; i < 5; i++) k.geo(new THREE.ConeGeometry(0.7, 3, 4).translate(0, 1.5, 0), '#ffe27a', x, 29.6, z, { rz: (i / 5) * Math.PI * 2, glow: true })
  k.light(x, 29.6, z, '#ffe27a', 34); k.lamp(x, 10, z - 10, '#ffd08a', 1.8, 34)
}
/** Ghirlande între stâlpi, peste târg. */
const GARLANDS: [V, V][] = [[[-28, -86], [26, -86]], [[-28, -100], [26, -98]], [[-88, 64], [-60, 54]], [[26, 62], [40, 96]]]

export const crivatWorld = cityWorld({
  terrain, blocked,
  colors: {
    grass: '#e4eef7', park: '#d8e6f3', earth: '#56688a', path: '#a9bbd0', leaves: ['#f4f9ff', '#e2edf8', '#d4e4f4'], pines: ['#3c7a6a', '#2f6a5e', '#44806a'], water: '#8cc6e6',
    walls: ['#ecd9bf', '#dcc9b6', '#e8c8a4', '#cfd3dc', '#f0e2cc', '#d8b69a'], roofs: ['#f2f7fc', '#e6eef7', '#dbe6f2'], plaza: '#bccadb', sport: '#dce8f4', top: '#e9f1f9',
  },
  trees: ['snowPine', 'snowPine', 'bare'],
  plazas: [[[-30, -101], [28, -101], [24, -80], [-20, -80]]],
  lanes: LANES, clear: [AREAS.main, AREAS.dome, [[-20, -66], [-6, -72], [16, -66], [18, -42], [-6, -40]]], wild: 430, dense: 60,
  view: { x: 2, z: 8, half: 142, turn: 0.2 },
  extra: (k, few) => {
    k.at(PALACE.at[0], 0, PALACE.at[1], PALACE.ry, 1, () => palace(k))
    bigTree(k, 4, -54)
    for (const [a, b] of GARLANDS) {
      const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9)
      for (let i = 0; i < n; i++) {
        const p = (f: number): [number, number, number] => [a[0] + ((b[0] - a[0]) * (i + f)) / n, 6.4 - Math.sin(f * Math.PI) * 1.2, a[1] + ((b[1] - a[1]) * (i + f)) / n]
        k.cyl(0.1, 0.16, 6.6, '#3a4a6a', p(0)[0], 0, p(0)[2], 6)
        for (let j = 0; j < 4; j++) { k.bar(p(j / 4), p((j + 1) / 4), 0.05, '#3a4a6a'); const [x, y, z] = p((j + 0.5) / 4); k.ball(0.4, ['#ffe0a0', '#8fd3ff', '#ffffff', '#ff8aa0'][(i + j) % 4], x, y - 0.4, z, 0, { glow: true }); if (j % 2) k.light(x, y - 0.4, z, '#ffd9a0', 8) }
      }
    }
    // nămeți
    const rand = seeded(6)
    for (let i = 0; i < (few ? 20 : 46); i++) { const a = rand() * Math.PI * 2; const r = 150 + rand() * 60; const [x, z] = [Math.cos(a) * r, Math.sin(a) * r * 0.62]; if (Math.abs(z) < 140) k.dome(1.6 + rand() * 2.2, '#f8fcff', x, -0.3, z, 0.34, 12) }
  },
})
