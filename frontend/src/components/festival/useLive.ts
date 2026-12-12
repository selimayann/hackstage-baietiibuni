import { useCallback, useEffect, useState } from 'react'

/** Reîncarcă datele la fiecare `seconds`. La o eroare trecătoare rămân pe ecran ultimele date. */
export function useLive<T>(load: () => Promise<T>, seconds: number, active = true) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<unknown>()

  const reload = useCallback(
    () => load().then((d) => { setData(d); setError(undefined) }, (e: unknown) => setError(e)),
    [load],
  )

  useEffect(() => {
    if (!active) return
    void reload()
    const timer = setInterval(() => void reload(), seconds * 1000)
    return () => clearInterval(timer)
  }, [reload, seconds, active])

  return { data, error, reload, setData }
}
