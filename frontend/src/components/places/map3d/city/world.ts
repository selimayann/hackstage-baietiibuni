// Owner: Onete. Un oraș real pe harta 3D: râul, parcul, străzile și clădirile vin din teren (terrain.ts), iar festivalul se așază peste ele.
import * as THREE from 'three'
import { seeded, type Hex, type Kit } from '../kit'
import { RADIUS } from '../models'
import type { Spot3D, TreeKind } from '../planets'
import { edgeX, inside, plateOutline, ribbon, rocks, tree, X, Z, type Plate, type Walk, type World } from '../scenery'
import { bench, bush, flowers, roof, tuft, within } from '../nibiru/world'
import { around, onPodium } from '../stageShape'
import { lanesOf, points, type Terrain, type V } from './terrain'

const plate: Plate = { half: 237, top: -158, bottom: 162, corner: 20 }
const vec = (p: V[]) => p.map(([x, z]) => new THREE.Vector2(x, z))

export interface City {
  terrain: Terrain
  colors: { grass: Hex; park: Hex; earth: Hex; path: Hex; leaves: Hex[]; water: Hex; walls: Hex[]; roofs: Hex[]; pines?: Hex[]; plaza?: Hex; sport?: Hex; /** acoperișurile plate */ top?: Hex }
  trees: TreeKind[]
  /** piețe pavate, în unități */
  plazas: V[][]
  /** alei în plus față de cele reale, în unități */
  blocked?: World['blocked']
  lanes: { at: V[]; w: number }[]
  /** aici nu cresc copaci și nu stau bănci: scene, public */
  clear: V[][]
  /** cât de des sunt copacii din parcuri, pe lângă cei reali */
  wild: number
  /** câți copaci sunt în păduri și cu cât se ridică terenul, în unități; drumurile se opresc la poale */
  dense?: number
  relief?: (x: number, z: number) => number
  /** pârtia: partea de munte fără copaci, cu iarbă mai deschisă */
  piste?: V[]
  view: World['view']
  brand?: World['brand']
  extra?: (k: Kit, few: boolean) => void
}

/** Contur cu găuri, tras în jos cu `deep`. */
function slab(k: Kit, rings: number[][], color: Hex, y: number, deep: number, kind: 'grass' | 'paving' | 'plain' | 'asphalt' | 'house') {
  const shape = new THREE.Shape(points(rings[0]).map(([x, z]) => new THREE.Vector2(x, -z)))
  shape.holes = rings.slice(1).map((h) => new THREE.Path(points(h).map(([x, z]) => new THREE.Vector2(x, -z))))
  const g = deep ? new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false }) : new THREE.ShapeGeometry(shape)
  k.geo(g.rotateX(-Math.PI / 2), color, 0, y - deep, 0, { kind })
}
/** Conturul tras spre interior cu `d`, colț cu colț. */
export function inset(p: V[], d: number): V[] {
  const turn = Math.sign(p.reduce((n, [x, z], i) => { const [a, b] = p[(i + 1) % p.length]; return n + x * b - a * z }, 0))
  const side = (a: V, b: V): V => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(-(b[1] - a[1]) / l) * turn, ((b[0] - a[0]) / l) * turn] }
  return p.map((q, i) => {
    const [m, n] = [side(p[(i + p.length - 1) % p.length], q), side(q, p[(i + 1) % p.length])]
    const s = Math.max(0.35, 1 + m[0] * n[0] + m[1] * n[1])
    return [q[0] + ((m[0] + n[0]) / s) * d, q[1] + ((m[1] + n[1]) / s) * d]
  })
}
/** Fâșie între două contururi cu același număr de puncte, fiecare la înălțimea lui. Se vede din ambele părți. */
export function skirt(k: Kit, a: V[], ya: number, b: V[], yb: number, color: Hex, keep: (i: number) => boolean = () => true, kind: 'plain' | 'grass' = 'plain') {
  const at: number[] = []
  a.forEach((p, i) => {
    if (!keep(i)) return
    const j = (i + 1) % a.length
    const [s, t, u, v] = [[p[0], ya, p[1]], [a[j][0], ya, a[j][1]], [b[j][0], yb, b[j][1]], [b[i][0], yb, b[i][1]]]
    at.push(...s, ...t, ...u, ...s, ...u, ...v, ...s, ...u, ...t, ...s, ...v, ...u)
  })
  if (at.length) k.geo(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), color, 0, 0, 0, { kind })
}
/** Muntele: o plasă care urmează `relief` și marginea plăcii. */
function mountain(k: Kit, relief: (x: number, z: number) => number, color: Hex, piste: THREE.Vector2[], light: Hex) {
  const [nx, nz] = [118, 80]
  const at: number[] = []
  const run: number[] = []
  const point = (i: number, j: number) => {
    const z = plate.top + 0.2 + (j / nz) * (plate.bottom - plate.top - 0.4)
    const e = edgeX(z, plate) - 0.1
    const x = THREE.MathUtils.clamp(-plate.half + (i / nx) * plate.half * 2, -e, e)
    return [x, relief(x, z), z]
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const [a, b, c, d] = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)]
    if (Math.max(a[1], b[1], c[1], d[1]) < 0.1) continue
    ;(piste.length && within((a[0] + c[0]) / 2, (a[2] + c[2]) / 2, piste) ? run : at).push(...a, ...d, ...c, ...a, ...c, ...b)
  }
  const lower = (p: number[]) => [p[0], -0.1, p[2]]
  const wall = (p: number[], q: number[]) => { if (p[1] + q[1] > 0.1) at.push(...p, ...lower(p), ...lower(q), ...p, ...lower(q), ...q, ...p, ...lower(q), ...lower(p), ...p, ...q, ...lower(q)) }
  for (let i = 0; i < nx; i++) { wall(point(i, 0), point(i + 1, 0)); wall(point(i, nz), point(i + 1, nz)) }
  for (let j = 0; j < nz; j++) { wall(point(0, j), point(0, j + 1)); wall(point(nx, j), point(nx, j + 1)) }
  for (const [list, c] of [[at, color], [run, light]] as const) if (list.length) k.geo(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list, 3)), c, 0, 0, 0, { kind: 'grass' })
}
const lengthOf = (line: THREE.Vector2[]) => line.slice(1).reduce((n, p, i) => n + p.distanceTo(line[i]), 0)
const car = (k: Kit) => {
  k.rbox(2.1, 0.9, 4.3, '#ffffff', 0, 0.35, 0, 0.3, { kind: 'gloss' }); k.rbox(1.8, 0.8, 2.3, '#22304f', 0, 1.15, -0.2, 0.3, { kind: 'gloss' })
  for (const x of [-0.95, 0.95]) for (const z of [-1.3, 1.3]) k.geo(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 8).rotateZ(Math.PI / 2), '#15131c', x, 0.42, z)
}

const groundOf = (c: City) => function* (k: Kit, spots: Spot3D[], few: boolean): Generator<void, Walk[]> {
  const t = c.terrain
  const rand = seeded(17)
  const { colors } = c
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]
  k.flat(plateOutline(plate), colors.earth, -7, 4)
  rocks(k, plate, colors.earth)
  yield
  for (const p of t.land) slab(k, p, colors.grass, 0, 3, 'grass')
  yield
  for (const p of t.greens) slab(k, p, colors.park, 0.06, 0, 'grass')
  yield
  for (const p of c.plazas) k.flat(p, colors.plaza ?? '#d9cdb8', 0.1, 0, { kind: 'paving' })
  yield
  for (const p of t.squares ?? []) slab(k, p, colors.plaza ?? '#d9cdb8', 0.16, 0, 'paving')
  t.sport.forEach((p) => k.flat(points(p), colors.sport ?? '#7fae58', 0.14, 0, { kind: 'grass' }))
  const rise = c.relief ?? (() => 0)
  if (c.relief) mountain(k, c.relief, colors.park, vec(c.piste ?? []), colors.grass)
  // podeaua de lemn a tarabelor
  yield
  for (const p of spots) if (p.model === 'namedStand') k.at(X(p.x), 0, Z(p.y), p.ry ?? 0, 1, () => k.strip(5.6, 5.4, '#b98a5e', 0, 0.2, 0.65, { kind: 'wood' }))
  // malul de piatră al apei
  yield
  for (const p of t.water) for (const ring of p) {
    const line = vec(points(ring)).filter((q) => inside(q.x, q.y, plate, 0.5))
    if (line.length > 2) line.forEach((q, i) => { const n = line[i + 1]; if (n && q.distanceTo(n) < 60) k.bar([q.x, 0.05, q.y], [n.x, 0.05, n.y], 0.42, '#b9ae9c') })
  }

  // ---------- străzile, podurile și aleile
  const flatOnly = (line: THREE.Vector2[]) => {
    if (!c.relief) return [line]
    const dense = line.flatMap((p, i) => { const q = line[i + 1]; const n = q ? Math.max(1, Math.ceil(p.distanceTo(q) / 4)) : 1; return Array.from({ length: n }, (_, j) => (q ? p.clone().lerp(q, j / n) : p)) })
    return dense.reduce<THREE.Vector2[][]>((all, p) => { if (rise(p.x, p.y) > 0.15) all.push([]); else all[all.length - 1].push(p); return all }, [[]]).filter((l) => l.length > 1)
  }
  yield
  const lines = [...t.roads.flatMap((r) => flatOnly(vec(points(r, 2))).map((line) => ({ line, w: r[0] / 10, road: true }))), ...t.paths.flatMap((r) => flatOnly(vec(points(r, 2))).map((line) => ({ line, w: r[0] / 10, road: false }))), ...c.lanes.map((l) => ({ line: vec(l.at), w: l.w, road: false }))]
  yield
  for (const [name, y, color, kind] of [['edge', 0.18, '#a8977a', 'plain'], ['path', 0.22, colors.path, 'paving'], ['kerb', 0.26, '#b7b0a4', 'paving'], ['road', 0.3, '#63667c', 'asphalt']] as const) for (const p of t.surfaces[name]) { slab(k, p, color, y, 0, kind); yield }
  const squares = (t.squares ?? []).map((s) => vec(points(s[0])))
  for (const [i, l] of c.lanes.entries()) { // aleile noastre intră sub carosabil, ca și cele reale; într-o piață pavată nu se desenează
    const line = vec(l.at)
    if (line.every((p) => squares.some((s) => within(p.x, p.y, s)))) continue
    k.flat(ribbon(line, l.w + 0.6), '#a8977a', 0.18 + i * 0.0004)
    k.flat(ribbon(line, l.w), colors.path, 0.225 + i * 0.0004, 0, { kind: 'paving' })
    line.forEach((p) => k.disc(l.w / 2, colors.path, p.x, 0.224 + i * 0.0004, p.y, { kind: 'paving' }))
  }
  for (let i = 0; i < t.dashes.length; i += 3) { const [x, z] = [t.dashes[i] / 10, t.dashes[i + 1] / 10]; if (rise(x, z) < 0.15) k.strip(0.2, 1.8, '#f6f3fa', x, 0.35, z, { ry: t.dashes[i + 2] / 100 }) }
  for (const [x, z, a, w] of t.zebras) if (rise(x / 10, z / 10) < 0.15) k.at(x / 10, 0, z / 10, a / 100, 1, () => { for (let d = -w / 20 + 0.55; d < w / 20 - 0.2; d += 1) k.strip(0.5, 2.6, '#f6f3fa', d, 0.35, 0) })
  yield
  for (const b of t.bridges) {
    const line = vec(points(b, 1))
    const w = b[0] / 10
    k.flat(ribbon(line, w + 1.4), '#9a94a0', -0.9, 1.05)
    for (const side of ribbon(line, w + 1.2).reduce<V[][]>((all, p, i) => { (i < line.length ? all[0] : all[1]).push(p); return all }, [[], []])) side.slice(1).forEach((p, i) => {
      const q = side[i]
      const n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 3))
      k.bar([q[0], 1.3, q[1]], [p[0], 1.3, p[1]], 0.1, '#3a3f55')
      for (let j = 0; j <= n; j++) k.cyl(0.08, 0.08, 1.2, '#3a3f55', q[0] + ((p[0] - q[0]) * j) / n, 0.1, q[1] + ((p[1] - q[1]) * j) / n, 5)
    })
  }

  // ---------- orașul din jur
  const homes = t.houses.map((h) => ({ x: h[0] / 10, z: h[1] / 10, w: h[2] / 10, d: h[3] / 10, h: h[4] / 10, ry: h[5] / 100 }))
  yield
  homes.forEach(({ x, z, w, d, h, ry }, i) => k.at(x, 0, z, ry, 1, () => {
    k.box(w, h, d, colors.walls[i % colors.walls.length], 0, 0, 0, { kind: 'house' })
    k.box(w + 0.9, 0.22, d + 0.9, '#f3eee6', 0, h)
    k.geo(roof(w + 1.2, d + 1.2, Math.min(3.2, d * 0.36)), colors.roofs[i % colors.roofs.length], 0, h + 0.2, 0)
    if (i % 2) k.box(0.8, 1.8, 0.8, '#cbb9a6', w * 0.22, h + 1, d * 0.16)
  }))
  yield
  t.blocks.forEach((b, i) => {
    const p = points(b, 1)
    const h = b[0] / 10
    k.flat(p, colors.walls[(i * 3 + 1) % colors.walls.length], 0, h, { kind: 'house' })
    k.flat(p, colors.top ?? '#8d8794', h + 0.02)
    p.forEach((q, n) => { const r = p[(n + 1) % p.length]; k.bar([q[0], h + 0.2, q[1]], [r[0], h + 0.2, r[1]], 0.28, '#f3eee6') })
  })

  yield
  for (const [i, b] of (t.tiled ?? []).entries()) {
    const h = b[0] / 10
    const { at, index, yards } = t.roofs[i]
    slab(k, [b.slice(2), ...yards], colors.walls[(i * 5 + 2) % colors.walls.length], h, h, 'house')
    k.geo(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(index.flatMap((n) => [at[n * 3] / 10, at[n * 3 + 2] / 10, at[n * 3 + 1] / 10]), 3)), colors.roofs[i % colors.roofs.length], 0, h, 0)
  }

  // ---------- ce e ocupat
  yield
  const solids = [...Object.values(t.shapes).map((s) => vec(points(s[0]))), ...t.blocks.map((b) => vec(points(b, 1))), ...(t.tiled ?? []).map((b) => vec(points(b, 2))), ...c.clear.map(vec)]
  const water = t.water.map((p) => p.map((r) => vec(points(r))))
  const wet = (x: number, z: number) => water.some(([rim, ...holes]) => within(x, z, rim) && !holes.some((h) => within(x, z, h)))
  yield
  const segments = lines.flatMap(({ line, w }) => line.slice(1).map((b, i) => ({ a: line[i], b, w })))
  const gap = (x: number, z: number) => segments.reduce((best, { a, b, w }) => {
    const [dx, dz] = [b.x - a.x, b.y - a.y]
    const f = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.y) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    return Math.min(best, Math.hypot(a.x + dx * f - x, a.y + dz * f - z) - w / 2)
  }, Infinity)
  const used: V3[] = []
  type V3 = [number, number, number]
  const ring = [0, 1.57, 3.14, 4.71]
  const free = (x: number, z: number, r: number, keep = true) =>
    inside(x, z, plate, r + 1) && gap(x, z) > r && !wet(x, z) && !ring.some((a) => wet(x + Math.cos(a) * (r + 0.6), z + Math.sin(a) * (r + 0.6))) &&
    !solids.some((s) => within(x, z, s) || ring.some((a) => within(x + Math.cos(a) * r, z + Math.sin(a) * r, s))) &&
    homes.every((h) => Math.hypot(h.x - x, h.z - z) > h.w * 0.62 + r) &&
    spots.every((s) => Math.hypot(X(s.x) - x, Z(s.y) - z) > (RADIUS[s.model] ?? 5) * (s.scale ?? 1) * (/Stage$/.test(s.model) ? 1.2 : 0.9) + r) &&
    used.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + r) && (!keep || !!used.push([x, z, r]))
  const parks = t.greens.map((g) => g.map((r) => vec(points(r))))
  const inPark = (x: number, z: number) => parks.some(([rim, ...holes]) => within(x, z, rim) && !holes.some((h) => within(x, z, h)))
  const paved = [...c.plazas.map(vec), ...squares]

  // copacii reali, apoi alții printre ei
  const grow = (x: number, z: number, size: number, kinds = c.trees) => k.at(x, rise(x, z), z, rand() * 6, size, () => { const kind = pick(kinds); tree(k, kind, pick(colors.pines && /pine/i.test(kind) ? colors.pines : colors.leaves), rand) })
  const woods = (t.woods ?? []).map((p) => p.map((r) => vec(points(r))))
  const inWood = (x: number, z: number) => woods.some(([rim, ...holes]) => within(x, z, rim) && !holes.some((h) => within(x, z, h)))
  yield
  for (let i = 0, n = 0; i < 9000 && n < (c.dense ?? 0) * (few ? 0.45 : 1); i++) {
    if (i % 40 === 0) yield
    const [x, z] = [(rand() - 0.5) * 2 * plate.half, plate.top + rand() * (plate.bottom - plate.top)]
    if (!inWood(x, z) || (c.piste && within(x, z, vec(c.piste))) || !(rise(x, z) > 0.15 ? inside(x, z, plate, 2.5) && used.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + 1.4) && used.push([x, z, 1.4]) : free(x, z, 1.4))) continue
    n++
    grow(x, z, 0.9 + rand() * 0.7, c.trees.filter((s) => /pine/i.test(s)).length ? c.trees.filter((s) => /pine/i.test(s)) : c.trees)
  }
  yield
  points(t.trees).forEach(([x, z], i) => { if ((!few || i % 2) && free(x, z, 1)) grow(x, z, 0.85 + rand() * 0.5) })
  yield
  for (let i = 0, n = 0; i < 5000 && n < c.wild * (few ? 0.5 : 1); i++) {
    if (i % 40 === 0) yield
    const [x, z] = [(rand() - 0.5) * 2 * plate.half, plate.top + rand() * (plate.bottom - plate.top)]
    if (rise(x, z) > 0.15 || paved.some((p) => within(x, z, p)) || !free(x, z, 1.5)) continue
    n++
    grow(x, z, 0.6 + rand() * 0.5)
  }

  // ---------- viața: flori, tufe, felinare, bănci, mașini
  yield
  for (let i = 0, n = 0; i < 9000 && n < (few ? 350 : 1300); i++) {
    if (i % 40 === 0) yield
    const [x, z] = [(rand() - 0.5) * 2 * plate.half, plate.top + rand() * (plate.bottom - plate.top)]
    if (!inPark(x, z) || rise(x, z) > 0.1 || paved.some((p) => within(x, z, p)) || !free(x, z, 0.3, false)) continue
    n++
    if (n % 9 === 0) k.at(x, 0.05, z, rand() * 6, 0.5 + rand() * 0.5, () => k.copy('bush', pick(colors.leaves), bush))
    else if (Math.sin(x * 0.11) * Math.cos(z * 0.13) > 0.45) k.at(x, 0.12, z, rand() * 6, 1, () => k.copy('flowers', pick(colors.leaves), flowers))
    else if (!c.trees.includes('snowPine')) k.at(x, 0.1, z, rand() * 6, 0.9 + rand(), () => k.copy('tuft', rand() > 0.5 ? colors.park : colors.grass, tuft))
  }
  yield
  const busy = onPodium(spots)
  const walks: Walk[] = lanesOf(t, c.lanes).flatMap(({ at, w, road }) => flatOnly(vec(at)).flatMap((line) => around(line, (p) => [p.x, p.y], busy)).map((line) => ({ line, width: w, bare: road, length: lengthOf(line) })))
  let step = 0
  yield
  for (const w of walks) w.line.forEach((p, i) => {
    const q = w.line[i + 1]
    if (!q || w.length < 10 || step++ % 4) return
    const side = new THREE.Vector2(p.y - q.y, q.x - p.x).normalize().multiplyScalar((w.width! / 2 + 1) * (step % 8 < 4 ? 1 : -1))
    const [x, z] = [p.x + side.x, p.y + side.y]
    if (gap(x, z) < 0.4 || wet(x, z) || solids.some((s) => within(x, z, s)) || spots.some((s) => Math.hypot(X(s.x) - x, Z(s.y) - z) < (/Stage$/.test(s.model) ? RADIUS[s.model]! * (s.scale ?? 1) * 0.9 : 4))) return
    k.cyl(0.09, 0.14, 3.5, '#2b2544', x, 0, z, 7)
    k.ball(0.36, '#ffdf9e', x, 3.8, z, 0, { glow: true })
    k.light(x, 3.7, z, '#ffc861', 7)
    if (step % 3 === 0 && free(x + side.x * 0.9, z + side.y * 0.9, 1.4)) k.at(x + side.x * 0.9, 0, z + side.y * 0.9, Math.atan2(-side.x, -side.y), 1, () => k.copy('bench', '#b98a5e', bench))
  })
  yield
  t.roads.filter((r) => r[0] >= 55 && !r[1]).map((r) => vec(points(r, 2))).filter((l) => lengthOf(l) > 40).slice(0, 8).forEach((l, i) => l.slice(1).forEach((b, n) => {
    const a = l[n]
    if (a.distanceTo(b) < 30) return
    const off = b.clone().sub(a).rotateAround(new THREE.Vector2(), Math.PI / 2).normalize().multiplyScalar(1.6)
    k.rider([a.x + off.x, 0.3, a.y + off.y], [b.x + off.x, 0.3, b.y + off.y], 0.05 + (i % 3) * 0.015, car)
  }))
  yield
  c.extra?.(k, few)
  return walks
}

/** Suprafața râului și a lacurilor, cu fustă la marginea plăcii. */
function waterOf(t: Terrain): THREE.BufferGeometry {
  const at: number[] = []
  const index: number[] = []
  const push = (g: THREE.BufferGeometry, map: (x: number, y: number) => [number, number, number]) => {
    const from = at.length / 3
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) at.push(...map(p.getX(i), p.getY(i)))
    index.push(...Array.from(g.index!.array, (i) => i + from))
    g.dispose()
  }
  for (const rings of t.water) {
    const shape = new THREE.Shape(points(rings[0]).map(([x, z]) => new THREE.Vector2(x, -z)))
    shape.holes = rings.slice(1).map((h) => new THREE.Path(points(h).map(([x, z]) => new THREE.Vector2(x, -z))))
    push(new THREE.ShapeGeometry(shape), (x, y) => [x, -0.85, -y])
    const rim = points(rings[0])
    rim.forEach(([x, z], i) => {
      const [a, b] = rim[(i + 1) % rim.length]
      if ([[x, z], [a, b]].some(([p, q]) => q > plate.top + 0.4 && q < plate.bottom - 0.4 && Math.abs(p) < edgeX(q, plate) - 0.4)) return
      const n = at.length / 3
      at.push(x, -0.85, z, a, -0.85, b, x, -6, z, a, -6, b)
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export function cityWorld(c: City): World {
  const water = c.terrain.water.map((p) => p.map((r) => vec(points(r))))
  return {
    plate, pace: c.terrain.meters / 1.73, blocked: c.blocked, ground: groundOf(c), water: { color: c.colors.water, geometry: () => waterOf(c.terrain) }, view: c.view, brand: c.brand,
    dry: (x, z) => inside(x, z, plate, 2) && !((c.relief?.(x, z) ?? 0) > 0.3) && !water.some(([rim, ...holes]) => within(x, z, rim) && !holes.some((h) => within(x, z, h))),
  }
}
