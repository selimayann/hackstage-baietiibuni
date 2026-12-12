// Owner: Robert. Formatări comune pentru paginile de descoperire.
const ron = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 2 })

export const formatRon = (n: number) => ron.format(n)

export const formatDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) =>
  new Date(iso).toLocaleDateString('ro-RO', opts)

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })

export const formatDayLong = (iso: string) =>
  formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** 'YYYY-MM-DD' în ora locală */
export const toDayKey = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** toate zilele (YYYY-MM-DD) acoperite de un eveniment */
export function eventDays(startsAt: string, endsAt: string): string[] {
  const days: string[] = []
  const d = new Date(startsAt)
  d.setHours(0, 0, 0, 0)
  const end = new Date(endsAt)
  // un eveniment care se termină până la 08:00 nu „ocupă” și ziua următoare
  end.setHours(end.getHours() - 8)
  while (d <= end || days.length === 0) {
    days.push(toDayKey(d))
    d.setDate(d.getDate() + 1)
  }
  return days
}

/** true dacă evenimentul ține mai multe zile (nu doar o noapte care trece de miezul nopții) */
export const isMultiDay = (startsAt: string, endsAt: string) => eventDays(startsAt, endsAt).length > 1

/** „în 3 zile”, „mâine”, „azi” */
export function relativeDays(iso: string, now = new Date()): string {
  const ms = new Date(iso).getTime() - now.getTime()
  const days = Math.ceil(ms / 86_400_000)
  if (days <= 0) return 'azi'
  if (days === 1) return 'mâine'
  return `în ${days} zile`
}

/** transformă descrierea (text sau HTML simplu cu <p>) în paragrafe text, fără să injecteze HTML */
export function toParagraphs(text: string): string[] {
  const doc = new DOMParser().parseFromString(text, 'text/html')
  const ps = [...doc.body.querySelectorAll('p')].map((p) => p.textContent?.trim() ?? '')
  const list = ps.length ? ps : (doc.body.textContent ?? '').split(/\n{2,}/)
  return list.map((s) => s.trim()).filter(Boolean)
}

/** gradient determinist din slug, pentru postere placeholder (fără imagini reale) */
export function posterGradient(seed: string): string {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 360
  return `hsl(${h} 32% 16%)` // câmp plat, un pas de culoare peste negru (stilul nou: fără gradient)
}
