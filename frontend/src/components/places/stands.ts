// Owner: Onete. Unde merită să mergi ca să cumperi ceva acum: drumul exact pe alei, pe lângă mulțime, plus statul la coadă.
// Coada vine din comenzile sau plățile standului (GET /stands, simulate), nu din câți oameni sunt în zonă.
// Aceeași regulă ca în backend (festival/stands.py), folosită de asistent.
import { useMemo, useState } from 'react'
import { api } from '../../api/client'
import type { CrowdLevel } from '../../api/types'
import type { BadgeTone } from '../ui/Badge'
import type { RouteZone } from './crowdRoute'
import { routeBetween, type Spot } from './route'
import { plural } from './utils'

// Rămân aici până intră în src/api (Ayan).
export interface StandProduct { slug: string; name: string; adults_only: boolean }
export interface Stand extends Spot {
  map_xy: [number, number]
  /** slug-urile produselor; primul e cel principal */
  products: string[]
  /** de unde știm coada; `none`: standul n-are cum s-o spună sau nu vrea s-o arate */
  source: 'orders' | 'payments' | 'none'
  level: 'ok' | 'busy' | 'crowded' | 'unknown'
  /** doar din comenzi */
  wait_minutes: number | null
  pending: number | null
  /** cu câte minute crește coada pe minut */
  growth: number
  /** minutele cu care o comparăm cu celelalte, cu tot cu nesiguranța */
  expected: number
  /** cât de plin e în jur, indiferent de coadă */
  area: CrowdLevel
}
export interface StandsNow { products: StandProduct[]; stands: Stand[] }
export const getStands = () => api<StandsNow>('/stands')

/** Minute. Sub atât nu merită să trimitem omul în altă parte, iar recomandarea nu se schimbă la fiecare citire. */
const WORTH = 3
/** Minute. Mai departe de atât nu prelungim tendința cozii. */
const AHEAD = 10

export interface StandOption {
  stand: Stand
  /** minute pe jos; lipsește dacă nu știm de unde pleacă omul */
  walk?: number
  /** drum + coada de la sosire */
  total: number
}

/**
 * Standurile cu un produs, de la cel mai rapid la cel mai lent, și recomandarea. Fără `start` contează doar coada.
 * Drumurile se refac doar când se schimbă plecarea, produsul sau nivelul unei zone, nu la fiecare citire a cozilor.
 */
export function useStandOptions(data: StandsNow | undefined, product: string | undefined, start: Spot | undefined, zones: RouteZone[]) {
  const stands = data?.stands.filter((s) => product && s.products.includes(product)) ?? []
  const key = stands.map((s) => s.slug).join()
  const walks = useMemo(
    () => new Map(start && stands.map((s) => [s.slug, s.slug === start.slug ? 0 : (routeBetween(start, s, { zones })?.time ?? 0)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, start, zones],
  )
  const options = stands
    .map((stand): StandOption => {
      const walk = walks.get(stand.slug)
      return { stand, walk: walk && Math.max(1, Math.round(walk)), total: Math.round(walk ?? 0) + Math.max(0, Math.round(stand.expected + stand.growth * Math.min(walk ?? 0, AHEAD))) }
    })
    .sort((a, b) => a.total - b.total)

  // Recomandarea rămâne aceeași cât timp alta nu e clar mai bună; la alt produs sau altă plecare se alege din nou
  const question = `${product}|${start?.slug}`
  const [held, setHeld] = useState({ question, slug: '' })
  const kept = held.question === question ? options.find((o) => o.stand.slug === held.slug) : undefined
  const best = kept && kept.total - options[0].total < WORTH ? kept : options.at(0)
  if (best && (held.question !== question || held.slug !== best.stand.slug)) setHeld({ question, slug: best.stand.slug })
  return { options, best }
}

/** Cu câte minute termini mai repede la `other`. 0 dacă nu merită sau dacă nu știm coada la unul din ele. */
export const saves = (chosen?: StandOption, other?: StandOption) => {
  if (!chosen || !other || chosen.stand.source === 'none' || other.stand.source === 'none') return 0
  const minutes = chosen.total - other.total
  return minutes >= WORTH ? minutes : 0
}
/** Minutele se spun doar când ambele cozi vin din comenzi; din plăți avem o bănuială. */
export const fasterText = (chosen: StandOption, other: StandOption) =>
  chosen.stand.source === 'orders' && other.stand.source === 'orders' ? `cu ${plural(saves(chosen, other), 'minut', 'minute')} mai repede` : 'probabil mai repede'

/** Cuvinte neutre: un stand cu coadă e un stand căutat, nu unul prost. */
export const QUEUE: Record<Stand['level'], { label: string; tone: BadgeTone; color: string }> = {
  ok: { label: 'Coadă mică', tone: 'success', color: '#16a34a' },
  busy: { label: 'Căutat', tone: 'neutral', color: '#ca8a04' },
  crowded: { label: 'Foarte căutat', tone: 'warning', color: '#ef4444' },
  unknown: { label: 'Coadă necunoscută', tone: 'neutral', color: '#94a3b8' },
}
const PAYMENTS = { ok: 'probabil fără coadă', busy: 'poate o coadă mică', crowded: 'probabil e coadă', unknown: '' }

/** „cam 9 min la coadă, 18 comenzi în așteptare” */
export const queueText = (s: Stand, orders = false) =>
  s.source === 'none' ? 'nu știm cât e coada'
    : s.wait_minutes === null ? PAYMENTS[s.level]
      : `${s.wait_minutes < 1 ? 'fără coadă' : `cam ${s.wait_minutes} min la coadă`}${orders && s.pending ? `, ${plural(s.pending, 'comandă', 'comenzi')} în așteptare` : ''}`
/** pe hartă, sub pin */
export const queueShort = (s: Stand) => (s.source === 'none' ? '?' : s.wait_minutes === null ? { ok: 'liber?', busy: 'coadă?', crowded: 'coadă?', unknown: '?' }[s.level] : `${s.wait_minutes} min`)
/** Lumea din jur nu înseamnă coadă: o spunem când cele două nu se potrivesc. */
export const busyAround = (s: Stand) => s.area !== 'ok' && s.level === 'ok' && s.source !== 'none'
