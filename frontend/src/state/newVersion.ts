// Owner: Ayan. Tab-urile deschise înainte de un deploy rămân pe versiunea veche a aplicației, dar vorbesc cu serverul
// nou: pagini care arată „undefined” sau „Pagina asta n-a mers”, ori fișiere care nu mai există. Aici: la schimbarea
// paginii (cel mult o dată pe minut) ne uităm ce versiune publică serverul; dacă e alta decât cea din tab, următoarea
// pagină se deschide cu o reîncărcare întreagă, deci omul ajunge direct pe versiunea nouă, pe pagina cerută.
// La fel când omul se întoarce pe tab (telefonul scos din buzunar): dacă între timp a fost un deploy, reîncărcăm atunci.
import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

const CHECK_EVERY_MS = 60_000

/** Scriptul principal al versiunii din tab, de exemplu `/assets/index-CU5eNeEK.js`. */
function loadedEntry(): string | null {
  const s = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')
  return s ? new URL(s.src, location.href).pathname : null
}

/** Scriptul principal pe care îl publică serverul acum (`GET /api/version`, pe lângă service worker și fără cache).
 *  null = nu știm (fără semnal, eroare sau frontend servit de altcineva). */
async function publishedEntry(): Promise<string | null> {
  try {
    const res = await fetch('/api/version', { cache: 'no-store' })
    if (!res.ok) return null
    const body = (await res.json()) as { entry?: string | null }
    return body.entry ?? null
  } catch {
    return null
  }
}

/** În `App`, sub router. Doar în producție (în dev, Vite nu are fișiere cu hash). */
export function useReloadOnNewVersion() {
  const { pathname, search, hash } = useLocation()
  const stale = useRef(false)
  const lastCheck = useRef(0)
  const first = useRef(true)

  useEffect(() => {
    if (!import.meta.env.PROD) return
    if (first.current) {
      first.current = false
      lastCheck.current = Date.now()
      return
    }
    if (stale.current) {
      // versiune nouă găsită la pasul de dinainte: pagina cerută acum se deschide de pe server
      window.location.assign(pathname + search + hash)
      return
    }
    if (Date.now() - lastCheck.current < CHECK_EVERY_MS || !navigator.onLine) return
    lastCheck.current = Date.now()
    const mine = loadedEntry()
    if (!mine) return
    void publishedEntry().then((theirs) => {
      if (theirs && theirs !== mine) {
        stale.current = true
        window.location.assign(window.location.pathname + window.location.search + window.location.hash)
      }
    })
  }, [pathname, search, hash])
}

/** Întoarcerea pe tab după o pauză: dacă serverul are altă versiune, reîncărcăm înainte ca omul să apese ceva. */
function useReloadWhenBackOnTab() {
  useEffect(() => {
    if (!import.meta.env.PROD) return
    let last = Date.now()
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - last < CHECK_EVERY_MS) return
      last = Date.now()
      const mine = loadedEntry()
      if (!mine) return
      void publishedEntry().then((theirs) => {
        if (theirs && theirs !== mine) window.location.reload()
      })
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
}

/** Componentă goală, ca hook-urile să stea sub BrowserRouter. */
export function NewVersionWatcher() {
  useReloadOnNewVersion()
  useReloadWhenBackOnTab()
  return null
}
