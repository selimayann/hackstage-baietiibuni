// Owner: Robert. Card de eveniment pentru liste, acasă, calendar și pagina artistului.
import { CalendarDays, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { EventSummary } from '../../api/types'
import { formatDate, formatTime, posterGradient } from './format'
import PriceTag from './PriceTag'

export default function EventCard({ event, compact = false }: { event: EventSummary; compact?: boolean }) {
  const multiDay = event.starts_at.slice(0, 10) !== event.ends_at.slice(0, 10) && new Date(event.ends_at).getHours() > 8
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-within:ring-2 focus-within:ring-sky-600">
      <div
        className={`relative ${compact ? 'h-28' : 'h-40'} bg-cover bg-center`}
        style={{ backgroundImage: event.poster_url ? `url(${event.poster_url})` : posterGradient(event.slug) }}
        aria-hidden="true"
      >
        {event.is_featured && (
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-slate-800">Recomandat</span>
        )}
        {!event.poster_url && (
          <span className="absolute bottom-3 left-3 right-3 line-clamp-2 text-lg font-black uppercase tracking-tight text-white/90">{event.title}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-lg font-semibold leading-snug text-slate-900">
          <Link to={`/eveniment/${event.slug}`} className="after:absolute after:inset-0 focus:outline-none">
            {event.title}
          </Link>
        </h3>
        <p className="flex items-center gap-1.5 text-sm text-slate-600">
          <CalendarDays size={15} aria-hidden="true" />
          {multiDay
            ? `${formatDate(event.starts_at)} – ${formatDate(event.ends_at)}`
            : `${formatDate(event.starts_at, { weekday: 'short', day: 'numeric', month: 'long' })}, ${formatTime(event.starts_at)}`}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-slate-600">
          <MapPin size={15} aria-hidden="true" /> {event.location_name}
        </p>
        {!compact && <p className="line-clamp-2 text-sm text-slate-500">{event.short_description}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <PriceTag amount={event.min_price} from size="sm" />
          <div className="flex flex-wrap justify-end gap-1">
            {event.tags.slice(0, 2).map((t) => (
              <span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{t}</span>
            ))}
          </div>
        </div>
      </div>
    </article>
  )
}
