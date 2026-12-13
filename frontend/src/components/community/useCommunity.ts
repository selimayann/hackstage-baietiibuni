// Owner: Robert. Date pentru comunitate (WAVEZ). Rutele care nu există încă (404/501) dau `missing: true`,
// iar paginile arată o stare goală, nu o eroare (regula din contract).
import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../../api/client'

export interface Loaded<T> {
  data: T | null
  loading: boolean
  error: string | null
  /** ruta nu e gata încă */
  missing: boolean
  reload: () => void
  /** actualizare locală după o acțiune (urmărire, like, vot) */
  set: (fn: (d: T) => T) => void
}

export const isMissing = (e: unknown) => e instanceof ApiError && (e.status === 404 || e.status === 501 || e.status === 405)

export function useLoad<T>(load: (() => Promise<T>) | null, deps: unknown[]): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null; missing: boolean }>({ data: null, loading: !!load, error: null, missing: false })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!load) return
    let alive = true
    load()
      .then((data) => alive && setState({ data, loading: false, error: null, missing: false }))
      .catch((e: unknown) => alive && setState({ data: null, loading: false, missing: isMissing(e), error: isMissing(e) ? null : e instanceof Error ? e.message : 'Ceva n-a mers.' }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  const reload = useCallback(() => setTick((t) => t + 1), [])
  const set = useCallback((fn: (d: T) => T) => setState((s) => (s.data ? { ...s, data: fn(s.data) } : s)), [])
  return { ...state, reload, set }
}

/** Linkul spre autentificare, cu întoarcere pe pagina curentă. */
export const loginLink = () => `/autentificare?next=${encodeURIComponent(window.location.pathname + window.location.search)}`

export const POST_KIND: Record<string, string> = {
  news: 'Noutate',
  sneak_peek: 'Sneak peek',
  listening_party: 'Listening party',
  behind_scenes: 'Din culise',
  merch_drop: 'Merch limitat',
  question: 'Întrebare',
  poll: 'Sondaj',
  giveaway: 'Concurs',
  quiz: 'Quiz',
  slider: 'Slider',
  countdown: 'Numărătoare',
  event: 'Bilete',
  meetup: 'Întâlnire',
  reactions: 'Reacții',
  challenge: 'Provocare',
}

/** „în 5 h 20 min”, „în 2 zile”, „acum 3 ore”. */
export function fromNow(iso: string, now = Date.now()) {
  const ms = new Date(iso).getTime() - now
  const abs = Math.abs(ms)
  const min = Math.round(abs / 6e4)
  const h = Math.floor(min / 60)
  const d = Math.floor(h / 24)
  const span = d >= 2 ? `${d} zile` : h >= 1 ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${Math.max(1, min)} min`
  return ms >= 0 ? `în ${span}` : `acum ${span}`
}

export const compact = (n: number) => new Intl.NumberFormat('ro-RO', { notation: n >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n)
