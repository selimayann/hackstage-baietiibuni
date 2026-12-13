// Owner: Ayan. O secțiune de drum cu mașina din /drum. Aceeași pagină pentru cele două feluri de curse:
// - `carpool` (tab-ul „Carpooling”): un fan cu eticheta „Șofer verificat” împarte costurile drumului lui;
// - `certified` (tab-ul „Ride sharing”): șoferi cu eticheta „Șofer certificat NIBIRU”, tarif fix pe loc.
// Plățile sunt SIMULATE, din portofelul de festival. Contract: backend/app/core/carpool.py.
import { BadgeCheck, Car, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  getCarpoolOptions, getMyCarpool, searchRides,
  type CarpoolOptions, type MyCarpool, type Ride, type RideDirection, type RideKind,
} from '../../api/carpool'
import { Button, Card, cn, EmptyState, ErrorState, Input, PageSpinner, Select, Spinner } from '../ui'
import { toast } from '../ui/Toast'
import { useAuth } from '../../state/AuthContext'
import CertifiedApply from './CertifiedApply'
import DriverVerify, { CheckList } from './DriverVerify'
import MyTrips from './MyTrips'
import OrganizerPanel from './OrganizerPanel'
import PublishRide from './PublishRide'
import RideCard, { DriverTagBadge } from './RideCard'
import { dateOf, lei, TAB } from './format'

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

  const certified = kind === 'certified'
  const organizer = user?.role === 'organizer'
  const views: [View, string][] = [['cauta', 'Caută o cursă']]
  if (user) views.push(['ale-mele', 'Cursele mele'], ['sofer', certified ? 'Sunt șofer' : 'Oferă o cursă'])
  if (organizer && certified) views.push(['organizator', 'Organizator'])
  const wanted = params.get('vezi') as View | null
  const view: View = views.some(([id]) => id === wanted) ? wanted! : 'cauta'
  const go = (v: View, tab = TAB[kind]) => setParams({ tab, vezi: v }, { replace: true })

  const loadRides = useCallback(() => {
    searchRides({ kind, direction, place, day }).then(setRides, setError)
  }, [kind, direction, place, day])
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

  return (
    <div className="space-y-6">
      <Card padding="md" className="space-y-3">
        {certified ? (
          <>
            <h2 className="flex items-center gap-2 text-xl text-ink"><ShieldCheck className="size-5 text-primary" aria-hidden /> Ride sharing cu șoferi certificați NIBIRU</h2>
            <p className="max-w-prose text-sm text-muted">
              Pentru gară și stațiunile vecine, unde nu sunt aplicații de ride-hailing. Îți rezervi un loc într-o mașină cu șofer profesionist și mergi împreună cu alți fani.
              Tarif fix pe loc, fără scumpiri la ieșirea de la concert: {example.name}, {lei(example.certified_price)} pe loc, față de aproximativ {lei(example.hail_estimate)} o cursă
              întreagă de ride-hailing (estimare). Un grup plătește cel mult {r.group_cap_percent}% din ea.
            </p>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <DriverTagBadge tag="certified" />
              înseamnă: permis și istoric de sancțiuni verificate, cel puțin {r.pro_min_age} de ani, atestat profesional, cazier fără înscrieri, aviz medical și psihologic,
              mașină autorizată, și văzut față în față de organizator.
            </p>
          </>
        ) : (
          <>
            <h2 className="flex items-center gap-2 text-xl text-ink"><Car className="size-5 text-primary" aria-hidden /> Carpooling între fani</h2>
            <p className="max-w-prose text-sm text-muted">
              Un fan cu mașină te ia pe drumul lui și împărțiți costurile, fără profit: contribuția pe loc are plafon, iar șoferul publică cel mult {r.carpool_max_per_day} curse pe zi.
              Pentru drumuri scurte cu șofer profesionist, vezi tab-ul „Ride sharing”.
            </p>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <DriverTagBadge tag="driver" />
              înseamnă: permis valabil de cel puțin {r.min_experience_years} ani și, în istoricul de sancțiuni emis de MAI, nicio suspendare pentru alcool, substanțe sau fugă de la accident
              în ultimii {r.serious_lookback_years} ani.
            </p>
          </>
        )}
      </Card>

      <Chips label="Ce vrei să faci" value={view} onChange={(v) => go(v)} items={views} />

      {view === 'cauta' && (
        <section aria-label="Curse" className="space-y-4">
          <Card padding="md" className="space-y-4">
            <Chips label="Sensul" value={direction} onChange={setDirection} items={[['', 'Ambele sensuri'], ['to', 'Spre festival'], ['from', 'De la festival']]} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Localitatea" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Oricare"
                options={places.map((p) => ({ value: p.slug, label: `${p.name} (~${p.km} km)` }))} />
              <Input label="Ziua" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            </div>
          </Card>
          {!rides ? <div className="grid place-items-center py-10"><Spinner /></div> : rides.length === 0 ? (
            <EmptyState level={2} icon={<Car className="size-8" aria-hidden />} title="Nicio cursă pentru ce cauți"
              description={certified ? 'Schimbă ziua sau localitatea. Șoferii certificați publică mai multe curse înaintea vârfurilor.' : 'Schimbă ziua sau localitatea. Dacă ai mașină, oferă tu o cursă.'}
              action={user && !certified ? <Button onClick={() => go('sofer')}>Oferă o cursă</Button> : undefined} />
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {rides.map((ride) => (
                <li key={ride.id}>
                  <RideCard ride={ride} options={options} onBooked={(m) => {
                    setMine(m)
                    loadRides()
                    toast({ title: ride.instant ? 'Ai loc în mașină' : 'Cererea a plecat la șofer', body: 'Codul de urcare e în „Cursele mele”.', tone: 'success' })
                    go('ale-mele')
                  }} />
                </li>
              ))}
            </ul>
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
