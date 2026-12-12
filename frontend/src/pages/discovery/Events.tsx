// Owner: Robert. Task: docs/team/robert.md (2). Listă de evenimente cu filtre și căutare, sincronizate în URL.
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import EventCard from '../../components/discovery/EventCard'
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
  const field = 'min-h-11 rounded-full bg-surface px-4 text-[15px] text-ink focus:bg-subtle focus:outline-none [color-scheme:dark] [&>option]:bg-raised'

  return (
    <div className="min-h-full bg-canvas text-ink">
    <section className="mx-auto max-w-[1680px] px-[var(--m)] py-12">
      <header className="mb-10 grid gap-6 pt-6 lg:grid-cols-[1fr_auto] lg:items-end sm:pt-12">
        <h1 className="text-[clamp(3rem,9vw,8.5rem)] leading-[0.9] tracking-[-0.055em]">toată vara</h1>
        <p className="max-w-[34ch] text-lg text-muted lg:pb-3">
          {all.data ? `${all.data.length} seri pe plajă și în oraș. ` : ''}Prețul pe care îl vezi e cel pe care îl plătești, cu tot cu comisioane.
        </p>
      </header>

      <div className="mb-10">
        <div className="relative mb-4">
          <label htmlFor="ev-q" className="sr-only">Caută</label>
          <Search size={20} className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id="ev-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Caută un artist, un gen, o seară…" className="min-h-16 w-full rounded-full bg-surface pr-6 pl-14 font-display text-lg tracking-[-0.03em] text-ink placeholder:text-faint focus:bg-subtle focus:outline-none sm:text-xl" />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <span className="flex items-center gap-1 self-center text-sm text-muted"><SlidersHorizontal size={15} aria-hidden="true" /> Filtre</span>
          <label className="flex flex-col gap-1.5 pl-4 text-[13px] text-muted">
            Locație
            <select value={get('location')} onChange={(e) => set('location', e.target.value)} className={field}>
              <option value="">Toate</option>
              {locations.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 pl-4 text-[13px] text-muted">
            De la
            <input type="date" value={get('from')} max={get('to') || undefined} onChange={(e) => set('from', e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1.5 pl-4 text-[13px] text-muted">
            Până la
            <input type="date" value={get('to')} min={get('from') || undefined} onChange={(e) => set('to', e.target.value)} className={field} />
          </label>
          {active && (
            <button type="button" onClick={() => { setQ(''); setParams({}, { replace: true }) }} className="ml-auto flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-muted hover:bg-subtle">
              <X size={15} aria-hidden="true" /> Resetează
            </button>
          )}
        </div>
        {tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Gen sau tag">
            {tags.map((t) => {
              const on = get('tag') === t
              return (
                <button key={t} type="button" aria-pressed={on} onClick={() => set('tag', on ? '' : t)}
                  className={`min-h-10 rounded-full px-4 text-[15px] transition-colors ${on ? 'bg-primary text-on-primary' : 'bg-surface text-ink/80 hover:bg-subtle'}`}>
                  {t}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <DemoNotice show={demo} />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorView message={error} />
      ) : !data || data.length === 0 ? (
        <Empty title="Niciun eveniment pentru filtrele alese.">
          {active && <button type="button" className="text-sm text-price underline" onClick={() => { setQ(''); setParams({}, { replace: true }) }}>Arată toate evenimentele</button>}
        </Empty>
      ) : (
        <>
          <h2 className="sr-only">Rezultate</h2>
          <p className="mb-3 text-sm text-muted" aria-live="polite">{data.length} {data.length === 1 ? 'eveniment' : 'evenimente'}</p>
          <div className={`grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 ${loading ? 'opacity-60' : ''}`}>
            {data.map((e) => <EventCard key={e.slug} event={e} />)}
          </div>
        </>
      )}
    </section>
    </div>
  )
}
