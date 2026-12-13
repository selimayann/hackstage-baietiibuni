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
          <Tooltip permanent direction="center" className="real-zone map-label">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full ring-1 ring-white" style={{ background: color }} />
              {z.name}: {label}
            </span>
          </Tooltip>
        )}
      </Circle>
    )
  })
}
