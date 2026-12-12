// Owner: Onete. Clădirile hărții 3D, desenate de noi din forme simple. Fiecare stă în jurul lui (0, 0), cu fața spre +z.
// Unități: 1 ≈ 4 pixeli din desenul de 1000 × 640.
import * as THREE from 'three'
import type { Hex, Kit } from './kit'
import { BEACH_MODELS } from './beach/models'
import { CLUJ_MODELS } from './city/clujModels'
import { NIBIRU_MODELS } from './nibiru/models'

export interface Look {
  accent: Hex
  accent2: Hex
  roof: Hex
}
export type Model = (k: Kit, look: Look) => void

const DARK = '#1b2033'
const STEEL = '#59617c'
const WOOD = '#9a6a3c'
const CREAM = '#f6ead2'

const truss = (k: Kit, h: number, x: number, z: number) => {
  k.box(0.9, h, 0.9, STEEL, x, 0, z)
  k.box(1.5, 0.5, 1.5, DARK, x, 0, z)
}

/** Scena mare: ramă, acoperiș, trei ecrane, boxe, reflectoare și catwalk până în mijlocul publicului. */
const mainStage: Model = (k, { accent, accent2 }) => {
  k.box(34, 1.8, 14, DARK)
  k.box(34.2, 0.35, 0.3, accent, 0, 1.3, 7.1, { glow: true })
  k.box(3.4, 1.5, 9, DARK, 0, 0, 11)
  k.cyl(3, 3, 1.5, DARK, 0, 0, 16, 18)
  k.cyl(3.1, 3.1, 0.25, accent2, 0, 1.2, 16, 18, { glow: true })
  for (const x of [-16, 16]) for (const z of [-6, 6]) truss(k, 17, x, z)
  k.box(36, 1.6, 15, DARK, 0, 17)
  k.box(36.4, 0.4, 0.3, accent2, 0, 17.6, 7.6, { glow: true })
  // coama în trepte, ca un val
  for (let i = 0; i < 5; i++) k.box(28 - i * 5.4, 1.3, 11 - i * 1.6, i % 2 ? accent : DARK, 0, 18.6 + i * 1.3, -0.5)
  k.ball(2, accent2, 0, 26.6, -0.5, 1, { glow: true })
  k.box(30, 14, 0.8, DARK, 0, 2, -6)
  k.screen(17, 10, 0, 4, -5.4)
  for (const s of [-1, 1]) {
    k.screen(6.6, 8, s * 12.4, 4.6, -5.2, -s * 0.25)
    k.box(5.4, 12, 2, DARK, s * 22, 3, 3)
    k.screen(5, 9, s * 22, 5, 4.1, 0)
    for (let i = 0; i < 5; i++) k.box(2, 1.5, 2, i % 2 ? '#2b3150' : DARK, s * 17.6, 7 + i * 1.7, 7.4 - i * 0.12)
  }
  ;[-13, -6.5, 0, 6.5, 13].forEach((x, i) => {
    k.beam(x, 17, 6.5, i % 2 ? accent : accent2, 34, i * 1.3)
    k.light(x, 17, 7.6, i % 2 ? accent : accent2, 9)
  })
  // trupa
  for (const [x, z] of [[-5, 1], [0, 4], [5, 1], [1, -2]]) { k.cyl(0.35, 0.5, 1.5, accent, x, 1.8, z, 6); k.ball(0.4, '#f1c9a5', x, 3.7, z, 0) }
  k.light(0, 8, 2, accent, 34)
}

/** Scena mică, în formă de scoică. */
const shellStage: Model = (k, { accent, accent2 }) => {
  k.cyl(13, 13.4, 1.4, WOOD, 0, 0, 0, 22)
  for (let i = 0; i < 5; i++) {
    const r = 12 - i * 1.5
    const arc = new THREE.TorusGeometry(r, 0.75, 5, 18, Math.PI)
    k.geo(arc, i % 2 ? accent : CREAM, 0, 1.2, 1 - i * 1.9)
    k.geo(new THREE.TorusGeometry(r, 0.18, 4, 18, Math.PI), accent2, 0, 1.2, 1.8 - i * 1.9, { glow: true })
  }
  k.geo(new THREE.CircleGeometry(6, 18, 0, Math.PI), DARK, 0, 1.3, -7)
  k.screen(7, 3.6, 0, 1.8, -6.8)
  for (const x of [-9, 0, 9]) { k.beam(x, 9, 0, x ? accent : accent2, 22, x); k.light(x, x ? 8 : 13, 1.5, accent2, 8) }
  k.light(0, 5, 0, accent, 22)
}

const canopy = (k: Kit, w: number, d: number, y: number, color: Hex) => {
  const n = 5
  for (let i = 0; i < n; i++) k.box(w / n, 0.35, d, i % 2 ? CREAM : color, -w / 2 + (i + 0.5) * (w / n), y, d / 2, { rx: 0.32 })
}

const stand = (color?: Hex): Model => (k, look) => {
  const c = color ?? look.roof
  k.box(6.4, 4, 4.2, CREAM)
  k.box(5, 1.7, 0.3, '#ffd98a', 0, 1.6, 2.05, { glow: true })
  k.box(5.6, 0.35, 1, WOOD, 0, 1.3, 2.4)
  k.box(6.9, 0.5, 4.7, c, 0, 4)
  canopy(k, 6.8, 2, 3.4, c)
  k.box(3.8, 1.3, 0.4, c, 0, 4.7, 1.8)
  k.box(3, 0.5, 0.2, '#fff3d0', 0, 5.1, 2.05, { glow: true })
  k.light(0, 2.6, 3, '#ffc861', 9)
}

const cafe: Model = (k) => {
  k.cyl(2.7, 2.7, 3.4, '#6b4a35', 0, 0, 0, 12)
  k.cyl(2.75, 2.75, 1.1, '#ffd98a', 0, 1.5, 0, 12, { glow: true })
  k.cyl(0.4, 4, 1.9, '#d98248', 0, 3.4, 0, 12)
  // ceașca de pe acoperiș
  k.cyl(0.95, 0.7, 1.2, CREAM, 0, 5.2, 0, 10)
  k.geo(new THREE.TorusGeometry(0.4, 0.13, 5, 8), CREAM, 1.1, 5.8, 0)
  for (const [x, z] of [[-4.6, 2.5], [4.4, 3]]) { k.cyl(1, 1, 0.2, WOOD, x, 1.1, z, 10); k.cyl(0.15, 0.15, 1.1, STEEL, x, 0, z, 5) }
  k.light(0, 2.6, 3, '#ffc861', 8)
}

const shop: Model = (k, { accent2 }) => {
  k.box(8, 4.4, 5, '#e9e4f5')
  k.box(8.5, 0.6, 5.5, accent2, 0, 4.4)
  for (const x of [-2.5, 2.5]) k.box(2.6, 2.5, 0.2, '#9fe3ff', x, 0.9, 2.5, { glow: true })
  k.box(1.5, 3, 0.2, DARK, 0, 0, 2.5)
  canopy(k, 8.2, 1.6, 3.8, accent2)
  k.light(0, 2.5, 3.4, '#9fe3ff', 8)
}

const toilets: Model = (k) => {
  for (let i = -1; i <= 1; i++) {
    k.box(1.8, 3.3, 1.9, '#2f86c9', i * 2, 0)
    k.box(1.3, 2.5, 0.1, '#bfe6ff', i * 2, 0.3, 1)
    k.box(1.95, 0.35, 2, '#f1f5f9', i * 2, 3.3)
  }
}

const medical: Model = (k) => {
  k.box(7, 2.8, 5.4, '#f8fafc')
  k.cyl(0.01, 5, 2.7, '#f1f5f9', 0, 2.8, 0, 4, { ry: Math.PI / 4 })
  k.box(2, 2.3, 0.2, '#cbd5e1', 0, 0, 2.7)
  for (const [w, h] of [[2.4, 0.8], [0.8, 2.4]]) k.box(w, h, 0.5, '#ff3b4e', 0, 7.2 - h / 2, 0, { glow: true })
  k.cyl(0.14, 0.14, 2, STEEL, 0, 4.6, 0, 5)
  k.light(0, 7.2, 0, '#ff5566', 9)
}

const water: Model = (k) => {
  k.cyl(1.9, 2.1, 0.7, '#c9d6e4', 0, 0, 0, 12)
  k.cyl(1.6, 1.6, 0.1, '#5ad8f2', 0, 0.68, 0, 12, { glow: true })
  k.cyl(0.35, 0.5, 2.4, '#dbe7f3', 0, 0.6, 0, 8)
  k.ball(0.95, '#5ad8f2', 0, 3.8, 0, 1, { glow: true })
  k.cyl(0.01, 0.75, 1.2, '#5ad8f2', 0, 4.2, 0, 8, { glow: true })
  k.light(0, 3.9, 0, '#5ad8f2', 8)
}

const gate: Model = (k, { accent, accent2 }) => {
  for (const s of [-1, 1]) {
    k.box(2.2, 8.5, 2.2, DARK, s * 6.4)
    k.box(0.3, 7.4, 0.2, accent, s * 6.4, 0.6, 1.15, { glow: true })
    k.cyl(0, 1.7, 1.7, accent2, s * 6.4, 8.5, 0, 4, { ry: Math.PI / 4 })
    k.light(s * 6.4, 9.4, 0, accent, 7)
  }
  k.box(12, 2.3, 1.3, DARK, 0, 6.2)
  k.box(10, 0.9, 0.2, accent, 0, 6.9, 0.7, { glow: true })
  for (const x of [-3.2, 0, 3.2]) { k.box(0.5, 1.8, 1.8, STEEL, x); k.box(0.52, 0.3, 1.2, '#d6ff3d', x, 1.8, 0, { glow: true }) }
}

const info: Model = (k, { accent2 }) => {
  k.cyl(1.9, 1.9, 2.6, '#e2e8f0', 0, 0, 0, 6)
  k.cyl(0.2, 3, 1.4, '#0284c7', 0, 2.6, 0, 6)
  k.ball(0.75, accent2, 0, 5.2, 0, 1, { glow: true })
  k.light(0, 5.2, 0, accent2, 7)
}

const camping: Model = (k) => {
  const colors = ['#ff7a59', '#5ad8f2', '#ff6fae', '#ffd84a', '#a78bfa', '#7ee2a8']
  let i = 0
  for (let row = -1; row <= 1; row++) {
    for (let col = -2; col <= 2; col++) {
      if (row === 0 && col === 0) continue
      const c = colors[i++ % colors.length]
      const [x, z] = [col * 6.2 + (row ? 1.6 : 0), row * 6]
      k.cyl(0.01, 2.9, 3.1, c, x, 0, z, 4, { ry: Math.PI / 4 + (i % 3) * 0.2 })
      if (i % 2) { k.box(0.9, 1.1, 0.1, '#ffe1a3', x, 0, z + 2, { rx: -0.6, glow: true }); k.light(x, 1, z + 1.5, '#ffc861', 6) }
    }
  }
  // focul de tabără
  for (let a = 0; a < 3; a++) k.cyl(0.2, 0.2, 2, WOOD, 0, 0, 0, 5, { rz: 1.2, ry: a * 2.1 })
  k.cyl(0, 0.75, 1.9, '#ff9a3d', 0, 0.2, 0, 6, { glow: true })
  k.light(0, 1.4, 0, '#ff8a3d', 18)
}

const garden: Model = (k) => {
  k.disc(13, '#4a4032', 0, 0.12, 0)
  for (const z of [-4.5, 0, 4.5]) {
    k.box(12, 0.35, 1.7, WOOD, 0, 1.3, z)
    for (const s of [-1, 1]) { k.box(12, 0.25, 0.6, '#7c5330', 0, 0.7, z + s * 1.5); k.box(0.4, 1.3, 1.2, '#7c5330', s * 5, 0, z) }
  }
  const posts: [number, number][] = [[-9, -7], [9, -7], [9, 7], [-9, 7]]
  posts.forEach(([x, z], i) => {
    k.cyl(0.18, 0.22, 6, WOOD, x, 0, z, 6)
    const [nx, nz] = posts[(i + 1) % 4]
    for (let t = 0; t <= 1; t += 0.125) {
      const sag = 5.8 - Math.sin(t * Math.PI) * 1.3
      k.ball(0.24, '#ffd98a', x + (nx - x) * t, sag, z + (nz - z) * t, 0, { glow: true })
      if (t * 8 % 2 === 0) k.light(x + (nx - x) * t, sag, z + (nz - z) * t, '#ffc861', 4)
    }
  })
}

const padel: Model = (k) => {
  for (const x of [-6.8, 6.8]) {
    k.box(11.6, 0.2, 18, '#2563eb', x)
    for (const z of [-8, 0, 8]) k.box(11, 0.04, 0.2, '#f8fafc', x, 0.2, z * 0.85)
    k.box(0.2, 0.04, 13.6, '#f8fafc', x, 0.2)
    k.box(11.2, 1, 0.1, '#e2e8f0', x, 0.2)
    for (const s of [-1, 1]) {
      k.box(11.8, 2.6, 0.12, '#8fd3ff', x, 0.2, s * 9)
      for (const c of [-1, 1]) { k.cyl(0.12, 0.12, 6, STEEL, x + c * 5.8, 0, s * 9, 5); k.light(x + c * 5.8, 6, s * 9, '#dff3ff', 5) }
    }
  }
}

const ferris: Model = (k, { accent, accent2 }) => {
  for (const s of [-1, 1]) for (const x of [-1, 1]) k.cyl(0.3, 0.45, 15.5, '#dfe4f5', x * 3, 0, s * 1.9, 6, { rz: x * 0.39 })
  k.box(9, 0.8, 6, DARK)
  k.wheel(0, 14.5, 0, 0.16, (w) => {
    for (const z of [-1.1, 1.1]) {
      w.geo(new THREE.TorusGeometry(11.5, 0.28, 5, 36), accent, 0, 0, z, { glow: true })
      w.geo(new THREE.TorusGeometry(7.5, 0.14, 4, 28), accent2, 0, 0, z, { glow: true })
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      w.box(0.22, 11.5, 0.22, '#dfe4f5', Math.cos(a) * 5.75, Math.sin(a) * 5.75 - 5.75, 0, { rz: a - Math.PI / 2 })
      w.ball(1.25, ['#ff7a59', '#5ad8f2', '#ffd84a', '#ff6fae'][i % 4], Math.cos(a) * 11.5, Math.sin(a) * 11.5, 0, 1)
    }
    w.ball(1.4, accent, 0, 0, 0, 1, { glow: true })
  })
  k.light(0, 14.5, 0, accent, 40)
}

const cinema: Model = (k) => {
  k.box(13, 7.6, 0.6, DARK, 0, 1.4, -4)
  k.screen(12, 6.6, 0, 1.9, -3.6)
  for (const s of [-1, 1]) k.box(0.5, 9, 0.5, STEEL, s * 6.6, 0, -4.2)
  for (let r = 0; r < 3; r++) for (let i = -3; i <= 3; i++) k.ball(0.6, ['#ff6fae', '#ffd84a', '#5ad8f2'][(r + i + 6) % 3], i * 1.7, 0.4, 1 + r * 2, 0)
}

const amphitheatre: Model = (k, { accent }) => {
  for (let i = 0; i < 4; i++) k.geo(new THREE.CylinderGeometry(4.6 + i * 1.7, 4.6 + i * 1.7, 0.7 + i * 0.8, 18, 1, false, -Math.PI / 2, Math.PI), i % 2 ? '#c9c2b3' : '#aba391', 0, (0.7 + i * 0.8) / 2, 0)
  k.cyl(3, 3, 1.1, WOOD, 0, 0, -3.5, 16)
  k.cyl(3.05, 3.05, 0.2, accent, 0, 0.9, -3.5, 16, { glow: true })
  k.light(0, 3, -3.5, accent, 13)
}

const club: Model = (k, { accent, accent2 }) => {
  k.box(9, 4.6, 7, '#221738')
  for (const y of [1, 2.4, 3.8]) k.box(9.15, 0.24, 7.15, y === 2.4 ? accent2 : accent, 0, y, 0, { glow: true })
  k.ball(1.7, '#f5e9ff', 0, 6.3, 0, 1, { glow: true })
  k.box(1.9, 3, 0.3, DARK, 0, 0, 3.7)
  k.beam(0, 6, 0, accent, 20, 2)
  k.light(0, 4, 2, accent, 20)
}

const bar: Model = (k) => {
  k.cyl(2.9, 2.9, 1.4, WOOD, 0, 0, 0, 12)
  k.cyl(3, 3, 0.2, '#ffd98a', 0, 1.4, 0, 12, { glow: true })
  k.cyl(0.3, 0.3, 4, WOOD, 0, 0, 0, 6)
  k.cyl(0.2, 4.6, 2.2, '#d9a95c', 0, 3.5, 0, 9)
  for (let i = 0; i < 6; i++) k.cyl(0.4, 0.4, 0.9, '#ff7a59', Math.cos(i) * 4.2, 0, Math.sin(i) * 4.2, 6)
  k.light(0, 3, 1.5, '#ffb14a', 11)
}

const arcade: Model = (k, { accent, accent2 }) => {
  k.box(7, 4.4, 5.4, '#2a2350')
  const px = ['0110110', '1111111', '1011101', '0100010']
  px.forEach((row, r) => [...row].forEach((on, c) => on === '1' && k.box(0.75, 0.75, 0.4, r % 2 ? accent : accent2, (c - 3) * 0.8, 7.6 - r * 0.8, 1, { glow: true })))
  k.box(4.6, 1.8, 0.2, '#9fe3ff', 0, 0.6, 2.7, { glow: true })
  k.light(0, 5, 2, accent2, 13)
}

const surf: Model = (k) => {
  k.box(5, 3, 4, WOOD, -1.5)
  k.cyl(0.01, 4, 2, '#5ad8f2', -1.5, 3, 0, 4, { ry: Math.PI / 4 })
  ;['#ff6fae', '#ffd84a', '#5ad8f2', '#ff7a59'].forEach((c, i) => {
    const g = new THREE.SphereGeometry(1, 8, 6).scale(0.55, 2.4, 0.16)
    k.geo(g, c, 2.6 + i * 1.3, 2.2, 0.6, { rz: 0.12 })
  })
}

const volley: Model = (k) => {
  k.box(13, 0.12, 7, '#ffe2a8')
  for (const z of [-3.4, 3.4]) k.box(13, 0.06, 0.2, '#ff7a59', 0, 0.12, z)
  for (const z of [-3.6, 3.6]) k.cyl(0.14, 0.14, 3.4, STEEL, 0, 0, z, 5)
  k.box(0.1, 1.1, 7.2, '#f8fafc', 0, 2.1)
  k.ball(0.5, '#ffd84a', 2.6, 4, 1, 1)
}

const yoga: Model = (k) => {
  for (let r = 0; r < 2; r++) for (let i = -2; i <= 2; i++) k.box(1.1, 0.15, 2.6, ['#a78bfa', '#7ee2a8', '#ff9dbb'][(i + r + 5) % 3], i * 2, 0.05, r * 3.6 - 1.8)
}

const parking: Model = (k) => {
  k.box(20, 0.14, 11, '#3a4056')
  const colors = ['#ff7a59', '#e2e8f0', '#5ad8f2', '#ffd84a', '#a78bfa', '#64748b']
  for (let i = 0; i < 12; i++) {
    const [x, z] = [(i % 6) * 3.1 - 7.8, i < 6 ? -3 : 3]
    k.box(0.12, 0.05, 4, '#cbd5e1', x - 1.55, 0.14, z)
    if (i % 5 === 3) continue
    k.box(1.8, 0.9, 3.6, colors[i % 6], x, 0.4, z)
    k.box(1.6, 0.7, 1.9, '#1e293b', x, 1.3, z)
  }
}

const bus: Model = (k, { accent }) => {
  k.box(9, 2.8, 2.6, accent, 0, 0.6)
  k.box(8.6, 1, 2.7, '#16203a', 0, 1.9)
  for (const x of [-3, 3]) k.geo(new THREE.CylinderGeometry(0.65, 0.65, 2.8, 10).rotateX(Math.PI / 2), '#0b0f1c', x, 0.65, 0)
  k.box(8, 0.3, 2.4, '#e2e8f0', 0, 4, 4)
  for (const x of [-3.5, 3.5]) k.cyl(0.14, 0.14, 4, STEEL, x, 0, 4, 5)
}

const umbrellas: Model = (k, { accent, accent2 }) => {
  for (const [x, z, c] of [[-5, -4, accent], [2, -5, accent2], [6, 1, accent], [-1, 2, CREAM], [-7, 4, accent2], [4, 6, CREAM]] as const) {
    k.cyl(0.14, 0.14, 4.4, WOOD, x, 0, z, 5)
    k.cyl(0.1, 2.9, 1.2, c, x, 4, z, 8)
    k.cyl(0.9, 0.9, 0.2, WOOD, x, 1.3, z, 8)
    k.light(x, 3.6, z, '#ffc861', 7)
  }
}

const bigTent: Model = (k, { accent, accent2 }) => {
  k.cyl(10, 10, 3.6, CREAM, 0, 0, 0, 14)
  for (let i = 0; i < 14; i += 2) k.geo(new THREE.CylinderGeometry(10.1, 10.1, 3.6, 1, 1, true, (i / 14) * Math.PI * 2, Math.PI / 7), accent, 0, 1.8, 0)
  k.cyl(2, 11, 5, accent, 0, 3.6, 0, 14)
  k.cyl(0.1, 2, 3, CREAM, 0, 8.6, 0, 14)
  k.box(3.6, 2.8, 0.4, '#ffd98a', 0, 0, 10, { glow: true })
  k.ball(0.6, accent2, 0, 12, 0, 1, { glow: true })
  k.light(0, 3, 10, '#ffb14a', 22)
}

const hall: Model = (k, { roof, accent2 }) => {
  k.box(21, 5.6, 13, '#8a5a44')
  k.geo(new THREE.CylinderGeometry(7.6, 7.6, 22, 3, 1).rotateZ(Math.PI / 2), roof, 0, 8.4, 0)
  for (const x of [-7.5, -2.5, 2.5, 7.5]) k.box(2.4, 3.2, 0.2, '#ffd98a', x, 1.2, 6.5, { glow: true })
  k.ball(0.9, accent2, 0, 13.2, 6.6, 1, { glow: true })
  k.light(0, 3, 8, '#ffb14a', 24)
}

const lanterns: Model = (k) => {
  for (let i = 0; i < 12; i++) {
    const x = (i >> 1) * 5 - 12.5
    const z = i % 2 ? 3.4 : -3.4
    k.cyl(0.14, 0.2, 4.6, '#3b2a22', x, 0, z, 5)
    k.ball(0.85, i % 4 < 2 ? '#ff9a3d' : '#ffd84a', x, 4.8, z, 1, { glow: true })
    k.light(x, 4.8, z, '#ff9a3d', 10)
  }
}

/** Stadionul din oraș: tribune în jurul gazonului, cu coroană de lumini. Scena stă în el. */
const bowl: Model = (k, look) => {
  const ring = (r: number, w: number, y: number, h: number, c: Hex, glow = false) => {
    const s = new THREE.Shape().absarc(0, 0, r + w, -0.72, Math.PI + 0.72, false)
    s.absarc(0, 0, r, Math.PI + 0.72, -0.72, true)
    k.geo(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2), c, 0, y, 0, { glow, ry: Math.PI })
  }
  k.disc(27, '#2e6b4a', 0, 0.15, 0)
  for (let i = 0; i < 5; i++) ring(27 + i * 2.1, 2.1, 0, 1.6 + i * 1.7, i % 2 ? look.roof : '#59617c')
  ring(37.5, 1.2, 0, 11.5, '#2b3150')
  ring(37.4, 1.4, 11.5, 0.5, look.accent, true)
  k.at(0, 0, -13, 0, 0.8, () => mainStage(k, look))
}

const terrace: Model = (k, { accent, roof }) => {
  k.box(22, 4, 14, '#4a5070')
  k.box(22.4, 0.3, 14.4, accent, 0, 3.7, 0, { glow: true })
  for (let i = 0; i < 4; i++) k.box(5, 1 * (4 - i), 1.4, '#6b7294', 0, 0, 7.6 + i * 1.4)
  for (const [x, z] of [[-7, -3], [0, -4], [7, -3], [-7, 3], [7, 3]]) {
    k.cyl(1, 1, 0.2, CREAM, x, 5.1, z, 8); k.cyl(0.14, 0.14, 3.6, STEEL, x, 4, z, 5); k.cyl(0.1, 2.3, 1, roof, x, 7.2, z, 8)
    k.light(x, 6.6, z, '#ffc861', 8)
  }
}

const lightsCourt: Model = (k, { accent, accent2 }) => {
  k.disc(13, '#3b4162', 0, 0.12, 0)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const h = 5 + (i % 3) * 2.4
    k.box(1, h, 1, i % 2 ? accent : accent2, Math.cos(a) * 10.5, 0, Math.sin(a) * 10.5, { glow: true, ry: -a })
    k.light(Math.cos(a) * 10.5, h / 2, Math.sin(a) * 10.5, i % 2 ? accent : accent2, 12)
  }
  k.cyl(2.5, 3, 1, '#59617c', 0, 0, 0, 14)
  k.ball(2.1, '#fff3d0', 0, 4, 0, 1, { glow: true })
}

const bridge: Model = (k, look) => {
  const n = 15
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const z = (t - 0.5) * 34
    const y = Math.sin(t * Math.PI) * 3
    k.box(8, 0.7, 2.7, i % 2 ? '#a77a4d' : WOOD, 0, y, z)
    for (const s of [-1, 1]) { k.box(0.3, 1.8, 0.3, CREAM, s * 3.9, y + 0.6, z); if (i % 3 === 1) { k.ball(0.45, look.accent2, s * 3.9, y + 2.8, z, 0, { glow: true }); k.light(s * 3.9, y + 2.8, z, look.accent2, 6) } }
  }
  k.at(0, 0, 18, 0, 0.8, () => gate(k, look))
}

const dock: Model = (k) => {
  k.box(4, 0.5, 18, WOOD, 0, 0.5, 7)
  for (const z of [1, 7, 13]) for (const s of [-1, 1]) k.cyl(0.25, 0.25, 4, '#5f4126', s * 1.8, -2.4, z, 5)
  for (const [x, z, c] of [[5, 9, '#ff7a59'], [-5, 13, CREAM]] as const) { k.box(2.2, 0.9, 5, c, x, -0.7, z); k.box(1.4, 0.3, 3.8, '#3b2a22', x, 0.1, z) }
  for (const x of [-9, -5, 6, 10]) { k.box(1.5, 0.3, 3.4, CREAM, x, 0.7, -4); k.box(1.5, 1.6, 0.3, '#ff7a59', x, 0.8, -5.6, { rx: -0.4 }) }
  k.light(0, 2, 15, '#ffc861', 9)
}

/** Derdelușul: dealul alb, cu pârtie și sănii. */
const sledding: Model = (k) => {
  k.dome(17, '#f3f9ff', 0, -0.6, -3, 0.62, 18)
  // pârtia urmează forma dealului: înălțimea și panta se iau din cupolă
  const at = (z: number) => 0.62 * Math.sqrt(17 ** 2 - (z + 3) ** 2) - 0.6
  for (let z = -2; z < 13.2; z += 0.9) k.box(5.6, 0.3, 1.9, '#8fd0f5', 0, at(z) - 0.05, z, { rx: Math.atan2(at(z - 0.4) - at(z + 0.4), 0.8) })
  ;[['#ff5a3c', -1.6, 3], ['#ffd84a', 1.5, 6.5], ['#ff6fae', -0.4, 10]].forEach(([c, x, z]) => k.box(1.3, 0.6, 2.2, c as Hex, x as number, at(z as number) + 0.3, z as number, { rx: Math.atan2(at((z as number) - 0.4) - at((z as number) + 0.4), 0.8) }))
  k.cyl(0.15, 0.15, 5, STEEL, 0, 9.6, -3, 5)
  k.box(3, 1.6, 0.15, '#ff5a76', 1.6, 12.8, -3)
}

const rink: Model = (k) => {
  k.disc(11, '#c9efff', 0, 0.2, 0)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    k.box(2.9, 1.3, 0.35, i % 2 ? '#f8fafc' : '#5aa9e6', Math.cos(a) * 11.2, 0, Math.sin(a) * 11.2, { ry: Math.PI / 2 - a })
    if (i % 4 === 0) { k.cyl(0.14, 0.14, 5, STEEL, Math.cos(a) * 12, 0, Math.sin(a) * 12, 5); k.light(Math.cos(a) * 12, 5, Math.sin(a) * 12, '#dff3ff', 9) }
  }
}

export const MODELS = {
  mainStage, shellStage, stand: stand(), cafe, shop, toilets, medical, water, gate, info, camping, garden, padel, ferris, cinema, amphitheatre,
  club, bar, arcade, surf, volley, yoga, parking, bus, umbrellas, bigTent, hall, lanterns, bowl, terrace, lightsCourt, bridge, dock, sledding, rink,
  /** căsuța cu firmă: motorul o desenează cu numele locului */
  namedStand: stand(), ...NIBIRU_MODELS, ...BEACH_MODELS, ...CLUJ_MODELS,
} satisfies Record<string, Model>
export type ModelName = keyof typeof MODELS

/** Cât loc ocupă, ca pomii și oamenii să nu iasă din clădiri. */
export const RADIUS: Partial<Record<ModelName, number>> = {
  mainStage: 22, shellStage: 14, camping: 17, garden: 14, padel: 16, ferris: 9, cinema: 8, amphitheatre: 11, parking: 12, volley: 8, bigTent: 13,
  hall: 14, lanterns: 14, bowl: 41, terrace: 15, lightsCourt: 14, bridge: 18, dock: 12, sledding: 20, rink: 14, umbrellas: 10, club: 7, bus: 7, gate: 8, yoga: 6,
  starShade: 3, namedStand: 3.8, bigWheel: 17, parkingNorth: 43, parkingSouth: 43, busStation: 24, beachBar: 13, exhibit: 6, arena: 48, centralStage: 34, beerGarden: 20, spaceTheater: 15, foolHall: 12, lidlStore: 14, hypePlay: 22, umbrellaRink: 10, rides: 23, museum: 30,
  balloon: 11, domes: 16, hospital: 14, toiletBlock: 8, entrance: 20, ziplineNorth: 4, ziplineSouth: 4, basket: 9, wreck: 22, campingField: 64, promoTruck: 6, vip: 9,
  bpMain: 46, bpVip: 24, bpGate: 20, merchHall: 14, chillZone: 16, helipad: 14, bpCamping: 64, bpZipNorth: 4, bpZipSouth: 4, marker: 1,
  satStage: 30, hallStage: 10, leafStage: 20, merchTent: 8, casino: 23, lakeHouse: 13, kiosk: 6, ringGate: 11,
}
