// Owner: Robert. Task: docs/team/robert.md (5). Pagina de acasă, în stil de festival (temă închisă la culoare).
import { ArrowRight, CalendarDays, MapPin, Sparkles, Ticket } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BRAND } from '../../brand'
import EventCard from '../../components/discovery/EventCard'
import { formatDate, formatRon, toDayKey } from '../../components/discovery/format'
import HScroller from '../../components/discovery/HScroller'
import PosterArt from '../../components/discovery/PosterArt'
import SearchBar from '../../components/discovery/SearchBar'
import { DemoNotice, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useEvents } from '../../components/discovery/useCatalog'

/** Deschide asistentul lui Petru cu un mesaj pregătit. Widget-ul ascultă evenimentul `assistant:open`. */
const askAssistant = (prompt: string) => window.dispatchEvent(new CustomEvent('assistant:open', { detail: { prompt } }))

const PROMPTS = ['Planifică-mi un weekend cu buget de 600 RON', 'Ce concerte sunt sâmbătă seara?', 'Ce am voie să aduc la festival?']

export default function Home() {
  const { data, loading, error, demo } = useEvents({ from: toDayKey(new Date()) })

  const hero = useMemo(() => (data ?? []).find((e) => e.is_featured) ?? data?.[0], [data])
  const upcoming = useMemo(() => (data ?? []).slice(0, 10), [data])
  const locations = useMemo(() => {
    const m = new Map<string, { name: string; count: number }>()
    for (const e of data ?? []) m.set(e.location_slug, { name: e.location_name, count: (m.get(e.location_slug)?.count ?? 0) + 1 })
    return [...m]
  }, [data])

  return (
    <div className="bg-slate-950 text-white">
      {/* HERO pe tot ecranul */}
      <section className="relative isolate flex min-h-[88vh] items-end overflow-hidden">
        <PosterArt seed={hero?.slug ?? 'valuri'} className="absolute inset-0 -z-10 h-full w-full" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-950 via-slate-950/40 to-slate-950/10" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/80 via-slate-950/30 to-transparent" />
        <div className="mx-auto w-full max-w-7xl px-4 pb-16 pt-32">
          <p className="mb-4 text-sm font-bold uppercase tracking-[0.3em] text-amber-300">{BRAND.tagline}</p>
          <h1 className="max-w-5xl text-6xl font-black uppercase leading-[0.88] tracking-tighter sm:text-8xl lg:text-9xl">
            Vara începe<br />la {BRAND.name}
          </h1>
          {hero && (
            <p className="mt-6 max-w-xl text-lg text-white/80">
              Urmează <strong className="text-white">{hero.title}</strong>, {formatDate(hero.starts_at, { day: 'numeric', month: 'long' })}. Prețul afișat e prețul final, cu toate comisioanele.
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to={hero ? `/eveniment/${hero.slug}?bilete=1` : '/evenimente'}
              className="flex items-center gap-2 rounded-full bg-amber-400 px-7 py-4 text-base font-black uppercase tracking-wide text-slate-950 hover:bg-amber-300">
              <Ticket size={20} aria-hidden="true" /> Cumpără bilet
            </Link>
            <Link to="/calendar" className="flex items-center gap-2 rounded-full border border-white/40 px-6 py-4 font-bold uppercase tracking-wide hover:bg-white hover:text-slate-950">
              <CalendarDays size={18} aria-hidden="true" /> Calendar
            </Link>
          </div>
          <SearchBar className="mt-8 max-w-xl" />
        </div>
      </section>

      {/* BANDĂ cu date și prețuri */}
      {upcoming.length > 0 && (
        <section aria-label="Următoarele date" className="border-y border-white/10 bg-amber-400 text-slate-950">
          <ol className="flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {upcoming.map((e) => (
              <li key={e.slug} className="shrink-0 border-r border-slate-950/15">
                <Link to={`/eveniment/${e.slug}`} className="flex items-center gap-4 px-6 py-4 hover:bg-amber-300">
                  <span className="text-3xl font-black tabular-nums leading-none">{new Date(e.starts_at).getDate()}</span>
                  <span className="leading-tight">
                    <span className="block text-[11px] font-bold uppercase tracking-wider">{formatDate(e.starts_at, { weekday: 'short', month: 'short' })}</span>
                    <span className="block max-w-48 truncate font-black uppercase">{e.title}</span>
                    <span className="block text-xs">de la {formatRon(e.min_price)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mx-auto max-w-7xl space-y-24 px-4 py-20">
        <DemoNotice show={demo} />
        {error && <ErrorView message={error} />}
        {loading && !data && <Loading />}

        {upcoming.length > 0 && (
          <section aria-labelledby="bilete">
            <SectionHead id="bilete" kicker="Bilete" title="Alege-ți seara" to="/evenimente" link="Toate evenimentele" />
            <HScroller label="Evenimente">
              {upcoming.map((e) => (
                <EventCard key={e.slug} event={e} className="w-72 shrink-0 snap-start sm:w-80" />
              ))}
            </HScroller>
          </section>
        )}

        {locations.length > 0 && (
          <section aria-labelledby="locatii">
            <SectionHead id="locatii" kicker="Locații" title="Unde se întâmplă" to="/harta" link="Deschide harta" />
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {locations.map(([slug, l]) => (
                <li key={slug}>
                  <Link to={`/locatie/${slug}`} className="group relative block aspect-[3/4] overflow-hidden rounded-3xl ring-1 ring-white/10">
                    <PosterArt seed={slug} className="absolute inset-0 h-full w-full transition duration-500 group-hover:scale-105" />
                    <span className="absolute inset-0 bg-gradient-to-t from-slate-950/90 to-transparent" />
                    <span className="absolute inset-x-0 bottom-0 p-5">
                      <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-300"><MapPin size={13} aria-hidden="true" />{l.count} {l.count === 1 ? 'eveniment' : 'evenimente'}</span>
                      <span className="mt-1 block text-2xl font-black uppercase leading-none">{l.name}</span>
                      <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-white/80 group-hover:text-white">Vezi mai mult <ArrowRight size={15} aria-hidden="true" /></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="asistent" className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-sky-500 via-indigo-600 to-fuchsia-700 p-8 sm:p-12">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-white/80">Asistent AI</p>
          <h2 id="asistent" className="mt-2 flex items-center gap-3 text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">
            <Sparkles size={36} aria-hidden="true" /> Nu știi de unde să începi?
          </h2>
          <p className="mt-4 max-w-xl text-lg text-white/85">Îți face un plan pe zile, cu evenimente, camping și buget, și îl pune direct în coș. Tu doar confirmi.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            {PROMPTS.map((p) => (
              <button key={p} type="button" onClick={() => askAssistant(p)} className="rounded-full bg-white/15 px-5 py-2.5 text-sm font-semibold backdrop-blur hover:bg-white hover:text-slate-950">
                {p}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

function SectionHead({ id, kicker, title, to, link }: { id: string; kicker: string; title: string; to: string; link: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-amber-300">{kicker}</p>
        <h2 id={id} className="mt-1 text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">{title}</h2>
      </div>
      <Link to={to} className="flex items-center gap-1 text-sm font-bold uppercase tracking-wide text-white/80 hover:text-amber-300">{link} <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>
  )
}
