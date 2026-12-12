// Owner: Robert (copie de design). Acasă, ca ecranul de start al unei aplicații de festival:
// sus ce urmează pentru tine, imediat dedesubt noutățile și ce se întâmplă acum, apoi scurtăturile și serile.
import {
  ArrowRight,
  AudioLines,
  Bell,
  CalendarDays,
  HeartHandshake,
  Map as MapIcon,
  Radar,
  Ticket,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getFeed, getLive, getNotifications } from '../../api/client'
import type { AppNotification, EventDetail, EventSummary, LiveStatus, Post } from '../../api/types'
import RoleBand from '../../components/layout/RoleBand'
import PlanetBanner from '../../components/hud/PlanetBanner'
import { PLANET_EVENT, chosenPlanet } from '../../components/hud/people'
import EventCard from '../../components/discovery/EventCard'
import { formatDate, formatRon, toDayKey } from '../../components/discovery/format'
import { eventPhoto, photoFor } from '../../components/discovery/photos'
import ZirkaOrb from '../../components/assistant/ZirkaOrb'
import { DemoNotice, ErrorView, Loading } from '../../components/discovery/StateViews'
import { useEvent, useEvents } from '../../components/discovery/useCatalog'
import { useAuth } from '../../state/AuthContext'
import { cn } from '../../components/ui'

const askAssistant = (prompt: string) => window.dispatchEvent(new CustomEvent('assistant:open', { detail: { prompt } }))

/** Încarcă o dată, fără să arunce: pe Acasă, o bucată care nu merge doar nu apare. */
function useSoft<T>(load: (() => Promise<T>) | null, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  useEffect(() => {
    if (!load) return setData(null)
    let alive = true
    load().then((d) => alive && setData(d)).catch(() => alive && setData(null))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return data
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'acum'
  if (m < 60) return `acum ${m} min`
  const h = Math.round(m / 60)
  if (h < 24) return `acum ${h} h`
  return formatDate(iso, { day: 'numeric', month: 'short' })
}

const KIND: Record<string, { label: string; color: string }> = {
  news: { label: 'Anunț', color: 'var(--color-pop-sun)' },
  sneak_peek: { label: 'În premieră', color: 'var(--color-pop-pink)' },
  listening_party: { label: 'Listening party', color: 'var(--color-pop-cyan)' },
  behind_scenes: { label: 'Din culise', color: 'var(--color-pop-coral)' },
  merch_drop: { label: 'Merch nou', color: 'var(--color-pop-lime)' },
}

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
    return [...(data ?? [])].sort((a, b) => Number(mine(b)) - Number(mine(a))).slice(0, 8)
  }, [data, planet])

  const live = useSoft<LiveStatus>(getLive, [])
  const posts = useSoft<Post[]>(user ? getFeed : null, [user?.id])
  const notes = useSoft<AppNotification[]>(user ? getNotifications : null, [user?.id])

  return (
    <div className="flex flex-col pb-4">
      <Next hero={hero} detail={heroDetail ?? null} name={user?.first_name} />

      <div className="relative z-10 mx-auto -mt-10 w-full max-w-[1200px] px-[var(--m)]">
        <QuickTiles signedIn={!!user} />
      </div>

      <div className="mx-auto mt-12 flex w-full max-w-[1200px] flex-col gap-14 px-[var(--m)] sm:mt-16 sm:gap-20">
        <div className="flex flex-col gap-4 empty:hidden">
          <RoleBand />
          <PlanetBanner />
        </div>

        <News posts={posts} notes={notes} events={data ?? []} signedIn={!!user} />

        <Now live={live} />

        <DemoNotice show={demo} />
        {error && <ErrorView message={error} />}
        {loading && !data && <Loading />}

        {upcoming.length > 0 && (
          <section aria-labelledby="seri">
            <Head id="seri" title="Serile care urmează" to="/evenimente" link="Toate evenimentele" />
            <ul className="-mx-[var(--m)] flex snap-x snap-mandatory scroll-px-[var(--m)] gap-4 overflow-x-auto px-[var(--m)] pb-2 [scrollbar-width:none]">
              {upcoming.map((e) => (
                <li key={e.slug} className="w-[82%] shrink-0 snap-start sm:w-[23rem]">
                  <EventCard event={e} className="h-full" />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="zirka" className="relative isolate grid items-center gap-6 overflow-hidden rounded-[32px] bg-surface p-6 sm:p-10 md:grid-cols-[auto_1fr]">
          <ZirkaOrb state="idle" size={120} />
          <div>
            <h2 id="zirka" className="text-[clamp(1.75rem,3vw,2.5rem)] leading-tight">Nu știi ce să faci? Întreab-o pe Zirka.</h2>
            <p className="mt-2 max-w-[52ch] text-muted">Îi spui cu vocea ce vrei. Îți găsește concertul, prietenii, apa cea mai apropiată și pune biletele în coș.</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {['Ce cântă sâmbătă seara?', 'Am 600 de lei pentru 3 zile', 'Ce am voie să aduc?'].map((q) => (
                <li key={q}>
                  <button
                    type="button"
                    onClick={() => askAssistant(q)}
                    className="min-h-11 rounded-full bg-subtle px-5 text-[15px] transition-colors hover:bg-primary hover:text-on-primary active:scale-[0.97]"
                  >
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  )
}

function Head({ id, title, to, link }: { id: string; title: string; to: string; link: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <h2 id={id} className="text-[clamp(2rem,4vw,3.25rem)] leading-none">
        {title}
      </h2>
      <Link to={to} className="group flex shrink-0 items-center gap-1.5 pb-1 text-[15px] font-semibold text-ink hover:text-primary">
        {link} <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
      </Link>
    </div>
  )
}

/* ---------------------------------------------------------------- ce urmează */

function Next({ hero, detail, name }: { hero?: EventSummary; detail: EventDetail | null; name?: string }) {
  const photo = hero ? eventPhoto(hero.slug, hero.tags) : null
  return (
    <section aria-labelledby="titlu" className="relative isolate overflow-hidden">
      {photo && (
        <img src={photo.lg} srcSet={photo.srcSet} sizes="100vw" alt="" fetchPriority="high" className="scene-img absolute inset-0 -z-10 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 -z-10 bg-black/35" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-3/4 bg-canvas" style={{ maskImage: 'linear-gradient(to top, #000 8%, transparent)' }} />
      <div className="mx-auto grid min-h-[min(78svh,760px)] max-w-[1200px] gap-8 px-[var(--m)] pt-20 pb-20 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-black/40 px-3 py-1.5 text-[14px] text-ink/90">
            <span aria-hidden="true" className="live-dot size-2 rounded-full bg-primary" />
            {name ? `Salut, ${name}! Urmează` : 'Urmează la WAVEZ'}
          </p>
          <h1 id="titlu" className="mt-4 max-w-[13ch] text-[clamp(3rem,8vw,6.5rem)] leading-[0.92] tracking-[-0.05em]">
            {hero?.title ?? 'Festivalul tău de pe plajă'}
          </h1>
          {hero && (
            <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-[17px] text-ink/90">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={17} aria-hidden="true" />
                {formatDate(hero.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapIcon size={17} aria-hidden="true" />
                {hero.location_name}
              </span>
            </p>
          )}
          <div className="mt-7 flex flex-wrap gap-2">
            <Link
              to={hero ? `/eveniment/${hero.slug}?bilete=1` : '/evenimente'}
              className="inline-flex min-h-14 items-center gap-2 rounded-full bg-primary px-7 text-base font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-[0.97]"
            >
              <Ticket size={18} aria-hidden="true" />
              {hero ? `Bilete de la ${formatRon(hero.min_price)}` : 'Vezi biletele'}
            </Link>
            {hero && (
              <Link to={`/eveniment/${hero.slug}`} className="inline-flex min-h-14 items-center rounded-full bg-black/45 px-7 text-base font-medium hover:bg-black/65">
                Vezi programul
              </Link>
            )}
          </div>
        </div>
        {hero && <Countdown event={hero} detail={detail} />}
      </div>
    </section>
  )
}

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
    <div className="w-fit">
      <p className="flex items-center gap-2 text-[14px] text-ink/85">
        <span aria-hidden="true" className="live-dot size-2 rounded-full bg-primary" />
        {wave ? `${wave.current} e în vânzare` : 'Începe în'}
      </p>
      <p className="mt-2 flex gap-4">
        {parts.map(([n, l]) => (
          <span key={l} className="text-center">
            <span className="block font-display text-[clamp(1.9rem,3.4vw,2.75rem)] leading-none font-bold tracking-[-0.04em] tabular-nums">
              {String(n).padStart(2, '0')}
            </span>
            <span className="mt-1 block text-[12px] text-ink/70">{l}</span>
          </span>
        ))}
      </p>
    </div>
  )
}

/* ---------------------------------------------------------------- scurtături */

const TILES: { to: string; label: string; icon: LucideIcon; color: string; auth?: boolean }[] = [
  { to: '/biletele-mele', label: 'Biletele mele', icon: Ticket, color: 'var(--color-pop-lime)', auth: true },
  { to: '/prieteni', label: 'Prietenii', icon: Radar, color: 'var(--color-pop-cyan)', auth: true },
  { to: '/harta', label: 'Harta', icon: MapIcon, color: 'var(--color-pop-sun)' },
  { to: '/zirka', label: 'Zirka', icon: AudioLines, color: 'var(--color-pop-pink)' },
  { to: '/portofel', label: 'Portofel', icon: Wallet, color: 'var(--color-pop-coral)', auth: true },
  { to: '/familie', label: 'Familie', icon: HeartHandshake, color: 'var(--color-pop-lime)', auth: true },
]

function QuickTiles({ signedIn }: { signedIn: boolean }) {
  return (
    <nav aria-label="Scurtături" className="rounded-[28px] bg-surface p-2">
      <ul className="grid grid-cols-3 gap-1 sm:grid-cols-6">
        {TILES.map((t) => (
          <li key={t.to}>
            <Link
              to={t.auth && !signedIn ? '/autentificare' : t.to}
              className="group flex flex-col items-center gap-2 rounded-[22px] px-2 py-4 text-center transition-colors hover:bg-subtle active:scale-[0.97]"
            >
              <span className="tile-icon !mb-0">
                <t.icon aria-hidden="true" className="size-5" />
              </span>
              <span className="text-[14px] leading-tight font-medium">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/* ---------------------------------------------------------------- noutăți */

type Item = { id: string; tag: string; color: string; title: string; who: string; img: string; to: string; at: string }

function News({ posts, notes, events, signedIn }: { posts: Post[] | null; notes: AppNotification[] | null; events: EventSummary[]; signedIn: boolean }) {
  const items: Item[] = useMemo(() => {
    const out: Item[] = []
    for (const n of (notes ?? []).filter((n) => !n.read).slice(0, 3))
      out.push({ id: `n${n.id}`, tag: 'Pentru tine', color: 'var(--color-pop-lime)', title: n.title, who: n.body, img: photoFor(n.id).sm, to: n.link || '/notificari', at: n.created_at })
    for (const p of (posts ?? []).slice(0, 6)) {
      const k = KIND[p.kind] ?? KIND.news
      out.push({ id: `p${p.id}`, tag: k.label, color: k.color, title: p.title, who: p.artist_name, img: p.media_url && !p.locked ? p.media_url : photoFor(p.id).sm, to: `/artist/${p.artist_slug}`, at: p.published_at })
    }
    if (out.length < 3)
      for (const e of events.filter((e) => e.is_featured).slice(0, 4 - out.length))
        out.push({ id: `e${e.slug}`, tag: 'Anunțat', color: 'var(--color-pop-sun)', title: e.title, who: e.location_name, img: eventPhoto(e.slug, e.tags).sm, to: `/eveniment/${e.slug}`, at: '' })
    return out.slice(0, 8)
  }, [posts, notes, events])

  return (
    <section aria-labelledby="noutati">
      <Head id="noutati" title="Noutăți" to={signedIn ? '/comunitate' : '/autentificare'} link={signedIn ? 'Toată comunitatea' : 'Urmărește artiști'} />
      {items.length === 0 ? (
        <p className="rounded-[28px] bg-surface p-6 text-muted">Încă nimic nou. Urmărește artiști și aici apar anunțurile lor.</p>
      ) : (
        <ul className="-mx-[var(--m)] flex snap-x snap-mandatory scroll-px-[var(--m)] gap-3 overflow-x-auto px-[var(--m)] pb-2 [scrollbar-width:none]">
          {items.map((it, i) => (
            <li key={it.id} className="w-[72%] shrink-0 snap-start sm:w-[17rem]">
              <Link to={it.to} className="group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-[28px] p-5">
                <img src={it.img} alt="" loading={i < 3 ? 'eager' : 'lazy'} className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-[1.2s] group-hover:scale-105" />
                <span className="absolute inset-0 -z-10 bg-black/45" />
                <span className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-canvas/80" style={{ maskImage: 'linear-gradient(to top, #000 30%, transparent)' }} />
                <span className="absolute top-4 left-4 rounded-full px-3 py-1 text-[13px] font-semibold text-on-primary" style={{ background: it.color }}>
                  {it.tag}
                </span>
                <span className="font-display text-[1.45rem] leading-[1.08] font-bold tracking-[-0.03em]">{it.title}</span>
                <span className="mt-2 text-[14px] text-ink/75">
                  {it.who}
                  {it.at && ` · ${ago(it.at)}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!signedIn && (
        <Link to="/autentificare" className="mt-3 flex items-center gap-3 rounded-[24px] bg-surface p-4 text-[15px] hover:bg-subtle">
          <Bell size={18} aria-hidden="true" className="text-primary" />
          Intră în cont și primești pe loc anunțurile artiștilor tăi.
        </Link>
      )}
    </section>
  )
}

/* ---------------------------------------------------------------- acum la festival */

const LEVEL: Record<string, { label: string; color: string }> = {
  ok: { label: 'liber', color: 'var(--color-pop-lime)' },
  busy: { label: 'aglomerat', color: 'var(--color-pop-sun)' },
  full: { label: 'plin', color: 'var(--color-pop-coral)' },
}

function Now({ live }: { live: LiveStatus | null }) {
  const alert = live?.alerts.find((a) => a.severity !== 'info') ?? live?.alerts[0]
  return (
    <section aria-labelledby="acum">
      <Head id="acum" title="Acum la festival" to="/harta" link="Vezi pe hartă" />
      <div className="grid gap-3 md:grid-cols-[17rem_1fr]">
        <div className="flex flex-col justify-between gap-6 rounded-[28px] bg-surface p-6">
          <p className="flex items-center gap-2 text-[14px] text-muted">
            <span aria-hidden="true" className="live-dot size-2 rounded-full bg-wave" /> live, pe plajă
          </p>
          <div>
            <p className="flex items-start font-display text-[5rem] leading-[0.85] font-bold tracking-[-0.06em] tabular-nums">
              {live ? Math.round(live.temperature_c) : '–'}
              <span className="mt-2 text-[2rem] text-pop-coral">°</span>
            </p>
            <p className="mt-3 text-muted">{live && live.temperature_c >= 28 ? 'E cald. Bea apă: punctele de apă sunt gratuite.' : 'Vreme bună de concert.'}</p>
          </div>
        </div>
        <div className="flex flex-col gap-5 rounded-[28px] bg-surface p-6">
          {alert && (
            <p className={cn('rounded-[20px] p-4 text-[15px]', alert.severity === 'critical' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning')}>
              <strong className="block font-semibold">{alert.title}</strong>
              {alert.body}
            </p>
          )}
          {live ? (
            <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {live.zones.slice(0, 6).map((z) => {
                const l = LEVEL[z.level] ?? LEVEL.ok
                return (
                  <li key={z.slug}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-medium">{z.name}</span>
                      <span className="shrink-0 text-[14px]" style={{ color: l.color }}>
                        {l.label}
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-subtle">
                      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(6, Math.round(z.density * 100))}%`, background: l.color }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-muted">Se încarcă starea festivalului…</p>
          )}
        </div>
      </div>
    </section>
  )
}
