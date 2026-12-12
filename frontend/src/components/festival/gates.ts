import type { BadgeTone } from '../ui/Badge'

// Ce adaugă #210 la LiveStatus. Rămân aici până intră în src/api/types.ts (Ayan).

/** O poartă: cât se așteaptă acum și cât se va aștepta peste 15 minute. */
export interface GateQueue {
  /** și locul de pe hartă: /harta?place=<slug> */
  slug: string
  name: string
  /** alte nume ale porții, de exemplu cel trimis de placă: „Poarta 1” */
  aliases: string[]
  wait_minutes: number
  forecast_minutes: number
  level: 'ok' | 'busy' | 'crowded'
  /** slug-ul porții libere, când aici e coadă */
  better?: string
  // doar pentru organizator
  queue?: number
  lanes?: number
  extra_lanes?: number
  per_minute?: number
  buses?: { minutes: number; count: number; people: number }[]
}

export interface CurvePoint {
  density: number
  density_without: number
}

export interface CrowdOffer extends CurvePoint {
  id: string
  from_zone: string
  from_name: string
  to_zone: string
  to_name: string
  percent: number
  active: boolean
  minutes_left: number
  /** un punct pe minut, doar la cea mai nouă ofertă */
  curve?: CurvePoint[]
}

export interface CrowdLive {
  gates?: GateQueue[]
  to_enter?: number
  offers?: CrowdOffer[]
}

export const QUEUES: Record<GateQueue['level'], { label: string; tone: BadgeTone }> = {
  ok: { label: 'Liberă', tone: 'success' },
  busy: { label: 'Se adună lume', tone: 'warning' },
  crowded: { label: 'Coadă', tone: 'danger' },
}
