// Owner: Ayan. „Cursele mele”: locurile rezervate de mine (codul de urcare, mașina, nota) și cursele pe care le ofer.
import { ArrowRight, ExternalLink, Flag, ParkingSquare, Phone, Share2, Star } from 'lucide-react'
import { useState } from 'react'
import {
  boardPassenger, cancelBooking, cancelRide, decideBooking, rateRide, reportRide,
  type MyBooking, type MyCarpool, type MyRide, type RideKind, confirmBoarded } from '../../api/carpool'
import { Badge, Button, Card, cn, Dialog, EmptyState, Input } from '../ui'
import { toast } from '../ui/Toast'
import { DriverLine } from './RideCard'
import { AIDA_URL, dayOf, hourOf, lei, routeOf, seatsText, STATUS } from './format'

interface Props {
  mine: MyCarpool
  /** secțiunea: doar cursele de felul ăsta */
  kind: RideKind
  onChange: (mine: MyCarpool) => void
}

function Route({ ride }: { ride: MyBooking['ride'] }) {
  const [from, to] = routeOf(ride)
  return (
    <h3 className="flex flex-wrap items-center gap-2 text-lg text-ink">
      {from} <ArrowRight className="size-4 text-muted" aria-label="spre" /> {to}
      <span className="text-sm font-normal text-muted">{dayOf(ride.departs_at)}, {hourOf(ride.departs_at)}</span>
    </h3>
  )
}

function useAction(onChange: (mine: MyCarpool) => void) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  async function run(key: string, call: () => Promise<MyCarpool>, ok?: string) {
    setBusy(key)
    setError(null)
    try {
      onChange(await call())
      if (ok) toast({ title: ok, tone: 'success' })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nu a mers. Încearcă din nou.')
    } finally {
      setBusy(null)
    }
  }
  return { busy, error, run }
}

function BookingCard({ b, onChange }: { b: MyBooking; onChange: (mine: MyCarpool) => void }) {
  const { busy, error, run } = useAction(onChange)
  const [stars, setStars] = useState(0)
  const [reporting, setReporting] = useState(false)
  const [reason, setReason] = useState('')
  const [reportError, setReportError] = useState<string | null>(null)
  const status = STATUS[b.status]
  const [from, to] = routeOf(b.ride)

  async function share() {
    const text = `Merg cu mașina ${from} → ${to}, ${dayOf(b.ride.departs_at)} la ${hourOf(b.ride.departs_at)}. Șofer: ${b.ride.driver.name}`
      + `${b.ride.driver.car ? `, ${b.ride.driver.car}` : ''}${b.ride.plate ? `, ${b.ride.plate}` : ''}. Cursă rezervată în WAVEZ.`
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        toast({ title: 'Detaliile cursei sunt copiate', body: 'Trimite-le cuiva de încredere.', tone: 'success' })
      }
    } catch { /* omul a închis fereastra de trimitere */ }
  }

  async function sendReport() {
    setReportError(null)
    try {
      await reportRide(b.id, reason)
      setReporting(false)
      setReason('')
      toast({ title: 'Sesizarea a ajuns la organizator', tone: 'success' })
    } catch (e) {
      setReportError(e instanceof Error ? e.message : 'Sesizarea nu a plecat.')
    }
  }

  return (
    <Card as="li" padding="md" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Route ride={b.ride} />
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <DriverLine driver={b.ride.driver} />
      <p className="text-sm text-muted">
        {seatsText(b.seats)}, {lei(b.total)}
        {b.group && ` · grupul tău e împărțit în ${b.group_cars} mașini, fiecare cu codul ei`}
        {b.status === 'cancelled' && b.refunded != null && ` · înapoi în portofel: ${lei(b.refunded)}`}
        {b.status === 'rejected' && ' · banii s-au întors în portofel'}
      </p>
      {b.status === 'confirmed' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-subtle p-4">
            <p className="text-sm text-muted">Codul tău de urcare</p>
            <p className="font-display text-4xl tracking-[0.2em] text-ink">{b.pin}</p>
            <p className="mt-1 text-sm text-muted">Spune-i-l șoferului abia când urci: atunci îi ajung banii.</p>
            {/* #311: sau confirmi tu, fără cod (merge și dacă urcarea cu cod s-a blocat după prea multe greșeli) */}
            <Button size="sm" variant="secondary" className="mt-3" loading={busy === 'urcat'}
              onClick={() => void run('urcat', () => confirmBoarded(b.id), 'Urcarea e confirmată: banii au ajuns la șofer')}>
              Am urcat în mașină
            </Button>
          </div>
          <div className="space-y-2 rounded-2xl bg-subtle p-4 text-sm">
            {b.ride.plate && <p className="text-muted">Mașina: <strong className="text-ink">{b.ride.plate}</strong>. Verifică numărul înainte să urci.</p>}
            {b.ride.spot && <p className="flex items-center gap-1.5 text-muted"><ParkingSquare className="size-4" aria-hidden />Parcarea NIBIRU, locul <strong className="text-ink">{b.ride.spot}</strong></p>}
            {b.ride.pickup && <p className="text-muted">Întâlnire: {b.ride.pickup}</p>}
            {b.driver_phone && <a href={`tel:${b.driver_phone}`} className="link flex items-center gap-1.5"><Phone className="size-4" aria-hidden />{b.driver_phone}</a>}
            <a href={AIDA_URL} target="_blank" rel="noreferrer" className="link flex items-center gap-1.5">
              Verifică RCA-ul mașinii în AIDA <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
      )}
      {b.status === 'boarded' && (
        b.rating != null ? (
          <p className="flex items-center gap-1 text-sm text-muted">Nota ta: {b.rating} <Star className="size-4 fill-primary text-primary" aria-hidden /></p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div role="radiogroup" aria-label="Nota pentru șofer" className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} din 5`} onClick={() => setStars(n)}
                  className="grid size-11 place-items-center rounded-full hover:bg-subtle">
                  <Star className={cn('size-6', n <= stars ? 'fill-primary text-primary' : 'text-muted')} aria-hidden />
                </button>
              ))}
            </div>
            <Button size="sm" disabled={!stars} loading={busy === 'rate'} onClick={() => run('rate', () => rateRide(b.id, stars), 'Mulțumim pentru notă')}>Dă nota</Button>
          </div>
        )
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {b.status === 'confirmed' && <Button size="sm" variant="secondary" icon={<Share2 className="size-4" aria-hidden />} onClick={share}>Trimite cursa cuiva</Button>}
        {(b.status === 'pending' || b.status === 'confirmed') && (
          <Button size="sm" variant="ghost" loading={busy === 'cancel'} onClick={() => run('cancel', () => cancelBooking(b.id), 'Ai renunțat la loc')}>Renunță</Button>
        )}
        {(b.status === 'confirmed' || b.status === 'boarded') && (
          <Button size="sm" variant="ghost" icon={<Flag className="size-4" aria-hidden />} onClick={() => setReporting(true)}>Semnalează o problemă</Button>
        )}
      </div>
      <Dialog open={reporting} onClose={() => setReporting(false)} title="Semnalează o problemă" description="Ajunge la organizator, nu la șofer."
        footer={<Button onClick={sendReport} disabled={reason.trim().length < 10} fullWidth>Trimite</Button>}>
        <Input label="Ce s-a întâmplat?" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={400} error={reportError ?? undefined} />
      </Dialog>
    </Card>
  )
}

function RideRow({ ride, onChange }: { ride: MyRide; onChange: (mine: MyCarpool) => void }) {
  const { busy, error, run } = useAction(onChange)
  const [pin, setPin] = useState('')
  const waiting = ride.bookings.some((b) => b.status === 'confirmed')
  const open = ride.status === 'open' && !ride.past
  return (
    <Card as="li" padding="md" className={cn('space-y-3', !open && 'opacity-70')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Route ride={ride} />
        <div className="flex flex-wrap gap-2">
          {ride.status === 'cancelled' ? <Badge tone="neutral">Anulată</Badge> : ride.past ? <Badge tone="neutral">Încheiată</Badge>
            : <Badge tone="success">{ride.seats - ride.seats_left} din {ride.seats} locuri luate</Badge>}
        </div>
      </div>
      <p className="text-sm text-muted">
        {ride.price === 0 ? 'Gratuit' : `${lei(ride.price)} pe loc`}
        {ride.spot && <> · parcarea NIBIRU, locul <strong className="text-ink">{ride.spot}</strong></>}
      </p>
      {ride.bookings.length > 0 ? (
        <ul className="divide-y divide-line rounded-2xl bg-subtle">
          {ride.bookings.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
              <span className="text-ink">
                <strong>{b.name}</strong>, {seatsText(b.seats)}, {lei(b.total)}
                {b.phone && <a href={`tel:${b.phone}`} className="link ml-2">{b.phone}</a>}
                {b.rating != null && <span className="ml-2 text-muted">nota {b.rating}</span>}
              </span>
              {b.status === 'pending' && open ? (
                <span className="flex gap-2">
                  <Button size="sm" loading={busy === `y${b.id}`} onClick={() => run(`y${b.id}`, () => decideBooking(b.id, true))}>Acceptă</Button>
                  <Button size="sm" variant="ghost" loading={busy === `n${b.id}`} onClick={() => run(`n${b.id}`, () => decideBooking(b.id, false))}>Refuză</Button>
                </span>
              ) : <Badge tone={STATUS[b.status].tone}>{b.status === 'boarded' ? 'A urcat' : b.status === 'confirmed' ? 'Confirmat' : STATUS[b.status].label}</Badge>}
            </li>
          ))}
        </ul>
      ) : open && <p className="text-sm text-muted">Încă nu a rezervat nimeni.</p>}
      {open && waiting && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run('board', () => boardPassenger(ride.id, pin), 'Pasager urcat: banii au intrat în portofel').then(() => setPin('')) }}>
          <Input label="Codul de urcare al pasagerului" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            hint="Ți-l spune când urcă. Atunci îți intră banii." className="max-w-40" />
          <Button type="submit" size="sm" loading={busy === 'board'} disabled={pin.length !== 4 && pin.length !== 6}>Confirmă urcarea</Button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {open && (
        <Button size="sm" variant="ghost" loading={busy === 'cancel'} onClick={() => run('cancel', () => cancelRide(ride.id), 'Cursa a fost anulată')}>
          Anulează cursa{ride.bookings.some((b) => b.status === 'confirmed' || b.status === 'pending') ? ' (pasagerii își primesc banii înapoi)' : ''}
        </Button>
      )}
    </Card>
  )
}

export default function MyTrips({ mine, kind, onChange }: Props) {
  const bookings = mine.bookings.filter((b) => b.ride.kind === kind)
  const rides = mine.rides.filter((r) => r.kind === kind)
  if (!bookings.length && !rides.length) {
    return <EmptyState title="Nu ai nicio cursă aici" description="Locurile pe care le rezervi și cursele pe care le oferi apar aici." level={2} />
  }
  return (
    <div className="space-y-8">
      {bookings.length > 0 && (
        <section aria-labelledby="loc-h" className="space-y-3">
          <h2 id="loc-h" className="text-2xl text-ink">Locurile mele</h2>
          <ul className="space-y-3">{bookings.map((b) => <BookingCard key={b.id} b={b} onChange={onChange} />)}</ul>
        </section>
      )}
      {rides.length > 0 && (
        <section aria-labelledby="ofer-h" className="space-y-3">
          <h2 id="ofer-h" className="text-2xl text-ink">Cursele pe care le ofer</h2>
          <ul className="space-y-3">{rides.map((r) => <RideRow key={r.id} ride={r} onChange={onChange} />)}</ul>
        </section>
      )}
    </div>
  )
}
