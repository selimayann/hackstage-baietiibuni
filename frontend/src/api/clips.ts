// Owner: Ayan. Studioul de clipuri: puncte după reach-ul editului urcat pe TikTok.
// Reach-ul e DECLARAT de fan: nu avem acces la API-ul TikTok, așa că `verified` e mereu false.
import { api } from './client'

/** O treaptă de reach: de la `min_views` la `max_views` (lipsă la ultima) primești `points` puncte în total. */
export interface ReachTier {
  min_views: number
  max_views: number | null
  points: number
}

export interface ReachSubmission {
  id: string
  url: string
  /** ce moment e în clip, de exemplu „INNA · Scena Plajei” */
  label: string | null
  /** ultimul număr declarat de fan */
  views: number
  /** indexul treptei atinse (nu coboară) */
  tier: number
  /** punctele primite până acum pentru acest link */
  points: number
  next_tier: { min_views: number; points: number } | null
  created_at: string
  updated_at: string
  verified: false
}

export interface ReachOverview {
  tiers: ReachTier[]
  items: ReachSubmission[]
  total_points: number
  links_today: number
  max_links_per_day: number
  max_views: number
  verified: false
}

export interface ReachResult {
  submission: ReachSubmission
  /** punctele date la această trimitere (diferența față de ce era deja dat pe link) */
  awarded_now: number
  /** soldul de puncte după trimitere */
  balance: number
  verified: false
}

/** Treptele, ca să le putem arăta și unui vizitator. Serverul le trimite pe cele reale în `ReachOverview.tiers`. */
export const DEFAULT_REACH_TIERS: ReachTier[] = [
  { min_views: 0, max_views: 99, points: 10 },
  { min_views: 100, max_views: 999, points: 25 },
  { min_views: 1_000, max_views: 9_999, points: 60 },
  { min_views: 10_000, max_views: 99_999, points: 150 },
  { min_views: 100_000, max_views: null, points: 400 },
]

/** cere cont */
export const getMyClipReach = () => api<ReachOverview>('/me/clips/reach')

/** cere cont. Link nou sau vizualizări actualizate la un link deja trimis. */
export const submitClipReach = (body: { url: string; views: number; label?: string }) =>
  api<ReachResult>('/clips/reach', { method: 'POST', body: JSON.stringify(body) })
