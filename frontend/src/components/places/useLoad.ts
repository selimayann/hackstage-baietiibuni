import { useCallback, useEffect, useRef, useState } from 'react'

interface State<T> {
  key: string
  data?: T
  error?: unknown
}

/**
 * Încarcă date de la API pentru o cheie. Când cheia se schimbă, datele vechi dispar imediat,
 * ca un preț calculat pentru alte date să nu rămână pe ecran. `null` înseamnă „nu încărca”.
 */
export function useLoad<T>(key: string | null, load: () => Promise<T>) {
  const [state, setState] = useState<State<T> | null>(null)
  const latest = useRef(load)
  const request = useRef(0)

  useEffect(() => {
    latest.current = load
  })

  const reload = useCallback(async () => {
    const id = ++request.current
    if (key === null) return
    try {
      const data = await latest.current()
      if (id === request.current) setState({ key, data })
    } catch (error) {
      if (id === request.current) setState({ key, error })
    }
  }, [key])

  useEffect(() => {
    void reload()
  }, [reload])

  const current = state?.key === key ? state : null
  return { data: current?.data, error: current?.error, loading: key !== null && !current, reload }
}

export const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : 'Nu am putut încărca datele. Încearcă din nou.'
