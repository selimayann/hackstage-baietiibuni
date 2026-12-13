// Owner: Robert (copie de design). Cardul de eveniment e un bilet: poza sus, cotorul jos, cu cele două decupaje
// ale unui bilet rupt. Data e mare, prețul stă pe cotor, ca pe hârtie.
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { EventSummary } from '../../api/types'
import { formatDate, formatRon, formatTime, isMultiDay } from './format'
import { eventImage } from './eventPhotos'

export default function EventCard({ event, className = '' }: { event: EventSummary; compact?: boolean; className?: string }) {
  const multiDay = isMultiDay(event.starts_at, event.ends_at)
  const start = new Date(event.starts_at)
  // fotografia unui artist din line-up, dacă avem una liberă (creditul e pe pagina evenimentului și în „Despre”);
  // altfel poza de atmosferă
  const { photo, real } = eventImage(event)
  return (
    <article className={`ticket group relative flex flex-col text-ink focus-within:outline-3 focus-within:outline-focus ${className}`}>
      <div className="relative aspect-[5/4] overflow-hidden rounded-t-[28px]">
        <img
          src={event.poster_url || photo.sm}
          alt=""
          loading="lazy"
          decoding="async"
          style={real && !event.poster_url ? { objectPosition: real.focus } : undefined}
          className="h-full w-full object-cover transition-transform duration-[1.2s] ease-[var(--ease-festival)] group-hover:scale-[1.06]"
        />
        <div className="absolute inset-0 bg-black/25" />
        {event.is_featured && (
          <span className="absolute top-4 left-4 rounded-full bg-primary px-3 py-1 text-[13px] font-semibold text-on-primary">recomandat</span>
        )}
        <span
          aria-hidden="true"
          className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full bg-canvas/80 text-ink transition-all duration-500 group-hover:rotate-45 group-hover:bg-primary group-hover:text-on-primary"
        >
          <ArrowUpRight size={18} />
        </span>
      </div>

      <div className="ticket-stub relative flex flex-1 flex-col gap-5 rounded-b-[28px] bg-surface p-5 pt-6 transition-colors duration-500 group-hover:bg-subtle">
        <div className="flex items-start gap-4">
          <p className="shrink-0 text-center leading-none">
            <span className="block font-display text-[2.6rem] tracking-[-0.06em] tabular-nums">{start.getDate()}</span>
            <span className="mt-1 block text-[13px] text-muted">{start.toLocaleDateString('ro-RO', { month: 'short' }).replace('.', '')}</span>
          </p>
          <h3 className="min-w-0 pt-1 font-display text-[1.35rem] leading-[1.05] tracking-[-0.035em]">
            <Link to={`/eveniment/${event.slug}`} className="after:absolute after:inset-0 focus:outline-none">
              {event.title}
            </Link>
          </h3>
        </div>
        <div className="mt-auto flex items-end justify-between gap-3">
          <p className="min-w-0 text-[14px] leading-snug text-muted">
            <span className="block truncate">
              {multiDay
                ? `${formatDate(event.starts_at)} – ${formatDate(event.ends_at)}`
                : `${formatDate(event.starts_at, { weekday: 'long' })}, ${formatTime(event.starts_at)}`}
            </span>
            <span className="block truncate">{event.location_name}</span>
          </p>
          <p className="shrink-0 text-right">
            <span className="block text-[12px] text-muted">de la, tot inclus</span>
            <span className="block font-display text-lg tracking-[-0.03em] text-primary tabular-nums">{formatRon(event.min_price)}</span>
          </p>
        </div>
      </div>
    </article>
  )
}
