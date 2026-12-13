// Owner: Onete. Clădirile hărții 3D, desenate de noi din forme simple. Fiecare stă în jurul lui (0, 0), cu fața spre +z.
// Unități: 1 ≈ 4 pixeli din desenul de 1000 × 640.
import * as THREE from 'three'
import type { Hex, Kit } from './kit'
import type { PlanetTheme } from './planets'
import { BEACH_MODELS } from './beach/models'
import { CLUJ_MODELS } from './city/clujModels'
import { COMMON_MODELS } from './city/common'
import { STAGE_MODELS } from './city/stages'
import { NIBIRU_MODELS } from './nibiru/models'

export interface Look {
  accent: Hex
  accent2: Hex
  roof: Hex
  /** planeta festivalului */
  globe?: PlanetTheme['globe']
}
export type Model = (k: Kit, look: Look) => void

const STEEL = '#59617c'
const WOOD = '#9a6a3c'
const CREAM = '#f6ead2'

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

const medical: Model = (k) => {
  k.box(7, 2.8, 5.4, '#f8fafc')
  k.cyl(0.01, 5, 2.7, '#f1f5f9', 0, 2.8, 0, 4, { ry: Math.PI / 4 })
  k.box(2, 2.3, 0.2, '#cbd5e1', 0, 0, 2.7)
  for (const [w, h] of [[2.4, 0.8], [0.8, 2.4]]) k.box(w, h, 0.5, '#ff3b4e', 0, 7.2 - h / 2, 0, { glow: true })
  k.cyl(0.14, 0.14, 2, STEEL, 0, 4.6, 0, 5)
  k.light(0, 7.2, 0, '#ff5566', 9)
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

const yoga: Model = (k) => {
  for (let r = 0; r < 2; r++) for (let i = -2; i <= 2; i++) k.box(1.1, 0.15, 2.6, ['#a78bfa', '#7ee2a8', '#ff9dbb'][(i + r + 5) % 3], i * 2, 0.05, r * 3.6 - 1.8)
}

const bus: Model = (k, { accent }) => {
  k.box(9, 2.8, 2.6, accent, 0, 0.6)
  k.box(8.6, 1, 2.7, '#16203a', 0, 1.9)
  for (const x of [-3, 3]) k.geo(new THREE.CylinderGeometry(0.65, 0.65, 2.8, 10).rotateX(Math.PI / 2), '#0b0f1c', x, 0.65, 0)
  k.box(8, 0.3, 2.4, '#e2e8f0', 0, 4, 4)
  for (const x of [-3.5, 3.5]) k.cyl(0.14, 0.14, 4, STEEL, x, 0, 4, 5)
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
  medical, info, camping, garden, padel, 
  yoga, bus, dock, sledding, rink,
  /** căsuța cu firmă: motorul o desenează cu numele locului */
  namedStand: stand(), ...NIBIRU_MODELS, ...BEACH_MODELS, ...CLUJ_MODELS, ...COMMON_MODELS, ...STAGE_MODELS,
} satisfies Record<string, Model>
export type ModelName = keyof typeof MODELS

/** Cât loc ocupă, ca pomii și oamenii să nu iasă din clădiri. */
export const RADIUS: Partial<Record<ModelName, number>> = {
  camping: 17, garden: 14, padel: 16, 
  dock: 12, sledding: 20, rink: 14, bus: 7, yoga: 6,
  starShade: 3, namedStand: 3.8, bigWheel: 17, parkingNorth: 43, parkingSouth: 43, busStation: 24, beachBar: 13, exhibit: 6, arena: 48, centralStage: 34, beerGarden: 20, spaceTheater: 15, foolHall: 12, lidlStore: 14, hypePlay: 22, umbrellaRink: 10, rides: 23, museum: 30,
  balloon: 11, domes: 16, hospital: 14, toiletBlock: 8, entrance: 20, ziplineNorth: 4, ziplineSouth: 4, basket: 9, wreck: 22, campingField: 64, promoTruck: 6, vip: 9,
  bpMain: 46, bpEssence: 34, bpVip: 24, bpGate: 20, merchHall: 14, chillZone: 16, helipad: 14, bpCamping: 64, bpZipNorth: 4, bpZipSouth: 4, marker: 1,
  satStage: 30, jupiterStage: 32, neptuneStage: 32, marsStage: 32, venusStage: 32, mercuryStage: 32, terraStage: 32, uranusStage: 32, smallStage: 11, hallStage: 10, leafStage: 20, merchTent: 8, casino: 23, lakeHouse: 13, kiosk: 6, ringGate: 11,
}
