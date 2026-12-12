// Owner: Alex. Formatări pentru coș, checkout și bilete.
import type { Selection } from '../../api/types'

export { formatRon } from '../discovery/format'

/** 'AAAA-LL-ZZ' citit ca dată locală (nu UTC), ca să nu sară ziua. */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export const formatDay = (day: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  parseDay(day).toLocaleDateString('ro-RO', opts)

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function nights(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000)
}

/** `selection` pe înțelesul omului: zi, interval cu nopți și persoane, sau dată și oră. */
export function formatSelection(sel?: Selection): string | null {
  if (!sel) return null
  if (sel.day) return formatDay(sel.day, { weekday: 'long', day: 'numeric', month: 'long' })
  if (sel.from && sel.to) {
    const n = nights(sel.from, sel.to)
    const parts = [`${formatDay(sel.from, { day: 'numeric', month: 'short' })} – ${formatDay(sel.to, { day: 'numeric', month: 'short' })}`]
    parts.push(n === 1 ? '1 noapte' : `${n} nopți`)
    if (sel.guests) parts.push(sel.guests === '1' ? '1 persoană' : `${sel.guests} persoane`)
    return parts.join(' · ')
  }
  if (sel.date && sel.time) return `${formatDay(sel.date)}, ora ${sel.time}`
  if (sel.date) return formatDay(sel.date)
  return Object.values(sel).join(', ')
}

/**
 * `Ticket.valid_on` vine de la backend în trei forme:
 * 'AAAA-LL-ZZ', 'AAAA-LL-ZZ HH:MM' (masă, padel) sau 'AAAA-LL-ZZ – AAAA-LL-ZZ' (abonament, camping).
 */
export function parseValidOn(v?: string | null): { from: string; to: string; time?: string } | null {
  if (!v) return null
  const days = v.match(/\d{4}-\d{2}-\d{2}/g)
  if (!days) return null
  const time = v.match(/\b\d{2}:\d{2}\b/)?.[0]
  return { from: days[0], to: days[days.length - 1], time }
}

export function formatValidOn(v?: string | null): string | null {
  const p = parseValidOn(v)
  if (!p) return v ?? null
  if (p.from !== p.to)
    return `${formatDay(p.from, { day: 'numeric', month: 'long' })} – ${formatDay(p.to, { day: 'numeric', month: 'long', year: 'numeric' })}`
  const day = formatDay(p.from, { weekday: 'long', day: 'numeric', month: 'long' })
  return p.time ? `${day}, ora ${p.time}` : day
}
