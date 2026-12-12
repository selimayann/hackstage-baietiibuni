import type { Place, PlaceCategory } from '../../api/types'
import { Button, Select } from '../ui'
import CrowdNote from './CrowdNote'
import type { Route, Spot } from './route'
import { plural } from './utils'

interface Props {
  /** cel mai apropiat loc dintr-o categorie sau zona unui prieten */
  goal: PlaceCategory | Spot
  places: Place[]
  /** slug-ul locului de plecare, gol dacă nu e ales */
  from: string
  /** plecarea vine din locul pe care omul îl împarte deja */
  fromMe?: boolean
  route?: Route
  /** drumul cel mai scurt, chiar prin mulțime */
  short: boolean
  onShort: (short: boolean) => void
  onFrom: (slug: string) => void
  onClose?: () => void
}

/** Omul spune unde e, alegând un loc din listă. Nu cerem localizarea telefonului. */
export default function RoutePanel({ goal, places, from, fromMe, route, short, onShort, onFrom, onClose }: Props) {
  const zone = typeof goal === 'string' ? undefined : goal
  const options = places
    .filter((p) => p.category !== goal)
    .map((p) => ({ value: p.slug, label: p.name }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ro'))
  return (
    <div className="mt-4 grid items-start gap-x-6 gap-y-3 rounded-3xl bg-surface p-4 ring-1 ring-line ring-inset sm:grid-cols-[18rem_1fr]">
      <Select label="Lângă ce loc ești?" placeholder="Alege un loc" options={options} value={from} onChange={(e) => onFrom(e.target.value)} />
      <div aria-live="polite">
        {route ? (
          <p>
            {zone ? 'Până la' : 'Cel mai aproape:'} <strong>{route.to.name}</strong>, cam {plural(route.minutes, 'minut', 'minute')} pe jos{fromMe && `, de la ${route.from.name}, ultimul tău loc`}.
          </p>
        ) : (
          <p className="text-muted">
            {!zone ? 'Îți arătăm pe hartă drumul până la cel mai apropiat punct. Nu folosim localizarea telefonului.'
              : fromMe ? `Ești deja în zona ${zone.name}.` : `Alege lângă ce loc ești și îți arătăm drumul până la ${zone.name}.`}
          </p>
        )}
        {route && <CrowdNote trip={route} short={short} onShort={onShort} />}
        {goal === 'medical' && <p className="mt-1 text-sm text-muted">Dacă viața cuiva e în pericol, sună întâi la 112.</p>}
        {onClose && <Button variant="ghost" size="sm" className="mt-1" onClick={onClose}>Închide ruta</Button>}
      </div>
    </div>
  )
}
