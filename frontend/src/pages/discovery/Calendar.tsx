// Owner: Robert. Task: docs/team/robert.md (4). Calendar pe săptămâni, cu zilele una sub alta.
import { ChevronLeft, ChevronRight, Clock, MapPin, Utensils } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { EventSummary } from '../../api/types'
import { eventDays, formatDate, formatRon, formatTime, toDayKey } from '../../components/discovery/format'
import PosterArt from '../../components/discovery/PosterArt'
import { DemoNotice, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useEvents } from '../../components/discovery/useCatalog'

const mondayOf = (d: Date) => {
  const m = new Date(d)
  m.setHours(12, 0, 0, 0)
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
  return m
}
const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export default function Calendar() {
  const [params, setParams] = useSearchParams()
  const weekParam = params.get('saptamana')
  const monday = mondayOf(weekParam ? new Date(`${weekParam}T12:00:00`) : new Date())
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const from = toDayKey(days[0])
  const to = toDayKey(days[6])
  const today = toDayKey(new Date())

  const { data, loading, error, demo } = useEvents({ from, to })
  // pentru „următorul eveniment” când săptămâna e goală
  const upcoming = useEvents({ from: toDayKey(addDays(days[6], 1)) })

  const byDay = useMemo(() => {
    const m = new Map<string, EventSummary[]>()
    for (const e of data ?? []) for (const d of eventDays(e.starts_at, e.ends_at)) m.set(d, [...(m.get(d) ?? []), e])
    return m
  }, [data])

  const goWeek = (d: Date) => setParams(toDayKey(mondayOf(d)) === toDayKey(mondayOf(new Date())) ? {} : { saptamana: toDayKey(mondayOf(d)) })
  const nextEvent = upcoming.data?.[0]
  const empty = !loading && !error && (data?.length ?? 0) === 0
  const navBtn = 'grid h-12 w-12 place-items-center rounded-full border border-white/25 hover:bg-white hover:text-slate-950'

  return (
    <div className="min-h-full bg-slate-950 text-white">
      <section className="mx-auto max-w-5xl px-4 py-12">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-300">Program</p>
            <h1 className="mt-1 text-6xl font-black uppercase leading-none tracking-tighter sm:text-7xl">Calendar</h1>
            <p className="mt-3 text-lg text-white/70" aria-live="polite">
              {formatDate(`${from}T12:00:00`, { day: 'numeric', month: 'long' })} – {formatDate(`${to}T12:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <nav className="flex items-center gap-2" aria-label="Navigare între săptămâni">
            <button type="button" onClick={() => goWeek(addDays(monday, -7))} className={navBtn} aria-label="Săptămâna anterioară"><ChevronLeft size={20} /></button>
            <button type="button" onClick={() => goWeek(new Date())} className="rounded-full border border-white/25 px-5 py-3 text-sm font-bold uppercase tracking-wide hover:bg-white hover:text-slate-950">Azi</button>
            <button type="button" onClick={() => goWeek(addDays(monday, 7))} className={navBtn} aria-label="Săptămâna următoare"><ChevronRight size={20} /></button>
          </nav>
        </header>

        <DemoNotice show={demo} />
        {error && <ErrorView message={error} />}
        {loading && !data && <Loading />}

        {empty && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-white/5 p-6">
            <span className="text-lg text-white/80">Nu sunt evenimente în săptămâna asta.</span>
            {nextEvent && (
              <button type="button" onClick={() => goWeek(new Date(nextEvent.starts_at))} className="rounded-full bg-amber-400 px-5 py-3 text-sm font-black uppercase tracking-wide text-slate-950 hover:bg-amber-300">
                Următorul: {nextEvent.title}, {formatDate(nextEvent.starts_at)}
              </button>
            )}
          </div>
        )}

        {data && !empty && (
          <ol className={`space-y-10 ${loading ? 'opacity-60' : ''}`}>
            {days.map((d) => {
              const key = toDayKey(d)
              const list = byDay.get(key) ?? []
              if (list.length === 0) return null
              const isToday = key === today
              return (
                <li key={key}>
                  <h2 className="mb-4 flex items-baseline gap-4 border-b border-white/15 pb-3">
                    <span className={`text-5xl font-black tabular-nums leading-none ${isToday ? 'text-amber-300' : ''}`}>{d.getDate()}</span>
                    <span className="text-xl font-black uppercase tracking-tight">{d.toLocaleDateString('ro-RO', { weekday: 'long' })}</span>
                    <span className="text-sm uppercase tracking-wider text-white/50">{d.toLocaleDateString('ro-RO', { month: 'long' })}</span>
                    {isToday && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-black uppercase text-slate-950">azi</span>}
                  </h2>
                  <ul className="space-y-3">
                    {list.map((e) => <CalendarRow key={e.slug} event={e} day={key} />)}
                  </ul>
                </li>
              )
            })}
          </ol>
        )}
      </section>
    </div>
  )
}

function CalendarRow({ event: e, day }: { event: EventSummary; day: string }) {
  const continues = toDayKey(new Date(e.starts_at)) !== day
  return (
    <li className="group flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.04] p-3 transition hover:border-white/25 hover:bg-white/[0.07] sm:flex-row sm:items-center">
      <Link to={`/eveniment/${e.slug}`} className="flex min-w-0 flex-1 items-center gap-4" aria-label={`${e.title}, detalii`}>
        <span className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl">
          {e.poster_url ? <img src={e.poster_url} alt="" className="h-full w-full object-cover" /> : <PosterArt seed={e.slug} className="h-full w-full" />}
        </span>
        <span className="min-w-0">
          <span className="block text-xl font-black uppercase leading-tight tracking-tight group-hover:text-amber-300">{e.title}</span>
          <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/70">
            <span className="flex items-center gap-1"><Clock size={14} aria-hidden="true" />{continues ? 'continuă' : `${formatTime(e.starts_at)} – ${formatTime(e.ends_at)}`}</span>
            <span className="flex items-center gap-1"><MapPin size={14} aria-hidden="true" />{e.location_name}</span>
          </span>
          <span className="mt-1 block text-sm">de la <strong className="text-amber-300">{formatRon(e.min_price)}</strong> <span className="text-white/50">cu comisioane</span></span>
        </span>
      </Link>
      <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col lg:flex-row">
        <Link to={`/eveniment/${e.slug}?bilete=1`} className="whitespace-nowrap rounded-full bg-amber-400 px-5 py-2.5 text-center text-sm font-black uppercase tracking-wide text-slate-950 hover:bg-amber-300">Ia bilet</Link>
        <Link to={`/eveniment/${e.slug}`} className="whitespace-nowrap rounded-full border border-white/30 px-5 py-2.5 text-center text-sm font-bold uppercase tracking-wide hover:bg-white hover:text-slate-950">Află mai multe</Link>
        <Link to="/cazare?tip=mese" className="flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 py-2.5 text-sm font-semibold text-white/70 hover:text-white">
          <Utensils size={14} aria-hidden="true" /> Rezervă masă
        </Link>
      </div>
    </li>
  )
}
