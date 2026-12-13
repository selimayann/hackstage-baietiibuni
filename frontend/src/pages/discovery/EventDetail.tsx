// Owner: Robert. Task: docs/team/robert.md (3). Pagina evenimentului și selectorul de bilete.
import { ArrowLeft, CalendarDays, Clock, MapPin, Share2, ShieldAlert, ShoppingCart, Tent, Ticket } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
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
import { eventImage } from '../../components/discovery/eventPhotos'
import TicketTierCard from '../../components/discovery/TicketTierCard'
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
  // bannerul: fotografia unui artist din line-up, cu creditul sub butoane; altfel poza de atmosferă
  const image = eventImage(event)
  const photo = image.photo
  const real = event.poster_url ? undefined : image.real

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
    <div className="bg-canvas text-ink">
      <div className="relative isolate flex min-h-[100svh] items-end overflow-hidden">
        <img src={event.poster_url || photo.lg} srcSet={event.poster_url ? undefined : photo.srcSet} sizes="100vw" alt={real ? `${real.artist}, fotografie de arhivă` : ''} fetchPriority="high"
          style={real ? { objectPosition: real.focus } : undefined} className="scene-img absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-black/45" />
        <div className="relative flex w-full flex-col gap-5 px-[var(--m)] pt-20 pb-12 text-ink sm:pb-16">
          <Link to="/evenimente" className="flex w-fit items-center gap-2 rounded-full bg-canvas/70 px-4 py-2 text-[14px] text-ink hover:bg-canvas">
            <ArrowLeft size={16} aria-hidden="true" /> Toate evenimentele
          </Link>
          <div className="mt-auto flex flex-wrap gap-2 pt-24">
            {event.tags.map((t) => <span key={t} className="rounded-full bg-canvas/70 px-3 py-1 text-[13px] text-ink/90">{t}</span>)}
          </div>
          <h1 className="max-w-[16ch] text-[clamp(2.75rem,8vw,8rem)] leading-[0.9] tracking-[-0.055em]">{event.title.toLowerCase()}</h1>
          <p className="max-w-[46ch] text-lg text-ink/85 sm:text-xl">{event.short_description}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-ink/90">
            <span className="flex items-center gap-1.5"><CalendarDays size={16} aria-hidden="true" />{formatDate(event.starts_at, { weekday: 'long', day: 'numeric', month: 'long' })}{isMultiDay(event.starts_at, event.ends_at) && ` – ${formatDate(event.ends_at, { weekday: 'long', day: 'numeric', month: 'long' })}`}</span>
            <span className="flex items-center gap-1.5"><Clock size={16} aria-hidden="true" />{formatTime(event.starts_at)} – {formatTime(event.ends_at)}</span>
            <Link to={`/locatie/${event.location_slug}`} className="flex items-center gap-1.5 underline-offset-2 hover:underline"><MapPin size={16} aria-hidden="true" />{event.location_name}</Link>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button type="button" disabled={allSoldOut} onClick={() => ticketsRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="flex min-h-14 items-center gap-2 rounded-full bg-primary px-8 text-base font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-60">
              <Ticket size={18} aria-hidden="true" /> {allSoldOut ? 'Sold out' : `Bilete de la ${formatRon(minPrice)}`}
            </button>
            <button type="button" onClick={share} className="flex min-h-14 items-center gap-2 rounded-full bg-canvas/70 px-6 text-[15px] font-medium hover:bg-canvas">
              <Share2 size={16} aria-hidden="true" /> {shared ? 'Link copiat!' : 'Distribuie'}
            </button>
          </div>
          {real && (
            // licențele CC BY și CC BY-SA cer autorul și licența lângă imagine; spunem și că poza nu e de la acest eveniment
            <p className="max-w-[70ch] text-[12px] leading-snug text-ink/70">
              Fotografie de arhivă cu {real.artist}, nu de la acest eveniment. Foto: {real.author},{' '}
              <a href={real.licenseUrl} target="_blank" rel="noopener noreferrer license" className="underline underline-offset-2 hover:text-ink">{real.license}</a>,{' '}
              <a href={real.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">Wikimedia Commons</a>.
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-16 px-[var(--m)] py-16 lg:grid-cols-[1fr_400px] lg:gap-20">
        <div className="min-w-0 space-y-24">
          <DemoNotice show={demo} />
          <section aria-labelledby="despre">
            <h2 id="despre" className="mb-6 text-[clamp(2rem,3.6vw,3.25rem)] leading-none tracking-[-0.045em] text-ink">Despre eveniment</h2>
            <div className="max-w-[62ch] space-y-4 text-[17px] leading-relaxed text-ink/85">
              {toParagraphs(event.description).map((t, i) => <p key={i}>{t}</p>)}
            </div>
          </section>

          {event.artists.length > 0 && (
            <section aria-labelledby="artisti">
              <h2 id="artisti" className="mb-6 text-[clamp(2rem,3.6vw,3.25rem)] leading-none tracking-[-0.045em] text-ink">Artiști</h2>
              <p className="font-display text-[clamp(2rem,4vw,3.75rem)] leading-[1.05] tracking-[-0.05em]">
                {event.artists.map((a, i) => (
                  <Fragment key={a.slug}>
                    {i > 0 && ' '}
                    <span className="whitespace-nowrap">
                      {/* bulina la fiecare artist, și la primul, ca lista să arate la fel pe toate rândurile */}
                      <span aria-hidden="true" className="mr-2.5 inline-block size-[0.16em] rounded-full bg-wave align-middle" />
                      <Link to={`/artist/${a.slug}`} className="group mr-2.5 inline-flex items-baseline gap-2 hover:text-primary">
                        {a.name}
                        {a.genres?.[0] && <span className="font-sans text-[13px] tracking-normal text-muted group-hover:text-primary">{a.genres[0]}</span>}
                      </Link>
                    </span>
                  </Fragment>
                ))}
              </p>
            </section>
          )}

          {event.happenings.length > 0 && (
            <section aria-labelledby="program">
              <h2 id="program" className="mb-6 text-[clamp(2rem,3.6vw,3.25rem)] leading-none tracking-[-0.045em] text-ink">Program</h2>
              <Program event={event} />
            </section>
          )}

          <section ref={ticketsRef} id="bilete" aria-labelledby="bilete-h" className="scroll-mt-4">
            <h2 id="bilete-h" className="mb-6 text-[clamp(2rem,3.6vw,3.25rem)] leading-none tracking-[-0.045em] text-ink">Bilete</h2>
            <p className="mb-4 text-sm text-muted">Prețurile includ toate comisioanele. Apasă „Ce include prețul” ca să vezi defalcarea.</p>
            <TicketSelector event={event} />
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-4 lg:self-start">
          {(event.rules.length > 0 || event.age_policy) && (
            <section aria-labelledby="reguli" className="rounded-[28px] bg-surface p-6">
              <h2 id="reguli" className="mb-3 flex items-center gap-2 font-bold text-ink"><ShieldAlert size={18} aria-hidden="true" /> Reguli de acces</h2>
              {event.age_policy && <p className="mb-3 rounded-lg bg-primary/10 p-3 text-sm text-warning">{event.age_policy}</p>}
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                {event.rules.map((r) => <li key={r}>{r}</li>)}
              </ul>
              <Link to="/intrebari-frecvente" className="mt-3 inline-block text-sm text-price underline">Întrebări frecvente</Link>
            </section>
          )}
          <section className="rounded-[28px] bg-surface p-6">
            <h2 className="mb-2 font-bold text-ink">Locație</h2>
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
  return (
    <div className="space-y-8">
      {byDay.map(([day, list]) => (
        <div key={day}>
          {byDay.length > 1 && <h3 className="mb-4 font-display text-2xl tracking-[-0.035em] text-ink">{day}</h3>}
          <ol className="flex flex-col gap-1">
            {list.map((h) => (
              <li key={h.title + h.starts_at} className="group grid grid-cols-[7.5rem_1fr] items-baseline gap-4 rounded-[20px] px-4 py-4 transition-colors hover:bg-surface sm:grid-cols-[9rem_1fr]">
                                <p className="font-display text-lg tracking-[-0.04em] tabular-nums text-muted group-hover:text-primary">{formatTime(h.starts_at)} – {formatTime(h.ends_at)}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-xl font-semibold tracking-tight text-ink">{h.title}</span>
                  {h.stage && <span className="text-[14px] text-muted">{h.stage}</span>}
                </p>
              </li>
            ))}
          </ol>
        </div>
      ))}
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
            <Link to="/cazare" className="mt-3 inline-block rounded-full bg-primary px-5 py-2.5 text-sm font-black text-on-primary hover:bg-primary-hover">Vezi opțiunile de camping</Link>
          </div>
        ) : (
          <>
            {current.id === 'day' && days.length > 1 && (
              <fieldset className="mb-4">
                <legend className="mb-2 text-sm font-medium text-muted">Alege ziua</legend>
                <div className="flex flex-wrap gap-2">
                  {days.map((d) => (
                    <label key={d} className={`cursor-pointer rounded-xl border px-4 py-2 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${day === d ? 'border-primary bg-primary text-on-primary font-semibold' : 'border-line-strong text-muted hover:bg-surface'}`}>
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
        <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-raised px-4 py-4 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.6)] sm:mx-0 sm:rounded-2xl sm:border">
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
              className="flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-black text-on-primary shadow hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60">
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
