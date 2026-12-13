// Owner: Ayan. O secțiune de drum cu mașina din /drum. Aceeași pagină pentru cele două feluri de curse:
// - `carpool` (tab-ul „Carpooling”): un fan cu eticheta „Șofer verificat” împarte costurile drumului lui;
// - `certified` (tab-ul „Ride sharing”): șoferi cu eticheta „Șofer certificat NIBIRU”, tarif fix pe loc.
// Plățile sunt SIMULATE, din portofelul de festival. Contract: backend/app/core/carpool.py.
// Aspectul (Petru): o frază despre tab, cursele pe zile ca rânduri de orar, filtrele pe un rând lângă titlu.
// Carpooling ca la BlaBlaCar: câți pasageri sunteți, sortare, doar rezervare instantă. Ride sharing ca la
// ride-hailing: „Cere o mașină” pentru tot grupul (RideRequest), deasupra orarului.
import { BadgeCheck, Car, ChevronDown, ShieldCheck, Users, Zap } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  getCarpoolOptions, getMyCarpool, searchRides,
  type CarpoolOptions, type MyCarpool, type Ride, type RideDirection, type RideKind,
} from '../../api/carpool'
import { Button, Card, cn, EmptyState, ErrorState, PageSpinner, QuantityStepper } from '../ui'
import { toast } from '../ui/Toast'
import { useAuth } from '../../state/AuthContext'
import CertifiedApply from './CertifiedApply'
import DriverVerify, { CheckList } from './DriverVerify'
import MyTrips from './MyTrips'
import OrganizerPanel from './OrganizerPanel'
import PublishRide from './PublishRide'
import RideCard, { DriverTagBadge } from './RideCard'
import RideRequest from './RideRequest'
import { dateOf, dayOf, lei, TAB } from './format'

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

type View = 'cauta' | 'ale-mele' | 'sofer' | 'organizator'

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

export default function RidesSection({ kind }: { kind: RideKind }) {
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

  const certified = kind === 'certified'
  const organizer = user?.role === 'organizer'
  const views: [View, string][] = [['cauta', 'Caută o cursă']]
  if (user) views.push(['ale-mele', 'Cursele mele'], ['sofer', certified ? 'Sunt șofer' : 'Oferă o cursă'])
  if (organizer && certified) views.push(['organizator', 'Organizator'])
  const wanted = params.get('vezi') as View | null
  const view: View = views.some(([id]) => id === wanted) ? wanted! : 'cauta'
  const go = (v: View, tab = TAB[kind]) => setParams({ tab, vezi: v }, { replace: true })

  const loadRides = useCallback(() => {
    searchRides({ kind, direction, place, day, seats: kind === 'carpool' ? passengers : undefined }).then(setRides, setError)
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
  const example = options.places.find((p) => p.slug === 'constanta') ?? options.places[0]
  const places = options.places.filter((p) => !certified || p.local || rides?.some((x) => x.place === p.slug))
  const shown = rides && (onlyInstant ? rides.filter((x) => x.instant) : rides)

  return (
    <div className="space-y-6">
      {/* ce e tab-ul, într-o frază; ce înseamnă eticheta șoferului, la cerere */}
      <div className="flex flex-col gap-2">
        <p className="max-w-[68ch] text-[17px] text-ink">
          {certified ? (
            <>Loc într-o mașină cu șofer profesionist, la tarif fix: {example.name}, {lei(example.certified_price)} pe loc, față de ~{lei(example.hail_estimate)} o cursă întreagă de ride-hailing. Fără scumpiri la ieșirea de la concert.</>
          ) : (
            <>Un fan cu mașină te ia pe drumul lui și împărțiți benzina, fără profit. Contribuția are plafon, iar un șofer publică cel mult {r.carpool_max_per_day} curse pe zi.</>
          )}
        </p>
        <details className="group text-sm text-muted">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 font-semibold transition hover:text-ink [&::-webkit-details-marker]:hidden">
            {certified ? <ShieldCheck className="size-4 text-primary" aria-hidden /> : <BadgeCheck className="size-4 text-primary" aria-hidden />}
            Ce verificăm la {certified ? 'un șofer certificat NIBIRU' : 'un șofer verificat'}
            <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
          </summary>
          <p className="max-w-[68ch] pb-1 pl-6">
            {certified
              ? <>Permisul și istoricul de sancțiuni, cel puțin {r.pro_min_age} de ani, atestat profesional, cazier fără înscrieri, aviz medical și psihologic, mașină autorizată și o întâlnire față în față cu organizatorul. Pentru gară și stațiunile vecine, unde nu sunt aplicații de ride-hailing; un grup plătește cel mult {r.group_cap_percent}% din cursa întreagă.</>
              : <>Permis de cel puțin {r.min_experience_years} ani și, în istoricul de sancțiuni de la MAI, nicio suspendare pentru alcool, substanțe sau fugă de la accident în ultimii {r.serious_lookback_years} ani. Pentru drumuri scurte cu șofer profesionist, vezi „Ride sharing”.</>}
          </p>
        </details>
      </div>

      {views.length > 1 && <Chips label="Ce vrei să faci" value={view} onChange={(v) => go(v)} items={views} />}

      {view === 'cauta' && certified && <RideRequest options={options} mine={mine} onMine={(m) => { setMine(m); loadRides() }} />}

      {view === 'cauta' && (
        <section aria-labelledby="curse-h" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h2 id="curse-h" className="text-2xl font-semibold text-ink">
              {shown ? `${shown.length} ${shown.length === 1 ? 'cursă' : 'curse'}` : 'Curse'}
              {certified && <span className="text-base font-normal text-muted"> în orar</span>}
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
              {!certified && (
                <span className="flex min-h-11 items-center gap-2 rounded-full bg-subtle py-1 pr-1 pl-4 text-sm font-semibold text-ink">
                  <Users className="size-4" aria-hidden /><span className="sr-only">Câți pasageri sunteți</span>
                  <QuantityStepper value={passengers} onChange={setPassengers} min={1} max={r.carpool_max_seats} label="pasageri" size="sm" />
                </span>
              )}
            </div>
          </div>
          {!certified && (
            <div className="flex flex-wrap items-center gap-2">
              <Chips label="Sortează" value={sort} onChange={setSort} items={[['devreme', 'Cea mai devreme'], ['ieftin', 'Cel mai ieftin'], ['nota', 'Cea mai bună notă']]} />
              <button type="button" role="switch" aria-checked={onlyInstant} onClick={() => setOnlyInstant(!onlyInstant)}
                className={cn('flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition', onlyInstant ? 'bg-ink text-canvas' : 'bg-subtle text-ink hover:bg-line-strong')}>
                <Zap className="size-4" aria-hidden /> Rezervare instantă
              </button>
            </div>
          )}
          {!shown ? <div className="h-48 rounded-3xl bg-surface" aria-hidden /> : shown.length === 0 ? (
            <EmptyState level={2} icon={<Car className="size-8" aria-hidden />} title="Nicio cursă pentru ce cauți"
              description={certified ? 'Schimbă ziua sau localitatea, sau cere o mașină mai sus: te anunțăm când apare.' : passengers > 1 ? `Nicio cursă cu ${passengers} locuri libere. Încearcă cu mai puțini pasageri sau altă zi.` : 'Schimbă ziua sau localitatea. Dacă ai mașină, oferă tu o cursă.'}
              action={user && !certified ? <Button onClick={() => go('sofer')}>Oferă o cursă</Button> : undefined} />
          ) : (
            <div className="space-y-6">
              {byDay(shown, certified ? 'devreme' : sort).map(([d, list]) => (
                <section key={d} aria-label={d} className="space-y-2">
                  <h3 className="text-sm font-semibold text-muted first-letter:uppercase">{d}</h3>
                  <ul className="overflow-hidden rounded-3xl bg-surface">
                    {list.map((ride, i) => (
                      <li key={ride.id} className={i ? 'border-t border-line' : ''}>
                        <RideCard ride={ride} options={options} passengers={certified ? 1 : passengers} onBooked={(m) => {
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
                  {driver.tag === 'certified' ? 'Ai eticheta „Șofer certificat NIBIRU”' : STATE_TEXT[driver.state]}
                </h2>
                <DriverTagBadge tag={driver.tag} />
              </div>
              {!certified && <CheckList driver={driver} />}
              <p className="text-sm text-muted">
                {driver.vehicle && <>{driver.vehicle.make}, {driver.vehicle.color}, {driver.vehicle.plate}. </>}
                {driver.valid_until && <>Verificarea e valabilă până pe {dateOf(driver.valid_until)}. </>}
                {driver.rating != null && <>Nota ta: {driver.rating.toLocaleString('ro-RO')} din {driver.ratings} note. </>}
                {driver.demo && 'Verificat cu documente de test. '}
                {!certified && driver.tag === 'driver' && 'Pentru curse cu tarif fix, cere eticheta de șofer certificat în tab-ul „Ride sharing”.'}
              </p>
              {!certified && <Button size="sm" variant="secondary" onClick={() => setReverify(!reverify)}>{reverify ? 'Închide' : 'Reia verificarea'}</Button>}
            </Card>
          )}

          {/* Carpooling: întâi eticheta de șofer verificat, apoi publici */}
          {!certified && driver?.state === 'verified' && !reverify && (
            <PublishRide options={options} driver={driver} kind="carpool" peaks={[]} onPublished={() => { loadMine(); loadRides() }} />
          )}
          {!certified && (!driver || driver.state !== 'verified' || reverify) && driver?.state !== 'suspended' && (
            <DriverVerify options={options} current={driver} onDone={() => { setReverify(false); loadMine() }} />
          )}

          {/* Ride sharing: eticheta de șofer verificat, apoi dosarul și organizatorul, apoi publici */}
          {certified && driver?.tag === 'certified' && (
            <PublishRide options={options} driver={driver} kind="certified" peaks={mine.peaks} onPublished={() => { loadMine(); loadRides() }} />
          )}
          {certified && driver?.tag === 'driver' && <CertifiedApply options={options} driver={driver} onDone={loadMine} />}
          {certified && !driver?.tag && (
            <EmptyState level={2} icon={<ShieldCheck className="size-8" aria-hidden />} title="Întâi eticheta de șofer verificat"
              description="Eticheta de șofer certificat se construiește peste cea de șofer verificat: permisul și istoricul de sancțiuni de la MAI. O iei în tab-ul „Carpooling”."
              action={<Button onClick={() => go('sofer', TAB.carpool)}>Verifică-mă ca șofer</Button>} />
          )}
        </div>
      ))}

      {view === 'organizator' && organizer && certified && <OrganizerPanel />}
    </div>
  )
}
