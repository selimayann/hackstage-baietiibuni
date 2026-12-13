// Owner: Onete. Ce loc ocupă o scenă pe jos, ca oamenii, aleile, copacii și felinarele să nu intre în ea.
import type { ModelName } from './models'
import type { Spot3D } from './planets'
import { X, Z } from './scenery'

type Shape = (x: number, z: number) => boolean
/** Scenele mari din orașe au toate aceeași formă: podiumul cu aripile lui, regia și turnurile de întârziere */
const podium: Shape = (x, z) => (Math.abs(x) < 42 && z > -8 && z < 5) || (Math.abs(x) < 27 && z > -8 && z < 10) || (Math.abs(x) < 5.6 && Math.abs(z - 44) < 4.4) || (Math.abs(Math.abs(x) - 17) < 1.6 && Math.abs(z - 34) < 2)
const BIG: ModelName[] = ['satStage', 'jupiterStage', 'neptuneStage', 'marsStage', 'venusStage', 'mercuryStage', 'terraStage', 'uranusStage']
const PODIUMS: Partial<Record<ModelName, Shape>> = { ...Object.fromEntries(BIG.map((m) => [m, podium])), marsStage: (x, z) => podium(x, z) || (Math.abs(x) < 42 && z > -16 && z < 0), smallStage: (x, z) => Math.hypot(x, z) < 9.2 || (Math.abs(x) < 11.4 && Math.abs(z) < 2.2) }

/** Un punct de pe hartă, în coordonatele locului: z e în fața lui. */
export const local = (s: Pick<Spot3D, 'x' | 'y' | 'ry' | 'scale'>, x: number, z: number): [number, number] => {
  const [a, b, t] = [(x - X(s.x)) / (s.scale ?? 1), (z - Z(s.y)) / (s.scale ?? 1), s.ry ?? 0]
  return [a * Math.cos(t) - b * Math.sin(t), a * Math.sin(t) + b * Math.cos(t)]
}
/** Punctul cade într-un podium. */
export const onPodium = (spots: Spot3D[]) => {
  const stages = spots.filter((s) => PODIUMS[s.model])
  return (x: number, z: number) => stages.some((s) => PODIUMS[s.model]!(...local(s, x, z)))
}
/** O alee care trece printr-o scenă se oprește în fața ei și continuă de partea cealaltă. */
export const around = <T,>(line: T[], at: (p: T) => [number, number], busy: (x: number, z: number) => boolean): T[][] =>
  line.reduce<T[][]>((all, p) => { if (busy(...at(p))) all.push([]); else all[all.length - 1].push(p); return all }, [[]]).filter((l) => l.length > 1)
