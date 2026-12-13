// Owner: Robert. Task: docs/team/robert.md (4) și „WAVEZ” P1 (5). Calendarul unic, pe săptămâni, cu zilele una sub alta:
// evenimentele de pe WAVEZ și concertele artiștilor în alte orașe, cu filtrul „Doar artiștii mei”.
import { ChevronLeft, ChevronRight, Clock, ExternalLink, Globe2, MapPin, Utensils } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getFeed, getTour } from '../../api/client'
import type { EventSummary, Post, TourDate } from '../../api/types'
import { loginLink, useLoad } from '../../components/community/useCommunity'
import { eventDays, formatDate, formatRon, formatTime, toDayKey } from '../../components/discovery/format'
import { eventArtistPhoto } from '../../components/discovery/eventPhotos'
import PosterArt from '../../components/discovery/PosterArt'
import { DemoNotice, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useEvents } from '../../components/discovery/useCatalog'
import { useAuth } from '../../state/AuthContext'
import '../../components/discovery/type.css'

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

  const { user } = useAuth()
  const onlyMine = params.get('artisti') === 'mei'
  const { data, loading, error, demo } = useEvents({ from, to })
  // calendarul unic: aceeași săptămână, cu concertele din alte orașe și cine cântă la fiecare eveniment
  const tour = useLoad<TourDate[]>(() => getTour({ from, to }), [from, to])
  const feed = useLoad<Post[]>(user && onlyMine ? () => getFeed() : null, [user?.id, onlyMine])
  const followed = useMemo(() => new Set((feed.data ?? []).map((p) => p.artist_slug)), [feed.data])
  // pentru „următorul eveniment” când săptămâna e goală
  const upcoming = useEvents({ from: toDayKey(addDays(days[6], 1)) })

  const byDay = useMemo(() => {
    const lineup = new Map<string, string[]>()
    for (const t of tour.data ?? []) if (t.event_slug) lineup.set(t.event_slug, [...(lineup.get(t.event_slug) ?? []), t.artist_slug])
    const keep = (slugs: string[]) => !onlyMine || slugs.some((a) => followed.has(a))
    const m = new Map<string, Row[]>()
    const add = (d: string, r: Row) => m.set(d, [...(m.get(d) ?? []), r])
    for (const e of data ?? []) if (keep(lineup.get(e.slug) ?? [])) for (const d of eventDays(e.starts_at, e.ends_at)) add(d, { kind: 'event', event: e })
    for (const t of tour.data ?? []) if (!t.event_slug && keep([t.artist_slug])) add(toDayKey(new Date(t.date)), { kind: 'tour', tour: t })
    return m
  }, [data, tour.data, onlyMine, followed])
  const setMine = (on: boolean) => {
    const next = new URLSearchParams(params)
    if (on) next.set('artisti', 'mei')
    else next.delete('artisti')
    setParams(next)
  }

  // mereu cu ?saptamana explicit, ca „Azi” să rămână pe săptămâna curentă chiar dacă e goală
  const goWeek = (d: Date) => setParams({ saptamana: toDayKey(mondayOf(d)), ...(onlyMine ? { artisti: 'mei' } : {}) })
  const nextEvent = upcoming.data?.[0]
  const empty = !loading && !error && !tour.loading && byDay.size === 0

  // la prima deschidere (fără ?saptamana), dacă săptămâna curentă e goală, sari direct la prima cu evenimente
  useEffect(() => {
    if (!weekParam && !onlyMine && empty && nextEvent) setParams({ saptamana: toDayKey(mondayOf(new Date(nextEvent.starts_at))) }, { replace: true })
  }, [weekParam, onlyMine, empty, nextEvent, setParams])
  const navBtn = 'grid h-12 w-12 place-items-center rounded-full border border-line-strong hover:bg-white hover:text-canvas'

  return (
    <div className="min-h-full bg-canvas text-ink">
      <section className="mx-auto max-w-5xl px-4 py-12">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-xs font-bold text-price">Program</p>
            <h1 className="mt-1 text-6xl font-black leading-none tracking-tighter sm:text-7xl">Calendar</h1>
            <p className="mt-3 text-lg text-muted" aria-live="polite">
              {formatDate(`${from}T12:00:00`, { day: 'numeric', month: 'long' })} – {formatDate(`${to}T12:00:00`, { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <nav className="flex items-center gap-2" aria-label="Navigare între săptămâni">
            <button type="button" onClick={() => goWeek(addDays(monday, -7))} className={navBtn} aria-label="Săptămâna anterioară"><ChevronLeft size={20} /></button>
            <button type="button" onClick={() => goWeek(new Date())} className="rounded-full border border-line-strong px-5 py-3 text-sm font-bold hover:bg-white hover:text-canvas">Azi</button>
            <button type="button" onClick={() => goWeek(addDays(monday, 7))} className={navBtn} aria-label="Săptămâna următoare"><ChevronRight size={20} /></button>
          </nav>
        </header>

        <div role="group" aria-label="Ce concerte arăt" className="mb-8 flex flex-wrap items-center gap-2">
          {[[false, 'Toate concertele'], [true, 'Doar artiștii mei']].map(([on, label]) => (
            <button key={String(on)} type="button" aria-pressed={onlyMine === on} onClick={() => setMine(on as boolean)}
              className={`rounded-full px-5 py-2.5 text-sm font-bold ${onlyMine === on ? 'bg-ink text-canvas' : 'border border-line-strong hover:border-ink'}`}>
              {label}
            </button>
          ))}
          <span className="ml-1 flex items-center gap-1.5 text-sm text-muted"><Globe2 size={15} aria-hidden="true" /> plus concertele lor din alte orașe</span>
        </div>
        {onlyMine && !user && (
          <p className="mb-8 rounded-[28px] bg-surface p-5 text-muted"><Link to={loginLink()} className="font-bold text-link underline">Intră în cont</Link> ca să vezi doar concertele artiștilor pe care îi urmărești.</p>
        )}
        {onlyMine && user && feed.data && followed.size === 0 && (
          <p className="mb-8 rounded-[28px] bg-surface p-5 text-muted">Încă nu urmărești pe nimeni. Găsești artiști în <Link to="/comunitate" className="font-bold text-link underline">Comunitate</Link>.</p>
        )}

        <DemoNotice show={demo} />
        {error && <ErrorView message={error} />}
        {loading && !data && <Loading />}

        {empty && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-surface p-6">
            <span className="text-lg text-muted">{onlyMine ? 'Artiștii tăi nu au concerte în săptămâna asta.' : 'Nu sunt evenimente în săptămâna asta.'}</span>
            {nextEvent && (
              <button type="button" onClick={() => goWeek(new Date(nextEvent.starts_at))} className="rounded-full bg-primary px-5 py-3 text-sm font-black text-on-primary hover:bg-primary-hover">
                Următorul: {nextEvent.title}, {formatDate(nextEvent.starts_at)}
              </button>
            )}
          </div>
        )}

        {byDay.size > 0 && (
          <ol className={`space-y-10 ${loading ? 'opacity-60' : ''}`}>
            {days.map((d) => {
              const key = toDayKey(d)
              const list = byDay.get(key) ?? []
              if (list.length === 0) return null
              const isToday = key === today
              return (
                <li key={key}>
                  <h2 className="mb-4 flex items-baseline gap-4 border-b border-line-strong pb-3">
                    <span className={`text-5xl font-black tabular-nums leading-none ${isToday ? 'text-price' : ''}`}>{d.getDate()}</span>
                    <span className="text-xl font-black tracking-tight">{d.toLocaleDateString('ro-RO', { weekday: 'long' })}</span>
                    <span className="text-sm text-muted">{d.toLocaleDateString('ro-RO', { month: 'long' })}</span>
                    {isToday && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-black text-on-primary">azi</span>}
                  </h2>
                  <ul className="space-y-3">
                    {list.map((r) => r.kind === 'event' ? <CalendarRow key={r.event.slug} event={r.event} day={key} /> : <TourRow key={r.tour.id} t={r.tour} />)}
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

type Row = { kind: 'event'; event: EventSummary } | { kind: 'tour'; tour: TourDate }

/** Un concert al artistului în alt oraș (calendarul unic). Biletele sunt la alt organizator: link fictiv. */
function TourRow({ t }: { t: TourDate }) {
  return (
    <li className="flex flex-col gap-4 rounded-3xl border border-dashed border-line-strong p-3 sm:flex-row sm:items-center">
      <Link to={`/artist/${t.artist_slug}`} className="group flex min-w-0 flex-1 items-center gap-4">
        <span className="relative grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-raised" aria-hidden="true">
          <Globe2 size={30} className="text-link" />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-bold text-link">În turneu · {t.city}, {t.country}</span>
          <span className="block text-xl font-black leading-tight tracking-tight group-hover:text-primary">{t.artist_name}</span>
          <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-1"><Clock size={14} aria-hidden="true" />{formatTime(t.date)}</span>
            <span className="flex items-center gap-1"><MapPin size={14} aria-hidden="true" />{t.venue}</span>
          </span>
        </span>
      </Link>
      <Link to={`/artist/${t.artist_slug}#vreau`} className="shrink-0 whitespace-nowrap text-center text-sm font-bold text-link underline">
        Vreau și în orașul meu
      </Link>
      {t.ticket_url && (
        <a href={t.ticket_url} target="_blank" rel="noopener noreferrer"
          className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-line-strong px-5 py-2.5 text-sm font-bold hover:bg-white hover:text-canvas">
          Bilete la organizator <ExternalLink size={14} aria-hidden="true" /><span className="sr-only">(se deschide într-o filă nouă)</span>
        </a>
      )}
    </li>
  )
}

function CalendarRow({ event: e, day }: { event: EventSummary; day: string }) {
  const continues = toDayKey(new Date(e.starts_at)) !== day
  // fotografia unui artist din line-up, dacă avem una liberă (creditul e pe pagina evenimentului); altfel posterul desenat
  const real = e.poster_url ? undefined : eventArtistPhoto(e)
  return (
    <li className="group flex flex-col gap-4 rounded-[28px] bg-surface p-3 transition hover:border-line-strong hover:bg-surface sm:flex-row sm:items-center">
      <Link to={`/eveniment/${e.slug}`} className="flex min-w-0 flex-1 items-center gap-4">
        <span className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl">
          {e.poster_url ? <img src={e.poster_url} alt="" className="h-full w-full object-cover" />
            : real ? <img src={real.sm} alt="" loading="lazy" decoding="async" style={{ objectPosition: real.focus }} className="h-full w-full object-cover" />
            : <PosterArt seed={e.slug} className="h-full w-full" />}
        </span>
        <span className="min-w-0">
          <span className="block text-xl font-black leading-tight tracking-tight group-hover:text-primary">{e.title}</span>
          <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-1"><Clock size={14} aria-hidden="true" />{continues ? 'continuă' : `${formatTime(e.starts_at)} – ${formatTime(e.ends_at)}`}</span>
            <span className="flex items-center gap-1"><MapPin size={14} aria-hidden="true" />{e.location_name}</span>
          </span>
          <span className="mt-1 block text-sm">de la <strong className="text-price">{formatRon(e.min_price)}</strong> <span className="text-muted">cu comisioane</span></span>
        </span>
      </Link>
      <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col lg:flex-row">
        <Link to={`/eveniment/${e.slug}?bilete=1`} className="whitespace-nowrap rounded-full bg-primary px-5 py-2.5 text-center text-sm font-black text-on-primary hover:bg-primary-hover">Ia bilet</Link>
        <Link to={`/eveniment/${e.slug}`} className="whitespace-nowrap rounded-full border border-line-strong px-5 py-2.5 text-center text-sm font-bold hover:bg-white hover:text-canvas">Află mai multe</Link>
        <Link to="/cazare?tip=mese" className="flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 py-2.5 text-sm font-semibold text-muted hover:text-ink">
          <Utensils size={14} aria-hidden="true" /> Rezervă masă
        </Link>
      </div>
    </li>
  )
}
