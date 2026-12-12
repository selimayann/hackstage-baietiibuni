// Ruta pe planul festivalului: pe aleile lui reale (NIBIRU sau unul din map3d/sites.ts), până la cel mai apropiat loc cerut. Totul se calculează în browser.
import { LANES, RINGS, type Lane } from './map3d/nibiru/lanes'
import { planTrip, type RouteMode, type RouteZone, type Trip } from './crowdRoute'
import { onPlan, planDistance, worldOf } from './plan'

export type Point = [number, number]
/** Orice are un loc pe desen: un loc de pe hartă sau o zonă. `map_xy` e în procente. */
export interface Spot {
  slug: string
  name: string
  map_xy?: [number, number]
  /** pe unde se intră, dacă nu prin mijlocul locului */
  door_xy?: [number, number]
}
/** Curbe cubice: punctul de start, apoi câte trei puncte (control, control, capăt), în viewBox 1000 × 640. */
export type Curve = Point[]

const JOIN = 9 // două alei care se apropie atât, în pixeli din desen, se întâlnesc
const OFF_PATH = 4 // de la ușă până la alee: cât mai puțin, ca ruta să nu taie peste gazon, gard sau șine

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Curba lină prin puncte (Catmull-Rom centripetă), aceeași formă ca pe harta 3D. */
function smooth(points: Point[]): Point[] {
  const out: Point[] = []
  points.slice(1).forEach((c, i) => {
    const b = points[i]
    const a = points[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]]
    const d = points[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]]
    const t1 = Math.sqrt(dist(a, b))
    const t2 = t1 + Math.sqrt(dist(b, c))
    const t3 = t2 + Math.sqrt(dist(c, d))
    const steps = Math.max(2, Math.round(dist(b, c) / 14))
    for (let s = 0; s < steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps
      const mix = (p: Point, q: Point, from: number, to: number): Point => [0, 1].map((k) => (p[k] * (to - t) + q[k] * (t - from)) / (to - from)) as Point
      const [ab, bc, cd] = [mix(a, b, 0, t1), mix(b, c, t1, t2), mix(c, d, t2, t3)]
      out.push(mix(mix(ab, bc, 0, t2), mix(bc, cd, t1, t3), t1, t2))
    }
  })
  out.push(points[points.length - 1])
  return out
}

// Aleile se opresc la marginea rondurilor, iar cercul din jurul lor le leagă
const PX = 0.24
const WALL = 1300 // prin ziduri și clădiri nu se trece
type Cut = (a: Point, b: Point) => number
interface Graph { nodes: Point[]; edges: [number, number][][]; cut: Cut }
/** Aleile de la Costinești, pe desenul planului. */
export const laneLines = (lanes: Lane[]): Point[][] => [
  ...lanes.flatMap(({ at }) => {
    const parts: Point[][] = [[]]
    for (const p of smooth(at)) if (RINGS.some(([x, y, r]) => dist(p, [x, y]) < (r * 0.74) / PX)) parts.push([]); else parts[parts.length - 1].push(p)
    return parts.filter((p) => p.length > 1)
  }),
  ...RINGS.map(([x, y, r]) => Array.from({ length: 17 }, (_, i): Point => [x + (Math.cos(i * 0.3927) * r * 0.78) / PX, y + (Math.sin(i * 0.3927) * r * 0.78) / PX])),
].map((line) => line.map(onPlan))
function graphOf(lines: Point[][], blocked?: Lanes['blocked']): Graph {
  const cut: Cut = (a, b) => (blocked?.(worldOf(a), worldOf(b)) ? WALL : 0)
  const nodes = lines.flat()
  const edges: [number, number][][] = nodes.map(() => [])
  const link = (a: number, b: number, wall = 0) => {
    const d = dist(nodes[a], nodes[b]) + wall
    edges[a].push([b, d])
    edges[b].push([a, d])
  }
  let start = 0
  for (const line of lines) {
    line.slice(1).forEach((_, k) => link(start + k, start + k + 1))
    start += line.length
  }
  // unde două alei se ating sau se încrucișează, se trece de pe una pe alta
  nodes.forEach((a, i) => { for (let j = i + 2; j < nodes.length; j++) if (dist(a, nodes[j]) < JOIN) link(i, j, cut(a, nodes[j])) })
  return { nodes, edges, cut }
}
/** Aleile unui festival. Graful se face o singură dată, la prima rută. */
export interface Lanes { slug: string; lines: () => Point[][]; /** vezi World.pace */ pace?: number; /** vezi World.blocked; în unități 3D */ blocked?: (a: Point, b: Point) => boolean }
const NIBIRU: Lanes = { slug: 'valuri', lines: () => laneLines(LANES) }
const graphs: Record<string, Graph> = {}
const graphFor = (site: Lanes) => (graphs[site.slug] ??= graphOf(site.lines(), site.blocked))

const toPoint = (p: Spot): Point | null => {
  const at = p.door_xy ?? p.map_xy
  return at ? [at[0] * 10, at[1] * 6.4] : null
}

/** Drumul cel mai ieftin între două puncte din desen, pe alei. `factor` scumpește bucățile aglomerate. */
function walk({ nodes: NODES, edges: EDGES, cut }: Graph, from: Point, to: Point, factor: (a: Point, b: Point) => number): Point[] {
  const cost = NODES.map((n) => dist(from, n) * OFF_PATH + cut(from, n))
  const prev = NODES.map(() => -1)
  const open = new Set(NODES.keys())
  while (open.size) {
    let at = -1
    for (const n of open) if (at < 0 || cost[n] < cost[at]) at = n
    open.delete(at)
    for (const [next, d] of EDGES[at]) {
      const total = cost[at] + d * factor(NODES[at], NODES[next])
      if (total < cost[next]) {
        cost[next] = total
        prev[next] = at
      }
    }
  }
  let best = { line: [from, to], cost: dist(from, to) * OFF_PATH + cut(from, to) }
  let last = -1
  NODES.forEach((n, i) => {
    const total = cost[i] + dist(n, to) * OFF_PATH
    if (total >= best.cost) return
    const all = total + cut(n, to)
    if (all < best.cost) {
      best = { line: [], cost: all }
      last = i
    }
  })
  if (last >= 0) {
    const line: Point[] = [to]
    for (let i = last; i >= 0; i = prev[i]) line.unshift(NODES[i])
    best.line = [from, ...line]
  }
  return best.line
}

export interface Route extends Trip<Point> {
  from: Spot
  to: Spot
}

interface Options {
  /** pe aleile cui mergem; pe planetele fără plan propriu (`null`) mergem drept */
  site?: Lanes | null
  zones?: RouteZone[]
  mode?: RouteMode
}

/** Ruta între două locuri, pe lângă zonele aglomerate. */
export function routeBetween(from: Spot, to: Spot, { site = NIBIRU, zones = [], mode = 'calm' }: Options = {}): Route | undefined {
  const start = toPoint(from)
  const end = toPoint(to)
  if (!start || !end || dist(start, end) < 1) return undefined
  return { from, to, ...planTrip(zones, mode, (cost) => (site ? walk(graphFor(site), start, end, cost) : [start, end]), (p) => p, planDistance, site?.pace) }
}

/** Ruta până la locul din `targets` la care ajungi cel mai repede, cu tot cu aglomerația de pe drum. */
export function nearestRoute(from: Spot, targets: Spot[], options?: Options): Route | undefined {
  return targets
    .map((to) => routeBetween(from, to, options))
    .filter((r) => r !== undefined)
    .sort((a, b) => a.time - b.time)[0]
}
