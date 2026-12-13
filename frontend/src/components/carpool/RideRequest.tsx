// Ride sharing pentru un grup, ca la aplicațiile de ride-hailing: spui încotro și câți sunteți, iar aplicația caută
// o mașină cu loc pentru toți. Dacă nu e, alegi: vă împărțiți acum în mai multe mașini sau așteptați una pentru toți.
// Plățile sunt SIMULATE, din portofelul de festival. Contract: backend/app/core/carpool.py (match, book_group, waits).
import { ArrowRight, BellRing, Car, Clock, Split, Users, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import {
  bookGroup, cancelWait, matchRides, waitForRide,
  type CarpoolOptions, type MatchLeg, type MyCarpool, type RideDirection, type RideMatch,
} from '../../api/carpool'
import { useAuth } from '../../state/AuthContext'
import { Button, Card, cn, QuantityStepper } from '../ui'
import { toast } from '../ui/Toast'
import { hourOf, lei, TAB, toLocalInput } from './format'

type Pick = 'together' | 'split'

interface Props {
  options: CarpoolOptions
  mine: MyCarpool | null
  onMine: (mine: MyCarpool) => void
}

function Toggle<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-subtle p-1">
      {items.map(([id, text]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}
          className={cn('min-h-10 rounded-full px-4 text-sm font-semibold transition', value === id ? 'bg-ink text-canvas' : 'text-ink hover:bg-line-strong')}>
          {text}
        </button>
      ))}
    </div>
  )
}

function Leg({ leg }: { leg: MatchLeg }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
      <span className="text-ink"><strong className="tabular-nums">{hourOf(leg.ride.departs_at)}</strong> · {leg.ride.driver.name}{leg.ride.driver.car && `, ${leg.ride.driver.car}`}</span>
      <span className="text-muted">{leg.seats} {leg.seats === 1 ? 'loc' : 'locuri'} · {lei(leg.total)}</span>
    </li>
  )
}

function Option({ selected, onSelect, icon, title, subtitle, total, children }: {
  selected: boolean; onSelect: () => void; icon: React.ReactNode; title: string; subtitle: string; total?: number; children?: React.ReactNode
}) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect}
      className={cn('flex w-full flex-col gap-3 rounded-3xl border-2 p-4 text-left transition',
        selected ? 'border-primary bg-primary/6' : 'border-line bg-surface hover:border-line-strong')}>
      <span className="flex w-full items-start gap-3">
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-full', selected ? 'bg-primary text-on-primary' : 'bg-subtle text-ink')}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">{title}</span>
          <span className="block text-sm text-muted">{subtitle}</span>
        </span>
        {total != null && <span className="text-lg font-semibold text-ink tabular-nums">{lei(total)}</span>}
      </span>
      {children}
    </button>
  )
}

export default function RideRequest({ options, mine, onMine }: Props) {
  const { user } = useAuth()
  const local = options.places.filter((p) => p.local)
  const [direction, setDirection] = useState<RideDirection>('from')
  const [place, setPlace] = useState(local.find((p) => p.slug === 'constanta')?.slug ?? local[0]?.slug ?? '')
  const [passengers, setPassengers] = useState(1)
  const [later, setLater] = useState(false)
  const [when, setWhen] = useState(() => toLocalInput(new Date(Date.now() + 2 * 3600_000)))
  const [match, setMatch] = useState<RideMatch | null>(null)
  const [pick, setPick] = useState<Pick | 'wait' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ text: string; wallet: boolean } | null>(null)
  const max = options.rules.max_group
  const perCar = options.rules.certified_max_seats
  const waits = mine?.waits ?? []

  async function search() {
    setBusy('search')
    setError(null)
    try {
      const m = await matchRides({ direction, place, passengers, after: later ? new Date(when).toISOString() : undefined })
      setMatch(m)
      setPick(m.together && !m.split ? 'together' : m.split ? 'split' : m.together ? 'together' : 'wait')
    } catch (e) {
      setError({ text: e instanceof Error ? e.message : 'Căutarea nu a mers.', wallet: false })
    } finally {
      setBusy(null)
    }
  }

  // altă rută sau alt număr de oameni: rezultatul vechi nu mai e valabil
  useEffect(() => { setMatch(null); setPick(null) }, [direction, place, passengers, later, when])

  async function confirm() {
    if (!match || !pick) return
    setError(null)
    setBusy('book')
    try {
      if (pick === 'wait') {
        onMine(await waitForRide({ direction, place, passengers, after: later ? new Date(when).toISOString() : undefined }))
        toast({ title: 'Așteptați o mașină', body: 'Te anunțăm când un șofer publică o cursă cu loc pentru voi.', tone: 'success' })
        setMatch(null)
      } else {
        const legs = pick === 'together' ? [match.together!] : match.split!.legs
        onMine(await bookGroup(legs.map((l) => ({ ride_id: l.ride.id, seats: l.seats }))))
        toast({ title: legs.length > 1 ? `Aveți locuri în ${legs.length} mașini` : 'Aveți loc în mașină', body: 'Codurile de urcare sunt în „Cursele mele”.', tone: 'success' })
        setMatch(null)
      }
    } catch (e) {
      const text = e instanceof Error ? e.message : 'Nu a mers. Încearcă din nou.'
      setError({ text, wallet: e instanceof ApiError && e.status === 409 && /portofel/i.test(text) })
    } finally {
      setBusy(null)
    }
  }

  const name = local.find((p) => p.slug === place)?.name ?? ''
  const [from, to] = direction === 'from' ? ['Festival', name] : [name, 'Festival']
  const together = match?.together
  const split = match?.split
  const togetherLater = together && split   // prima mașină cu loc pentru toți pleacă după cele în care vă împărțiți
  const total = pick === 'together' ? together?.total : pick === 'split' ? split?.total : undefined

  return (
    <Card as="section" aria-labelledby="cere-h" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="cere-h" className="text-2xl text-ink">Cere o mașină</h2>
        <Toggle label="Sensul" value={direction} onChange={setDirection} items={[['from', 'De la festival'], ['to', 'Spre festival']]} />
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-ink">{direction === 'from' ? 'Unde mergeți?' : 'De unde plecați?'}</span>
          <select value={place} onChange={(e) => setPlace(e.target.value)}
            className="min-h-12 w-full cursor-pointer rounded-field border border-line bg-surface px-4 text-ink outline-none focus-visible:ring-2 focus-visible:ring-focus">
            {local.map((p) => <option key={p.slug} value={p.slug}>{p.name} · {p.km} km</option>)}
          </select>
        </label>
        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"><Users className="size-4" aria-hidden />Câți sunteți?</span>
          <QuantityStepper value={passengers} onChange={setPassengers} min={1} max={max} label="pasageri" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Toggle label="Când" value={later ? 'later' : 'now'} onChange={(v) => setLater(v === 'later')} items={[['now', 'Acum'], ['later', 'Mai târziu']]} />
        {later && (
          <input type="datetime-local" aria-label="Ora plecării" value={when} onChange={(e) => setWhen(e.target.value)}
            className="min-h-11 rounded-full bg-subtle px-4 text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-focus" />
        )}
        {passengers > perCar && <p className="text-sm text-muted">O mașină are cel mult {perCar} locuri: veți fi în {Math.ceil(passengers / perCar)} mașini.</p>}
      </div>

      {!match && <Button onClick={search} loading={busy === 'search'} disabled={!place} icon={<Car className="size-4" aria-hidden />}>Caută mașini</Button>}

      {match && (
        <div className="space-y-3">
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <strong className="text-ink">{from}</strong><ArrowRight className="size-4" aria-label="spre" /><strong className="text-ink">{to}</strong>
            · {match.passengers} {match.passengers === 1 ? 'pasager' : 'pasageri'} · plecări între {hourOf(match.from)} și {hourOf(match.until)}
          </p>
          <div role="radiogroup" aria-label="Cum mergeți" className="space-y-3">
            {together && (
              <Option selected={pick === 'together'} onSelect={() => setPick('together')} icon={togetherLater ? <Clock className="size-5" aria-hidden /> : <Car className="size-5" aria-hidden />}
                title={togetherLater ? `Așteptați: toți în aceeași mașină la ${hourOf(together.ride.departs_at)}` : 'O mașină pentru toți'}
                subtitle={togetherLater ? 'Plecați mai târziu, dar împreună.' : `Pleacă la ${hourOf(together.ride.departs_at)}.`} total={together.total}>
                <ul className="w-full"><Leg leg={together} /></ul>
              </Option>
            )}
            {split && (
              <Option selected={pick === 'split'} onSelect={() => setPick('split')} icon={<Split className="size-5" aria-hidden />}
                title={`Vă împărțiți în ${split.cars} mașini`}
                subtitle={togetherLater ? `Plecați mai repede: ultima mașină pleacă la ${hourOf(split.last_departs)}.` : 'Nicio mașină nu are loc pentru toți.'} total={split.total}>
                <ul className="w-full space-y-1.5">{split.legs.map((l) => <Leg key={l.ride.id} leg={l} />)}</ul>
              </Option>
            )}
            {!together && (
              <Option selected={pick === 'wait'} onSelect={() => setPick('wait')} icon={<BellRing className="size-5" aria-hidden />}
                title={split ? 'Așteptați o mașină pentru toți' : 'Nicio mașină acum: așteptați'}
                subtitle={match.passengers > perCar
                  ? 'Anunțăm șoferii certificați că un grup așteaptă și te anunțăm când apar mașini noi.'
                  : `Anunțăm șoferii certificați și te anunțăm pe loc când unul publică o cursă cu ${match.passengers} ${match.passengers === 1 ? 'loc' : 'locuri'}.`}>
                <span className="text-sm text-muted">Estimare: {lei(match.estimate.per_seat)} de om, cel mult {lei(match.estimate.group_max)} pe mașină.</span>
              </Option>
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">
              {error.text}
              {error.wallet && (
                <Link to="/portofel" className="mt-2 flex items-center gap-1.5 font-semibold underline"><Wallet className="size-4" aria-hidden /> Pune bani în portofel</Link>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {!user ? (
              <Button to={`/autentificare?next=${encodeURIComponent(`/drum?tab=${TAB.certified}`)}`}>Intră în cont ca să rezervi</Button>
            ) : pick === 'wait' && match.waiting ? (
              <p className="text-sm text-muted">Aștepți deja o mașină pe drumul ăsta.</p>
            ) : (
              <Button onClick={confirm} loading={busy === 'book'} disabled={!pick}>
                {pick === 'wait' ? 'Așteaptă o mașină' : `Rezervă${total != null ? `, ${lei(total)}` : ''}`}
              </Button>
            )}
            <Button variant="ghost" onClick={() => setMatch(null)}>Schimbă căutarea</Button>
          </div>
          {pick !== 'wait' && <p className="text-sm text-muted">Fiecare mașină are codul ei de urcare. Banii ajung la șofer abia când urcați.</p>}
        </div>
      )}

      {waits.length > 0 && (
        <ul className="space-y-2">
          {waits.map((w) => (
            <li key={w.id} className={cn('flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm', w.status === 'notified' ? 'bg-success-soft' : 'bg-subtle')}>
              <span className="flex items-center gap-2 text-ink">
                <BellRing className="size-4 shrink-0 text-primary" aria-hidden />
                {w.status === 'notified'
                  ? <>A apărut o mașină: {w.direction === 'from' ? `festival → ${w.place_name}` : `${w.place_name} → festival`}, pentru {w.passengers}.</>
                  : <>Așteptați o mașină {w.direction === 'from' ? `festival → ${w.place_name}` : `${w.place_name} → festival`} pentru {w.passengers}, până la {hourOf(w.until)}.</>}
              </span>
              <span className="flex gap-2">
                {w.status === 'notified' && (
                  <Button size="sm" onClick={() => { setDirection(w.direction); setPlace(w.place); setPassengers(w.passengers); setLater(false) }}>Vezi mașina</Button>
                )}
                <Button size="sm" variant="ghost" loading={busy === w.id} onClick={async () => {
                  setBusy(w.id)
                  try { onMine(await cancelWait(w.id)) } finally { setBusy(null) }
                }}>Nu mai aștept</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
