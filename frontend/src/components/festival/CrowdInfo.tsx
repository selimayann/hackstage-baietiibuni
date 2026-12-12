import { AlertTriangle, Thermometer } from 'lucide-react'
import type { LiveStatus } from '../../api/types'
import { Badge, Card } from '../ui'
import { LEVEL_IDS, LEVELS } from './levels'

/** Deasupra hărții: avertizările pentru vizitatori și legenda. */
export function CrowdLegend({ live }: { live: LiveStatus }) {
  return (
    <div className="mt-4 space-y-3">
      <div aria-live="polite" className="space-y-2 empty:hidden">
        {live.alerts.map((a) => (
          <p key={a.id} className="flex gap-2 rounded-2xl bg-warning-soft p-3 text-sm text-warning">
            <AlertTriangle aria-hidden className="size-5 shrink-0" />
            <span><strong>{a.title}.</strong> {a.body}</span>
          </p>
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted">
        <Badge tone="accent">Date simulate</Badge>
        {LEVEL_IDS.map((id) => (
          <span key={id} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-full" style={{ background: LEVELS[id].color }} />
            {LEVELS[id].label} <span className="max-sm:sr-only">({LEVELS[id].hint} plin)</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1">
          <Thermometer aria-hidden className="size-4" /> {Math.round(live.temperature_c)} °C
        </span>
      </p>
    </div>
  )
}

/** Sub hartă: aceeași informație în cuvinte, pentru cine nu vede harta sau culorile. */
export function CrowdZones({ live }: { live: LiveStatus }) {
  return (
    <Card as="section" aria-labelledby="h-crowd" className="mt-4">
      <h2 id="h-crowd" className="text-lg font-bold">Unde e aglomerat acum</h2>
      <ul className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {live.zones.map((z) => (
          <li key={z.slug} className="flex items-center justify-between gap-3">
            {z.name} <Badge tone={LEVELS[z.level].tone}>{LEVELS[z.level].label}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  )
}
