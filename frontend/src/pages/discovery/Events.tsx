// Owner: Robert. Task: docs/team/robert.md (2). Listă de evenimente cu filtre și căutare, sincronizate în URL.
import { Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import EventCard from '../../components/discovery/EventCard'
import { Input, Select } from '../../components/ui'
import { DemoNotice, Empty, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useDebounced, useEvents } from '../../components/discovery/useCatalog'
import '../../components/discovery/type.css'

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
  // genurile, cele mai folosite primele (#155: 8 la vedere, restul la cerere)
  const tags = useMemo(() => {
    const n = new Map<string, number>()
    for (const e of all.data ?? []) for (const t of e.tags) n.set(t, (n.get(t) ?? 0) + 1)
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ro')).map(([t]) => t)
  }, [all.data])
  const [allTags, setAllTags] = useState(false)
  const shownTags = allTags ? tags : tags.slice(0, 8)
  if (get('tag') && !shownTags.includes(get('tag'))) shownTags.push(get('tag'))

  // „Când” ca pastile: festivalul și lunile care au evenimente; datele exacte doar la „Alege datele…”
  const periods = useMemo(() => {
    const out: { id: string; label: string; from: string; to: string }[] = []
    const fest = (all.data ?? []).find((e) => e.is_featured && e.tags.includes('festival'))
    if (fest) out.push({ id: 'fest', label: 'Festivalul', from: fest.starts_at.slice(0, 10), to: fest.ends_at.slice(0, 10) })
    const months = [...new Set((all.data ?? []).map((e) => e.starts_at.slice(0, 7)))].sort()
    for (const m of months) {
      const [y, mo] = m.split('-').map(Number)
      const last = new Date(y, mo, 0).getDate()
      out.push({ id: m, label: new Date(y, mo - 1, 15).toLocaleDateString('ro-RO', { month: 'long' }), from: `${m}-01`, to: `${m}-${String(last).padStart(2, '0')}` })
    }
    return out
  }, [all.data])
  const period = periods.find((x) => x.from === get('from') && x.to === get('to'))
  const [custom, setCustom] = useState(() => !!(get('from') || get('to')))
  const setPeriod = (from: string, to: string) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of [['from', from], ['to', to]] as const) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }

  const active = FIELDS.some((k) => get(k))
  const reset = () => { setQ(''); setCustom(false); setParams({}, { replace: true }) }
  const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })
  const chips: { key: string; label: string; clear: () => void }[] = [
    ...(get('q') ? [{ key: 'q', label: `„${get('q')}”`, clear: () => { setQ(''); set('q', '') } }] : []),
    ...(get('location') ? [{ key: 'loc', label: locations.find(([sl]) => sl === get('location'))?.[1] ?? get('location'), clear: () => set('location', '') }] : []),
    ...(get('from') || get('to') ? [{ key: 'when', label: period?.label ?? `${get('from') ? fmtDay(get('from')) : '…'} – ${get('to') ? fmtDay(get('to')) : '…'}`, clear: () => setPeriod('', '') }] : []),
    ...(get('tag') ? [{ key: 'tag', label: get('tag'), clear: () => set('tag', '') }] : []),
    ...(get('planet') ? [{ key: 'planet', label: `planeta ${get('planet').toUpperCase()}`, clear: () => set('planet', '') }] : []),
  ]
  const pill = (on: boolean) => `inline-flex min-h-10 shrink-0 snap-start items-center whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition ${on ? 'border-primary bg-primary text-on-primary' : 'border-line-strong text-muted hover:border-ink hover:text-ink'}`

  return (
    <div className="wz min-h-full bg-canvas text-ink">
    <section className="mx-auto max-w-7xl px-4 py-12">
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-price">Bilete</p>
        <h1 className="mt-1 text-6xl font-extrabold leading-none tracking-tight sm:text-7xl">Evenimente</h1>
        <p className="mt-3 text-lg text-muted">Toate prețurile includ comisioanele. Ce vezi e ce plătești.</p>
      </header>

      <div className="mb-6 space-y-4 rounded-3xl border border-line bg-surface p-4 sm:p-5">
        {/* un singur rând, toate la aceeași înălțime */}
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative md:flex-1">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input label="Caută" hideLabel id="ev-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Caută după nume, artist, gen…" className="pl-11" />
          </div>
          <div className="md:w-64">
            <Select label="Locație" hideLabel value={get('location')} onChange={(e) => set('location', e.target.value)}
              placeholder="Toate locațiile" options={locations.map(([value, label]) => ({ value, label }))} />
          </div>
        </div>

        <div role="group" aria-label="Când" className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
          <button type="button" aria-pressed={!get('from') && !get('to') && !custom} onClick={() => { setCustom(false); setPeriod('', '') }} className={pill(!get('from') && !get('to') && !custom)}>Oricând</button>
          {periods.map((x) => (
            <button key={x.id} type="button" aria-pressed={period?.id === x.id} onClick={() => { setCustom(false); setPeriod(x.from, x.to) }} className={`${pill(period?.id === x.id)} capitalize`}>{x.label}</button>
          ))}
          <button type="button" aria-pressed={custom && !period} aria-expanded={custom} onClick={() => setCustom((c) => !c)} className={pill(custom && !period)}>Alege datele…</button>
        </div>
        {custom && (
          <div className="grid max-w-md grid-cols-2 gap-3">
            <Input label="De la" type="date" value={get('from')} max={get('to') || undefined} onChange={(e) => set('from', e.target.value)} className="[color-scheme:dark]" />
            <Input label="Până la" type="date" value={get('to')} min={get('from') || undefined} onChange={(e) => set('to', e.target.value)} className="[color-scheme:dark]" />
          </div>
        )}

        {tags.length > 0 && (
          <div role="group" aria-label="Gen" className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
            {shownTags.map((t) => {
              const on = get('tag') === t
              return <button key={t} type="button" aria-pressed={on} onClick={() => set('tag', on ? '' : t)} className={pill(on)}>{t}</button>
            })}
            {tags.length > 8 && (
              <button type="button" onClick={() => setAllTags((x) => !x)} aria-expanded={allTags} className="inline-flex min-h-10 shrink-0 items-center whitespace-nowrap px-2 text-sm font-bold text-link">
                {allTags ? 'Mai puține' : `+ încă ${tags.length - 8}`}
              </button>
            )}
          </div>
        )}
      </div>

      {data && data.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2" aria-live="polite">
          <p className="mr-1 text-sm font-bold">{data.length} {data.length === 1 ? 'eveniment' : 'evenimente'}</p>
          {chips.map((c) => (
            <button key={c.key} type="button" onClick={c.clear} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-subtle px-3 text-sm hover:bg-line-strong">
              {c.label} <X size={14} aria-hidden="true" /><span className="sr-only">: scoate filtrul</span>
            </button>
          ))}
          {chips.length > 1 && <button type="button" onClick={reset} className="inline-flex min-h-9 items-center px-2 text-sm text-muted underline hover:text-ink">Resetează</button>}
        </div>
      )}

      <DemoNotice show={demo} />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorView message={error} />
      ) : !data || data.length === 0 ? (
        <Empty title="Niciun eveniment pentru filtrele alese.">
          {active && <button type="button" className="text-sm text-price underline" onClick={reset}>Arată toate evenimentele</button>}
        </Empty>
      ) : (
        <>
          <h2 className="sr-only">Rezultate</h2>
          <div className={`grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${loading ? 'opacity-60' : ''}`}>
            {data.map((e) => <EventCard key={e.slug} event={e} />)}
          </div>
        </>
      )}
    </section>
    </div>
  )
}
