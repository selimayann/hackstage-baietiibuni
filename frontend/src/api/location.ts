// Owner: Ayan. WAVEZ 2: trimiterea locației din telefon, cu rezervă pentru când nu e semnal.
// Paginile cheamă `startLocationSharing()` și primesc starea prin `onStatus`; nu ating direct GPS-ul.
//
// - Cu internet: locul din GPS pleacă la server cel mult o dată la 15 secunde (sau când te-ai mutat mult).
// - Fără internet: ținem minte ultimul loc măsurat, cu ora lui, și îl trimitem când revine rețeaua.
// - În aplicația de Android (`window.WavezNative`), pornește și codul Bluetooth, ca să fii găsit fără internet.
import { getMyLocation, getPeople, sendLocation, setLocationSharing } from './client'
import type { LocationStatus, Person } from './types'

const PENDING_KEY = 'wavez.location.pending'
const PEOPLE_KEY = 'wavez.location.people'
const MIN_SECONDS = 15
const MIN_METERS = 25

export type LocationProblem = 'denied' | 'unavailable' | 'offline'

interface Fix {
  lat: number
  lng: number
  accuracy: number
  at: string
}

/** Puntea către aplicația de Android (mobile/). În browser nu există. */
interface NativeBridge {
  startBeacon(codes: string): void
  stopBeacon(): void
}
const native = (): NativeBridge | undefined => (window as unknown as { WavezNative?: NativeBridge }).WavezNative

const read = <T>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}
const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // fără loc de stocare: mergem mai departe doar cu rețeaua
  }
}

const meters = (a: Fix, b: Fix) => {
  const k = Math.PI / 180
  const x = (b.lng - a.lng) * k * Math.cos(((a.lat + b.lat) / 2) * k)
  const y = (b.lat - a.lat) * k
  return 6371000 * Math.hypot(x, y)
}

/** true dacă browserul are GPS (pe http simplu, în afara localhost, nu are) */
export const canUseGps = () => typeof navigator !== 'undefined' && 'geolocation' in navigator && window.isSecureContext

/** Locul ținut minte fără semnal și netrimis încă. */
export const pendingFix = () => read<Fix>(PENDING_KEY)

/**
 * Pornește „Împarte locația mea” și trimite locul cât timp pagina e deschisă. Întoarce funcția de oprire a
 * urmăririi (nu oprește acordul: pentru asta cheamă `stopLocationSharing()`).
 * `onStatus` primește starea de la server după fiecare loc trimis; `onProblem` spune de ce nu se poate.
 */
export function startLocationSharing(
  opts: { onStatus?: (s: LocationStatus) => void; onProblem?: (p: LocationProblem) => void } = {},
): () => void {
  let stopped = false
  let lastSent: Fix | null = null
  let sending = false
  let watch: number | null = null

  const send = async (fix: Fix) => {
    if (stopped || sending) return
    sending = true
    try {
      const status = await sendLocation(fix)
      lastSent = fix
      if (pendingFix()?.at === fix.at) write(PENDING_KEY, null)
      native()?.startBeacon(JSON.stringify(status.beacons))
      opts.onStatus?.(status)
    } catch {
      write(PENDING_KEY, fix) // fără semnal: îl ținem minte și îl trimitem când revine rețeaua
      opts.onProblem?.('offline')
    } finally {
      sending = false
    }
  }

  const flush = () => {
    const fix = pendingFix()
    if (fix) void send(fix)
  }

  const onPosition = (pos: GeolocationPosition) => {
    const fix: Fix = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy),
      at: new Date(pos.timestamp).toISOString(),
    }
    if (!navigator.onLine) {
      write(PENDING_KEY, fix)
      opts.onProblem?.('offline')
      return
    }
    const waited = lastSent ? (Date.parse(fix.at) - Date.parse(lastSent.at)) / 1000 : Infinity
    if (waited >= MIN_SECONDS || (lastSent && meters(lastSent, fix) >= MIN_METERS)) void send(fix)
  }

  const onError = (err: GeolocationPositionError) =>
    opts.onProblem?.(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable')

  void (async () => {
    try {
      const status = await setLocationSharing(true)
      native()?.startBeacon(JSON.stringify(status.beacons))
      opts.onStatus?.(status)
    } catch {
      opts.onProblem?.('offline')
    }
    if (stopped) return
    flush()
    if (!canUseGps()) return opts.onProblem?.('unavailable')
    watch = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      maximumAge: 10_000,
      timeout: 30_000,
    })
  })()

  window.addEventListener('online', flush)
  return () => {
    stopped = true
    window.removeEventListener('online', flush)
    if (watch !== null) navigator.geolocation.clearWatch(watch)
  }
}

/** Oprește acordul: serverul șterge ultimul loc, iar telefonul nu mai emite codul Bluetooth. */
export async function stopLocationSharing(): Promise<LocationStatus> {
  write(PENDING_KEY, null)
  native()?.stopBeacon()
  return setLocationSharing(false)
}

/**
 * Oamenii mei, cu ultimul loc. Fără semnal întoarce lista ținută minte de la ultima cerere reușită,
 * cu `stale: true`, ca pagina să poată scrie „ultimul loc cunoscut”.
 */
export async function getPeopleOffline(): Promise<{ people: Person[]; stale: boolean; savedAt: string | null }> {
  try {
    const people = await getPeople()
    const savedAt = new Date().toISOString()
    write(PEOPLE_KEY, { people, savedAt })
    return { people, stale: false, savedAt }
  } catch (err) {
    const saved = read<{ people: Person[]; savedAt: string }>(PEOPLE_KEY)
    if (!saved || (err as { status?: number }).status === 401) throw err
    return { people: saved.people, stale: true, savedAt: saved.savedAt }
  }
}

/** Șterge de pe telefon tot ce ține de locație (la ieșirea din cont). */
export function forgetLocationData() {
  write(PENDING_KEY, null)
  write(PEOPLE_KEY, null)
  native()?.stopBeacon()
}

export { getMyLocation }
