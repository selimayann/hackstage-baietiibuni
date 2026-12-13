// Owner: Ayan. Paginile se descarcă la prima deschidere, din fișiere cu nume care se schimbă la fiecare versiune.
// După o publicare, cine avea aplicația deschisă cere fișierele vechi, care nu mai există pe server, iar pagina
// arăta „Pagina asta n-a mers” până la refresh. Aici: întâi mai încercăm o dată (poate a fost doar rețeaua), apoi
// reîncărcăm singuri aplicația, o singură dată, ca omul să primească versiunea nouă fără să facă nimic.
// Fără semnal nu reîncărcăm: aplicația merge din ce are deja.
import { lazy, type ComponentType } from 'react'

const KEY = 'wavez-reincarcat-la'
const AGAIN_AFTER_MS = 30_000 // dacă tot nu merge după o reîncărcare, nu intrăm în buclă: se vede mesajul de eroare
let reloading = false

/** Reîncarcă aplicația pentru versiunea nouă. false = am reîncărcat adineauri sau nu avem semnal. */
export function reloadForNewVersion(): boolean {
  if (reloading) return true
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0)
    if (Date.now() - last < AGAIN_AFTER_MS) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false // fără sessionStorage nu putem ști dacă am mai reîncărcat
  }
  reloading = true
  window.location.reload()
  return true
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Ca `lazy`, dar o pagină al cărei fișier nu mai există (versiune nouă) reîncarcă aplicația în loc să dea eroare. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await load()
    } catch {
      await wait(400)
      try {
        return await load()
      } catch (e) {
        if (reloadForNewVersion()) return new Promise<{ default: T }>(() => {}) // rămâne indicatorul de încărcare până pornește pagina nouă
        throw e
      }
    }
  })
}

// Orice altă bucată descărcată la cerere (harta 3D, tricoul 3D, editorul): Vite anunță aici când nu o găsește.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewVersion()) event.preventDefault()
  })
}
