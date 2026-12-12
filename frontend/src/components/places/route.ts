// Ruta pe harta desenată: pe alei, până la cel mai apropiat punct dintr-o categorie. Totul se calculează în browser.
export type Point = [number, number]
/** Orice are un loc pe desen: un loc de pe hartă sau o zonă. `map_xy` e în procente. */
export interface Spot {
  slug: string
  name: string
  map_xy?: [number, number]
}
/** Curbe cubice: punctul de start, apoi câte trei puncte (control, control, capăt), în viewBox 1000 × 640. */
export type Curve = Point[]

/** Aleile sunt folosite și de desen (FestivalArt), ca ruta să cadă exact pe ele. */
export const ROAD: Curve = [[-10, 25], [200, 10], [420, 35], [560, 95], [700, 155], [860, 130], [1010, 110]]
export const PROMENADE: Curve = [[0, 418], [150, 378], [300, 413], [480, 403], [660, 393], [800, 388], [1000, 423]]
export const ALLEYS: Curve[] = [
  [[495, 85], [460, 160], [480, 240], [480, 400]],
  [[885, 125], [870, 170], [850, 210], [800, 250], [750, 290], [735, 330], [720, 410]],
  [[335, 200], [350, 250], [350, 280], [340, 395]],
  [[485, 205], [420, 220], [400, 205], [360, 190]],
  [[625, 225], [620, 270], [560, 300], [490, 305]],
]

export const curvePath = ([start, ...rest]: Curve) => `M${start.join(' ')} C${rest.map((p) => p.join(' ')).join(' ')}`

const STEPS = 12 // puncte pe fiecare bucată de curbă
const JOIN_PX = 30 // aleile care se apropie atât se întâlnesc
const OFF_PATH = 1.2 // pe iarbă sau pe nisip mergi mai greu decât pe alee

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

function sample(c: Curve): Point[] {
  const out: Point[] = [c[0]]
  for (let i = 0; i + 3 < c.length; i += 3) {
    for (let s = 1; s <= STEPS; s++) {
      const t = s / STEPS
      const u = 1 - t
      const at = (k: 0 | 1) => u ** 3 * c[i][k] + 3 * u * u * t * c[i + 1][k] + 3 * u * t * t * c[i + 2][k] + t ** 3 * c[i + 3][k]
      out.push([at(0), at(1)])
    }
  }
  return out
}

const LINES = [ROAD, PROMENADE, ...ALLEYS].map(sample)
const NODES = LINES.flat()
const EDGES: [number, number][][] = NODES.map(() => [])
const link = (a: number, b: number) => {
  const d = dist(NODES[a], NODES[b])
  EDGES[a].push([b, d])
  EDGES[b].push([a, d])
}
{
  const starts = LINES.map((_, i) => LINES.slice(0, i).reduce((n, l) => n + l.length, 0))
  LINES.forEach((line, i) => line.slice(1).forEach((_, k) => link(starts[i] + k, starts[i] + k + 1)))
  // Capetele aleilor se leagă de cel mai apropiat punct al celorlalte
  LINES.forEach((line, i) => {
    for (const end of [starts[i], starts[i] + line.length - 1]) {
      LINES.forEach((other, j) => {
        if (i === j) return
        const near = other.map((p, k) => [starts[j] + k, dist(p, NODES[end])]).sort((a, b) => a[1] - b[1])[0]
        if (near[1] < JOIN_PX) link(end, near[0])
      })
    }
  })
}

const toPoint = (p: Spot): Point | null => (p.map_xy ? [p.map_xy[0] * 10, p.map_xy[1] * 6.4] : null)

/** Drumul cel mai scurt între două puncte din desen: pe alei sau direct, dacă e mai aproape așa. */
function walk(from: Point, to: Point): Point[] {
  const cost = NODES.map((n) => dist(from, n) * OFF_PATH)
  const prev = NODES.map(() => -1)
  const open = new Set(NODES.keys())
  while (open.size) {
    let at = -1
    for (const n of open) if (at < 0 || cost[n] < cost[at]) at = n
    open.delete(at)
    for (const [next, d] of EDGES[at]) {
      if (cost[at] + d < cost[next]) {
        cost[next] = cost[at] + d
        prev[next] = at
      }
    }
  }
  let best = { line: [from, to], cost: dist(from, to) * OFF_PATH }
  let last = -1
  NODES.forEach((n, i) => {
    const total = cost[i] + dist(n, to) * OFF_PATH
    if (total < best.cost) {
      best = { line: [], cost: total }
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

export interface Route {
  from: Spot
  to: Spot
  line: Point[]
  minutes: number
}

/** Desenul nu e la scară: festivalul are cam 1,5 km de la un capăt la altul, adică vreo 50 de pixeli pe minut. */
const PX_PER_MINUTE = 50

const lineLength = (line: Point[]) => line.slice(1).reduce((sum, p, i) => sum + dist(line[i], p), 0)

/** Ruta între două locuri. Aleile sunt doar pe desenul VALURI; pe celelalte planete (`alleys: false`) mergem drept. */
export function routeBetween(from: Spot, to: Spot, alleys = true): Route | undefined {
  const start = toPoint(from)
  const end = toPoint(to)
  if (!start || !end || dist(start, end) < 1) return undefined
  const line = alleys ? walk(start, end) : [start, end]
  return { from, to, line, minutes: Math.max(1, Math.ceil(lineLength(line) / PX_PER_MINUTE)) }
}

/** Ruta până la cel mai apropiat loc din `targets`, măsurată pe desen, ca omul să vadă că punctul ales e chiar cel mai aproape. */
export function nearestRoute(from: Spot, targets: Spot[]): Route | undefined {
  return targets
    .map((to) => routeBetween(from, to))
    .filter((r) => r !== undefined)
    .sort((a, b) => lineLength(a.line) - lineLength(b.line))[0]
}
