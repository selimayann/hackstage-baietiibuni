// Owner: Robert. Task: docs/team/robert.md (4). Calendar pe săptămâni, cu evenimentele pe zile.
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { EventSummary } from '../../api/types'
import { eventDays, formatDate, formatRon, formatTime, toDayKey } from '../../components/discovery/format'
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

  return (
    <section className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Calendar</h1>
          <p className="mt-1 text-slate-600" aria-live="polite">
            {formatDate(`${from}T12:00:00`, { day: 'numeric', month: 'long' })} – {formatDate(`${to}T12:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <nav className="flex items-center gap-2" aria-label="Navigare între săptămâni">
          <button type="button" onClick={() => goWeek(addDays(monday, -7))} className="grid h-10 w-10 place-items-center rounded-full border border-slate-300 hover:bg-slate-100" aria-label="Săptămâna anterioară">
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={() => goWeek(new Date())} className="rounded-full border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100">Săptămâna asta</button>
          <button type="button" onClick={() => goWeek(addDays(monday, 7))} className="grid h-10 w-10 place-items-center rounded-full border border-slate-300 hover:bg-slate-100" aria-label="Săptămâna următoare">
            <ChevronRight size={18} />
          </button>
        </nav>
      </header>

      <DemoNotice show={demo} />
      {error && <ErrorView message={error} />}
      {loading && !data && <Loading />}

      {empty && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sky-50 p-4 text-sky-900">
          <span>Nu sunt evenimente în săptămâna asta.</span>
          {nextEvent && (
            <button type="button" onClick={() => goWeek(new Date(nextEvent.starts_at))} className="rounded-full bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700">
              Mergi la următorul: {nextEvent.title}, {formatDate(nextEvent.starts_at)}
            </button>
          )}
        </div>
      )}

      {data && (
        <ol className={`grid gap-3 md:grid-cols-7 ${loading ? 'opacity-60' : ''}`}>
          {days.map((d) => {
            const key = toDayKey(d)
            const list = byDay.get(key) ?? []
            const isToday = key === today
            return (
              <li key={key} className={`flex min-h-32 flex-col rounded-2xl border p-2 ${isToday ? 'border-sky-500 bg-sky-50/50' : 'border-slate-200 bg-white'} ${list.length === 0 ? 'max-md:hidden' : ''}`}>
                <h2 className="mb-2 flex items-baseline justify-between px-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{d.toLocaleDateString('ro-RO', { weekday: 'short' })}</span>
                  <span className={`text-lg font-bold ${isToday ? 'text-sky-700' : 'text-slate-900'}`}>
                    {d.getDate()}
                    {isToday && <span className="sr-only"> (azi)</span>}
                  </span>
                </h2>
                <ul className="flex flex-col gap-2">
                  {list.map((e) => (
                    <li key={e.slug} className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                      <p className="text-xs tabular-nums text-slate-500">{toDayKey(new Date(e.starts_at)) === key ? formatTime(e.starts_at) : 'continuă'}</p>
                      <p className="text-sm font-semibold leading-snug text-slate-900">{e.title}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin size={12} aria-hidden="true" />{e.location_name}</p>
                      <p className="mt-1 text-xs text-slate-600">de la <strong>{formatRon(e.min_price)}</strong></p>
                      <div className="mt-2 flex flex-col gap-1.5 lg:flex-row">
                        <Link to={`/eveniment/${e.slug}?bilete=1`} className="flex-1 rounded-full bg-sky-600 px-2 py-1 whitespace-nowrap text-center text-xs font-semibold text-white hover:bg-sky-700">Ia bilet</Link>
                        <Link to={`/eveniment/${e.slug}`} className="flex-1 rounded-full border border-slate-300 px-2 py-1 whitespace-nowrap text-center text-xs text-slate-700 hover:bg-slate-100">Detalii</Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
