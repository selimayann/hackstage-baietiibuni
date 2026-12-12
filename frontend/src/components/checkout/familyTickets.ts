// Owner: Alex. Issue #89: biletele primite de la un părinte (`GET /me/tickets`, din PR-ul #87 al lui Ayan).
// Până ajunge `getMyTickets` în client.ts pe main, îl căutăm în modul; lipsește sau ruta dă 404 → listă goală.
import * as client from '../../api/client'
import type { Ticket } from '../../api/types'

type Fetch = () => Promise<Ticket[]>

export async function fetchFamilyTickets(): Promise<Ticket[]> {
  // căutat printre exporturi, ca bundler-ul să nu avertizeze cât timp exportul lipsește
  const fn = Object.entries(client).find(([k]) => k === 'getMyTickets')?.[1] as Fetch | undefined
  if (!fn) return []
  try {
    return await fn()
  } catch {
    return []
  }
}
