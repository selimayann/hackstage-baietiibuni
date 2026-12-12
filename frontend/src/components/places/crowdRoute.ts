// Owner: Onete. Ruta ține cont de aglomerație: prin mulțime se merge mai încet, deci un drum mai lung dar liber poate fi mai bun.
// Aceleași reguli pe planul 2D și pe harta 3D. Nivelurile vin din /live și sunt simulate.
import type { CrowdLevel, CrowdZone } from '../../api/types'

/** O zonă de aglomerație pe desenul de 1000 × 640; `x`, `y`, `size` sunt în procente, ca în GET /zones. */
export interface RouteZone { name: string; x: number; y: number; size: number; level: CrowdLevel; trend?: CrowdZone['trend'] }
export interface Trip<P> {
  line: P[]
  /** nerotunjite, cu tot cu mersul încet prin mulțime */
  time: number
  minutes: number
  /** zonele pe care drumul cel mai scurt le-ar străbate, iar ăsta nu */
  avoided: RouteZone[]
  /** zonele aglomerate prin care tot trece */
  crossed: RouteZone[]
  /** cât ar dura drumul cel mai scurt, dacă e altul */
  directMinutes?: number
}
/** `calm` ocolește mulțimea, `fast` caută doar timpul cel mai mic (prim ajutor), `short` e drumul cel mai scurt. */
export type RouteMode = 'calm' | 'fast' | 'short'

const ORDER: CrowdLevel[] = ['ok', 'busy', 'crowded', 'danger']
/** de câte ori mai încet se merge */
const SLOW: Record<CrowdLevel, number> = { ok: 1, busy: 1.2, crowded: 1.8, danger: 3 }
/** cât „costă” drumul când alegem: mulțimea se evită și când pierzi puțin timp */
const COST: Record<CrowdLevel, number> = { ok: 1, busy: 1.2, crowded: 3, danger: 8 }
/** 75 m pe minut, la aproximativ 2 m pe unitate */
const UNITS_PER_MINUTE = 36
/** mulțimea se revarsă puțin în afara zonei */
const SPILL = 1.2

/** O zonă care se umple acum e socotită cu un nivel mai sus, ca să nu te trimitem acolo exact când se aglomerează. */
export const levelOf = (z: RouteZone): CrowdLevel => (z.trend === 'up' ? ORDER[Math.min(3, ORDER.indexOf(z.level) + 1)] : z.level)
const inside = (z: RouteZone, [x, y]: [number, number]) => Math.hypot((x - z.x * 10) / (z.size * 10), (y - z.y * 6.4) / (z.size * 8)) < SPILL
const worst = (zones: RouteZone[], at: [number, number], table: Record<CrowdLevel, number>) =>
  zones.reduce((n, z) => (inside(z, at) ? Math.max(n, table[levelOf(z)]) : n), 1)

/**
 * Alege drumul. `find` caută pe alei, cu un cost pe fiecare bucată; `at` duce un punct în desenul de 1000 × 640,
 * iar `length` întoarce lungimea unei bucăți, în unități 3D.
 */
export function planTrip<P>(zones: RouteZone[], mode: RouteMode, find: (cost: (a: P, b: P) => number) => P[], at: (p: P) => [number, number], length: (a: P, b: P) => number, pace = 1): Trip<P> {
  const busy = zones.filter((z) => levelOf(z) !== 'ok')
  const middle = (a: P, b: P): [number, number] => { const [p, q] = [at(a), at(b)]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] }
  const factor = (table: Record<CrowdLevel, number>) => (a: P, b: P) => worst(busy, middle(a, b), table)
  const slow = factor(SLOW)
  const timeOf = (line: P[]) => line.slice(1).reduce((sum, p, i) => sum + length(line[i], p) * slow(line[i], p), 0) * pace / UNITS_PER_MINUTE
  /** câte unități din drum trec prin zonă */
  const through = (line: P[], z: RouteZone) => line.slice(1).reduce((sum, p, i) => sum + (inside(z, middle(line[i], p)) ? length(line[i], p) : 0), 0)

  const direct = find(() => 1)
  const calm = busy.length ? find(factor(mode === 'fast' ? SLOW : COST)) : direct
  const line = mode === 'short' ? direct : calm
  const avoided = busy.filter((z) => through(direct, z) > through(calm, z) + 4)
  const time = timeOf(line)
  const minutes = (t: number) => Math.max(1, Math.round(t))
  return {
    line, time, minutes: minutes(time), avoided,
    crossed: busy.filter((z) => ORDER.indexOf(levelOf(z)) > 1 && through(line, z) > 4),
    directMinutes: avoided.length ? minutes(timeOf(direct)) : undefined,
  }
}

/** Zonele din GET /zones cu nivelul de acum, din GET /live. */
export const withLive = (areas: { slug: string; name: string; x: number; y: number; size: number; level?: CrowdLevel }[] = [], live: CrowdZone[] = []): RouteZone[] =>
  areas.flatMap(({ slug, name, x, y, size, level }) => {
    const now = live.find((z) => z.slug === slug)
    return now || level ? [{ name, x, y, size, level: now?.level ?? level!, trend: now?.trend }] : []
  })
/** Se schimbă doar când se schimbă nivelurile, ca ruta să nu se refacă la fiecare citire. */
export const levelsKey = (live: CrowdZone[] = []) => live.map((z) => `${z.slug}:${z.level}:${z.trend}`).join()
/** Nivelurile din /live, trecute pe zonele altui festival: `from` spune de la ce zonă ia fiecare. Restul sunt libere. */
export const borrowed = (live: CrowdZone[], from: Record<string, string>): CrowdZone[] =>
  Object.entries(from).flatMap(([slug, real]) => { const z = live.find((l) => l.slug === real); return z ? [{ ...z, slug }] : [] })
