// Owner: Onete. Unde merită să mergi ca să cumperi ceva acum: drumul exact pe alei, pe lângă mulțime, plus statul la coadă.
// Cozile vin din GET /stands și sunt simulate. Aceeași regulă ca în backend (festival/stands.py), folosită de asistent.
import { useMemo, useState } from 'react'
import { api } from '../../api/client'
import type { RouteZone } from './crowdRoute'
import { routeBetween, type Spot } from './route'

// Rămân aici până intră în src/api (Ayan).
export interface StandProduct { slug: string; name: string; adults_only: boolean }
export interface Stand extends Spot {
  map_xy: [number, number]
  /** slug-urile produselor; primul e cel principal */
  products: string[]
  wait_minutes: number
  level: 'ok' | 'busy' | 'crowded'
}
export interface StandsNow { products: StandProduct[]; stands: Stand[] }
export const getStands = () => api<StandsNow>('/stands')

/** Minute. Sub atât nu merită să trimitem omul în altă parte, iar recomandarea nu se schimbă la fiecare citire. */
const WORTH = 3

export interface StandOption {
  stand: Stand
  /** minute pe jos; lipsește dacă nu știm de unde pleacă omul */
  walk?: number
  /** drum + coadă */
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
      return { stand, walk: walk && Math.max(1, Math.round(walk)), total: stand.wait_minutes + Math.round(walk ?? 0) }
    })
    .sort((a, b) => a.total - b.total || a.stand.wait_minutes - b.stand.wait_minutes)

  // Recomandarea rămâne aceeași cât timp alta nu e clar mai bună; la alt produs sau altă plecare se alege din nou
  const question = `${product}|${start?.slug}`
  const [held, setHeld] = useState({ question, slug: '' })
  const kept = held.question === question ? options.find((o) => o.stand.slug === held.slug) : undefined
  const best = kept && kept.total - options[0].total < WORTH ? kept : options.at(0)
  if (best && (held.question !== question || held.slug !== best.stand.slug)) setHeld({ question, slug: best.stand.slug })
  return { options, best }
}

/** Câte minute câștigi dacă mergi la `best` în loc de `chosen`; 0 dacă nu merită. */
export const saves = (chosen?: StandOption, best?: StandOption) => {
  const minutes = chosen && best ? chosen.total - best.total : 0
  return minutes >= WORTH ? minutes : 0
}
/** „cam 12 minute la coadă” */
export const queueText = (minutes: number) => (minutes < 1 ? 'fără coadă' : `cam ${minutes} min la coadă`)
