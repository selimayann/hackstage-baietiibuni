// Owner: Robert. Bara sezonului: de la primul la ultimul eveniment, cu marcajul „Tu ești aici” și câte un punct pe eveniment.
import { Link } from 'react-router-dom'
import type { EventSummary } from '../../api/types'
import { formatDate } from './format'
import './motion.css'

const DAY = 86_400_000

export default function SeasonBar({ events, now }: { events: EventSummary[]; now: number }) {
  if (events.length < 2) return null
  const start = Math.min(...events.map((e) => new Date(e.starts_at).getTime()))
  const end = Math.max(...events.map((e) => new Date(e.ends_at).getTime()))
  const span = end - start
  const pos = (t: number) => Math.min(100, Math.max(0, ((t - start) / span) * 100))
  const here = pos(now)
  const before = now < start
  const daysLeft = Math.ceil((start - now) / DAY)

  const months: { t: number; label: string }[] = [{ t: start, label: formatDate(new Date(start).toISOString(), { month: 'long' }) }]
  const m = new Date(start)
  m.setDate(1)
  m.setMonth(m.getMonth() + 1)
  for (; m.getTime() < end; m.setMonth(m.getMonth() + 1)) months.push({ t: m.getTime(), label: formatDate(m.toISOString(), { month: 'long' }) })

  return (
    <section aria-labelledby="sezon" className="mx-auto max-w-7xl px-4 pt-20">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="sezon" className="text-sm font-bold uppercase tracking-[0.3em] text-price">Sezonul {new Date(start).getFullYear()}</h2>
        <p className="text-sm text-muted">
          {formatDate(new Date(start).toISOString(), { day: 'numeric', month: 'long' })} – {formatDate(new Date(end).toISOString(), { day: 'numeric', month: 'long' })}
          {before && <> · <strong className="text-ink">mai sunt {daysLeft} zile</strong></>}
        </p>
      </div>

      <div className="relative mt-10 h-16">
        <div className="absolute inset-x-0 top-6 h-1 rounded-full bg-line" />
        {!before && <div className="v-fill absolute left-0 top-6 h-1 rounded-full bg-primary" style={{ width: `${here}%` }} />}
        {months.map((mo, i) => {
          // ultima etichetă și cele din dreapta se aliniază la dreapta liniuței, ca să nu iasă din ecran (#161)
          const right = i === months.length - 1 || pos(mo.t) > 75
          return (
          <span key={mo.t} className={`absolute top-9 text-xs font-bold uppercase tracking-wider text-muted ${right ? '-translate-x-full' : ''}`} style={{ left: `${pos(mo.t)}%` }}>
            <span aria-hidden="true" className={`absolute -top-4 h-3 w-px bg-line-strong ${right ? 'right-0' : 'left-0'}`} />
            {mo.label}
          </span>
          )
        })}
        {/* punctele sunt doar vizuale; evenimentele se deschid din carduri și din calendar */}
        <div aria-hidden="true">
          {events.map((e) => (
            <span key={e.slug} title={e.title} className={`absolute top-[18px] -translate-x-1/2 rounded-full border-2 border-canvas ${e.is_featured ? 'size-5 -translate-y-0.5 bg-primary' : 'size-4 bg-ink'}`}
              style={{ left: `${pos(new Date(e.starts_at).getTime())}%` }} />
          ))}
        </div>
        <Link to="/calendar" className="absolute -bottom-12 right-0 flex min-h-11 items-center text-xs font-bold uppercase tracking-wider text-muted hover:text-price">Vezi calendarul →</Link>
        <span className="absolute -top-5 -translate-x-1/2 whitespace-nowrap text-xs font-bold uppercase tracking-wider text-price" style={{ left: `max(3.5rem, ${here}%)` }}>
          <span className="v-ping mr-1.5 align-middle text-price" aria-hidden="true" />Tu ești aici
        </span>
      </div>
    </section>
  )
}
