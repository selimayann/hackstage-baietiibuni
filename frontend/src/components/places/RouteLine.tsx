import { cn } from '../ui'
import type { Route } from './route'
import { startsAbove } from './routeLabels'

/** Linia rutei și „Ești aici”. Se pune într-un container cu desenul de 1000 × 640. Capătul îl desenează harta, dacă nu primește `end`. */
export default function RouteLine({ route, end }: { route: Route; end?: string }) {
  const [endX, endY] = route.line[route.line.length - 1]
  const [x, y] = route.line[0]
  const points = route.line.join(' ')
  return (
    <>
      <svg viewBox="0 0 1000 640" aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={points} stroke="#07080a" strokeWidth="12" />
          <polyline points={points} stroke="#d6ff3d" strokeWidth="5" />
          <polyline points={points} stroke="#07080a" strokeOpacity=".55" strokeWidth="2" strokeDasharray="0 12" />
        </g>
        {/* plecarea: punctul albastru „ești aici”, cu un halou */}
        <circle cx={x} cy={y} r="18" fill="#5ad8f2" fillOpacity=".18" />
        <circle cx={x} cy={y} r="8" fill="#5ad8f2" stroke="#07080a" strokeWidth="3" />
        {end && <circle cx={endX} cy={endY} r="9" fill="#d6ff3d" stroke="#07080a" strokeWidth="3" />}
      </svg>
      <span
        style={{ left: `${x / 10}%`, top: `${y / 6.4}%` }}
        className={cn(
          'pointer-events-none absolute z-20 rounded-full bg-ink px-3 py-1 font-display text-[13px] font-semibold tracking-tight whitespace-nowrap text-canvas shadow-[0_4px_14px_rgba(0,0,0,.5)]',
          startsAbove(route) ? '-translate-y-[175%]' : 'translate-y-[75%]',
          x < 80 ? '' : x > 920 ? '-translate-x-full' : '-translate-x-1/2',
        )}
      >
        Ești aici
      </span>
      {end && (
        <span
          style={{ left: `${endX / 10}%`, top: `${endY / 6.4}%` }}
          className={cn(
            'pointer-events-none absolute z-20 rounded-full bg-primary px-3 py-1 font-display text-[13px] font-semibold tracking-tight whitespace-nowrap text-on-primary shadow-[0_4px_14px_rgba(0,0,0,.5)]',
            startsAbove(route) ? 'translate-y-[75%]' : '-translate-y-[175%]',
            endX < 120 ? '' : endX > 880 ? '-translate-x-full' : '-translate-x-1/2',
          )}
        >
          {end}
        </span>
      )}
    </>
  )
}
