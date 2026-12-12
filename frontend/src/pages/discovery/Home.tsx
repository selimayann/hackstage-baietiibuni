// Owner: Robert. Task: docs/team/robert.md (5). Pagina de acasă.
import { ArrowRight, CalendarDays, MapPin, Sparkles, Ticket } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BRAND } from '../../brand'
import EventCard from '../../components/discovery/EventCard'
import { formatDate, formatTime, posterGradient, toDayKey } from '../../components/discovery/format'
import SearchBar from '../../components/discovery/SearchBar'
import { DemoNotice, Empty, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useEvents } from '../../components/discovery/useCatalog'

/** Deschide asistentul lui Petru cu un mesaj pregătit. Widget-ul ascultă evenimentul `assistant:open`. */
const askAssistant = (prompt: string) => window.dispatchEvent(new CustomEvent('assistant:open', { detail: { prompt } }))

const PROMPTS = ['Planifică-mi un weekend cu buget de 600 RON', 'Ce concerte sunt sâmbătă seara?', 'Ce am voie să aduc la festival?']

export default function Home() {
  const { data, loading, error, demo } = useEvents({ from: toDayKey(new Date()) })

  const featured = useMemo(() => (data ?? []).filter((e) => e.is_featured).slice(0, 3), [data])
  const nextDays = useMemo(() => {
    const in7 = Date.now() + 7 * 86_400_000
    return (data ?? []).filter((e) => new Date(e.starts_at).getTime() <= in7).slice(0, 6)
  }, [data])
  const locations = useMemo(() => {
    const m = new Map<string, { name: string; count: number }>()
    for (const e of data ?? []) m.set(e.location_slug, { name: e.location_name, count: (m.get(e.location_slug)?.count ?? 0) + 1 })
    return [...m]
  }, [data])

  return (
    <div>
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0 opacity-60" style={{ background: 'radial-gradient(60% 80% at 80% 10%, #0ea5e9 0%, transparent 60%), radial-gradient(50% 60% at 10% 90%, #f59e0b 0%, transparent 60%)' }} aria-hidden="true" />
        <svg className="absolute bottom-0 left-0 w-full text-slate-50" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
          <path fill="currentColor" d="M0 40c120 25 240 25 360 0s240-25 360 0 240 25 360 0 240-25 360 0v40H0z" />
        </svg>
        <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-16 sm:pt-24">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-sky-300">{BRAND.tagline}</p>
          <h1 className="max-w-3xl text-5xl font-black leading-[1.05] tracking-tight sm:text-6xl">Vara ta pe litoral, într-un singur loc.</h1>
          <p className="mt-4 max-w-xl text-lg text-white/80">Concerte, festival, camping și mese, într-un singur coș. Prețul afișat e prețul final, cu toate comisioanele.</p>
          <SearchBar className="mt-8 max-w-xl" />
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/evenimente" className="flex items-center gap-2 rounded-full bg-white px-5 py-3 font-semibold text-slate-900 hover:bg-sky-50">
              <Ticket size={18} aria-hidden="true" /> Cumpără bilet
            </Link>
            <Link to="/calendar" className="flex items-center gap-2 rounded-full border border-white/40 px-5 py-3 font-semibold hover:bg-white/10">
              <CalendarDays size={18} aria-hidden="true" /> Calendar
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-14 px-4 py-10">
        <DemoNotice show={demo} />
        {error && <ErrorView message={error} />}
        {loading && !data && <Loading />}

        {featured.length > 0 && (
          <section aria-labelledby="recomandate">
            <SectionHead id="recomandate" title="Recomandate" to="/evenimente" link="Toate evenimentele" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((e) => <EventCard key={e.slug} event={e} />)}
            </div>
          </section>
        )}

        {data && (
          <section aria-labelledby="urmatoarele">
            <SectionHead id="urmatoarele" title="În următoarele 7 zile" to="/calendar" link="Vezi calendarul" />
            {nextDays.length === 0 ? (
              <Empty title="Nimic programat săptămâna asta.">
                <Link to="/calendar" className="text-sm text-sky-700 underline">Caută în calendar</Link>
              </Empty>
            ) : (
              <ol className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {nextDays.map((e) => (
                  <li key={e.slug}>
                    <Link to={`/eveniment/${e.slug}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50">
                      <span className="w-16 shrink-0 text-center">
                        <span className="block text-xs uppercase text-slate-500">{formatDate(e.starts_at, { weekday: 'short' })}</span>
                        <span className="block text-2xl font-bold text-slate-900">{new Date(e.starts_at).getDate()}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-slate-900">{e.title}</span>
                        <span className="block truncate text-sm text-slate-500">{formatTime(e.starts_at)} · {e.location_name}</span>
                      </span>
                      <ArrowRight size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {locations.length > 0 && (
          <section aria-labelledby="locatii">
            <SectionHead id="locatii" title="Locații" to="/harta" link="Deschide harta" />
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {locations.map(([slug, l]) => (
                <li key={slug}>
                  <Link to={`/locatie/${slug}`} className="group block overflow-hidden rounded-2xl border border-slate-200 bg-white hover:border-sky-400">
                    <span className="block h-24" style={{ background: posterGradient(slug) }} aria-hidden="true" />
                    <span className="flex items-center justify-between p-3">
                      <span>
                        <span className="flex items-center gap-1 font-semibold text-slate-900 group-hover:text-sky-700"><MapPin size={15} aria-hidden="true" />{l.name}</span>
                        <span className="text-xs text-slate-500">{l.count} {l.count === 1 ? 'eveniment' : 'evenimente'}</span>
                      </span>
                      <ArrowRight size={16} className="text-slate-400" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="asistent" className="rounded-3xl bg-gradient-to-br from-sky-600 to-indigo-700 p-8 text-white">
          <h2 id="asistent" className="flex items-center gap-2 text-2xl font-bold"><Sparkles size={22} aria-hidden="true" /> Nu știi de unde să începi?</h2>
          <p className="mt-2 max-w-xl text-white/85">Asistentul îți face un plan pe zile, cu evenimente, camping și buget, și îl pune direct în coș. Tu doar confirmi.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {PROMPTS.map((p) => (
              <button key={p} type="button" onClick={() => askAssistant(p)} className="rounded-full bg-white/15 px-4 py-2 text-sm backdrop-blur hover:bg-white/25">
                {p}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

function SectionHead({ id, title, to, link }: { id: string; title: string; to: string; link: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <h2 id={id} className="text-2xl font-bold text-slate-900">{title}</h2>
      <Link to={to} className="flex items-center gap-1 text-sm font-medium text-sky-700 hover:underline">{link} <ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
  )
}
