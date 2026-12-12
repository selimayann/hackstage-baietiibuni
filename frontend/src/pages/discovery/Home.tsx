// Owner: Robert (copie de design). Acasă, ca ecranul de start al unei aplicații de festival:
// sus ce urmează pentru tine, imediat dedesubt noutățile și ce se întâmplă acum, apoi scurtăturile și serile.
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Bell,
  CalendarDays,
  HeartHandshake,
  Map as MapIcon,
  Megaphone,
  Radar,
  Thermometer,
  Ticket,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { getFeed, getLive, getNotifications } from '../../api/client'
import type { AppNotification, EventDetail, EventSummary, LiveStatus, Post } from '../../api/types'
import RoleBand from '../../components/layout/RoleBand'
import PlanetBanner from '../../components/hud/PlanetBanner'
import { PLANET_EVENT, chosenPlanet } from '../../components/hud/people'
import EventCard from '../../components/discovery/EventCard'
import { formatDate, formatRon, toDayKey } from '../../components/discovery/format'
import { eventPhoto } from '../../components/discovery/photos'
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
    <div className="mx-auto flex max-w-[1200px] flex-col gap-10 px-[var(--m)] pt-4 pb-4 sm:gap-14 sm:pt-6">
      <Next hero={hero} detail={heroDetail ?? null} name={user?.first_name} />

      <QuickTiles signedIn={!!user} />

      <div className="-mt-4 flex flex-col gap-4 empty:hidden">
        <RoleBand />
        <PlanetBanner />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <News posts={posts} notes={notes} events={data ?? []} signedIn={!!user} />
        <Now live={live} />
      </div>

      <DemoNotice show={demo} />
      {error && <ErrorView message={error} />}
      {loading && !data && <Loading />}

      {upcoming.length > 0 && (
        <section aria-labelledby="seri">
          <div className="mb-5 flex items-end justify-between gap-4">
            <h2 id="seri" className="text-[clamp(1.75rem,3vw,2.5rem)] leading-none">Serile care urmează</h2>
            <Link to="/evenimente" className="flex shrink-0 items-center gap-1.5 text-[15px] font-semibold text-wave hover:text-ink">
              Toate <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <ul className="-mx-[var(--m)] flex snap-x snap-mandatory gap-3 overflow-x-auto px-[var(--m)] pb-2 [scrollbar-width:none]">
            {upcoming.map((e) => (
              <li key={e.slug} className="w-[78%] shrink-0 snap-start sm:w-[19rem]">
                <EventCard event={e} className="h-full" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="zirka" className="grid gap-5 rounded-[28px] bg-surface p-6 sm:p-8 md:grid-cols-[auto_1fr] md:items-center">
        <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-wave text-on-primary">
          <AudioLines className="size-7" />
        </span>
        <div>
          <h2 id="zirka" className="text-[clamp(1.5rem,2.4vw,2rem)] leading-tight">Întreab-o pe Zirka orice</h2>
          <p className="mt-1 text-muted">Îi spui ce vrei, cu vocea sau în scris. Îți face planul și îl pune în coș.</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {['Ce cântă sâmbătă seara?', 'Am 600 de lei pentru 3 zile', 'Ce am voie să aduc?'].map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => askAssistant(p)}
                  className="min-h-10 rounded-full bg-subtle px-4 text-[15px] transition-colors hover:bg-primary hover:text-on-primary active:scale-[0.97]"
                >
                  {p}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}

/* ---------------------------------------------------------------- ce urmează */

function Next({ hero, detail, name }: { hero?: EventSummary; detail: EventDetail | null; name?: string }) {
  const photo = hero ? eventPhoto(hero.slug, hero.tags) : null
  return (
    <section aria-labelledby="titlu" className="relative isolate overflow-hidden rounded-[32px] bg-surface">
      {photo && (
        <img src={photo.lg} srcSet={photo.srcSet} sizes="(min-width: 1200px) 1200px, 100vw" alt="" fetchPriority="high" className="scene-img absolute inset-0 -z-10 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 -z-10 bg-black/50" />
      <div className="grid min-h-[26rem] gap-8 p-6 sm:p-10 md:grid-cols-[1fr_auto] md:items-end">
        <div className="flex flex-col justify-end">
          <p className="text-[15px] font-medium text-ink/85">{name ? `Salut, ${name}! Urmează:` : 'Vara asta, la WAVEZ'}</p>
          <h1 id="titlu" className="mt-2 max-w-[15ch] text-[clamp(2.5rem,6.5vw,5rem)] leading-[0.95]">
            {hero?.title ?? 'Festivalul tău de pe plajă'}
          </h1>
          {hero && (
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[16px] text-ink/90">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={16} aria-hidden="true" />
                {formatDate(hero.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapIcon size={16} aria-hidden="true" />
                {hero.location_name}
              </span>
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            <Link
              to={hero ? `/eveniment/${hero.slug}?bilete=1` : '/evenimente'}
              className="inline-flex min-h-13 items-center gap-2 rounded-full bg-primary px-6 text-base font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-[0.97]"
            >
              <Ticket size={18} aria-hidden="true" />
              {hero ? `Bilete de la ${formatRon(hero.min_price)}` : 'Vezi biletele'}
            </Link>
            {hero && (
              <Link to={`/eveniment/${hero.slug}`} className="inline-flex min-h-13 items-center rounded-full bg-black/45 px-6 text-base font-medium hover:bg-black/60">
                Programul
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
    <div className="w-fit rounded-[24px] bg-black/55 p-4 sm:p-5">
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
    <nav aria-label="Scurtături">
      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {TILES.map((t) => (
          <li key={t.to}>
            <Link
              to={t.auth && !signedIn ? '/autentificare' : t.to}
              className="tile tile-sm group"
              style={{ '--tile': t.color } as CSSProperties}
            >
              <span className="tile-icon">
                <t.icon aria-hidden="true" className="size-5" />
              </span>
              <span className="mt-auto block text-[15px] leading-tight font-semibold">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/* ---------------------------------------------------------------- noutăți */

type Item = { id: string; tag: string; color: string; title: string; body: string; to: string; at: string }

function News({ posts, notes, events, signedIn }: { posts: Post[] | null; notes: AppNotification[] | null; events: EventSummary[]; signedIn: boolean }) {
  const items: Item[] = useMemo(() => {
    const out: Item[] = []
    for (const n of (notes ?? []).filter((n) => !n.read).slice(0, 3))
      out.push({ id: `n${n.id}`, tag: 'Pentru tine', color: 'var(--color-pop-lime)', title: n.title, body: n.body, to: n.link || '/notificari', at: n.created_at })
    for (const p of (posts ?? []).slice(0, 6)) {
      const k = KIND[p.kind] ?? KIND.news
      out.push({ id: `p${p.id}`, tag: `${k.label} · ${p.artist_name}`, color: k.color, title: p.title, body: p.locked ? 'Doar pentru abonați, deocamdată.' : p.body, to: `/artist/${p.artist_slug}`, at: p.published_at })
    }
    if (out.length < 3)
      for (const e of events.filter((e) => e.is_featured).slice(0, 4 - out.length))
        out.push({ id: `e${e.slug}`, tag: 'Anunțat', color: 'var(--color-pop-sun)', title: e.title, body: e.short_description, to: `/eveniment/${e.slug}`, at: '' })
    return out.slice(0, 6)
  }, [posts, notes, events])

  return (
    <section aria-labelledby="noutati" className="rounded-[28px] bg-surface p-5 sm:p-7">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="noutati" className="flex items-center gap-2.5 text-[clamp(1.5rem,2.4vw,2rem)] leading-none">
          <Megaphone aria-hidden="true" className="size-6 text-pop-sun" /> Noutăți
        </h2>
        <Link to={signedIn ? '/comunitate' : '/autentificare'} className="flex shrink-0 items-center gap-1.5 text-[15px] font-semibold text-wave hover:text-ink">
          {signedIn ? 'Toate' : 'Urmărește artiști'} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-muted">Încă nimic nou. Urmărește artiști și aici apar anunțurile lor.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.map((it) => (
            <li key={it.id}>
              <Link to={it.to} className="group grid grid-cols-[auto_1fr_auto] items-start gap-4 rounded-[20px] p-3 transition-colors hover:bg-subtle">
                <span aria-hidden="true" className="mt-1.5 size-2.5 rounded-full" style={{ background: it.color }} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium" style={{ color: it.color }}>
                    {it.tag}
                  </span>
                  <span className="mt-0.5 block font-semibold leading-snug">{it.title}</span>
                  <span className="mt-0.5 line-clamp-1 block text-[14px] text-muted">{it.body}</span>
                </span>
                <span className="flex flex-col items-end gap-2 text-[13px] text-faint">
                  {it.at && ago(it.at)}
                  <ArrowUpRight size={16} aria-hidden="true" className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!signedIn && (
        <Link to="/autentificare" className="mt-3 flex items-center gap-2 rounded-[20px] bg-subtle p-4 text-[15px] hover:bg-line-strong">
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
    <section aria-labelledby="acum" className="flex flex-col rounded-[28px] bg-surface p-5 sm:p-7">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id="acum" className="flex items-center gap-2.5 text-[clamp(1.5rem,2.4vw,2rem)] leading-none">
          <span aria-hidden="true" className="live-dot size-2.5 rounded-full bg-wave" /> Acum
        </h2>
        {live && (
          <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-3 py-1 text-[14px]">
            <Thermometer size={15} aria-hidden="true" className="text-pop-coral" />
            {Math.round(live.temperature_c)}°C
          </span>
        )}
      </div>
      {alert && (
        <p className={cn('mb-3 rounded-[20px] p-4 text-[14px]', alert.severity === 'critical' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning')}>
          <strong className="block font-semibold">{alert.title}</strong>
          {alert.body}
        </p>
      )}
      {live ? (
        <ul className="flex flex-col gap-3">
          {live.zones.slice(0, 5).map((z) => {
            const l = LEVEL[z.level] ?? LEVEL.ok
            return (
              <li key={z.slug}>
                <div className="flex items-baseline justify-between gap-3 text-[15px]">
                  <span className="truncate">{z.name}</span>
                  <span className="shrink-0 text-[13px]" style={{ color: l.color }}>
                    {l.label}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-subtle">
                  <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(6, Math.round(z.density * 100))}%`, background: l.color }} />
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-muted">Se încarcă starea festivalului…</p>
      )}
      <Link to="/harta" className="mt-auto flex items-center gap-1.5 pt-5 text-[15px] font-semibold text-wave hover:text-ink">
        Vezi pe hartă <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  )
}
