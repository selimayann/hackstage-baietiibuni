// Owner: Ayan. Conturile de șofer de autobuz ținute de organizator, intrarea cu link și schița autobuzului.
// Contract: backend/app/core/staff.py.
import { api } from './client'

export interface DriverAccount {
  id: number
  first_name: string
  last_name: string
  email: string
  phone: string | null
  /** de exemplu „Linia Nord, tura de noapte” */
  note: string | null
  /** false: dezactivat (fără rol, fără sesiuni, fără linkuri) */
  active: boolean
  /** autobuzul lui; null = cel din orar */
  seats: number | null
  standing: number | null
  created_at: string
  last_login: string | null
  /** are un link nefolosit: șoferul încă n-a intrat cu el */
  link_expires: string | null
  /** făcut din tablou: se poate șterge cu totul */
  managed: boolean
  demo: boolean
}

/** Codul de intrare. Linkul întreg îl compune pagina: `${origin}/sofer?cod=${token}`. */
export interface DriverLink { token: string; expires_at: string }

export type SeatState = 'free' | 'expected' | 'boarded' | 'open-taken'

export interface BusSeat {
  n: number
  /** `numbered`: se vinde cu număr; `open`: la liber */
  zone: 'numbered' | 'open'
  state: SeatState
  name: string | null
  stop: string | null
}

export interface BusLevel { taken: number; total: number; percent: number; key: 'liber' | 'se-umple' | 'aproape-plin' | 'plin'; label: string }

export interface BusSettings {
  seats: number
  standing: number
  /** câte scaune se vând cu număr (din orar) */
  numbered: number
  /** true: șoferul și-a setat autobuzul; false: e cel din orar */
  custom: boolean
  limits: { seats_min: number; seats_max: number; standing_max: number }
}

export interface BusView {
  settings: BusSettings
  /** cursa pornită din „Modul șofer”; null dacă nu face nicio cursă acum */
  run: { id: string; line_name: string; direction: string; departs_at: string; arrives_at: string } | null
  bus: number
  /** câte autobuze are cursa */
  buses: number
  seats: BusSeat[]
  standing?: { name: string; stop: string | null; boarded: boolean }[]
  levels: { numbered: BusLevel; open: BusLevel; standing: BusLevel; all: BusLevel }
  /** cu bilet, dar încă neurcați */
  expected: number
  on_board: number
  warnings: string[]
}

const send = (method: string, body?: unknown) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) })

export const getDrivers = () => api<DriverAccount[]>('/organizer/drivers')
export const createDriver = (body: { first_name: string; last_name: string; email: string; phone?: string; note?: string }) =>
  api<{ driver: DriverAccount; link: DriverLink }>('/organizer/drivers', send('POST', body))
export const updateDriver = (id: number, body: Partial<Pick<DriverAccount, 'first_name' | 'last_name' | 'active'>> & { phone?: string; note?: string; seats?: number; standing?: number }) =>
  api<DriverAccount>(`/organizer/drivers/${id}`, send('PATCH', body))
export const newDriverLink = (id: number) => api<DriverLink>(`/organizer/drivers/${id}/link`, send('POST', {}))
export const deleteDriver = (id: number) => api<{ deleted: boolean; drivers: DriverAccount[] }>(`/organizer/drivers/${id}`, send('DELETE'))

export const getMyBus = (bus = 1) => api<BusView>(`/me/driver/bus?bus=${bus}`)
export const setMyBus = (body: { seats?: number; standing?: number }) => api<BusView>('/me/driver/bus', send('PUT', body))

export const driverLinkUrl = (token: string) => `${window.location.origin}/sofer?cod=${encodeURIComponent(token)}`
