// Owner: Robert. Task: docs/team/robert.md (2). Listă de evenimente cu filtre și căutare, sincronizate în URL.
import { Search, SlidersHorizontal, Ticket, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { EventSummary } from '../../api/types'
import { formatDate, formatRon, formatTime, isMultiDay, toDayKey } from '../../components/discovery/format'
import { eventPhoto } from '../../components/discovery/photos'
import { DemoNotice, Empty, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useDebounced, useEvents } from '../../components/discovery/useCatalog'

const FIELDS = ['q', 'location', 'tag', 'from', 'to', 'planet'] as const

export default function Events() {
  const [params, setParams] = useSearchParams()
  const get = (k: (typeof FIELDS)[number]) => params.get(k) ?? ''

  // textul se actualizează instant în input, iar în URL/API cu debounce
  const [q, setQ] = useState(get('q'))
  const dq = useDebounced(q)
  const urlQ = params.get('q') ?? ''
  useEffect(() => setQ(urlQ), [urlQ])

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
  }
  useEffect(() => {
    if (dq !== (params.get('q') ?? '')) set('q', dq)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq])

  const filters = { q: get('q'), location: get('location'), tag: get('tag'), from: get('from'), to: get('to'), planet: get('planet') }
  const { data, loading, error, demo } = useEvents(filters)
  const all = useEvents()

  const locations = useMemo(() => {
    const m = new Map<string, string>()
    for (const e of all.data ?? []) m.set(e.location_slug, e.location_name)
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'ro'))
  }, [all.data])
  const tags = useMemo(() => [...new Set((all.data ?? []).flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b, 'ro')), [all.data])

  const active = FIELDS.some((k) => get(k))

  // Scurtăturile de timp: weekendul ăsta și luna asta, fără calendar de ales.
  const iso = (d: Date) => toDayKey(d)
  const nowD = new Date()
  const sat = new Date(nowD)
  sat.setDate(nowD.getDate() + ((6 - nowD.getDay() + 7) % 7))
  const sun = new Date(sat)
  sun.setDate(sat.getDate() + 1)
  const monthEnd = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0)
  const WHEN: [string, string, string][] = [
    ['Oricând', '', ''],
    ['Weekendul ăsta', iso(sat), iso(sun)],
    ['Luna asta', iso(nowD), iso(monthEnd)],
  ]
  const setRange = (from: string, to: string) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of [['from', from], ['to', to]] as const) v ? next.set(k, v) : next.delete(k)
    setParams(next, { replace: true })
  }
  const [more, setMore] = useState(!!get('tag'))
  const reset = () => {
    setQ('')
    setParams({}, { replace: true })
  }

  // pe luni, ca într-un program de festival
  const months = useMemo(() => {
    const m = new Map<string, EventSummary[]>()
    for (const e of data ?? []) {
      const k = new Date(e.starts_at).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' })
      m.set(k, [...(m.get(k) ?? []), e])
    }
    return [...m]
  }, [data])

  const chip = (on: boolean) =>
    `min-h-10 shrink-0 rounded-full px-4 text-[15px] transition-colors active:scale-[0.97] ${on ? 'bg-primary font-semibold text-on-primary' : 'bg-surface text-ink/85 hover:bg-subtle'}`

  return (
    <div className="mx-auto max-w-[1200px] px-[var(--m)] pt-6 pb-4 sm:pt-10">
      <header className="mb-6">
        <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] leading-none">Evenimente</h1>
        <p className="mt-3 text-lg text-muted">Alege seara, vezi prețul final, ia biletul. Fără comisioane ascunse.</p>
      </header>

      <div className="sticky top-16 z-20 -mx-[var(--m)] mb-8 bg-canvas px-[var(--m)] pt-1 pb-3">
        <div className="relative">
          <label htmlFor="ev-q" className="sr-only">Caută</label>
          <Search size={20} className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="ev-q"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Caută un artist, un gen sau un loc"
            className="min-h-14 w-full rounded-full bg-surface pr-5 pl-13 text-[16px] text-ink placeholder:text-faint focus:bg-subtle focus:outline-none"
          />
        </div>
        <div className="-mx-[var(--m)] mt-3 flex gap-2 overflow-x-auto px-[var(--m)] [scrollbar-width:none]" role="group" aria-label="Când">
          {WHEN.map(([label, from, to]) => (
            <button key={label} type="button" aria-pressed={get('from') === from && get('to') === to} onClick={() => setRange(from, to)} className={chip(get('from') === from && get('to') === to)}>
              {label}
            </button>
          ))}
          <span aria-hidden="true" className="mx-1 w-px shrink-0 self-stretch bg-subtle" />
          {locations.map(([slug, name]) => (
            <button key={slug} type="button" aria-pressed={get('location') === slug} onClick={() => set('location', get('location') === slug ? '' : slug)} className={chip(get('location') === slug)}>
              {name}
            </button>
          ))}
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={`${chip(more)} inline-flex items-center gap-1.5`}>
            <SlidersHorizontal size={15} aria-hidden="true" /> Gen
          </button>
          {active && (
            <button type="button" onClick={reset} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full px-4 text-[15px] text-muted hover:text-ink">
              <X size={15} aria-hidden="true" /> Șterge filtrele
            </button>
          )}
        </div>
        {more && tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Gen">
            {tags.map((tg) => (
              <button key={tg} type="button" aria-pressed={get('tag') === tg} onClick={() => set('tag', get('tag') === tg ? '' : tg)} className={chip(get('tag') === tg)}>
                {tg}
              </button>
            ))}
          </div>
        )}
      </div>

      <DemoNotice show={demo} />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorView message={error} />
      ) : !data || data.length === 0 ? (
        <Empty title="Nicio seară pentru filtrele alese.">
          {active && <button type="button" className="text-[15px] font-semibold text-wave underline" onClick={reset}>Arată toate evenimentele</button>}
        </Empty>
      ) : (
        <div className={`flex flex-col gap-12 ${loading ? 'opacity-60' : ''}`}>
          <p className="sr-only" aria-live="polite">{data.length} {data.length === 1 ? 'eveniment' : 'evenimente'}</p>
          {months.map(([month, list]) => (
            <section key={month} aria-label={month}>
              <h2 className="mb-4 flex items-baseline gap-3 text-[clamp(1.5rem,2.6vw,2.25rem)] leading-none first-letter:uppercase">
                {month}
                <span className="font-sans text-[15px] font-normal tracking-normal text-muted">{list.length} {list.length === 1 ? 'seară' : 'seri'}</span>
              </h2>
              <ul className="flex flex-col gap-3">
                {list.map((e) => (
                  <li key={e.slug}>
                    <EventRow event={e} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

/** Un rând din program: poza, ziua, ce e, unde și cât costă. Tot rândul e un link; biletul e butonul. */
function EventRow({ event: e }: { event: EventSummary }) {
  const start = new Date(e.starts_at)
  const multi = isMultiDay(e.starts_at, e.ends_at)
  return (
    <article className="group relative grid grid-cols-[5.5rem_1fr] gap-4 rounded-[28px] bg-surface p-3 transition-colors hover:bg-subtle sm:grid-cols-[9rem_5rem_1fr_auto] sm:items-center sm:gap-5">
      <img src={e.poster_url || eventPhoto(e.slug, e.tags).sm} alt="" loading="lazy" className="aspect-square w-full self-start rounded-[20px] object-cover sm:aspect-[4/3] sm:self-center" />
      <p className="hidden text-center leading-none sm:block">
        <span className="block font-display text-[2.75rem] font-bold tracking-[-0.05em] tabular-nums">{start.getDate()}</span>
        <span className="mt-1 block text-[14px] text-muted">{start.toLocaleDateString('ro-RO', { weekday: 'short' })}</span>
      </p>
      <div className="min-w-0 self-center">
        <p className="text-[14px] font-medium text-wave sm:hidden">
          {formatDate(e.starts_at, { weekday: 'short', day: 'numeric', month: 'short' })}
        </p>
        <h3 className="text-[clamp(1.15rem,1.8vw,1.5rem)] leading-tight tracking-[-0.025em]">
          <Link to={`/eveniment/${e.slug}`} className="after:absolute after:inset-0 focus:outline-none">
            {e.title}
          </Link>
        </h3>
        <p className="mt-1 text-[15px] text-muted">
          {multi ? `${formatDate(e.starts_at)} – ${formatDate(e.ends_at)}` : `de la ${formatTime(e.starts_at)}`} · {e.location_name}
        </p>
        <p className="mt-2 flex flex-wrap gap-1.5">
          {e.is_featured && <span className="rounded-full bg-primary px-2.5 py-0.5 text-[12px] font-semibold text-on-primary">recomandat</span>}
          {e.tags.slice(0, 3).map((tg) => (
            <span key={tg} className="rounded-full bg-canvas px-2.5 py-0.5 text-[12px] text-ink/80">{tg}</span>
          ))}
        </p>
      </div>
      <div className="col-start-2 flex items-center justify-between gap-3 sm:col-start-auto sm:flex-col sm:items-end sm:pr-3">
        <p className="text-right leading-tight">
          <span className="block text-[12px] text-muted">de la</span>
          <span className="block font-display text-xl font-bold tracking-[-0.03em] tabular-nums">{formatRon(e.min_price)}</span>
        </p>
        <Link
          to={`/eveniment/${e.slug}?bilete=1`}
          className="relative z-10 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-5 text-[15px] font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-[0.97]"
        >
          <Ticket size={16} aria-hidden="true" /> Bilete
        </Link>
      </div>
    </article>
  )
}
