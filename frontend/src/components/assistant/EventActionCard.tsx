// Cartela de eveniment din răspunsul lui Helios: în loc de un simplu buton „Vezi evenimentul”, poza, data,
// locul și prețul de la care pornesc biletele (același preț final, cu comisioane, ca peste tot în WAVEZ).
// Datele vin din getEvent, ținute minte pe slug, ca o conversație cu multe cartele să nu ceară de două ori.
import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getEvent } from '../../api/client'
import type { EventDetail } from '../../api/types'
import { formatDate, formatRon, formatTime, isMultiDay } from '../discovery/format'
import { eventPhoto } from '../discovery/photos'

const cache = new Map<string, Promise<EventDetail | null>>()
const load = (slug: string) => {
  if (!cache.has(slug)) cache.set(slug, getEvent(slug).catch(() => null))
  return cache.get(slug)!
}

export default function EventActionCard({ slug, label, onOpen }: { slug: string; label: string; onOpen: () => void }) {
  const [event, setEvent] = useState<EventDetail | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    void load(slug).then((e) => alive && setEvent(e))
    return () => {
      alive = false
    }
  }, [slug])

  const min = event?.products.length ? Math.min(...event.products.map((p) => p.price_total)) : event?.min_price
  const when = event
    ? isMultiDay(event.starts_at, event.ends_at)
      ? `${formatDate(event.starts_at)} – ${formatDate(event.ends_at)}`
      : `${formatDate(event.starts_at, { weekday: 'short', day: 'numeric', month: 'long' })}, ${formatTime(event.starts_at)}`
    : null

  return (
    <button
      type="button"
      onClick={onOpen}
      className="zirka-chip group flex w-full items-stretch overflow-hidden rounded-[18px] bg-canvas text-left text-sm ring-1 ring-white/5 hover:ring-wave/60 focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
    >
      <span className="relative w-24 shrink-0 bg-subtle sm:w-28">
        {event && (
          <img
            src={event.poster_url || eventPhoto(event.slug, event.tags).sm}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
        )}
      </span>
      <span className="min-w-0 flex-1 px-3 py-2.5">
        <span className="block text-xs font-semibold text-faint">Vezi evenimentul</span>
        <span className="block font-semibold leading-snug text-ink">{event?.title ?? label}</span>
        {when && <span className="mt-0.5 block text-xs text-muted">{when} · {event?.location_name}</span>}
        {min !== undefined && min !== null && (
          <span className="mt-1 block text-xs text-muted">
            Bilete de la <strong className="text-ink">{formatRon(min)}</strong>, cu tot cu comisioane
          </span>
        )}
      </span>
      <ArrowRight className="mr-3 size-4 shrink-0 self-center text-faint transition-transform group-hover:translate-x-0.5" aria-hidden />
    </button>
  )
}
