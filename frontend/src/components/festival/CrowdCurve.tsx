import type { CurvePoint } from './gates'

const W = 480
const H = 200
const TOP = 1.1 // peste 100%, ca linia să nu atingă marginea
const FLOOR = 0.4
const DANGER = 0.95

const y = (density: number) => H - ((Math.max(FLOOR, density) - FLOOR) / (TOP - FLOOR)) * H

/** Cât de plină e zona, minut cu minut: cu oferta noastră și cum ar fi fost fără ea (în simulare). */
export default function CrowdCurve({ points, zone }: { points: CurvePoint[]; zone: string }) {
  const line = (key: keyof CurvePoint) =>
    points.map((p, i) => `${((i / Math.max(1, points.length - 1)) * W).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ')
  const last = points[points.length - 1]
  const summary = `${zone}: ${Math.round(last.density * 100)}% cu ofertă, ${Math.round(last.density_without * 100)}% fără ofertă.`
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="w-full overflow-visible">
        <line x1="0" x2={W} y1={y(DANGER)} y2={y(DANGER)} className="stroke-danger" strokeWidth="1" />
        <line x1="0" x2={W} y1={H} y2={H} className="stroke-line" strokeWidth="1" />
        <polyline points={line('density_without')} fill="none" className="stroke-muted" strokeWidth="2" strokeDasharray="5 5" />
        <polyline points={line('density')} fill="none" className="stroke-primary" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={W} cy={y(last.density)} r="5" className="fill-primary" />
      </svg>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        <span className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-5 bg-primary" /> cu ofertă</span>
        <span className="flex items-center gap-2"><span aria-hidden className="w-5 border-t-2 border-dashed border-muted" /> fără ofertă</span>
        <span className="flex items-center gap-2"><span aria-hidden className="h-px w-5 bg-danger" /> periculos, 95%</span>
      </figcaption>
    </figure>
  )
}
