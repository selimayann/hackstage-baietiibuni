// Owner: Onete. De ce arată ruta așa: ce zone ocolește și cât ar dura drumul cel mai scurt.
import { LEVELS } from '../festival/levels'
import { levelOf, type RouteZone, type Trip } from './crowdRoute'
import { plural } from './utils'

const names = (zones: RouteZone[]) => zones.map((z) => z.name).join(' și ')
const state = (z: RouteZone) => (levelOf(z) === z.level ? LEVELS[z.level].label.toLowerCase() : 'se umple')

interface Props {
  trip: Pick<Trip<unknown>, 'avoided' | 'crossed' | 'directMinutes'>
  short: boolean
  onShort: (short: boolean) => void
}

export default function CrowdNote({ trip: { avoided, crossed, directMinutes }, short, onShort }: Props) {
  if (!avoided.length && !crossed.length) return null
  return (
    <div className="mt-1 text-sm text-muted">
      {avoided.length > 0 && !short && <p>Ocolim {names(avoided)} (acum: {state(avoided[0])}). Drumul cel mai scurt ar dura cam {plural(directMinutes!, 'minut', 'minute')}, prin mulțime.</p>}
      {avoided.length > 0 && short && <p>Drumul cel mai scurt trece prin {names(avoided)} (acum: {state(avoided[0])}).</p>}
      {avoided.length === 0 && <p>Drumul trece prin {names(crossed)} (acum: {state(crossed[0])}). Timpul ține cont de mulțime.</p>}
      {avoided.length > 0 && <button type="button" onClick={() => onShort(!short)} className="link mt-1 min-h-6 font-semibold">{short ? 'Ocolește aglomerația' : 'Arată drumul cel mai scurt'}</button>}
      <p className="text-xs">Aglomerația e simulată.</p>
    </div>
  )
}
