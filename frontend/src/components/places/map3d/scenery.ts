// Owner: Onete. Placa planetei, aleile, pomii și decorul din margine. Totul e calculat din temă, la fel la fiecare deschidere.
import * as THREE from 'three'
import { seeded, softBall, type Hex, type Kit } from './kit'
import { RADIUS } from './models'
import type { PlanetTheme, Spot3D, TreeKind } from './planets'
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
  ground: (k: Kit, spots: Spot3D[], few: boolean) => Walk[]
  water?: { color: Hex; geometry: () => THREE.BufferGeometry }
  /** pământ pe care poate sta un om */
  dry: (x: number, z: number) => boolean
  /** unde se uită camera la deschidere, cât de lat cuprinde și din ce parte (radiani, 0 = dinspre sud); implicit toată placa */
  view?: { x: number; z: number; half: number; turn?: number }
  /** festivalul care ține locul: sigla lui apare unde era un partener, iar artiștii lui pe ecrane */
  brand?: { logo: string; keep: string[]; acts: string[]; stands: Hex[] }
}
const HALF = 500 * S
const TOP = Z(-20)
const CORNER = 18

const cut = (over: number, corner: number) => corner - Math.sqrt(Math.max(0, corner ** 2 - Math.max(0, over) ** 2))
/** Cât de lată e jumătatea plăcii la un z dat. */
export const edgeX = (z: number, p: Plate) => p.half - cut(Math.max(p.top + p.corner - z, z - (p.bottom - p.corner)), p.corner)
const edge = (x: number, bottom: number): [number, number] => {
  const c = cut(Math.abs(x) - (HALF - CORNER), CORNER)
  return [TOP + c, bottom - c]
}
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

const XS = Array.from({ length: 81 }, (_, i) => -HALF + (i / 80) * HALF * 2)
/** Fâșie pe toată lățimea, între două linii. */
const band = (from: (x: number) => number, to: (x: number) => number): [number, number][] => [
  ...XS.map((x): [number, number] => [x, from(x)]),
  ...XS.toReversed().map((x): [number, number] => [x, Math.max(from(x) + 0.01, to(x))]),
]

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
    k.cyl(0.25, 0.35, 1.2, trunk, 0, 0, 0, 5)
    for (let i = 0; i < 3; i++) {
      k.cyl(0.02, 2 - i * 0.5, 2.1, c, 0, 1 + i * 1.35, 0, 7, { ry: r() })
      if (kind === 'snowPine') k.cyl(0.02, 1.25 - i * 0.32, 1.35, '#f8fcff', 0, 1.9 + i * 1.35, 0, 7)
    }
  }
}

/** Desenează terenul și întoarce aleile, pentru oamenii care se plimbă. */
function buildGround(k: Kit, t: PlanetTheme, spots: Spot3D[], few: boolean): Walk[] {
  const bottom = Z(t.bottom)
  const rand = seeded(7)
  const top = (x: number) => edge(x, bottom)[0]
  const end = (x: number) => edge(x, bottom)[1]
  const shore = t.water ? (x: number) => Math.min(end(x), Z(t.water!.shore(x / S + 500))) : end

  // insula: pământul de sub iarbă și stânca, din ce în ce mai îngustă
  k.flat(band(top, end), t.earth, -7, 4)
  k.flat(band(top, shore), t.ground, -3, 3)
  if (t.water?.far) k.flat(band((x) => Math.min(end(x) - 0.02, Z(t.water!.far! + 6 * Math.sin(x / 14))), end), t.ground, -3, 3)
  const plate: Plate = { half: HALF, top: TOP, bottom, corner: CORNER }
  rocks(k, plate, t.earth)

  // pete de iarbă și plaja
  for (let i = 0; i < 16; i++) {
    const [x, z, r] = [(rand() - 0.5) * 210, TOP + 14 + rand() * (shore(0) - TOP - 34), 7 + rand() * 11]
    if (inside(x, z, plate, r + 2) && z + r < shore(x) - 2) k.disc(r, t.patch, x, 0.03 + i * 0.002, z)
  }
  if (t.water?.sand) {
    const [color, from] = t.water.sand
    k.flat(band((x) => Z(from + 8 * Math.sin(x / 19)), shore), color, 0.09)
    k.flat(band((x) => shore(x) - 3.4 - Math.sin(x / 5) * 0.5, shore), '#d9b277', 0.12)
  }

  // drumuri și alei; capetele care ies de pe placă se taie
  const walks: Walk[] = []
  const draw = (c: Curve, width: number, color: Hex, y: number) => {
    const line = sample(c).filter((p) => inside(p.x, p.y, plate, 1) && p.y < shore(p.x) - 1)
    if (line.length < 3) return
    k.flat(ribbon(line, width + 1), '#8d8372', y - 0.02)
    k.flat(ribbon(line, width), color, y)
    walks.push({ line, length: line.slice(1).reduce((n, p, i) => n + p.distanceTo(line[i]), 0) })
    return line
  }
  for (const c of t.paths.road ?? []) {
    const line = draw(c, 6, '#4b5268', 0.16)
    line?.forEach((p, i) => i % 2 && k.box(1.6, 0.04, 0.25, '#ffd84a', p.x, 0.17, p.y, { ry: i + 1 < line.length ? -Math.atan2(line[i + 1].y - p.y, line[i + 1].x - p.x) : 0 }))
  }
  t.paths.alleys.forEach((c, i) => {
    const line = draw(c, 3.6, t.path, 0.2 + i * 0.012)
    // felinare pe marginea aleii
    line?.forEach((p, n) => {
      const next = line[n + 1]
      if (n % 4 !== 2 || !next) return
      const side = new THREE.Vector2(p.y - next.y, next.x - p.x).normalize().multiplyScalar(2.9)
      const [x, z] = [p.x + side.x, p.y + side.y]
      if (spots.some((s) => Math.hypot(X(s.x) - x, Z(s.y) - z) < 4.5)) return
      k.cyl(0.1, 0.16, 3.6, '#2b3150', x, 0, z, 5)
      k.ball(0.42, '#ffe1a3', x, 3.8, z, 0, { glow: true })
      k.light(x, 3.8, z, '#ffc861', 9)
    })
  })
  if (t.paths.plaza) {
    const [x, z] = [X(t.paths.plaza[0]), Z(t.paths.plaza[1])]
    k.disc(9, '#8d8372', x, 0.3, z)
    k.disc(8.4, t.path, x, 0.33, z)
    k.cyl(2.6, 3, 1, '#dfe4f5', x, 0.3, z, 14)
    k.cyl(2.2, 2.2, 0.1, '#5ad8f2', x, 1.27, z, 14, { glow: true })
    k.cyl(0.4, 0.7, 2.6, '#dfe4f5', x, 1, z, 8)
    k.ball(1, t.accent, x, 4.4, z, 1, { glow: true })
    k.light(x, 4.4, z, t.accent, 14)
  }

  const blocked = (x: number, z: number, r: number) =>
    !inside(x, z, plate, r + 1) || z + r > shore(x) - 2 ||
    spots.some((s) => Math.hypot(X(s.x) - x, Z(s.y) - z) < (RADIUS[s.model] ?? 5) * (s.scale ?? 1) + r) ||
    walks.some((w) => w.line.some((p) => Math.hypot(p.x - x, p.y - z) < 3.4 + r)) ||
    (t.paths.plaza && Math.hypot(X(t.paths.plaza[0]) - x, Z(t.paths.plaza[1]) - z) < 10 + r)

  // decorul din margine
  const rim: [number, number][] = []
  for (let i = 0; i < 90; i++) {
    const a = rand()
    const deep = 5 + rand() * 13
    rim.push(a < 0.5 ? [(rand() - 0.5) * 2 * HALF, TOP + deep] : [(rand() < 0.5 ? -1 : 1) * (HALF - deep), TOP + rand() * (shore(0) - TOP)])
  }
  const used: [number, number, number][] = []
  const free = (x: number, z: number, r: number) => !blocked(x, z, r) && used.every(([a, b, c]) => Math.hypot(a - x, b - z) > c + r) && !!used.push([x, z, r])
  if (t.scenery === 'city') {
    for (const [x, z] of rim) {
      if (!free(x, z, 4.6)) continue
      const h = 9 + rand() * 22
      const c = ['#3a3f5c', '#4a4668', '#54506e', '#343a58'][Math.floor(rand() * 4)]
      k.box(7, h, 7, c, x, 0, z)
      k.box(7.4, 0.6, 7.4, '#262b44', x, h, z)
      for (let y = 2; y < h - 2; y += 2.2) for (const s of [-2.2, 0, 2.2]) {
        if (rand() > 0.45) k.box(1.2, 1.1, 0.1, rand() > 0.3 ? '#ffd98a' : '#9fe3ff', x + s, y, z + 3.52, { glow: true })
        if (rand() > 0.6) k.box(0.1, 1.1, 1.2, '#ffd98a', x - Math.sign(x) * 3.52, y, z + s, { glow: true })
      }
    }
  } else if (t.scenery === 'hills' || t.scenery === 'dunes') {
    for (const [x, z] of rim) {
      const r = 6 + rand() * 6
      if (free(x, z, r * 0.8)) k.dome(r, rand() > 0.5 ? t.patch : t.ground, x, -0.4, z, 0.35 + rand() * 0.3, 11)
    }
  } else if (t.scenery === 'alps') {
    for (const [x, z] of rim) {
      const r = 6 + rand() * 5
      if (!free(x, z, r * 0.8)) continue
      const h = r * (1.5 + rand() * 0.7)
      const ry = rand() * 2
      k.cyl(0.01, r, h, '#7f97b5', x, -0.2, z, 6, { ry })
      k.cyl(0.01, r * 0.56, h * 0.56, '#ffffff', x, h * 0.45, z, 6, { ry })
    }
  }

  const sandFrom = t.water?.sand ? Z(t.water.sand[1]) : Infinity
  const wanted = few ? t.trees.count * 0.6 : t.trees.count
  for (let i = 0, n = 0; i < wanted * 12 && n < wanted; i++) {
    const x = (rand() - 0.5) * 2 * HALF
    const z = TOP + rand() * (shore(x) - TOP)
    const sandy = z > sandFrom - 3
    if (sandy && rand() > 0.3) continue
    if (!free(x, z, 1.4)) continue
    n++
    const kinds = sandy ? (['palm'] as TreeKind[]) : t.trees.kinds
    const kind = kinds[Math.floor(rand() * kinds.length)]
    const c = t.trees.colors[Math.floor(rand() * t.trees.colors.length)]
    k.at(x, 0, z, rand() * 6, 0.75 + rand() * 0.65, () => tree(k, kind, c, rand))
  }
  return walks
}

/** Suprafața apei: o plasă care urmează malul și colțurile plăcii, cu fustă pe margini. Valurile se mișcă în shader. */
function waterGeometry(t: PlanetTheme, shoreAt: (x: number) => number): THREE.BufferGeometry {
  const bottom = Z(t.bottom)
  const [nx, nz] = [90, 14]
  const at: number[] = []
  const index: number[] = []
  for (let j = 0; j <= nz + 1; j++) {
    for (let i = -1; i <= nx + 1; i++) {
      const x = -HALF + (THREE.MathUtils.clamp(i, 0, nx) / nx) * HALF * 2
      const end = edge(x, bottom)[1]
      const from = Math.min(end - 0.1, Z(shoreAt(x / S + 500)) - 2)
      const skirt = i < 0 || i > nx || j > nz
      at.push(x * 0.9995, skirt ? -5 : -0.95, from + (Math.min(j, nz) / nz) * (end - from) - 0.05)
      if (j <= nz && i <= nx) {
        const a = j * (nx + 3) + i + 1
        index.push(a, a + nx + 3, a + 1, a + 1, a + nx + 3, a + nx + 4)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Terenul generat din temă, pentru planetele fără plan propriu. */
export function themeWorld(t: PlanetTheme): World {
  const plate = { half: HALF, top: TOP, bottom: Z(t.bottom), corner: CORNER }
  const { water } = t
  return {
    plate,
    ground: (k, spots, few) => buildGround(k, t, spots, few),
    water: water && { color: water.color, geometry: () => waterGeometry(t, water.shore) },
    dry: (x, z) => inside(x, z, plate, 2) && !(water && z > Z(water.shore(x / S + 500)) - 1.5),
  }
}
