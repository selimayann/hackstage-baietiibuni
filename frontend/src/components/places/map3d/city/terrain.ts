// Owner: Onete. Terenul real al unui oraș, făcut de build.py din OpenStreetMap (© contribuitorii OpenStreetMap).
// Coordonatele sunt în zecimi de unitate 3D: x spre est, z spre sud, cu centrul orașului în (0, 0).
import { worldOnPlan } from '../../plan'
import { around } from '../stageShape'

export interface Terrain {
  lat: number
  lng: number
  meters: number
  /** [contur, găuri…] */
  land: number[][][]
  water: number[][][]
  greens: number[][][]
  sport: number[][]
  /** [x, z, lungime, lățime, înălțime, rotație × 100] */
  houses: number[][]
  /** [înălțime, contur…] */
  blocks: number[][]
  /** [lățime, e în festival?, linie…] */
  roads: number[][]
  paths: number[][]
  /** [lățime, linie…] */
  bridges: number[][]
  trees: number[]
  shapes: Record<string, number[][]>
  /** piețele pavate, pădurile, casele cu acoperiș de țiglă [înălțime, panta, contur…] și contururile deschise, unde orașul le are */
  squares?: number[][][]
  woods?: number[][][]
  tiled?: number[][]
  outlines?: Record<string, number[]>
  /** acoperișurile caselor din `tiled`, în aceeași ordine: colțuri [x, z, înălțime], triunghiuri și curțile interioare */
  roofs: { at: number[]; index: number[]; yards: number[][] }[]
  /** străzile și aleile lipite într-o singură formă, cu bordura lor; carosabilul trece peste alei */
  surfaces: Record<'road' | 'kerb' | 'path' | 'edge', number[][][]>
  /** trecerile de pietoni [x, z, direcția străzii × 100, lățimea străzii] și liniile întrerupte x, z, direcție × 100 … */
  zebras: number[][]
  dashes: number[]
}
export type V = [number, number]
export const points = (a: number[], from = 0): V[] => Array.from({ length: (a.length - from) / 2 }, (_, i) => [a[from + i * 2] / 10, a[from + i * 2 + 1] / 10])
export const middle = (p: V[]): V => [0, 1].map((i) => (Math.min(...p.map((q) => q[i])) + Math.max(...p.map((q) => q[i]))) / 2) as V

/** Unități 3D → pixelii din Spot3D. */
export const spotAt = (x: number, z: number) => ({ x: 500 + x / 0.24, y: 320 + z / 0.24 })
/** Unități 3D → latitudine și longitudine. */
export const gpsAt = (t: Terrain, x: number, z: number): [number, number] => [
  t.lat - (z * t.meters) / 111200, t.lng + (x * t.meters) / (111320 * Math.cos((t.lat * Math.PI) / 180)),
].map((n) => Math.round(n * 1e6) / 1e6) as [number, number]

/** Pe unde merge lumea: aleile și străzile din festival, plus cele adăugate de noi. O linie are un punct la cel mult 4 unități. */
export function lanesOf(t: Terrain, extra: { at: V[]; w: number }[] = []): { at: V[]; w: number; ours?: boolean; road?: boolean }[] {
  const dense = (line: V[]) => line.flatMap((p, i): V[] => {
    const q = line[i + 1]
    if (!q) return [p]
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4))
    return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n])
  })
  return [
    ...t.paths.filter((p) => p[1]).map((p) => ({ at: dense(points(p, 2)), w: p[0] / 10 })),
    ...t.roads.filter((p) => p[1]).map((p) => ({ at: dense(points(p, 2)), w: p[0] / 10, road: true })),
    ...extra.map(({ at, w }) => ({ at: dense(at), w, ours: true })),
  ]
}
/** Aceleași drumuri pe desenul planului 2D. */
export const planLines = (t: Terrain, extra: { at: V[]; w: number }[], busy: (x: number, z: number) => boolean) => lanesOf(t, extra).flatMap((l) => around(l.at, (p) => p, busy).map((at) => ({ at }))).map((l) => l.at.map(([x, z]) => worldOnPlan(x, z)))
