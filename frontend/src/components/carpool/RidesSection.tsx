// Owner: Ayan. Tab-ul „Carpooling” din /drum: un fan cu eticheta „Șofer verificat” ia alți fani pe drumul lui și
// împart costurile. Plățile sunt SIMULATE, din portofelul de festival. Contract: backend/app/core/carpool.py.
// Aspectul (Petru): o frază despre tab, cursele pe zile ca rânduri de orar, filtrele pe un rând lângă titlu.
// Ca la BlaBlaCar: câți pasageri sunteți, sortare, doar rezervare instantă.
import { BadgeCheck, Car, ChevronDown, Users, Zap } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  getCarpoolOptions, getMyCarpool, searchRides,
  type CarpoolOptions, type MyCarpool, type Ride, type RideDirection,
} from '../../api/carpool'
import { Button, Card, cn, EmptyState, ErrorState, PageSpinner, QuantityStepper } from '../ui'
import { toast } from '../ui/Toast'
import { useAuth } from '../../state/AuthContext'
import DriverVerify, { CheckList } from './DriverVerify'
import MyTrips from './MyTrips'
import PublishRide from './PublishRide'
import RideCard, { DriverTagBadge } from './RideCard'
import { dateOf, dayOf, TAB } from './format'

type Sort = 'devreme' | 'ieftin' | 'nota'
const SORTS: Record<Sort, (a: Ride, b: Ride) => number> = {
  devreme: (a, b) => a.departs_at.localeCompare(b.departs_at),
  ieftin: (a, b) => a.price - b.price || a.departs_at.localeCompare(b.departs_at),
  nota: (a, b) => (b.driver.rating ?? 0) - (a.driver.rating ?? 0) || a.departs_at.localeCompare(b.departs_at),
}

/** cursele, pe zile (zilele în ordine), iar într-o zi după sortarea aleasă: [„lun., 14 dec.”, curse] */
function byDay(rides: Ride[], sort: Sort = 'devreme'): [string, Ride[]][] {
  const out = new Map<string, Ride[]>()
  for (const r of [...rides].sort(SORTS.devreme)) {
    const d = dayOf(r.departs_at)
    out.set(d, [...(out.get(d) ?? []), r])
  }
  return [...out].map(([d, list]) => [d, list.sort(SORTS[sort])])
}

type View = 'cauta' | 'ale-mele' | 'sofer'

const STATE_TEXT = {
  verified: 'Ai eticheta „Șofer verificat”',
  refused: 'Verificarea ta nu a trecut',
  expired: 'Verificarea ta a expirat',
  suspended: 'Contul tău de șofer e oprit din cauza notelor primite',
} as const

function Chips<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {items.map(([id, text]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}
          className={cn('min-h-11 rounded-full px-4 text-sm font-semibold transition', value === id ? 'bg-ink text-canvas' : 'bg-subtle text-ink hover:bg-line-strong')}>
          {text}
        </button>
      ))}
    </div>
  )
}

export default function RidesSection() {
  const kind = 'carpool' as const
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [options, setOptions] = useState<CarpoolOptions | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [rides, setRides] = useState<Ride[] | null>(null)
  const [mine, setMine] = useState<MyCarpool | null>(null)
  const [direction, setDirection] = useState<RideDirection | ''>('')
  const [place, setPlace] = useState('')
  const [day, setDay] = useState('')
  const [reverify, setReverify] = useState(false)
  const [passengers, setPassengers] = useState(1)
  const [sort, setSort] = useState<Sort>('devreme')
  const [onlyInstant, setOnlyInstant] = useState(false)

  const views: [View, string][] = [['cauta', 'Caută o cursă']]
  if (user) views.push(['ale-mele', 'Cursele mele'], ['sofer', 'Oferă o cursă'])
  const wanted = params.get('vezi') as View | null
  const view: View = views.some(([id]) => id === wanted) ? wanted! : 'cauta'
  const go = (v: View) => setParams({ tab: TAB.carpool, vezi: v }, { replace: true })

  const loadRides = useCallback(() => {
    searchRides({ kind, direction, place, day, seats: passengers }).then(setRides, setError)
  }, [kind, direction, place, day, passengers])
  const loadMine = useCallback(() => {
    if (user) getMyCarpool().then(setMine, () => setMine(null))
    else setMine(null)
  }, [user])

  useEffect(() => { getCarpoolOptions().then(setOptions, setError) }, [])
  useEffect(() => { loadRides() }, [loadRides])
  useEffect(() => { loadMine() }, [loadMine])

  if (error) return <ErrorState error={error} onRetry={() => { setError(null); getCarpoolOptions().then(setOptions, setError); loadRides() }} />
  if (!options) return <PageSpinner />

  const r = options.rules
  const driver = mine?.driver ?? null
  const places = options.places
  const shown = rides && (onlyInstant ? rides.filter((x) => x.instant) : rides)

  return (
    <div className="space-y-6">
      {/* ce e tab-ul, într-o frază; ce înseamnă eticheta șoferului, la cerere */}
      <div className="flex flex-col gap-2">
        <p className="max-w-[68ch] text-[17px] text-ink">
          Un fan cu mașină te ia pe drumul lui și împărțiți benzina, fără profit. Contribuția are plafon, iar un șofer publică cel mult {r.carpool_max_per_day} curse pe zi.
        </p>
        <details className="group text-sm text-muted">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 font-semibold transition hover:text-ink [&::-webkit-details-marker]:hidden">
            <BadgeCheck className="size-4 text-primary" aria-hidden />
            Ce verificăm la un șofer verificat
            <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
          </summary>
          <p className="max-w-[68ch] pb-1 pl-6">
            Permis de cel puțin {r.min_experience_years} ani și, în istoricul de sancțiuni de la MAI, nicio suspendare pentru alcool, substanțe sau fugă de la accident în ultimii {r.serious_lookback_years} ani.
          </p>
        </details>
      </div>

      {views.length > 1 && <Chips label="Ce vrei să faci" value={view} onChange={(v) => go(v)} items={views} />}

      {view === 'cauta' && (
        <section aria-labelledby="curse-h" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h2 id="curse-h" className="text-2xl font-semibold text-ink">
              {shown ? `${shown.length} ${shown.length === 1 ? 'cursă' : 'curse'}` : 'Curse'}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Chips label="Sensul" value={direction} onChange={setDirection} items={[['', 'Ambele sensuri'], ['to', 'Spre festival'], ['from', 'De la festival']]} />
              <label className="relative">
                <span className="sr-only">Localitatea</span>
                <select value={place} onChange={(e) => setPlace(e.target.value)}
                  className="min-h-11 max-w-[15rem] cursor-pointer appearance-none truncate rounded-full bg-subtle pr-9 pl-4 text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  <option value="">Orice localitate</option>
                  {places.map((p) => <option key={p.slug} value={p.slug}>{p.name} · {p.km} km</option>)}
                </select>
                <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
              </label>
              <label className={cn('relative flex min-h-11 items-center rounded-full px-4 text-sm font-semibold', day ? 'bg-ink text-canvas' : 'bg-subtle text-ink')}>
                {day ? dayOf(`${day}T12:00:00`) : 'Orice zi'}
                <input type="date" aria-label="Ziua" value={day} onChange={(e) => setDay(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
              </label>
              {day && <button type="button" onClick={() => setDay('')} className="min-h-11 px-2 text-sm font-semibold text-muted hover:text-ink">Orice zi</button>}
              <span className="flex min-h-11 items-center gap-2 rounded-full bg-subtle py-1 pr-1 pl-4 text-sm font-semibold text-ink">
                <Users className="size-4" aria-hidden /><span className="sr-only">Câți pasageri sunteți</span>
                <QuantityStepper value={passengers} onChange={setPassengers} min={1} max={r.carpool_max_seats} label="pasageri" size="sm" />
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Chips label="Sortează" value={sort} onChange={setSort} items={[['devreme', 'Cea mai devreme'], ['ieftin', 'Cel mai ieftin'], ['nota', 'Cea mai bună notă']]} />
            <button type="button" role="switch" aria-checked={onlyInstant} onClick={() => setOnlyInstant(!onlyInstant)}
              className={cn('flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition', onlyInstant ? 'bg-ink text-canvas' : 'bg-subtle text-ink hover:bg-line-strong')}>
              <Zap className="size-4" aria-hidden /> Rezervare instantă
            </button>
          </div>
          {!shown ? <div className="h-48 rounded-3xl bg-surface" aria-hidden /> : shown.length === 0 ? (
            <EmptyState level={2} icon={<Car className="size-8" aria-hidden />} title="Nicio cursă pentru ce cauți"
              description={passengers > 1 ? `Nicio cursă cu ${passengers} locuri libere. Încearcă cu mai puțini pasageri sau altă zi.` : 'Schimbă ziua sau localitatea. Dacă ai mașină, oferă tu o cursă.'}
              action={user ? <Button onClick={() => go('sofer')}>Oferă o cursă</Button> : undefined} />
          ) : (
            <div className="space-y-6">
              {byDay(shown, sort).map(([d, list]) => (
                <section key={d} aria-label={d} className="space-y-2">
                  <h3 className="text-sm font-semibold text-muted first-letter:uppercase">{d}</h3>
                  <ul className="overflow-hidden rounded-3xl bg-surface">
                    {list.map((ride, i) => (
                      <li key={ride.id} className={i ? 'border-t border-line' : ''}>
                        <RideCard ride={ride} options={options} passengers={passengers} onBooked={(m) => {
                          setMine(m)
                          loadRides()
                          toast({ title: ride.instant ? 'Ai loc în mașină' : 'Cererea a plecat la șofer', body: 'Codul de urcare e în „Cursele mele”.', tone: 'success' })
                          go('ale-mele')
                        }} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          <p className="text-sm text-muted">Plățile sunt simulate, din portofelul de festival. Distanțele și estimările sunt aproximative.</p>
        </section>
      )}

      {view === 'ale-mele' && (mine ? <MyTrips mine={mine} kind={kind} onChange={(m) => { setMine(m); loadRides() }} /> : <PageSpinner />)}

      {view === 'sofer' && (!mine ? <PageSpinner /> : (
        <div className="space-y-6">
          {driver && (
            <Card as="section" aria-labelledby="stare-h" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="stare-h" className="flex items-center gap-2 text-2xl text-ink">
                  {driver.state === 'verified' && <BadgeCheck className="size-6 text-success" aria-hidden />}
                  {STATE_TEXT[driver.state]}
                </h2>
                <DriverTagBadge tag={driver.tag} />
              </div>
              <CheckList driver={driver} />
              <p className="text-sm text-muted">
                {driver.vehicle && <>{driver.vehicle.make}, {driver.vehicle.color}, {driver.vehicle.plate}. </>}
                {driver.valid_until && <>Verificarea e valabilă până pe {dateOf(driver.valid_until)}. </>}
                {driver.rating != null && <>Nota ta: {driver.rating.toLocaleString('ro-RO')} din {driver.ratings} note. </>}
                {driver.demo && 'Verificat cu documente de test. '}
              </p>
              <Button size="sm" variant="secondary" onClick={() => setReverify(!reverify)}>{reverify ? 'Închide' : 'Reia verificarea'}</Button>
            </Card>
          )}

          {/* Carpooling: întâi eticheta de șofer verificat, apoi publici */}
          {driver?.state === 'verified' && !reverify && (
            <PublishRide options={options} driver={driver} kind="carpool" peaks={[]} onPublished={() => { loadMine(); loadRides() }} />
          )}
          {(!driver || driver.state !== 'verified' || reverify) && driver?.state !== 'suspended' && (
            <DriverVerify options={options} current={driver} onDone={() => { setReverify(false); loadMine() }} />
          )}

        </div>
      ))}

    </div>
  )
}
