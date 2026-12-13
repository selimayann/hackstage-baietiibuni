// Owner: Ayan. O cursă în listă: ora, drumul, șoferul cu verificările lui, prețul pe loc și rezervarea.
// Aspectul (Petru): un rând de orar, ca la autobuze; ziua e titlul grupului din RidesSection.
import { ArrowRight, BadgeCheck, Car, ChevronDown, ShieldCheck, Star, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { bookRide, quoteRide, type CarpoolOptions, type DriverTag, type MyCarpool, type PublicDriver, type Ride } from '../../api/carpool'
import { useAuth } from '../../state/AuthContext'
import { Badge, Button, cn, Dialog, QuantityStepper } from '../ui'
import { dateOf, dayOf, hourOf, lei, routeOf, seatsText, TAB } from './format'

/** Eticheta șoferului, aceeași peste tot în aplicație. */
export function DriverTagBadge({ tag }: { tag: DriverTag | null }) {
  if (tag === 'certified') return <Badge className="bg-primary/12 text-primary"><ShieldCheck className="inline size-3.5" aria-hidden />Șofer certificat NIBIRU</Badge>
  if (tag === 'driver') return <Badge className="bg-subtle text-ink"><BadgeCheck className="inline size-3.5 text-primary" aria-hidden />Șofer verificat</Badge>
  return null
}

export function DriverLine({ driver }: { driver: PublicDriver }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
      <span className="font-semibold text-ink">{driver.name}</span>
      <DriverTagBadge tag={driver.tag} />
      {driver.rating != null ? (
        <span className="flex items-center gap-1"><Star className="size-4 fill-primary text-primary" aria-hidden />
          {driver.rating.toLocaleString('ro-RO')} <span className="sr-only">din 5,</span> ({driver.ratings})</span>
      ) : <span>fără note încă</span>}
      {driver.experience_years > 0 && <span>{driver.experience_years} ani de permis</span>}
      {driver.car && <span className="flex items-center gap-1"><Car className="size-4" aria-hidden />{driver.car}</span>}
    </p>
  )
}

/** Ce am verificat la șofer. Pasagerul vede ce a trecut, niciodată documentele. */
export function Checks({ driver }: { driver: PublicDriver }) {
  const [open, setOpen] = useState(false)
  const all = [...driver.badges, ...driver.pro_badges]
  if (!all.length) return null
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex min-h-10 items-center gap-1.5 text-sm font-semibold text-muted transition hover:text-ink">
        <ShieldCheck className="size-4 text-primary" aria-hidden /> {all.length} verificări trecute la șofer
        <ChevronDown className={cn('size-4 transition', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="mt-1 rounded-2xl bg-subtle p-4 text-sm">
          <ul className="space-y-1.5">
            {all.map((b) => (
              <li key={b} className="flex gap-2 text-ink"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{b}</li>
            ))}
          </ul>
          <p className="mt-3 text-muted">
            {driver.checked_at && <>Verificat pe {dateOf(driver.checked_at)}, din permis și din istoricul de sancțiuni emis de MAI{driver.pro_badges.length > 0 && ', plus dosarul de șofer profesionist'}. </>}
            Documentele nu se păstrează.{driver.demo && ' Cont de demo: verificarea e făcută cu documente de test.'}
          </p>
        </div>
      )}
    </div>
  )
}

interface Props {
  ride: Ride
  options: CarpoolOptions
  onBooked: (mine: MyCarpool) => void
}

export default function RideCard({ ride, options, onBooked }: Props) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [seats, setSeats] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; wallet: boolean } | null>(null)
  const [from, to] = routeOf(ride)
  const certified = ride.kind === 'certified'
  const total = quoteRide(ride, seats)
  const late = options.rules.late_cancel_hours[ride.kind]

  async function book() {
    setBusy(true)
    setError(null)
    try {
      onBooked(await bookRide(ride.id, seats))
      setOpen(false)
    } catch (e) {
      const text = e instanceof Error ? e.message : 'Rezervarea nu a mers. Încearcă din nou.'
      setError({ text, wallet: e instanceof ApiError && e.status === 409 && /portofel/i.test(text) })
    } finally {
      setBusy(false)
    }
  }

  const full = ride.seats_left === 0
  const action = ride.own ? (
    <p className="text-sm text-muted">E cursa ta</p>
  ) : !user ? (
    <Button size="sm" variant="secondary" to={`/autentificare?next=${encodeURIComponent(`/drum?tab=${TAB[ride.kind]}`)}`}>Intră în cont</Button>
  ) : (
    <Button size="sm" variant={full ? 'secondary' : 'primary'} onClick={() => { setError(null); setOpen(true) }} disabled={full}>
      {full ? 'Complet' : ride.instant ? 'Rezervă' : 'Cere un loc'}
    </Button>
  )

  return (
    <article className={cn('grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 px-4 py-4 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:px-5', full && 'opacity-60')}>
      <p className="text-2xl font-semibold text-ink tabular-nums sm:text-[28px]">{hourOf(ride.departs_at)}</p>
      <div className="min-w-0 space-y-1">
        <h3 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-ink">
          <span>{from}</span><ArrowRight className="size-4 self-center text-muted" aria-label="spre" /><span>{to}</span>
          <span className="text-sm font-normal text-muted">{ride.km} km</span>
        </h3>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <span className="font-semibold text-ink">{ride.driver.name}</span>
          {!certified && <DriverTagBadge tag={ride.driver.tag} />}
          {ride.driver.rating != null ? (
            <span className="flex items-center gap-1"><Star className="size-3.5 fill-primary text-primary" aria-hidden />
              {ride.driver.rating.toLocaleString('ro-RO')}<span className="sr-only"> din 5</span> ({ride.driver.ratings})</span>
          ) : <span>fără note încă</span>}
          {ride.driver.car && <span>· {ride.driver.car}</span>}
        </p>
        <p className="text-sm text-muted">
          <span className={full ? '' : 'text-ink'}>{full ? 'Complet' : `${seatsText(ride.seats_left)} ${ride.seats_left === 1 ? 'liber' : 'libere'}`}</span>
          {ride.spot && <> · parcarea NIBIRU, locul {ride.spot}</>}
          {ride.pickup && <> · întâlnire la {ride.pickup}</>}
          {!ride.instant && <> · <span className="text-warning">șoferul confirmă cererea</span></>}
        </p>
        <Checks driver={ride.driver} />
        {ride.notes && <p className="text-sm text-faint">{ride.notes}</p>}
      </div>
      <div className="col-span-2 flex items-center justify-between gap-4 sm:col-span-1 sm:flex-col sm:items-end sm:justify-start">
        <p className="sm:text-right">
          <span className="block text-xl font-semibold text-ink tabular-nums">{ride.price === 0 ? 'Gratuit' : lei(ride.price)}</span>
          <span className="block text-xs text-muted">
            pe loc{certified && <> · ride-hailing ~{lei(ride.hail_estimate)}</>}
          </span>
        </p>
        {action}
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title={`${from} → ${to}`}
        description={`${dayOf(ride.departs_at)}, ${hourOf(ride.departs_at)} · ${ride.driver.name}`}
        footer={<Button onClick={book} loading={busy} fullWidth>{ride.instant ? `Plătește ${lei(total)}` : `Trimite cererea (${lei(total)})`}</Button>}>
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <span className="text-ink">Câte locuri?</span>
            <QuantityStepper value={seats} onChange={setSeats} min={1} max={Math.max(1, ride.seats_left)} label="locuri" />
          </div>
          <div className="flex items-baseline justify-between gap-4 rounded-2xl bg-subtle p-4">
            <span className="text-muted">Total</span>
            <span className="text-2xl font-bold text-price">{lei(total)}</span>
          </div>
          {certified && total < ride.price * seats && (
            <p className="text-sm text-success">Preț de grup: {seats} × {lei(ride.price)} ar fi {lei(ride.price * seats)}, dar un grup plătește cel mult {lei(ride.group_max ?? 0)}.</p>
          )}
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
            <li>Plata e simulată, din portofelul de festival. Banii ajung la șofer abia când îi spui codul de urcare.</li>
            <li>Numărul mașinii și telefonul șoferului le vezi după confirmare, în „Cursele mele”.</li>
            <li>Dacă renunți cu cel puțin {late} {late === 1 ? 'oră' : 'ore'} înainte, primești toți banii înapoi; mai târziu, jumătate.</li>
            {!ride.instant && <li>Șoferul trebuie să accepte cererea. Dacă refuză, primești banii înapoi pe loc.</li>}
          </ul>
          {error && (
            <div role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">
              {error.text}
              {error.wallet && (
                <Link to="/portofel" className="mt-2 flex items-center gap-1.5 font-semibold underline">
                  <Wallet className="size-4" aria-hidden /> Pune bani în portofel
                </Link>
              )}
            </div>
          )}
        </div>
      </Dialog>
    </article>
  )
}
