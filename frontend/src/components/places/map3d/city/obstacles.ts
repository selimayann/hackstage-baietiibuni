// Owner: Onete. Clădirile și zidurile unui oraș, ca ruta să nu taie prin ele când trece de pe o alee pe alta sau de la alee la ușă.
import { points, type Terrain, type V } from './terrain'

export type Blocked = (a: V, b: V) => boolean
const cross = (a: V, b: V, c: V, d: V): V | null => {
  const k = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
  if (!k) return null
  const s = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / k
  const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / k
  return s >= 0 && s <= 1 && u >= 0 && u <= 1 ? [a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])] : null
}
/** `open`: formele prin care se merge (o piață, un debarcader); `gates`: porțile din ziduri. */
export function obstacles(t: Terrain, { open = [], gates = [] }: { open?: string[]; gates?: V[] } = {}): Blocked {
  const boxes = t.houses.map(([x, z, long, wide, , turn]): V[] => {
    const [c, s] = [Math.cos(turn / 100), Math.sin(turn / 100)]
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const [p, q] = [(a * long) / 20, (b * wide) / 20]; return [x / 10 + p * c + q * s, z / 10 - p * s + q * c] })
  })
  const rings = [
    ...Object.entries(t.shapes).filter(([name]) => !open.includes(name)).map(([, s]) => points(s[0])),
    ...t.blocks.map((b) => points(b, 1)), ...(t.tiled ?? []).map((b) => points(b, 2)), ...boxes, ...(t.outlines?.walls ? [points(t.outlines.walls)] : []),
  ].map((p) => ({ p, box: [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))] }))
  return (a, b) => rings.some(({ p, box }) => {
    if (Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[1] || Math.max(a[1], b[1]) < box[2] || Math.min(a[1], b[1]) > box[3]) return false
    return p.some((q, i) => { const hit = cross(a, b, q, p[(i + 1) % p.length]); return hit && !gates.some((g) => Math.hypot(g[0] - hit[0], g[1] - hit[1]) < 5) })
  })
}
