// Owner: Robert. Task: docs/team/robert.md (5). Pagina de acasă, în stil de festival (temă închisă la culoare).
import { ArrowRight, ArrowUpRight, CalendarDays, Sparkles, Ticket } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { EventDetail, EventSummary } from '../../api/types'
import { BRAND } from '../../brand'
import RoleBand from '../../components/layout/RoleBand'
import FromYourArtists from '../../components/community/FromYourArtists'
import HubArtists from '../../components/community/HubArtists'
import PlanetBanner from '../../components/hud/PlanetBanner'
import { PLANET_EVENT, chosenPlanet } from '../../components/hud/people'
import EventCard from '../../components/discovery/EventCard'
import { formatDate, formatRon, toDayKey } from '../../components/discovery/format'
import HScroller from '../../components/discovery/HScroller'
import '../../components/discovery/type.css'
import PriceToast from '../../components/discovery/PriceToast'
import SeasonBar from '../../components/discovery/SeasonBar'
import VisitInfo from '../../components/discovery/VisitInfo'
import { PHOTOS, locationPhoto } from '../../components/discovery/photos'
import Reveal from '../../components/discovery/Reveal'
import SearchBar from '../../components/discovery/SearchBar'
import { DemoNotice, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useEvent, useEvents } from '../../components/discovery/useCatalog'

/** Deschide asistentul lui Petru cu un mesaj pregătit. Widget-ul ascultă evenimentul `assistant:open`. */
const askAssistant = (prompt: string) => window.dispatchEvent(new CustomEvent('assistant:open', { detail: { prompt } }))

const PROMPTS = ['Planifică-mi un weekend cu buget de 600 RON', 'Ce concerte sunt sâmbătă seara?', 'Ce am voie să aduc la festival?']

export default function Home() {
  const [now] = useState(() => Date.now())
  const today = toDayKey(new Date(now))
  const { data, loading, error, demo } = useEvents({ from: today })

  const hero = useMemo(() => (data ?? []).find((e) => e.is_featured) ?? data?.[0], [data])
  const { data: heroDetail } = useEvent(hero?.slug)
  // WAVEZ 2: planeta aleasă hotărăște ce evenimente apar primele
  const [planet, setPlanet] = useState(chosenPlanet)
  useEffect(() => {
    const on = (e: Event) => setPlanet((e as CustomEvent<string>).detail)
    window.addEventListener(PLANET_EVENT, on)
    return () => window.removeEventListener(PLANET_EVENT, on)
  }, [])
  const upcoming = useMemo(() => {
    const mine = (e: { planet?: string }) => (e.planet ?? 'valuri') === planet
    return [...(data ?? [])].sort((a, b) => Number(mine(b)) - Number(mine(a))).slice(0, 10)
  }, [data, planet])
  const locations = useMemo(() => {
    const m = new Map<string, { name: string; count: number }>()
    for (const e of data ?? []) m.set(e.location_slug, { name: e.location_name, count: (m.get(e.location_slug)?.count ?? 0) + 1 })
    return [...m]
  }, [data])

  return (
    <div className="wz bg-canvas text-ink">
      {/* HERO: un card mare, rotunjit, cu fotografie și lumină de seară */}
      <section className="relative z-10 px-2 pt-[4.5rem] sm:px-4">
       <div className="relative isolate flex min-h-[86vh] items-end overflow-hidden rounded-[1.75rem] ring-1 ring-white/10 sm:rounded-[2.25rem]">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <img src={PHOTOS.crowdLights.lg} srcSet={PHOTOS.crowdLights.srcSet} sizes="100vw" width={1920} height={1280} alt="" fetchPriority="high" className="v-kenburns h-full w-full object-cover" />
        </div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-canvas via-canvas/55 via-35% to-canvas/20" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-canvas/80 via-canvas/25 via-50% to-transparent" />
        {/* lumina de seară: violet sus, roz-portocaliu jos */}
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_60%_at_85%_0%,rgb(124_58_237/0.35),transparent_70%),radial-gradient(ellipse_80%_50%_at_20%_100%,rgb(236_72_153/0.28),transparent_70%)]" />
        <div className="v-lights -z-10" aria-hidden="true"><span /><span /><span /></div>
        <div className="mx-auto grid w-full max-w-7xl gap-10 px-5 pb-12 pt-28 sm:px-10 sm:pb-16 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="wz-eyebrow v-fade-in mb-5">{BRAND.tagline}</p>
            <h1 className="v-rise max-w-4xl text-5xl leading-[0.98] sm:text-7xl lg:text-[6.25rem]">
              <span>Vara începe la</span>
              <span><mark className="wz-mark">{BRAND.name}.</mark></span>
            </h1>
            <div className="v-fade-in-late mt-8 flex flex-wrap items-center gap-3">
              <Link to={hero ? `/eveniment/${hero.slug}?bilete=1` : '/evenimente'}
                className="flex min-h-12 items-center gap-2 rounded-full bg-primary px-7 text-base font-bold text-on-primary shadow-[0_10px_30px_-10px_var(--color-primary)] transition hover:-translate-y-0.5 hover:bg-primary-hover">
                <Ticket size={20} aria-hidden="true" /> Cumpără bilet
              </Link>
              <Link to="/calendar" className="flex min-h-12 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-6 font-semibold backdrop-blur transition hover:bg-white hover:text-canvas">
                <CalendarDays size={18} aria-hidden="true" /> Calendar
              </Link>
            </div>
            <SearchBar className="v-fade-in-late mt-6 max-w-xl" />
          </div>
          {/* locul casetei e rezervat de la început, ca titlul să nu sară când sosesc datele */}
          <div className="min-h-[15.5rem] lg:min-h-0">{hero && <Countdown event={hero} detail={heroDetail} />}</div>
        </div>
       </div>
      </section>

      {/* BANDĂ cu date și prețuri, care curge */}
      {upcoming.length > 0 && (
        <section aria-label="Următoarele date" className="v-marquee-wrap overflow-hidden bg-primary text-on-primary">
          <div className="v-marquee flex w-max">
            {[0, 1].map((copy) => (
              <ol key={copy} className="flex" aria-hidden={copy === 1 || undefined}>
                {upcoming.map((e) => (
                  <li key={e.slug} className="shrink-0 border-r border-on-primary/15">
                    <Link to={`/eveniment/${e.slug}`} tabIndex={copy === 1 ? -1 : undefined} className="flex items-center gap-4 px-6 py-4 hover:bg-primary-hover">
                      <span className="text-3xl font-black tabular-nums leading-none">{new Date(e.starts_at).getDate()}</span>
                      <span className="leading-tight">
                        <span className="block text-[11px] font-bold uppercase tracking-wider">{formatDate(e.starts_at, { weekday: 'short', month: 'short' })}</span>
                        <span className="block max-w-56 truncate font-bold">{e.title}</span>
                        <span className="block text-xs">de la {formatRon(e.min_price)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            ))}
          </div>
        </section>
      )}

      {/* WAVEZ 2: pe ce planetă ești (nimic pe VALURI) */}
      <PlanetBanner className="mt-8" />
      {/* „Pentru tine”, după rol (componenta lui Denis); fără cont nu apare nimic */}
      <RoleBand className="mt-10" />
      <FromYourArtists className="mt-10" />
      <HubArtists className="mx-auto mt-14 max-w-7xl px-4" title="Artiștii tăi, mai aproape"
        intro="Abonează-te și ascultă primul piesa nouă, înaintea tuturor. Urmărește-i ca să afli de concerte și listening party-uri." />

      <div className="mx-auto max-w-7xl px-4">
        <DemoNotice show={demo} />
        {error && <div className="py-10"><ErrorView message={error} /></div>}
        {loading && !data && <Loading />}
      </div>

      {data && <SeasonBar events={data} now={now} />}

      {/* LINE-UP ca pe un afiș */}
      {hero && heroDetail && heroDetail.artists.length > 0 && (
        <Reveal><section aria-labelledby="lineup" className="mx-auto max-w-7xl px-4 pt-24 text-center">
          <p className="wz-eyebrow">Line-up</p>
          <h2 id="lineup" className="mt-2 text-3xl sm:text-4xl">{hero.title}</h2>
          <p className="mt-8 text-balance text-4xl font-extrabold uppercase leading-[1.1] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
            {heroDetail.artists.map((a, i) => (
              <Fragment key={a.slug}>
                {i > 0 && ' '}
                <span className={`whitespace-nowrap ${i < 2 ? '' : i < 5 ? 'text-[0.72em] text-ink/85' : 'text-[0.55em] text-ink/70'}`}>
                  {i > 0 && <span aria-hidden="true" className="mr-3 inline-block align-middle text-[0.4em] text-price">✦</span>}
                  <Link to={`/artist/${a.slug}`} className="transition-colors hover:text-price">{a.name}</Link>
                </span>
              </Fragment>
            ))}
          </p>
          <Link to={`/eveniment/${hero.slug}`} className="mt-10 inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 px-6 font-semibold transition hover:border-primary hover:text-price">
            Vezi programul complet <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section></Reveal>
      )}

      {/* EVENIMENTE */}
      {upcoming.length > 0 && (
        <Reveal><section aria-labelledby="bilete" className="mx-auto max-w-7xl px-4 pt-24">
          <SectionHead id="bilete" eyebrow="Bilete" title="Alege-ți seara" to="/evenimente" link="Toate evenimentele" />
          <HScroller label="Evenimente">
            {upcoming.map((e) => (
              <EventCard key={e.slug} event={e} className="w-72 shrink-0 snap-start sm:w-80" />
            ))}
          </HScroller>
        </section></Reveal>
      )}

      {/* FOTO PE TOATĂ LĂȚIMEA: stațiunea */}
      <Reveal><section aria-labelledby="statiune" className="relative isolate mt-28 overflow-hidden">
        <img src={PHOTOS.seaSunset.lg} srcSet={PHOTOS.seaSunset.srcSet} sizes="100vw" alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-canvas via-canvas/70 to-canvas/0" />
        <div className="mx-auto max-w-7xl px-4 py-28 sm:py-40">
          <p className="wz-eyebrow">Stațiunea</p>
          <h2 id="statiune" className="mt-2 max-w-2xl text-4xl sm:text-6xl">Ziua pe plajă,<br />noaptea la scenă.</h2>
          <p className="mt-6 max-w-lg text-lg text-ink/85">Rămâi peste noapte la camping, rezervă o masă cu vedere la mare sau un teren de padel. Totul din același coș, cu prețul final de la început.</p>
          <div className="mt-8 flex flex-wrap gap-3 font-semibold">
            {[['/cazare', 'Cazare și camping'], ['/cazare?tip=mese', 'Mese'], ['/harta', 'Harta stațiunii']].map(([to, label]) => (
              <Link key={to} to={to} className="group flex min-h-12 items-center gap-1.5 rounded-full border border-white/20 bg-canvas/40 px-5 backdrop-blur transition hover:border-primary hover:text-price">
                {label} <ArrowUpRight size={18} aria-hidden="true" className="transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </div>
      </section></Reveal>

      {/* LOCAȚII */}
      {locations.length > 0 && (
        <Reveal><section aria-labelledby="locatii" className="mx-auto max-w-7xl px-4 pt-28">
          <SectionHead id="locatii" eyebrow="Locații" title="Unde se întâmplă" to="/harta" link="Deschide harta" />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {locations.map(([slug, l]) => (
              <li key={slug}>
                <Link to={`/locatie/${slug}`} className="group relative block aspect-[4/3] overflow-hidden rounded-[1.75rem] ring-1 ring-white/10">
                  <img src={locationPhoto(slug).sm} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                  <span className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/30 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 p-5">
                    <span className="block text-xs font-bold uppercase tracking-wider text-price">{l.count} {l.count === 1 ? 'eveniment' : 'evenimente'}</span>
                    <span className="mt-1 flex items-end justify-between gap-2 text-2xl font-extrabold leading-tight tracking-tight">
                      {l.name} <ArrowUpRight size={26} aria-hidden="true" className="shrink-0 transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-price" />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section></Reveal>
      )}

      <Reveal><VisitInfo mainLocation={hero?.location_slug} /></Reveal>

      {/* ASISTENT: negru și auriu, cu o conversație de exemplu */}
      <Reveal><section aria-labelledby="asistent" className="mx-auto grid max-w-7xl gap-10 px-4 py-28 lg:grid-cols-2 lg:items-center">
        <div>
          <p className="wz-eyebrow"><Sparkles size={15} aria-hidden="true" /> Zirka, asistentul tău</p>
          <h2 id="asistent" className="mt-2 text-4xl sm:text-5xl">Spune-i ce vrei.<br />Îți face planul.</h2>
          <p className="mt-5 max-w-md text-lg text-muted">Zile, concerte, camping și buget, puse direct în coș. Tu doar confirmi.</p>
          <ul className="mt-8 space-y-2">
            {PROMPTS.map((p) => (
              <li key={p}>
                <button type="button" onClick={() => askAssistant(p)}
                  className="group flex w-full items-center justify-between gap-4 border-b border-line py-3 text-left text-lg font-semibold hover:border-primary hover:text-price">
                  {p} <ArrowRight size={20} aria-hidden="true" className="shrink-0 transition group-hover:translate-x-1" />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden="true" className="rounded-3xl border border-line bg-surface p-5 sm:p-7">
          <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-3 font-semibold text-on-primary">Vin 3 zile la festival, am 600 RON. Ce-mi recomanzi?</p>
          <div className="mt-4 max-w-[90%] rounded-2xl rounded-bl-md bg-raised px-4 py-3 text-ink/90">
            <p>Un abonament de 3 zile și un loc de cort se încadrează. Îți rămân bani și pentru mâncare:</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li className="flex justify-between gap-4"><span>Abonament 3 zile</span><span className="font-bold text-price">373 RON</span></li>
              <li className="flex justify-between gap-4"><span>Parcelă de cort, 3 nopți</span><span className="font-bold text-price">≈ 180 RON</span></li>
            </ul>
            <p className="mt-3 text-sm text-muted">Le pun în coș?</p>
          </div>
        </div>
      </section></Reveal>
      {heroDetail && <PriceToast event={heroDetail} />}
    </div>
  )
}

/** Numărătoare inversă până la evenimentul principal. */
function Countdown({ event, detail }: { event: EventSummary; detail: EventDetail | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const left = Math.max(0, new Date(event.starts_at).getTime() - now)
  // rata lunară cea mai mică, din produsele care se pot plăti în rate
  const monthly = Math.min(...(detail?.products ?? []).filter((p) => p.installments && !p.sold_out)
    .map((p) => (p.price_total * (1 + p.installments!.fee_percent / 100)) / p.installments!.max_count))
  const wave = detail?.products.find((p) => p.wave && !p.sold_out)?.wave
  if (left === 0) return null
  const parts: [number, string][] = [
    [Math.floor(left / 864e5), 'zile'],
    [Math.floor(left / 36e5) % 24, 'ore'],
    [Math.floor(left / 6e4) % 60, 'min'],
    [Math.floor(left / 1e3) % 60, 'sec'],
  ]
  return (
    <Link to={`/eveniment/${event.slug}`}
      className="v-fade-in-late group block w-fit rounded-2xl border border-ink/20 bg-canvas/40 p-5 backdrop-blur-md hover:border-primary">
      <p className={`mb-3 flex h-4 items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-success ${wave ? '' : 'invisible'}`}><span className="v-ping" aria-hidden="true" />{wave?.current ?? 'Valul'} · în vânzare acum</p>
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-price">{event.title} începe în</p>
      <p className="mt-3 flex gap-4">
        {parts.map(([n, l]) => (
          <span key={l} className="text-center">
            <span className="block font-display text-5xl tabular-nums leading-none">{String(n).padStart(2, '0')}</span>
            <span className="mt-1 block text-[11px] font-bold uppercase tracking-widest text-muted">{l}</span>
          </span>
        ))}
      </p>
      <p className="mt-4 flex items-center gap-1 text-sm font-bold uppercase tracking-wide group-hover:text-price">
        Bilete de la {formatRon(event.min_price)} <ArrowRight size={16} aria-hidden="true" />
      </p>
      <p className={`mt-1 h-4 text-xs text-muted ${Number.isFinite(monthly) ? '' : 'invisible'}`}>{Number.isFinite(monthly) && <>sau în rate, de la ≈ {formatRon(Math.ceil(monthly))}/lună</>}</p>
    </Link>
  )
}

function SectionHead({ id, title, to, link, eyebrow }: { id: string; title: string; to: string; link: string; eyebrow?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="wz-eyebrow">{eyebrow}</p>}
        <h2 id={id} className="mt-2 text-4xl sm:text-5xl">{title}</h2>
      </div>
      <Link to={to} className="flex min-h-11 items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-muted transition hover:text-ink">{link} <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>
  )
}
