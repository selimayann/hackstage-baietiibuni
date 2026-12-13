// Owner: Onete. Placa planetei, aleile, pomii și decorul din margine. Totul e calculat din temă, la fel la fiecare deschidere.
import * as THREE from 'three'
import { seeded, softBall, type Hex, type Kit } from './kit'
import type { Spot3D, TreeKind } from './planets'
import type { Curve } from '../route'

/** Un pixel din desenul 2D, în unități 3D. */
export const S = 0.24
export const X = (px: number) => (px - 500) * S
export const Z = (px: number) => (px - 320) * S
/** Placa unei planete: jumătate din lățime, marginile de sus și de jos, colțul. */
export interface Plate { half: number; top: number; bottom: number; corner: number }
export interface Walk { line: THREE.Vector2[]; length: number; /** lățimea aleii */ width?: number; /** fără lumini și bănci pe margine */ bare?: boolean }
/** Tot ce trebuie să știe motorul despre un teren. */
export interface World {
  plate: Plate
  ground: (k: Kit, spots: Spot3D[], few: boolean) => Generator<void, Walk[]>
  water?: { color: Hex; geometry: () => THREE.BufferGeometry }
  /** de câte ori e o unitate mai lungă decât la Costinești, pentru minutele de mers */
  pace?: number
  /** drumul drept dintre două puncte taie un zid sau o clădire */
  blocked?: (a: [number, number], b: [number, number]) => boolean
  /** pământ pe care poate sta un om */
  dry: (x: number, z: number) => boolean
  /** unde se uită camera la deschidere, cât de lat cuprinde și din ce parte (radiani, 0 = dinspre sud); implicit toată placa */
  view?: { x: number; z: number; half: number; turn?: number }
  /** festivalul care ține locul: sigla lui apare unde era un partener, iar artiștii lui pe ecrane */
  brand?: { logo: string; keep: string[]; acts: string[]; stands: Hex[] }
}
const cut = (over: number, corner: number) => corner - Math.sqrt(Math.max(0, corner ** 2 - Math.max(0, over) ** 2))
/** Cât de lată e jumătatea plăcii la un z dat. */
export const edgeX = (z: number, p: Plate) => p.half - cut(Math.max(p.top + p.corner - z, z - (p.bottom - p.corner)), p.corner)
export const inside = (x: number, z: number, p: Plate, margin = 0) => z > p.top + margin && z < p.bottom - margin && Math.abs(x) < edgeX(z, p) - margin
export const plateOutline = (p: Plate): [number, number][] => {
  const rows = Array.from({ length: 81 }, (_, i) => p.top + (i / 80) * (p.bottom - p.top))
  return [...rows.map((z): [number, number] => [-edgeX(z, p), z]), ...rows.toReversed().map((z): [number, number] => [edgeX(z, p), z])]
}
/** Stânca de sub placă, din ce în ce mai îngustă. */
export function rocks(k: Kit, p: Plate, earth: Hex) {
  const rand = seeded(7)
  const mid = (p.top + p.bottom) / 2
  ;[0.93, 0.78, 0.55, 0.3].forEach((s, i) => {
    const c = new THREE.Color(earth).multiplyScalar(1.25 - i * 0.12)
    const rock = plateOutline(p).filter((_, n) => n % 5 === 0).map(([x, z]): [number, number] => [x * s * (0.94 + rand() * 0.12), mid + (z - mid) * s * (0.92 + rand() * 0.16)])
    k.flat(rock, `#${c.getHexString()}`, -7 - [5, 13, 24, 37][i], [5, 8, 11, 13][i])
  })
}

export function sample(c: Curve, steps = 14): THREE.Vector2[] {
  const out: THREE.Vector2[] = []
  for (let i = 0; i + 3 < c.length; i += 3) {
    const [a, b, d, e] = c.slice(i, i + 4).map(([x, y]) => new THREE.Vector2(X(x), Z(y)))
    out.push(...new THREE.CubicBezierCurve(a, b, d, e).getPoints(steps).slice(i ? 1 : 0))
  }
  return out
}

export function ribbon(line: THREE.Vector2[], width: number): [number, number][] {
  const sides = line.map((p, i) => {
    const t = line[Math.min(i + 1, line.length - 1)].clone().sub(line[Math.max(i - 1, 0)]).normalize().multiplyScalar(width / 2)
    return [[p.x - t.y, p.y + t.x], [p.x + t.y, p.y - t.x]] as [[number, number], [number, number]]
  })
  return [...sides.map((s) => s[0]), ...sides.toReversed().map((s) => s[1])]
}

/** O tufă de frunze: sferă cu suprafața neregulată. Normalele rămân de sferă, ca lumina să cadă moale. */
function leaf(k: Kit, r: number, x: number, y: number, z: number, seed: number) {
  const g = softBall(r)
  const at = g.attributes.position
  for (let i = 0; i < at.count; i++) {
    const [a, b, c] = [at.getX(i), at.getY(i), at.getZ(i)]
    const n = 1 + 0.13 * Math.sin(a * 3.1 + seed) * Math.cos(b * 2.7 - seed) + 0.1 * Math.sin(c * 4.3 + seed * 2)
    at.setXYZ(i, a * n, b * n * 0.9, c * n)
  }
  k.geo(g, '#ffffff', x, y, z)
}
/** O frunză de palmier, arcuită în jos. */
function frond() {
  const g = new THREE.PlaneGeometry(3.6, 0.95, 5, 2).rotateX(-Math.PI / 2).translate(1.8, 0, 0)
  const at = g.attributes.position
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)]
    at.setXYZ(i, x * 0.92, 0.55 * Math.sin(x * 0.95) - x * x * 0.13 - Math.abs(z) * 0.45, z * (1 - (x / 3.6) ** 2 * 0.8))
  }
  g.computeVertexNormals()
  return g
}

export function tree(k: Kit, kind: TreeKind, c: Hex, r: () => number) {
  const trunk = '#6f4a30'
  if (kind === 'round') {
    k.copy('trunk', trunk, (t) => { t.cyl(0.2, 0.42, 2.6, '#ffffff', 0, 0, 0, 7, { kind: 'wood' }); t.bar([0, 2, 0], [0.8, 3.4, 0.3], 0.14, '#ffffff'); t.bar([0, 2, 0], [-0.7, 3.2, -0.3], 0.13, '#ffffff') })
    if (r() > 0.5) k.copy('leafA', c, (t) => t.as('leaf', () => { leaf(t, 1.75, 0, 3.9, 0, 1); leaf(t, 1.25, 1.15, 3.3, 0.45, 2); if (!t.lite) leaf(t, 1.2, -1.05, 3.4, -0.5, 3); leaf(t, 1.15, 0.1, 5, -0.4, 4) }))
    else k.copy('leafB', c, (t) => t.as('leaf', () => { leaf(t, 1.6, 0, 3.4, 0.2, 5); leaf(t, 1.4, 0.2, 4.7, -0.1, 6); leaf(t, 1.05, -0.9, 3.9, 0.8, 7); if (!t.lite) leaf(t, 0.95, 0.6, 5.8, 0, 8) }))
  } else if (kind === 'palm') {
    k.copy('palmTrunk', '#a87a4a', (t) => { for (let i = 0; i < 5; i++) t.cyl(0.22, 0.31, 1.4, i % 2 ? '#ffffff' : '#d9d0c4', i * i * 0.08, i * 1.25, 0, 8) })
    k.copy('palmLeaf', c, (t) => t.as('leaf', () => {
      for (let i = 0; i < 9; i++) t.geo(frond(), i % 2 ? '#ffffff' : '#d4e8c8', 1.4, 6.3, 0, { ry: (i / 9) * Math.PI * 2 })
      for (let i = 0; i < 3; i++) t.ball(0.24, '#9a6a3c', 1.4 + Math.cos(i * 2) * 0.3, 6, Math.sin(i * 2) * 0.3, 0)
    }))
  } else if (kind === 'bare') {
    k.cyl(0.14, 0.34, 3.6, trunk, 0, 0, 0, 5)
    for (const s of [-1, 1]) k.cyl(0.07, 0.15, 1.8, trunk, s * 0.6, 2.4, 0, 4, { rz: -s * 0.7 })
    k.ball(0.9, c, 0, 4, 0, 0)
  } else {
    k.copy('pineTrunk', trunk, (t) => t.cyl(0.25, 0.35, 1.2, '#ffffff', 0, 0, 0, 5))
    k.copy('pine', c, (t) => { for (let i = 0; i < 3; i++) t.cyl(0.02, 2 - i * 0.5, 2.1, '#ffffff', 0, 1 + i * 1.35, 0, 7, { ry: i * 0.5 }) })
    if (kind === 'snowPine') k.copy('pineSnow', '#f8fcff', (t) => { for (let i = 0; i < 3; i++) t.cyl(0.02, 1.25 - i * 0.32, 1.35, '#ffffff', 0, 1.9 + i * 1.35, 0, 7) })
  }
}
