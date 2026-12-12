// Se folosește doar înăuntrul hărții (PlacesMap), care e încărcată cu lazy().
import { Circle, Tooltip } from 'react-leaflet'
import type { CrowdZone } from '../../api/types'
import { LEVELS } from './levels'

/** `labels` e oprit când pe hartă sunt și pini, ca să nu-i acopere. Zonele rămân scrise sub hartă. */
export default function CrowdLayer({ zones, labels }: { zones: CrowdZone[]; labels: boolean }) {
  return zones.map((z) => {
    const { color, label } = LEVELS[z.level]
    return (
      <Circle
        key={z.slug}
        center={[z.lat, z.lng]}
        radius={60 + Math.sqrt(z.capacity)}
        interactive={false}
        pathOptions={{ color, weight: 3, fillColor: color, fillOpacity: 0.45 }}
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
