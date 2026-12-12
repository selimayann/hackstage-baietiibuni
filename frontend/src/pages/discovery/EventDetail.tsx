// Owner: Robert. Task: docs/team/robert.md (3). Pagina evenimentului și selectorul de bilete.
import { ArrowLeft, CalendarDays, Clock, MapPin, Share2, ShieldAlert, ShoppingCart, Tent, Ticket } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getPresale } from '../../api/client'
import type { EventDetail as EventDetailT, Presale, Product } from '../../api/types'
import { useLoad } from '../../components/community/useCommunity'
import PresaleBand from '../../components/discovery/PresaleBand'
import { presaleActive } from '../../components/discovery/presale'
import { useAuth } from '../../state/AuthContext'
import { PriceBreakdown } from '../../components/ui'
import { eventDays, formatDate, formatDayLong, formatRon, formatTime, isMultiDay, toParagraphs } from '../../components/discovery/format'
import { DemoNotice, ErrorView, Loading } from '../../components/discovery/StateViews'
import { eventPhoto } from '../../components/discovery/photos'
import TicketTierCard from '../../components/discovery/TicketTierCard'
import PosterArt from '../../components/discovery/PosterArt'
import '../../components/discovery/type.css'
import { useEvent } from '../../components/discovery/useCatalog'
import { useCart } from '../../state/CartContext'

export default function EventDetail() {
  const { slug } = useParams()
  const { data: event, loading, error, demo } = useEvent(slug)

  if (loading) return <div className="min-h-[70vh] bg-canvas text-ink"><Loading /></div>
  if (error || !event)
    return (
      <section className="min-h-[70vh] bg-canvas px-4 py-10 text-ink"><div className="mx-auto max-w-3xl">
        <ErrorView message={error ?? 'Evenimentul nu există.'} />
        <Link to="/evenimente" className="mt-4 inline-block text-price underline">Înapoi la evenimente</Link>
      </div></section>
    )
  return <EventView event={event} demo={demo} />
}

function EventView({ event, demo }: { event: EventDetailT; demo: boolean }) {
  const [params] = useSearchParams()
  const ticketsRef = useRef<HTMLElement>(null)
  const [shared, setShared] = useState(false)
  const minPrice = event.products.length ? Math.min(...event.products.map((p) => p.price_total)) : event.min_price
  const allSoldOut = event.products.length > 0 && event.products.every((p) => p.sold_out)

  // ca la original, ?bilete=1 deschide direct selectorul
  useEffect(() => {
    if (params.get('bilete')) ticketsRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [params])

  const share = async () => {
    const url = window.location.href.split('?')[0]
    try {
      if (navigator.share) await navigator.share({ title: event.title, text: event.short_description, url })
      else {
        await navigator.clipboard.writeText(url)
        setShared(true)
        setTimeout(() => setShared(false), 2000)
      }
    } catch {
      /* utilizatorul a închis dialogul */
    }
  }

  return (
    <div className="wz bg-canvas text-ink">
     <div className="px-2 pt-[4.5rem] sm:px-4">
      <div className="relative isolate flex min-h-[62vh] items-end overflow-hidden rounded-[1.75rem] ring-1 ring-white/10 sm:rounded-[2.25rem]">
        <img src={event.poster_url || eventPhoto(event.slug, event.tags).lg} srcSet={event.poster_url ? undefined : eventPhoto(event.slug, event.tags).srcSet} sizes="100vw" alt="" fetchPriority="high" className="v-kenburns absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-canvas via-canvas/60 to-canvas/20" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-canvas/70 to-transparent" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_60%_at_85%_0%,rgb(124_58_237/0.3),transparent_70%),radial-gradient(ellipse_80%_50%_at_15%_100%,rgb(236_72_153/0.22),transparent_70%)]" />
        <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 pb-10 pt-6 text-ink sm:px-10 sm:pt-10">
          <Link to="/evenimente" className="flex min-h-11 w-fit items-center gap-1.5 rounded-full bg-canvas/40 px-4 text-sm font-medium text-ink/90 backdrop-blur hover:bg-canvas/70">
            <ArrowLeft size={16} aria-hidden="true" /> Toate evenimentele
          </Link>
          <div className="mt-auto flex flex-wrap gap-2 pt-24">
            {event.tags.map((t) => <span key={t} className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur">{t}</span>)}
          </div>
          <h1 className="v-rise max-w-4xl text-4xl sm:text-6xl lg:text-7xl"><span>{event.title}</span></h1>
          <p className="v-fade-in max-w-2xl text-lg text-ink/85">{event.short_description}</p>
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="flex items-center gap-1.5 rounded-full bg-canvas/50 px-3.5 py-2 backdrop-blur"><CalendarDays size={16} aria-hidden="true" />{formatDate(event.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}{isMultiDay(event.starts_at, event.ends_at) && ` – ${formatDate(event.ends_at, { weekday: 'long', day: 'numeric', month: 'long' })}`}</span>
            <span className="flex items-center gap-1.5 rounded-full bg-canvas/50 px-3.5 py-2 backdrop-blur"><Clock size={16} aria-hidden="true" />{formatTime(event.starts_at)} – {formatTime(event.ends_at)}</span>
            <Link to={`/locatie/${event.location_slug}`} className="flex items-center gap-1.5 rounded-full bg-canvas/50 px-3.5 py-2 backdrop-blur hover:bg-canvas/80"><MapPin size={16} aria-hidden="true" />{event.location_name}</Link>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button type="button" disabled={allSoldOut} onClick={() => ticketsRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="flex min-h-12 items-center gap-2 rounded-full bg-primary px-7 font-bold text-on-primary shadow-[0_10px_30px_-10px_var(--color-primary)] transition hover:-translate-y-0.5 hover:bg-primary-hover disabled:opacity-60">
              <Ticket size={18} aria-hidden="true" /> {allSoldOut ? 'Sold out' : `Bilete de la ${formatRon(minPrice)}`}
            </button>
            <button type="button" onClick={share} className="flex min-h-12 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 font-semibold backdrop-blur transition hover:bg-white hover:text-canvas">
              <Share2 size={16} aria-hidden="true" /> {shared ? 'Link copiat!' : 'Distribuie'}
            </button>
          </div>
        </div>
      </div>
     </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1fr_400px] lg:gap-14">
        <div className="min-w-0 space-y-10">
          <DemoNotice show={demo} />
          <section aria-labelledby="despre">
            <h2 id="despre" className="mb-3 text-3xl sm:text-4xl">Despre eveniment</h2>
            <div className="space-y-3 leading-relaxed text-muted">
              {toParagraphs(event.description).map((t, i) => <p key={i}>{t}</p>)}
            </div>
          </section>

          {event.artists.length > 0 && (
            <section aria-labelledby="artisti">
              <h2 id="artisti" className="mb-4 text-3xl sm:text-4xl">Artiști</h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {event.artists.map((a) => (
                  <li key={a.slug}>
                    <Link to={`/artist/${a.slug}`} className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-primary/60 hover:bg-white/[0.06]">
                      <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-full text-lg font-extrabold" aria-hidden="true">
                        <PosterArt seed={a.slug} className="absolute inset-0 h-full w-full" /><span className="relative">{a.name[0]}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-bold group-hover:text-price">{a.name}</span>
                        {a.genres?.[0] && <span className="block text-sm text-muted">{a.genres.slice(0, 2).join(' · ')}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {event.happenings.length > 0 && (
            <section aria-labelledby="program">
              <h2 id="program" className="mb-4 text-3xl sm:text-4xl">Program</h2>
              <Program event={event} />
            </section>
          )}

        </div>

        {/* biletele, sus în dreapta (pe telefon, imediat după banner): acțiunea principală nu stă la capătul paginii */}
        <aside className="order-first space-y-6 lg:order-none lg:sticky lg:top-24 lg:self-start">
          <section ref={ticketsRef} id="bilete" aria-labelledby="bilete-h" className="scroll-mt-24 rounded-[1.75rem] border border-white/10 bg-white/[0.03] p-4 sm:p-5">
            <h2 id="bilete-h" className="text-2xl sm:text-3xl">Bilete</h2>
            <p className="mb-4 mt-1 text-sm text-muted">Prețul afișat e prețul final, cu toate comisioanele.</p>
            <TicketSelector event={event} />
          </section>

          {(event.rules.length > 0 || event.age_policy) && (
            <section aria-labelledby="reguli" className="rounded-[1.75rem] border border-white/10 bg-white/[0.03] p-5">
              <h3 id="reguli" className="mb-3 flex items-center gap-2 font-bold text-ink"><ShieldAlert size={18} aria-hidden="true" /> Reguli de acces</h3>
              {event.age_policy && <p className="mb-3 rounded-lg bg-primary/10 p-3 text-sm text-warning">{event.age_policy}</p>}
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                {event.rules.map((r) => <li key={r}>{r}</li>)}
              </ul>
              <Link to="/intrebari-frecvente" className="mt-3 inline-block text-sm text-price underline">Întrebări frecvente</Link>
            </section>
          )}
          <section className="rounded-[1.75rem] border border-white/10 bg-white/[0.03] p-5">
            <h3 className="mb-2 font-bold text-ink">Locație</h3>
            <p className="text-sm text-muted">{event.location_name}</p>
            <div className="mt-3 flex gap-3 text-sm">
              <Link to={`/locatie/${event.location_slug}`} className="text-price underline">Despre locație</Link>
              <Link to="/harta" className="text-price underline">Vezi pe hartă</Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}

function Program({ event }: { event: EventDetailT }) {
  const byDay = useMemo(() => {
    const m = new Map<string, EventDetailT['happenings']>()
    for (const h of [...event.happenings].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
      // după miezul nopții, setul aparține încă de seara precedentă
      const d = new Date(h.starts_at)
      if (d.getHours() < 8) d.setDate(d.getDate() - 1)
      const k = formatDate(d.toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })
      m.set(k, [...(m.get(k) ?? []), h])
    }
    return [...m]
  }, [event.happenings])
  const [day, setDay] = useState(0)
  const [label, list] = byDay[Math.min(day, byDay.length - 1)] ?? ['', []]
  return (
    <div>
      {byDay.length > 1 && (
        <div role="tablist" aria-label="Ziua" className="-mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1">
          {byDay.map(([d], i) => (
            <button key={d} type="button" role="tab" aria-selected={i === day} onClick={() => setDay(i)}
              className={`min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold capitalize transition ${i === day ? 'bg-ink text-canvas' : 'border border-white/15 text-muted hover:border-white/40 hover:text-ink'}`}>
              {d}
            </button>
          ))}
        </div>
      )}
      <ol role="tabpanel" aria-label={label} className="divide-y divide-white/[0.06] overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/[0.03]">
        {list.map((h) => (
          <li key={h.title + h.starts_at} className="flex items-center gap-4 px-4 py-4 sm:px-5">
            <span className="w-24 shrink-0 font-mono text-sm tabular-nums text-muted">{formatTime(h.starts_at)}<span className="text-muted/60"> – {formatTime(h.ends_at)}</span></span>
            <span className="min-w-0 flex-1 truncate text-lg font-bold tracking-tight">{h.title}</span>
            {h.stage && <span className="hidden shrink-0 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-semibold text-muted sm:inline">{h.stage}</span>}
          </li>
        ))}
      </ol>
    </div>
  )
}

type Tab = 'day' | 'pass' | 'camping'

function TicketSelector({ event }: { event: EventDetailT }) {
  const { addItem } = useCart()
  const nav = useNavigate()
  const { user } = useAuth()
  // `eligible` depinde de cont: cerem din nou după login/logout. 404 = evenimentul nu are presale.
  const presale = useLoad<Presale>(() => getPresale(event.slug), [event.slug, user?.id])
  const blocked = presaleActive(presale.data) && !presale.data.eligible
  const [qty, setQty] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const days = useMemo(() => eventDays(event.starts_at, event.ends_at), [event.starts_at, event.ends_at])
  const [day, setDay] = useState(days[0])

  const dayProducts = event.products.filter((p) => p.needs_selection === 'day')
  const otherProducts = event.products.filter((p) => p.needs_selection !== 'day' && p.kind !== 'camping')
  const tabs: { id: Tab; label: string; products: Product[] }[] = [
    ...(dayProducts.length ? [{ id: 'day' as const, label: 'Bilete de o zi', products: dayProducts }] : []),
    ...(otherProducts.length ? [{ id: 'pass' as const, label: dayProducts.length ? 'Abonamente' : 'Bilete', products: otherProducts }] : []),
    { id: 'camping', label: 'Camping', products: [] },
  ]
  const [tab, setTab] = useState<Tab>(tabs[0].id)
  const current = tabs.find((t) => t.id === tab) ?? tabs[0]

  const chosen = event.products.filter((p) => (qty[p.sku] ?? 0) > 0)
  const count = chosen.reduce((n, p) => n + qty[p.sku], 0)
  const total = chosen.reduce((s, p) => s + p.price_total * qty[p.sku], 0)
  const needsDay = chosen.some((p) => p.needs_selection === 'day')

  const add = async () => {
    setBusy(true)
    setErr(null)
    try {
      for (const p of chosen) {
        await addItem(p.sku, qty[p.sku], p.needs_selection === 'day' ? { day } : undefined)
      }
      nav('/cos')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Nu am putut adăuga în coș.')
    } finally {
      setBusy(false)
    }
  }

  if (event.products.length === 0) return <p className="text-muted">Biletele nu sunt încă puse în vânzare.</p>

  return (
    <div>
      <PresaleBand presale={presale.data} />
      <div role="tablist" aria-label="Tip de bilet" className="mb-4 flex gap-1 rounded-full bg-subtle p-1">
        {tabs.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} id={`tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition ${tab === t.id ? 'bg-white text-on-primary shadow' : 'text-muted hover:text-ink'}`}>
            {t.id === 'camping' && <Tent size={15} aria-hidden="true" />} {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${current.id}`} aria-labelledby={`tab-${current.id}`}>
        {current.id === 'camping' ? (
          <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center">
            <Tent className="mx-auto mb-2 text-muted" size={28} aria-hidden="true" />
            <p className="text-muted">Corturi și căsuțe, cu disponibilitate pe nopți, în același coș cu biletele.</p>
            <Link to="/cazare" className="mt-3 inline-block rounded-full bg-primary px-5 py-2.5 text-sm font-black uppercase text-on-primary hover:bg-primary-hover">Vezi opțiunile de camping</Link>
          </div>
        ) : (
          <>
            {current.id === 'day' && days.length > 1 && (
              <fieldset className="mb-4">
                <legend className="mb-2 text-sm font-medium text-muted">Alege ziua</legend>
                <div className="flex flex-wrap gap-2">
                  {days.map((d) => (
                    <label key={d} className={`cursor-pointer rounded-xl border px-4 py-2 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${day === d ? 'border-primary bg-primary/10 font-semibold text-warning' : 'border-line-strong text-muted hover:bg-surface'}`}>
                      <input type="radio" name="zi" value={d} checked={day === d} onChange={() => setDay(d)} className="sr-only" />
                      {formatDate(`${d}T12:00:00`, { weekday: 'short', day: 'numeric', month: 'short' })}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="space-y-3">
              {current.products.map((p) => (
                <TicketTierCard key={p.sku} product={p} qty={qty[p.sku] ?? 0} onQty={(n) => setQty((q) => ({ ...q, [p.sku]: n }))} />
              ))}
            </div>
          </>
        )}
      </div>

      {count > 0 && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-raised/95 px-4 py-4 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.6)] backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
          <details className="mb-3 text-sm">
            <summary className="cursor-pointer text-muted">
              {count} {count === 1 ? 'bilet' : 'bilete'}{needsDay && ` · ${formatDayLong(`${day}T12:00:00`)}`} · vezi defalcarea
            </summary>
            <div className="mt-3 space-y-3">
              {chosen.map((p) => (
                <div key={p.sku}>
                  <p className="mb-1 font-medium text-ink">{p.name}</p>
                  <PriceBreakdown base={p.base_price} fees={p.fees} qty={qty[p.sku]} />
                </div>
              ))}
            </div>
          </details>
          <div className="flex items-center justify-between gap-4">
            <div aria-live="polite">
              <p className="text-2xl font-bold text-ink">{formatRon(total)}</p>
              <p className="text-xs text-success">total final, fără taxe surpriză în coș</p>
            </div>
            <button type="button" onClick={add} disabled={busy || blocked} aria-describedby={blocked ? 'presale-motiv' : undefined}
              className="flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-black uppercase tracking-wide text-on-primary shadow hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60">
              <ShoppingCart size={18} aria-hidden="true" /> {busy ? 'Se adaugă…' : 'Adaugă în coș'}
            </button>
          </div>
          {blocked && (
            <p id="presale-motiv" className="mt-2 text-sm text-warning">
              {presale.data?.reason} <Link to="/presale" className="font-bold text-link underline">Cum intri în presale</Link>
            </p>
          )}
          {err && <p className="mt-2 text-sm text-danger" role="alert">{err}</p>}
        </div>
      )}
    </div>
  )
}
