// Owner: Denis. Cere datele din nou la un interval, doar cât timp fila e vizibilă.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { AppNotification } from '../../api/types'
import { NOTIFICATION_EVENT } from '../layout/notifications'

/** pentru /familie: o trecere pe la poartă, o schimbare în familie, o cerere de ajutor sau bani pe brățară */
export const REFRESH_ON = ['gate', 'family', 'location', 'safety', 'wallet'] as const

export interface PollState<T> {
  data?: T
  error: string | null
  /** ruta nu e gata în backend (404): pagina arată date de probă */
  unavailable: boolean
  loading: boolean
  reload: () => void
}

/**
 * `refreshOn`: tipurile de notificări după care datele se cer imediat, fără să aștepte intervalul
 * (de ex. `['gate']`: cardul copilului se schimbă odată cu notificarea de la poartă).
 */
export function usePoll<T>(
  fetcher: (() => Promise<T>) | null,
  ms = 5000,
  refreshOn?: readonly string[],
): PollState<T> {
  const [state, setState] = useState<{ data?: T; error: string | null; unavailable: boolean; loading: boolean }>({
    error: null,
    unavailable: false,
    loading: true,
  })
  const [nonce, setNonce] = useState(0)
  const fn = useRef(fetcher)
  useEffect(() => {
    fn.current = fetcher
  })
  const enabled = fetcher !== null

  useEffect(() => {
    if (!enabled) return
    let alive = true
    let timer: number | undefined
    const tick = async () => {
      window.clearTimeout(timer)
      if (document.visibilityState === 'visible' && fn.current) {
        try {
          const data = await fn.current()
          if (alive) setState({ data, error: null, unavailable: false, loading: false })
        } catch (e) {
          if (!alive) return
          const unavailable = e instanceof ApiError && e.status === 404
          setState((s) => ({ ...s, error: unavailable ? null : e instanceof Error ? e.message : 'Ceva n-a mers.', unavailable, loading: false }))
          if (unavailable) return // nu mai insistăm: ruta nu există încă
        }
      }
      if (alive) timer = window.setTimeout(tick, ms)
    }
    const onVisible = () => document.visibilityState === 'visible' && tick()
    tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled, ms, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])

  const kinds = refreshOn?.join(',') ?? ''
  useEffect(() => {
    if (!enabled || !kinds) return
    const wanted = kinds.split(',')
    const onNotification = (e: Event) => {
      if (wanted.includes((e as CustomEvent<AppNotification>).detail.kind)) reload()
    }
    window.addEventListener(NOTIFICATION_EVENT, onNotification)
    return () => window.removeEventListener(NOTIFICATION_EVENT, onNotification)
  }, [enabled, kinds, reload])
  return { ...state, reload }
}
