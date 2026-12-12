// Owner: Denis. Cere datele din nou la un interval, doar cât timp fila e vizibilă.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'

export interface PollState<T> {
  data?: T
  error: string | null
  /** ruta nu e gata în backend (404): pagina arată date de probă */
  unavailable: boolean
  loading: boolean
  reload: () => void
}

export function usePoll<T>(fetcher: (() => Promise<T>) | null, ms = 5000): PollState<T> {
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
  return { ...state, reload }
}
