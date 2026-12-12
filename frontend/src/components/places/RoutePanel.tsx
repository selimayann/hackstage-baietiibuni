import type { Place, PlaceCategory } from '../../api/types'
import { Select } from '../ui'
import type { Route } from './route'
import { plural } from './utils'

interface Props {
  goal: PlaceCategory
  places: Place[]
  /** slug-ul locului de plecare, gol dacă nu e ales */
  from: string
  route?: Route
  onFrom: (slug: string) => void
}

/** Omul spune unde e, alegând un loc din listă. Nu cerem localizarea telefonului. */
export default function RoutePanel({ goal, places, from, route, onFrom }: Props) {
  const options = places
    .filter((p) => p.category !== goal)
    .map((p) => ({ value: p.slug, label: p.name }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ro'))
  return (
    <div className="mt-4 grid items-end gap-x-6 gap-y-3 rounded-3xl bg-surface p-4 ring-1 ring-line ring-inset sm:grid-cols-[18rem_1fr]">
      <Select label="Lângă ce loc ești?" placeholder="Alege un loc" options={options} value={from} onChange={(e) => onFrom(e.target.value)} />
      <div aria-live="polite">
        {route ? (
          <p>
            Cel mai aproape: <strong>{route.to.name}</strong>, cam {plural(route.minutes, 'minut', 'minute')} pe jos.
          </p>
        ) : (
          <p className="text-muted">Îți arătăm pe hartă drumul până la cel mai apropiat punct. Nu folosim localizarea telefonului.</p>
        )}
        {goal === 'medical' && <p className="mt-1 text-sm text-muted">Dacă viața cuiva e în pericol, sună întâi la 112.</p>}
      </div>
    </div>
  )
}
