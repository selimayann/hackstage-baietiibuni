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
          <polyline points={points} stroke="#020617" strokeWidth="13" />
          <polyline points={points} stroke="#fff" strokeWidth="6" strokeDasharray="1 13" className="map-route" />
        </g>
        <circle cx={x} cy={y} r="11" fill="#fff" stroke="#020617" strokeWidth="5" />
        {end && <circle cx={endX} cy={endY} r="13" fill="#fbbf24" stroke="#020617" strokeWidth="5" />}
      </svg>
      <span
        style={{ left: `${x / 10}%`, top: `${y / 6.4}%` }}
        className={cn(
          'pointer-events-none absolute z-20 rounded-full bg-white px-2.5 py-0.5 text-sm font-bold whitespace-nowrap text-slate-950',
          startsAbove(route) ? '-translate-y-[170%]' : 'translate-y-[70%]',
          x < 80 ? '' : x > 920 ? '-translate-x-full' : '-translate-x-1/2',
        )}
      >
        Ești aici
      </span>
      {end && (
        <span
          style={{ left: `${endX / 10}%`, top: `${endY / 6.4}%` }}
          className={cn(
            'pointer-events-none absolute z-20 rounded-full bg-primary px-2.5 py-0.5 text-sm font-bold whitespace-nowrap text-on-primary',
            startsAbove(route) ? 'translate-y-[70%]' : '-translate-y-[170%]',
            endX < 120 ? '' : endX > 880 ? '-translate-x-full' : '-translate-x-1/2',
          )}
        >
          {end}
        </span>
      )}
    </>
  )
}
