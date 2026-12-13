// Owner: Robert. Autobuzele spre NIBIRU: tipurile și cererile către /api/bus și /api/me/bus.
// Stau aici până le mută Ayan în src/api/client.ts și types.ts (#276). Autentificarea merge prin cookie,
// ca în restul aplicației; erorile vin ca ApiError, cu mesajul pentru om.
import { ApiError } from '../../api/client'

export type BusKind = 'reserved' | 'free' | 'standing'
export type BusDirection = 'to' | 'back'

export interface BusStop {
  slug: string
  name: string
  lat: number
  lng: number
  /** minutele până la festival */
  minutes: number
  price: number
  prices: Record<BusKind, number>
  /** se poate merge în picioare din stația asta (cel mult 30 de minute) */
  standing: boolean
}
export interface BusLine {
  slug: string
  name: string
  color: string
  stops: BusStop[]
}
export interface BusLines {
  festival: { slug: string; name: string; lat: number; lng: number }
  bus: { seats: number; reserved_seats: number; standing: number; standing_max_minutes: number }
  reserve_until_minutes: number
  cancel_free_minutes: number
  lines: BusLine[]
}
export interface Departure {
  id: string
  /** ora la stația omului */
  at: string
  departs_at: string
  arrives_at: string
  buses: number
  planned_buses: number
  reserved_left: number
  standing_left: number
  bookable: boolean
}
export interface Departures {
  /** produsul din coșul comun (un produs pe linie) */
  sku: string
  line: string
  stop: string
  direction: BusDirection
  day: string
  prices: Record<BusKind, number>
  standing_ok: boolean
  free_left: number
  departures: Departure[]
}
export interface RunStop {
  slug: string
  name: string
  lat: number
  lng: number
  at: string
}
export interface BusRun {
  id: string
  line: string
  line_name: string
  color: string
  direction: BusDirection
  service_date: string
  departs_at: string
  arrives_at: string
  buses: number
  planned_buses: number
  stops: RunStop[]
  reserved?: number
  standing?: number
  /** [autobuz, loc] ocupate */
  taken?: [number, number][]
}
/** Cât e de plin un autobuz: vândute din fiecare fel de loc și câți au urcat cu bilet nerezervat. */
export interface BusOccupancy {
  reserved: number
  reserved_total: number
  standing: number
  standing_total: number
  free_on_board: number
  free_total: number
  share: number
  level: 'liber' | 'se-umple' | 'aproape-plin' | 'plin'
}

export const LEVEL_COLOR: Record<BusOccupancy['level'], string> = {
  liber: '#34d399', 'se-umple': '#a3e635', 'aproape-plin': '#fbbf24', plin: '#f87171',
}
export const LEVEL_LABEL: Record<BusOccupancy['level'], string> = {
  liber: 'Liber', 'se-umple': 'Se umple', 'aproape-plin': 'Aproape plin', plin: 'Plin',
}

export interface LiveBus {
  run_id: string
  line: string
  color: string
  direction: BusDirection
  bus: number
  lat: number
  lng: number
  heading: number | null
  /** true = GPS-ul șoferului; false = după orar */
  live: boolean
  occupancy?: BusOccupancy
  seen_at: string | null
  next_stop: string
  next_stop_name: string
  next_at: string
}
export interface BusBooking {
  code: string
  line: string
  line_name: string
  /** null la biletul nerezervat din coș: merge în ambele sensuri */
  direction: BusDirection | null
  service_date: string
  run_id: string | null
  stop: string
  stop_name: string
  /** ora la stație; null la biletul nerezervat */
  at: string | null
  departs_at?: string | null
  kind: BusKind
  bus: number | null
  seat: number | null
  /** null la biletele din coș (prețul e în comandă) */
  price: number | null
  status: 'paid' | 'used' | 'cancelled'
  used_at: string | null
  /** ce scanează șoferul: la rezervările vechi codul WZB; la biletele din coș, null (QR-ul viu e pe pagina biletului) */
  qr: string | null
  /** `cart`: bilet din coșul comun, cu pagina lui */
  source?: 'cart'
  ticket_url?: string
  eta?: { at: string; minutes: number; live: boolean } | null
}
export interface ScanResult {
  ok: boolean
  reason: string
  booking?: BusBooking
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json' } })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new ApiError(res.status, body.detail ?? 'Ceva n-a mers. Încearcă din nou.')
  }
  return res.json() as Promise<T>
}
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const getBusLines = () => req<BusLines>('/bus/lines')
export const getDepartures = (line: string, stop: string, direction: BusDirection, day: string) =>
  req<Departures>(`/bus/departures?line=${line}&stop=${stop}&direction=${direction}&day=${day}`)
export const getRun = (id: string) => req<BusRun>(`/bus/runs/${encodeURIComponent(id)}`)
export const getLiveBuses = () => req<{ at: string; buses: LiveBus[] }>('/bus/live')
export const bookBus = (b: { line: string; direction: BusDirection; stop: string; kind: BusKind; run_id?: string; day?: string; bus?: number; seat?: number }) =>
  req<BusBooking>('/bus/book', post(b))
export const getMyBus = () => req<BusBooking[]>('/me/bus')
export const cancelBus = (code: string) => req<BusBooking>(`/me/bus/${code}`, { method: 'DELETE' })

// modul șofer
export const getDriver = () =>
  req<{ run: BusRun | null; passengers: BusBooking[]; occupancy: (BusOccupancy & { bus: number })[] }>('/bus/driver')
export const driverStart = (run_id: string) => req<BusRun>('/bus/driver/start', post({ run_id }))
export const driverPosition = (p: { lat: number; lng: number; heading?: number | null; speed?: number | null }) => req('/bus/driver/position', post(p))
export const driverFinish = () => req('/bus/driver/finish', post({}))
export const driverScan = (token: string) => req<ScanResult>('/bus/driver/scan', post({ token }))

/** Id-ul cursei unui autobuz din plecare, cum îl ține coșul: autobuzul 1 = plecarea, apoi `<plecare>~<n>`. */
export const busRun = (departureId: string, bus: number) => (bus <= 1 ? departureId : `${departureId}~${bus}`)

export const KIND_LABEL: Record<BusKind, string> = { reserved: 'Scaun rezervat', free: 'Scaun nerezervat', standing: 'În picioare' }
export const hhmm = (iso: string) => iso.slice(11, 16)
