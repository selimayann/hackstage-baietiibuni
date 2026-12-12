// Owner: Robert (copie de design). Acasă, ca o noapte la festival: fiecare ecran e o oră, de la apus la răsărit.
// Nu e o listă de secțiuni: ora din stânga spune unde ești în noapte, iar ce vezi e ce faci la ora aceea.
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { EventDetail, EventSummary } from '../../api/types'
import { BRAND } from '../../brand'
import RoleBand from '../../components/layout/RoleBand'
import FromYourArtists from '../../components/community/FromYourArtists'
import PlanetBanner from '../../components/hud/PlanetBanner'
import { PLANET_EVENT, chosenPlanet } from '../../components/hud/people'
import { eventDays, formatDate, formatRon, formatTime, toDayKey } from '../../components/discovery/format'
import { PHOTOS, eventPhoto } from '../../components/discovery/photos'
import { DemoNotice, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useEvent, useEvents } from '../../components/discovery/useCatalog'
import { useAuth } from '../../state/AuthContext'

/** Deschide asistentul cu un mesaj pregătit. Widget-ul ascultă evenimentul `assistant:open`. */
const askAssistant = (prompt: string) => window.dispatchEvent(new CustomEvent('assistant:open', { detail: { prompt } }))

/** Elementele `.rise` din pagină apar când intră pe ecran, o singură dată. Fără script, rămân vizibile. */
function useRise() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const els = root.current?.querySelectorAll<HTMLElement>('.rise:not(.is-in)') ?? []
    if (!('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('is-in'))
      return
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add('is-in'), io.unobserve(e.target))),
      { rootMargin: '0px 0px -8% 0px' },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  })
  return root
}

const d = (n: number) => ({ '--d': n }) as CSSProperties

export default function Home() {
  const [now] = useState(() => Date.now())
  const today = toDayKey(new Date(now))
  const { user } = useAuth()
  const { data, loading, error, demo } = useEvents({ from: today })
  const hero = useMemo(() => (data ?? []).find((e) => e.is_featured) ?? data?.[0], [data])
  const { data: heroDetail } = useEvent(hero?.slug)
  const [planet, setPlanet] = useState(chosenPlanet)
  useEffect(() => {
    const on = (e: Event) => setPlanet((e as CustomEvent<string>).detail)
    window.addEventListener(PLANET_EVENT, on)
    return () => window.removeEventListener(PLANET_EVENT, on)
  }, [])
  const upcoming = useMemo(() => {
    const mine = (e: { planet?: string }) => (e.planet ?? 'valuri') === planet
    return [...(data ?? [])].sort((a, b) => Number(mine(b)) - Number(mine(a))).slice(0, 7)
  }, [data, planet])
  const root = useRise()

  return (
    <div ref={root} className="bg-canvas text-ink">
      <Dusk hero={hero} detail={heroDetail ?? null} />

      <div className="px-[var(--m)]">
        <DemoNotice show={demo} />
        {error && <div className="py-10"><ErrorView message={error} /></div>}
        {loading && !data && <Loading />}
      </div>

      <PlanetBanner className="mt-8" />
      <RoleBand className="mt-10" />
      <FromYourArtists className="mt-10" />

      {heroDetail && heroDetail.artists.length > 0 && <Lineup detail={heroDetail} />}

      {upcoming.length > 0 && <Nights events={upcoming} />}

      <People signedIn={!!user} />

      <Sunrise />
    </div>
  )
}

/** Ora din marginea stângă: unde ești în noapte. E text, nu o numerotare. */
function Hour({ time, children }: { time: string; children: ReactNode }) {
  return (
    <p className="rise flex items-baseline gap-4 text-[15px] text-muted" style={d(0)}>
      <span className="font-display text-[clamp(1.25rem,2vw,1.75rem)] tracking-[-0.04em] text-ink tabular-nums">{time}</span>
      {children}
    </p>
  )
}

/* ------------------------------------------------------------------ 19:40, apusul */

function Dusk({ hero, detail }: { hero?: EventSummary; detail: EventDetail | null }) {
  const days = hero ? eventDays(hero.starts_at, hero.ends_at).length : 0
  return (
    <section aria-labelledby="titlu" className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <img
          src={PHOTOS.heroSunset.lg}
          srcSet={PHOTOS.heroSunset.srcSet}
          sizes="100vw"
          width={1400}
          height={933}
          alt="Apus peste mare, cu oameni pe plajă"
          fetchPriority="high"
          className="scene-img h-full w-full object-cover"
        />
      </div>
      <div className="absolute inset-0 -z-10 bg-black/40" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-canvas/55" style={{ maskImage: 'linear-gradient(to top, #000 35%, transparent)' }} />

      <div className="grid gap-10 px-[var(--m)] pt-32 pb-10 lg:grid-cols-[1fr_auto] lg:items-end lg:pb-14">
        <div>
          <Hour time="19:40">soarele atinge apa. începe.</Hour>
          <h1 id="titlu" className="rise mt-6 max-w-[14ch] text-[clamp(3rem,9.2vw,9.5rem)] leading-[0.9] tracking-[-0.055em]" style={d(1)}>
            de la apus la răsărit
          </h1>
          <p className="rise mt-7 max-w-[44ch] text-lg text-ink/85 sm:text-xl" style={d(2)}>
            {hero
              ? `${hero.title}: ${formatDate(hero.starts_at, { day: 'numeric', month: 'long' })}, ${hero.location_name}. ${days > 1 ? `${days} nopți` : 'O noapte'} pe plajă, cu biletul, banii și prietenii tăi în același telefon.`
              : `${BRAND.name}: biletul, banii de pe brățară și prietenii tăi, în același telefon.`}
          </p>
          <div className="rise mt-9 flex flex-wrap items-center gap-3" style={d(3)}>
            <Link
              to={hero ? `/eveniment/${hero.slug}?bilete=1` : '/evenimente'}
              className="group inline-flex min-h-14 items-center gap-3 rounded-full bg-primary pr-2 pl-7 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover"
            >
              Ia-ți bilet{hero ? `, de la ${formatRon(hero.min_price)}` : ''}
              <span className="flex size-10 items-center justify-center rounded-full bg-on-primary text-primary transition-transform duration-500 group-hover:rotate-[-45deg]">
                <ArrowRight size={18} aria-hidden="true" />
              </span>
            </Link>
            <Link to="/calendar" className="inline-flex min-h-14 items-center rounded-full px-6 text-base font-medium text-ink hover:bg-white/10">
              Vezi toate serile
            </Link>
          </div>
        </div>
        {hero && <Countdown event={hero} detail={detail} />}
      </div>
    </section>
  )
}

/** Cât mai e până se aprind luminile. Live: se schimbă în fiecare secundă. */
function Countdown({ event, detail }: { event: EventSummary; detail: EventDetail | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const left = Math.max(0, new Date(event.starts_at).getTime() - now)
  const wave = detail?.products.find((p) => p.wave && !p.sold_out)?.wave
  if (left === 0) return null
  const parts: [number, string][] = [
    [Math.floor(left / 864e5), 'zile'],
    [Math.floor(left / 36e5) % 24, 'ore'],
    [Math.floor(left / 6e4) % 60, 'min'],
    [Math.floor(left / 1e3) % 60, 'sec'],
  ]
  return (
    <Link to={`/eveniment/${event.slug}`} className="rise group block w-fit" style={d(4)} aria-label={`${event.title}: vezi evenimentul`}>
      <p className="flex items-center gap-2 text-[15px] text-ink/80">
        <span aria-hidden="true" className="live-dot size-2 rounded-full bg-primary" />
        {wave ? `${wave.current}, în vânzare acum` : 'Se aprind luminile în'}
      </p>
      <p className="mt-3 flex gap-5 sm:gap-7">
        {parts.map(([n, l]) => (
          <span key={l}>
            <span className="block font-display text-[clamp(2.25rem,4vw,3.75rem)] leading-none tracking-[-0.05em] tabular-nums">{String(n).padStart(2, '0')}</span>
            <span className="mt-2 block text-[13px] text-ink/70">{l}</span>
          </span>
        ))}
      </p>
    </Link>
  )
}

/* ------------------------------------------------------------------ 21:00, scena */

function Lineup({ detail }: { detail: EventDetail }) {
  // ora fiecărui artist, dacă programul o are
  const when = new Map(detail.happenings.map((h) => [h.title.toLowerCase(), h]))
  return (
    <section aria-labelledby="lineup" className="px-[var(--m)] pt-32 sm:pt-44">
      <div className="grid gap-10 lg:grid-cols-[18rem_1fr]">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Hour time="21:00">se aprinde scena.</Hour>
          <h2 id="lineup" className="rise mt-6 text-[clamp(2rem,3.4vw,3rem)] leading-none" style={d(1)}>
            cine cântă
          </h2>
          <p className="rise mt-4 max-w-[30ch] text-muted" style={d(2)}>
            La {detail.title}. Atinge un nume și asculți ce a postat pentru fani.
          </p>
        </div>
        <ol className="flex flex-col">
          {detail.artists.map((a, i) => {
            const h = [...when.entries()].find(([t]) => t.includes(a.name.toLowerCase()))?.[1]
            return (
              <li key={a.slug} className="rise" style={d(Math.min(i, 6))}>
                <Link
                  to={`/artist/${a.slug}`}
                  className="group flex items-baseline justify-between gap-6 py-2 transition-colors hover:text-primary sm:py-3"
                >
                  <span
                    className={`font-display leading-[0.95] tracking-[-0.05em] transition-transform duration-500 group-hover:translate-x-3 ${
                      i < 2 ? 'text-[clamp(2.6rem,7.5vw,7.5rem)]' : i < 5 ? 'text-[clamp(2rem,5vw,4.75rem)] text-ink/85' : 'text-[clamp(1.5rem,3.2vw,3rem)] text-ink/65'
                    }`}
                  >
                    {a.name.toLowerCase()}
                  </span>
                  <span className="shrink-0 text-right text-[15px] text-muted tabular-nums">
                    {h ? `${formatTime(h.starts_at)}${h.stage ? ` · ${h.stage}` : ''}` : a.genres?.[0]}
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 23:00, alege seara */

function Nights({ events }: { events: EventSummary[] }) {
  const [on, setOn] = useState(0)
  const photo = eventPhoto(events[on]?.slug ?? '', events[on]?.tags)
  return (
    <section aria-labelledby="seri" className="px-[var(--m)] pt-32 sm:pt-44">
      <Hour time="23:00">ce faci mâine seară?</Hour>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <h2 id="seri" className="rise text-[clamp(2rem,3.4vw,3rem)] leading-none" style={d(1)}>
          serile care urmează
        </h2>
        <Link to="/evenimente" className="rise inline-flex items-center gap-2 text-[15px] font-medium hover:text-primary" style={d(2)}>
          Toate evenimentele <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_minmax(0,34rem)]">
        <ul className="flex flex-col">
          {events.map((e, i) => {
            const start = new Date(e.starts_at)
            return (
              <li key={e.slug} className="rise" style={d(Math.min(i, 6))}>
                <Link
                  to={`/eveniment/${e.slug}`}
                  onMouseEnter={() => setOn(i)}
                  onFocus={() => setOn(i)}
                  className={`group grid grid-cols-[4.5rem_1fr_auto] items-center gap-4 rounded-[28px] px-4 py-5 transition-colors sm:grid-cols-[6rem_1fr_auto] sm:px-6 ${
                    on === i ? 'bg-surface' : 'hover:bg-surface'
                  }`}
                >
                  <span className="leading-none">
                    <span className="block font-display text-[clamp(2.25rem,3.6vw,3.25rem)] tracking-[-0.05em] tabular-nums">{start.getDate()}</span>
                    <span className="mt-1 block text-[13px] text-muted">{formatDate(e.starts_at, { month: 'short', weekday: 'short' })}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-display text-[clamp(1.1rem,1.6vw,1.5rem)] tracking-[-0.03em]">{e.title}</span>
                    <span className="mt-1 block truncate text-[15px] text-muted">
                      {e.location_name} · de la {formatRon(e.min_price)}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex size-11 items-center justify-center rounded-full transition-colors ${on === i ? 'bg-primary text-on-primary' : 'bg-subtle text-ink'}`}
                  >
                    <ArrowRight size={18} />
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
        <figure className="relative hidden overflow-hidden rounded-[28px] lg:sticky lg:top-24 lg:block lg:aspect-[4/5] lg:self-start">
          <img key={photo.lg} src={photo.lg} srcSet={photo.srcSet} sizes="34rem" alt="" loading="lazy" className="page-enter h-full w-full object-cover" />
          <figcaption className="absolute inset-x-0 bottom-0 bg-black/45 p-6">
            <span className="block font-display text-2xl tracking-[-0.04em]">{events[on]?.title}</span>
            <span className="mt-1 block text-[15px] text-ink/80">{events[on]?.short_description}</span>
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 01:30, oamenii tăi */

function People({ signedIn }: { signedIn: boolean }) {
  const items = [
    {
      to: '/prieteni',
      photo: PHOTOS.danceBeach,
      big: 'unde sunt ai tăi?',
      body: 'Harta-radar îți arată prietenii pe plajă, chiar și fără semnal: telefoanele se văd prin Bluetooth.',
    },
    {
      to: '/familie',
      photo: PHOTOS.beachNight,
      big: 'a intrat copilul?',
      body: 'Brățara lui trece prin poartă și tu afli pe loc. Vezi doar copiii tăi, nimic altceva.',
    },
    {
      to: '/portofel',
      photo: PHOTOS.beachParty,
      big: 'plătești cu mâna',
      body: 'Încarci brățara din telefon. La bar o apropii și gata, fără card, fără cozi.',
    },
  ]
  return (
    <section aria-labelledby="oameni" className="px-[var(--m)] pt-32 sm:pt-44">
      <Hour time="01:30">cea mai bună parte a nopții.</Hour>
      <h2 id="oameni" className="rise mt-6 max-w-[18ch] text-[clamp(2.25rem,5.4vw,5rem)] leading-[0.95] tracking-[-0.05em]" style={d(1)}>
        nu te pierzi de oamenii tăi
      </h2>
      <div className="mt-14 grid gap-3 md:grid-cols-[1.25fr_1fr_1fr]">
        {items.map((it, i) => (
          <Link
            key={it.to}
            to={signedIn ? it.to : '/autentificare'}
            className={`rise group relative isolate flex flex-col justify-end overflow-hidden rounded-[28px] p-7 ${i === 0 ? 'min-h-[30rem]' : 'min-h-[24rem] md:mt-24'}`}
            style={d(i + 2)}
          >
            <img src={it.photo.sm} srcSet={it.photo.srcSet} sizes="(min-width: 768px) 33vw, 100vw" alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-[1.2s] group-hover:scale-105" />
            <span className="absolute inset-0 -z-10 bg-black/50 transition-colors duration-500 group-hover:bg-black/35" />
            <span className="font-display text-[clamp(1.6rem,2.4vw,2.25rem)] leading-[1] tracking-[-0.045em]">{it.big}</span>
            <span className="mt-4 block max-w-[34ch] text-[16px] text-ink/85">{it.body}</span>
            <span className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-primary px-4 py-2 text-[14px] font-semibold text-on-primary">
              {signedIn ? 'Deschide' : 'Intră în cont'} <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        ))}
      </div>

      <div className="rise mt-3 grid gap-6 rounded-[28px] bg-surface p-7 md:grid-cols-[1fr_auto] md:items-center sm:p-10" style={d(5)}>
        <div>
          <p className="font-display text-[clamp(1.6rem,2.6vw,2.5rem)] leading-none tracking-[-0.045em]">întreab-o pe Zirka</p>
          <p className="mt-3 max-w-[50ch] text-muted">Asistentul cu voce. Îi spui ce vrei și îți face planul, cu bugetul tău, direct în coș.</p>
        </div>
        <ul className="flex flex-wrap gap-2">
          {['Ce cântă sâmbătă seara?', 'Am 600 de lei, 3 zile', 'Ce am voie să aduc?'].map((p) => (
            <li key={p}>
              <button
                type="button"
                onClick={() => askAssistant(p)}
                className="min-h-11 rounded-full bg-subtle px-5 text-[15px] transition-colors hover:bg-primary hover:text-on-primary"
              >
                {p}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ 05:50, răsăritul */

function Sunrise() {
  return (
    <section aria-labelledby="rasarit" className="relative isolate mt-32 overflow-hidden sm:mt-44">
      <img src={PHOTOS.seaSunset.lg} srcSet={PHOTOS.seaSunset.srcSet} sizes="100vw" alt="Marea, dimineața devreme" loading="lazy" className="scene-img absolute inset-0 -z-10 h-full w-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-black/35" />
      <div className="grid min-h-[80svh] content-end gap-10 px-[var(--m)] py-16 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <Hour time="05:50">răsare. nimeni nu pleacă acasă.</Hour>
          <h2 id="rasarit" className="rise mt-6 max-w-[16ch] text-[clamp(2.25rem,5.4vw,5rem)] leading-[0.95] tracking-[-0.05em]" style={d(1)}>
            dormi la doi pași de mare
          </h2>
          <p className="rise mt-5 max-w-[44ch] text-lg text-ink/85" style={d(2)}>
            Camping, o masă cu vedere la apă, autobuzul de întoarcere. Totul în același coș, cu prețul final de la început.
          </p>
        </div>
        <nav aria-label="Stațiunea" className="rise flex flex-col gap-1" style={d(3)}>
          {[
            ['/cazare', 'cazare și camping'],
            ['/transport', 'autobuzul spre festival'],
            ['/harta', 'harta stațiunii'],
          ].map(([to, label]) => (
            <Link key={to} to={to} className="group flex items-center justify-between gap-8 py-2 font-display text-[clamp(1.25rem,2vw,1.75rem)] tracking-[-0.04em] hover:text-primary">
              {label}
              <ArrowUpRight size={22} aria-hidden="true" className="transition-transform duration-500 group-hover:-translate-y-1 group-hover:translate-x-1" />
            </Link>
          ))}
        </nav>
      </div>
    </section>
  )
}
