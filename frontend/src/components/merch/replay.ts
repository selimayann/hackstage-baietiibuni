// Owner: Onete. Reluarea unui concert întreg în „Captură live”: momentele cu reacții (din comentariile clipului) se
// văd, restul se sare. Minutele vin din backend/tools/clip_moments.py (YouTube Data API + Haiku), rulat o dată.
// În repo stau doar bucățile bune din clip, lipite una după alta; `file` e secunda din fișierul nostru.
import data from './media/ian-momente.json'

export interface ReplayMoment {
  /** secunda din concert arătată în comentarii */
  at: number
  /** bucata din concert pe care o vedem, în secunde */
  from: number
  to: number
  /** de la ce secundă începe bucata în fișierul nostru */
  file: number
  song: string | null
  /** false: titlul nu ajunge pe tricou (de exemplu e numele altui artist) */
  song_on_print?: boolean
  comments: number
  likes: number
  score: number
}
export const CONCERT = data as { title: string; duration: number; comments: number; look: string; moments: ReplayMoment[] }

/** 29:55, din secunde. */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** „26 min” sau „40 s”: cât am sărit. */
export const span = (s: number) => (s >= 90 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`)

/** Cele mai comentate `n` momente, în ordinea din concert. */
export const planReplay = (n: number): ReplayMoment[] =>
  [...CONCERT.moments].sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.at - b.at)

/** Ce a hotărât AI-ul pentru o secundă din moment. */
export type MarkKind = 'sarit' | 'bun' | 'prins'
export interface Mark { t: number; kind: MarkKind }
