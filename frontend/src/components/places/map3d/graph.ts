// Owner: Onete. Drumul cel mai scurt pe aleile hărții 3D. Aleile vin din teren (Walk), deci ruta cade exact pe ele.
import { Vector2 } from 'three'
import type { Walk } from './scenery'

const JOIN = 5 // două puncte de pe alei diferite, atât de apropiate, se leagă
const OFF = 1.35 // treci de pe o alee pe alta
const WILD = 5 // de la ușă până la alee: cât mai puțin, ca ruta să nu taie peste șine sau gazon

const WALL = 600 // prin ziduri și clădiri nu se trece; costul rămâne finit ca să se ajungă și la un loc dinăuntru

/** `factor` scumpește bucățile aglomerate (crowdRoute.ts). */
export function findPath(walks: Walk[], from: Vector2, to: Vector2, factor: (a: Vector2, b: Vector2) => number = () => 1, blocked?: (a: [number, number], b: [number, number]) => boolean): Vector2[] {
  const nodes = [...walks.flatMap((w) => w.line), from, to]
  const lane = [...walks.flatMap((w, i) => w.line.map(() => i)), -1, -2]
  const [start, end] = [nodes.length - 2, nodes.length - 1]
  const cost = nodes.map(() => Infinity)
  const prev = nodes.map(() => -1)
  const done = new Set<number>()
  cost[start] = 0
  // legăturile se află pe loc: câteva sute de noduri, calculate doar când omul cere o rută
  for (;;) {
    let at = -1
    for (let i = 0; i < nodes.length; i++) if (!done.has(i) && cost[i] < Infinity && (at < 0 || cost[i] < cost[at])) at = i
    if (at < 0 || at === end) break
    done.add(at)
    for (let i = 0; i < nodes.length; i++) {
      if (done.has(i)) continue
      const d = nodes[at].distanceTo(nodes[i])
      const same = lane[i] === lane[at] && Math.abs(i - at) === 1
      const free = at >= start || i >= start
      if (!same && !free && d > JOIN) continue
      const total = cost[at] + d * (same ? 1 : free ? WILD : OFF) * (free ? 1 : factor(nodes[at], nodes[i]))
      if (total >= cost[i]) continue
      const wall = !same && blocked?.([nodes[at].x, nodes[at].y], [nodes[i].x, nodes[i].y]) ? WALL : 0
      if (total + wall < cost[i]) { cost[i] = total + wall; prev[i] = at }
    }
  }
  const path = [to]
  for (let i = prev[end]; i >= 0; i = prev[i]) path.unshift(nodes[i])
  return path
}
