// Owner: Alex. Issue #219: coșul care aduce bani.
// CartAddOns: cu bilete în coș, oferă autobuzul din ziua evenimentului (un tap) și cazarea.
// EmptyCartSuggestions: coșul gol arată evenimentele care urmează, cu buton direct.
import { BedDouble, Bus, CalendarDays, Check, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getEvent, getEvents, getLodging, getTrips } from '../../api/client'
import type { CartItem, EventSummary, TransportTrip } from '../../api/types'
import { useCart } from '../../state/CartContext'
import { Button, Card, Spinner } from '../ui'
import { formatRon } from './format'

const time = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest' })
const day = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', timeZone: 'Europe/Bucharest' })

/** Cel mai ieftin autobuz spre festival din ziua evenimentului, care ajunge înainte de început. */
function pickTrip(trips: TransportTrip[], startsAt: string): TransportTrip | undefined {
  const start = new Date(startsAt).getTime()
  return trips
    .filter((t) => t.to === 'stațiune' && t.seats_left > 0 && new Date(t.arrives_at).getTime() <= start)
    .sort((a, b) => a.product.price_total - b.product.price_total || b.departs_at.localeCompare(a.departs_at))[0]
}

export function CartAddOns({ items }: { items: CartItem[] }) {
  const { addItem, loading } = useCart()
  const ticket = items.find((i) => (i.kind === 'ticket' || i.kind === 'pass' || i.kind === 'package') && i.event_slug)
  const hasTransport = items.some((i) => i.kind === 'transport')
  const hasStay = items.some((i) => i.kind === 'camping')
  const [eventDay, setEventDay] = useState<string>()
  const [trip, setTrip] = useState<TransportTrip>()
  const [stayFrom, setStayFrom] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (!ticket?.event_slug || hasTransport) return
    let live = true
    getEvent(ticket.event_slug)
      .then(async (ev) => {
        const date = ev.starts_at.slice(0, 10)
        const trips = await getTrips({ date })
        if (!live) return
        setEventDay(day.format(new Date(ev.starts_at)))
        setTrip(pickTrip(trips, ev.starts_at))
      })
      .catch(() => {}) // fără sugestie dacă nu se încarcă: coșul merge oricum
    return () => {
      live = false
    }
  }, [ticket?.event_slug, hasTransport])

  useEffect(() => {
    if (!ticket || hasStay) return
    let live = true
    getLodging()
      .then((l) => live && l.length > 0 && setStayFrom(Math.min(...l.map((x) => x.price_from))))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [ticket, hasStay])

  if (!ticket || (hasTransport && hasStay) || (!trip && stayFrom === undefined)) return null

  const addTrip = async () => {
    if (!trip) return
    setBusy(true)
    setMsg(null)
    try {
      await addItem(trip.product.sku, 1, trip.selection)
      setMsg({ ok: true, text: `Am pus în coș autobuzul din ${trip.from}.` })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Nu am putut adăuga autobuzul.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section" aria-labelledby="addons-h" className="space-y-3">
      <h2 id="addons-h" className="text-xl text-ink">
        Completează-ți ziua{eventDay ? `, ${eventDay}` : ''}
      </h2>
      <ul className="space-y-2">
        {trip && !hasTransport && (
          <li className="flex flex-wrap items-center gap-3 rounded-2xl bg-raised p-3 ring-1 ring-inset ring-line">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-primary">
              <Bus className="size-5" aria-hidden />
            </span>
            <span className="min-w-[11rem] flex-1 text-sm">
              <span className="block font-semibold text-ink">
                Autobuz din {trip.from}, {time.format(new Date(trip.departs_at))}
              </span>
              <span className="text-muted">
                <strong className="tabular-nums text-price">{formatRon(trip.product.price_total)}</strong> · ajungi la {time.format(new Date(trip.arrives_at))} ·{' '}
                <Link to="/transport" className="link">
                  alte curse
                </Link>
              </span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              className="ml-auto"
              onClick={addTrip}
              disabled={busy || loading}
              aria-label={`Adaugă autobuzul din ${trip.from}, ${formatRon(trip.product.price_total)}`}
              icon={busy ? <Spinner size="sm" label="Se adaugă…" /> : <Plus className="size-4" aria-hidden />}
            >
              Adaugă
            </Button>
          </li>
        )}
        {stayFrom !== undefined && !hasStay && (
          <li className="flex flex-wrap items-center gap-3 rounded-2xl bg-raised p-3 ring-1 ring-inset ring-line">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-primary">
              <BedDouble className="size-5" aria-hidden />
            </span>
            <span className="min-w-[11rem] flex-1 text-sm">
              <span className="block font-semibold text-ink">Cazare verificată sau camping</span>
              <span className="text-muted">
                de la <strong className="tabular-nums text-price">{formatRon(stayFrom)}</strong> pe noapte
              </span>
            </span>
            <Button size="sm" variant="secondary" to="/cazare" className="ml-auto">
              Vezi
            </Button>
          </li>
        )}
      </ul>
      {msg && (
        <p className={msg.ok ? 'flex items-center gap-1.5 text-sm text-success' : 'text-sm font-medium text-danger'} role={msg.ok ? 'status' : 'alert'}>
          {msg.ok && <Check className="size-4" aria-hidden />} {msg.text}
        </p>
      )}
    </Card>
  )
}

export function EmptyCartSuggestions() {
  const [events, setEvents] = useState<EventSummary[] | null>(null)

  useEffect(() => {
    let live = true
    getEvents({ from: new Date().toISOString().slice(0, 10) })
      .then((ev) => live && setEvents([...ev].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 3)))
      .catch(() => live && setEvents([]))
    return () => {
      live = false
    }
  }, [])

  if (!events || events.length === 0) return null

  return (
    <section aria-labelledby="next-h" className="mt-8">
      <h2 id="next-h" className="mb-3 text-2xl text-ink">
        Urmează
      </h2>
      <ul className="grid gap-3 sm:grid-cols-3">
        {events.map((e) => (
          <li key={e.slug}>
            <Card className="flex h-full flex-col gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <CalendarDays className="size-3.5" aria-hidden /> {day.format(new Date(e.starts_at))}
              </p>
              <h3 className="line-clamp-2 text-lg leading-tight text-ink">{e.title}</h3>
              <p className="text-sm text-muted">{e.location_name}</p>
              <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                <span className="text-sm text-muted">
                  de la <strong className="tabular-nums text-price">{formatRon(e.min_price)}</strong>
                </span>
                <Button size="sm" to={`/eveniment/${e.slug}`} aria-label={`Alege bilete la ${e.title}`}>
                  Bilete
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  )
}
