// Owner: Denis. Texte pentru trecerile pe la poartă (valorile vin exact din firmware: hardware/README.md, 7.1).
import type { FamilyMember, GateEvent } from '../../api/types'

export const EVENT_LABEL: Record<GateEvent['event'], string> = {
  intrat: 'A intrat în festival',
  iesit: 'A ieșit din festival',
  trecere_fara_scanare: 'Trecere fără scanare',
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })
}

export function formatDay(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86400000)
  if (d.toDateString() === today.toDateString()) return 'azi'
  if (d.toDateString() === yesterday.toDateString()) return 'ieri'
  return d.toLocaleDateString('ro-RO', { weekday: 'short', day: 'numeric', month: 'short' })
}

export type Status = 'inside' | 'outside' | 'unknown'

export function statusOf(m: FamilyMember): Status {
  if (m.inside === true) return 'inside'
  if (m.inside === false) return 'outside'
  return 'unknown'
}

export const STATUS_LABEL: Record<Status, string> = {
  inside: 'În festival',
  outside: 'În afara festivalului',
  unknown: 'Nu a trecut încă pe la poartă',
}
