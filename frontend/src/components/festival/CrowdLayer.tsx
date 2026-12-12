// Se folosește doar înăuntrul hărții (PlacesMap), care e încărcată cu lazy().
import { Circle, Tooltip } from 'react-leaflet'
import type { CrowdZone } from '../../api/types'
import { EMPHASIS, LEVELS } from './levels'

/** `labels` e oprit când pe hartă sunt și pini, ca să nu-i acopere. Zonele rămân scrise sub hartă. */
export default function CrowdLayer({ zones, labels }: { zones: CrowdZone[]; labels: boolean }) {
  return zones.map((z) => {
    const { color, label } = LEVELS[z.level]
    const e = EMPHASIS[z.level]
    return (
      <Circle
        key={z.slug}
        center={[z.lat, z.lng]}
        radius={60 + Math.sqrt(z.capacity)}
        interactive={false}
        pathOptions={{ color, weight: e.stroke, opacity: z.level === 'ok' ? 0.6 : 1, fillColor: color, fillOpacity: e.fill, className: e.pulse ? (z.level === 'danger' ? 'crowd-pulse crowd-pulse-fast' : 'crowd-pulse') : undefined }}
      >
        {labels && (
          <Tooltip permanent direction="center" className="!rounded-lg !border-0 !p-0 before:!hidden">
            <span className="block rounded-lg border-2 px-1.5 py-0.5 text-center text-xs leading-tight font-semibold text-slate-950" style={{ borderColor: color }}>
              {z.name}
              <br />
              {label}
            </span>
          </Tooltip>
        )}
      </Circle>
    )
  })
}
