// Owner: Robert. Card de eveniment în stil poster de festival: imagine mare, dată în colț, titlu peste imagine.
import { MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { EventSummary } from '../../api/types'
import { formatDate, formatRon, formatTime, isMultiDay } from './format'
import PosterArt from './PosterArt'

export default function EventCard({ event, className = '' }: { event: EventSummary; compact?: boolean; className?: string }) {
  const multiDay = isMultiDay(event.starts_at, event.ends_at)
  const start = new Date(event.starts_at)
  return (
    <article className={`group relative flex flex-col overflow-hidden rounded-3xl bg-canvas text-ink shadow-lg ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-2xl focus-within:ring-2 focus-within:ring-primary ${className}`}>
      <div className="relative aspect-[4/5] overflow-hidden">
        {event.poster_url ? (
          <img src={event.poster_url} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <PosterArt seed={event.slug} className="h-full w-full transition duration-500 group-hover:scale-105" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />

        <div className="absolute left-4 top-4 rounded-2xl bg-white px-3 py-2 text-center leading-none text-on-primary shadow">
          <span className="block text-2xl font-black tabular-nums">{start.getDate()}</span>
          <span className="block text-[11px] font-bold uppercase tracking-wider">{start.toLocaleDateString('ro-RO', { month: 'short' }).replace('.', '')}</span>
        </div>
        {event.is_featured && (
          <span className="absolute right-4 top-4 rounded-full bg-primary px-3 py-1 text-[11px] font-black uppercase tracking-wider text-on-primary">Recomandat</span>
        )}

        <div className="absolute inset-x-0 bottom-0 p-5">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {event.tags.slice(0, 3).map((t) => (
              <span key={t} className="rounded-full border border-line-strong px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink/90">{t}</span>
            ))}
          </div>
          <h3 className="text-2xl font-black uppercase leading-[0.95] tracking-tight">
            <Link to={`/eveniment/${event.slug}`} className="after:absolute after:inset-0 focus:outline-none">
              {event.title}
            </Link>
          </h3>
        </div>
      </div>

      <div className="flex items-end justify-between gap-3 px-5 pb-5 pt-1">
        <div className="min-w-0 text-sm text-muted">
          <p className="truncate">
            {multiDay
              ? `${formatDate(event.starts_at)} – ${formatDate(event.ends_at)}`
              : `${formatDate(event.starts_at, { weekday: 'long' })}, ${formatTime(event.starts_at)}`}
          </p>
          <p className="flex items-center gap-1 truncate"><MapPin size={13} aria-hidden="true" /> {event.location_name}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] uppercase tracking-wider text-muted">de la</p>
          <p className="text-lg font-black text-price">{formatRon(event.min_price)}</p>
          <p className="text-[10px] text-success">cu toate comisioanele</p>
        </div>
      </div>
    </article>
  )
}
