// Owner: Ayan. Studioul de clipuri, „Momentul”: ce artist era pe scenă când a filmat fanul.
// Potrivim ora clipului cu programul din aplicație (evenimentele și momentele lor, din catalog).
// Programul e de demo. Nu folosim nicio imagine, niciun sunet și niciun live al vreunui festival sau artist.
import { getEvent, getEvents } from '../../api/client'

export interface ProgramSlot {
  id: string
  artist: string
  stage: string
  eventSlug: string
  eventTitle: string
  /** ziua din program, `AAAA-LL-ZZ` */
  day: string
  /** ora de început, așa cum e scrisă în program: `23:30` */
  hour: string
  /** minute de la miezul nopții, în ora festivalului; sfârșitul poate trece de 1440 (după miezul nopții) */
  startMin: number
  endMin: number
  startsAt: number
  endsAt: number
}

export type MatchHow = 'exact' | 'hour' | 'nearest' | 'manual'

export interface MomentMatch {
  slot: ProgramSlot
  how: MatchHow
}

const WALL = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/

/** Programul: toate momentele cu scenă și oră din evenimentele catalogului. */
export async function loadProgram(): Promise<ProgramSlot[]> {
  const events = await getEvents()
  const details = await Promise.all(events.map((e) => getEvent(e.slug).catch(() => null)))
  const slots: ProgramSlot[] = []
  for (const event of details) {
    if (!event) continue
    event.happenings.forEach((h, i) => {
      const m = WALL.exec(h.starts_at)
      const startsAt = Date.parse(h.starts_at)
      const endsAt = Date.parse(h.ends_at)
      if (!m || Number.isNaN(startsAt) || Number.isNaN(endsAt) || endsAt <= startsAt) return
      const startMin = Number(m[2]) * 60 + Number(m[3])
      slots.push({
        id: `${event.slug}:${i}`,
        artist: h.title,
        stage: h.stage || event.location_name,
        eventSlug: event.slug,
        eventTitle: event.title,
        day: m[1],
        hour: `${m[2]}:${m[3]}`,
        startMin,
        endMin: startMin + Math.round((endsAt - startsAt) / 60000),
        startsAt,
        endsAt,
      })
    })
  }
  return slots.sort((a, b) => a.startsAt - b.startsAt)
}

/** Cât de departe (în minute) e ora `min` de intervalul momentului; 0 dacă e înăuntru. */
function distance(slot: ProgramSlot, min: number): number {
  let best = Infinity
  for (const shift of [-1440, 0, 1440]) {
    const m = min + shift
    best = Math.min(best, m < slot.startMin ? slot.startMin - m : m >= slot.endMin ? m - slot.endMin + 1 : 0)
  }
  return best
}

/**
 * Găsește momentul după ora la care a fost filmat clipul.
 * Întâi caută data și ora exacte. Programul de demo e din alt an decât filmarea, așa că de obicei
 * potrivim doar ora din zi (și ziua săptămânii, dacă ajută la departajare).
 */
export function matchMoment(slots: ProgramSlot[], takenAt: Date): MomentMatch | null {
  if (!slots.length || Number.isNaN(takenAt.getTime())) return null
  const ms = takenAt.getTime()
  const exact = slots.find((s) => ms >= s.startsAt && ms < s.endsAt)
  if (exact) return { slot: exact, how: 'exact' }

  const min = takenAt.getHours() * 60 + takenAt.getMinutes()
  const weekday = takenAt.getDay()
  const perEvent = new Map<string, number>()
  for (const s of slots) perEvent.set(s.eventSlug, (perEvent.get(s.eventSlug) ?? 0) + 1)
  const ranked = slots
    .map((slot) => ({
      slot,
      far: distance(slot, min),
      // la egalitate: aceeași zi a săptămânii, apoi evenimentul cu cel mai bogat program (festivalul)
      sameDay: new Date(`${slot.day}T12:00:00`).getDay() === weekday ? 0 : 1,
      size: -(perEvent.get(slot.eventSlug) ?? 0),
    }))
    .sort((a, b) => a.far - b.far || a.size - b.size || a.sameDay - b.sameDay || a.slot.startsAt - b.slot.startsAt)
  const best = ranked[0]
  return { slot: best.slot, how: best.far === 0 ? 'hour' : 'nearest' }
}

/** Când a fost filmat clipul: mijlocul lui, socotit din data fișierului (care e de obicei sfârșitul filmării). */
export function takenAtOf(file: File, durationSeconds = 0): Date {
  return new Date(file.lastModified - (durationSeconds * 1000) / 2)
}

const dayFormat = new Intl.DateTimeFormat('ro-RO', { weekday: 'short', day: 'numeric', month: 'short' })

export const dayLabel = (slot: ProgramSlot) => dayFormat.format(new Date(`${slot.day}T12:00:00`))

/** „INNA · Scena Plajei”, pentru lista de linkuri trimise. */
export const momentLabel = (slot: ProgramSlot) => `${slot.artist} · ${slot.stage}`

export const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
