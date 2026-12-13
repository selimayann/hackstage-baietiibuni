// Owner: Ayan. Șoferul verificat publică o cursă: carpooling (contribuție plafonată) sau, dacă e certificat, tarif fix.
import { BellRing, ParkingSquare } from 'lucide-react'
import { useMemo, useState } from 'react'
import { publishRide, type CarpoolOptions, type DriverStatus, type Peak, type Ride, type RideDirection, type RideKind } from '../../api/carpool'
import { Button, Card, Checkbox, cn, Input, Select } from '../ui'
import { dayOf, hourOf, lei, toLocalInput } from './format'

interface Props {
  options: CarpoolOptions
  driver: DriverStatus
  /** secțiunea din care se publică: carpooling sau ride sharing */
  kind: RideKind
  peaks: Peak[]
  onPublished: (ride: Ride) => void
}

function Choice<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {items.map(([id, text]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}
          className={cn('min-h-11 rounded-full px-4 text-sm font-semibold transition', value === id ? 'bg-primary text-on-primary' : 'bg-subtle text-ink hover:bg-line-strong')}>
          {text}
        </button>
      ))}
    </div>
  )
}

export default function PublishRide({ options, driver, kind, peaks, onPublished }: Props) {
  const [direction, setDirection] = useState<RideDirection>('to')
  const [place, setPlace] = useState('')
  const [when, setWhen] = useState(() => toLocalInput(new Date(Date.now() + 24 * 3600_000)))
  const [seats, setSeats] = useState(3)
  const [price, setPrice] = useState('')
  const [instant, setInstant] = useState(true)
  const [pickup, setPickup] = useState('')
  const [notes, setNotes] = useState('')
  const [prefs, setPrefs] = useState<string[]>(['fara_fumat'])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Ride | null>(null)

  const spot = options.places.find((p) => p.slug === place)
  const certified = kind === 'certified'
  const maxSeats = Math.min(certified ? options.rules.certified_max_seats : options.rules.carpool_max_seats, (driver.vehicle?.seats ?? 5) - 1)
  const places = useMemo(() => options.places.map((p) => ({ value: p.slug, label: `${p.name} (~${p.km} km)` })), [options.places])
  const upcoming = peaks.filter((p) => new Date(p.at).getTime() > Date.now())

  function fromPeak(p: Peak) {
    setDirection(p.kind === 'exit' ? 'from' : 'to')
    // la plecări, mașina pleacă odată cu lumea; la sosiri, cu o oră înainte, ca fanii să ajungă la timp
    setWhen(toLocalInput(new Date(new Date(p.at).getTime() - (p.kind === 'exit' ? 0 : 3600_000))))
    setPickup(p.kind === 'exit' ? 'Parcarea NIBIRU' : '')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setDone(null)
    setBusy(true)
    try {
      const ride = await publishRide({
        kind, direction, place, departs_at: new Date(when).toISOString(), seats,
        price: certified ? undefined : Number(price || spot?.carpool_suggested || 0), instant: certified ? true : instant,
        pickup: pickup || undefined, notes: notes || undefined, prefs: certified ? undefined : prefs,
      })
      setDone(ride)
      onPublished(ride)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cursa nu a putut fi publicată.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section" aria-labelledby="pub-h" className="space-y-5">
      <h2 id="pub-h" className="text-2xl text-ink">{certified ? 'Publică o cursă cu tarif fix' : 'Oferă o cursă'}</h2>

      {certified && upcoming.length > 0 && (
        <div className="space-y-2 rounded-2xl bg-subtle p-4">
          <p className="flex items-center gap-2 font-semibold text-ink"><BellRing className="size-5 text-primary" aria-hidden /> Vârfuri prognozate</p>
          <ul className="space-y-2">
            {upcoming.slice(0, 4).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="text-muted">
                  <strong className="text-ink">{dayOf(p.at)}, {hourOf(p.at)}</strong>: {p.kind === 'exit' ? 'pleacă lumea de la' : 'vine lumea la'} „{p.title}”
                  {p.source === 'simulat' && ' (simulat)'}
                </span>
                <Button size="sm" variant="secondary" onClick={() => fromPeak(p)}>Publică la vârf</Button>
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-1.5 text-sm text-muted"><ParkingSquare className="size-4" aria-hidden /> Ai loc rezervat în parcarea NIBIRU; îl primești când publici cursa.</p>
        </div>
      )}

      <form onSubmit={submit} className="space-y-5">
        <Choice label="Sensul" value={direction} onChange={setDirection} items={[['to', 'Spre festival'], ['from', 'De la festival']]} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={direction === 'to' ? 'De unde pleci' : 'Unde mergi'} value={place} onChange={(e) => { setPlace(e.target.value); setPrice('') }}
            options={places} placeholder="Alege localitatea" required />
          <Input label="Plecarea" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
          <Input label="Locuri oferite" type="number" min={1} max={maxSeats} value={seats} onChange={(e) => setSeats(Number(e.target.value))}
            hint={`Cel mult ${maxSeats}.`} required />
          {certified ? (
            <div className="rounded-field bg-subtle p-4 text-sm">
              <p className="text-muted">Tarif fix pe loc</p>
              <p className="text-2xl font-bold text-price">{spot ? lei(spot.certified_price) : 'alege localitatea'}</p>
              {spot && <p className="mt-1 text-muted">Un grup plătește cel mult {lei(spot.group_max)}. Estimare ride-hailing: {lei(spot.hail_estimate)} pe cursă.</p>}
            </div>
          ) : (
            <Input label="Contribuția pe loc (lei)" type="number" min={0} max={spot?.carpool_max} step="1" value={price}
              placeholder={spot ? String(spot.carpool_suggested) : ''} onChange={(e) => setPrice(e.target.value)}
              hint={spot ? `Recomandat ${lei(spot.carpool_suggested)}, cel mult ${lei(spot.carpool_max)}: doar împarți costurile.` : 'Alege întâi localitatea.'} />
          )}
          <Input label="Locul de întâlnire" placeholder={direction === 'from' ? 'Parcarea NIBIRU' : 'Gara de Nord, la ceas'} value={pickup}
            onChange={(e) => setPickup(e.target.value)} maxLength={80} />
          <Input label="Altceva de știut" placeholder="Loc pentru un rucsac de fiecare" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={200} />
        </div>
        {!certified && (
          <Checkbox checked={instant} onChange={(e) => setInstant(e.target.checked)}
            label="Locul se rezervă pe loc" hint="Debifat: primești cererea și alegi tu pe cine iei." />
        )}
        {!certified && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-ink">Cum e drumul cu tine</legend>
            <div className="flex flex-wrap gap-2">
              {options.prefs.map((p) => {
                const on = prefs.includes(p.id)
                return (
                  <button key={p.id} type="button" role="checkbox" aria-checked={on}
                    onClick={() => setPrefs(on ? prefs.filter((x) => x !== p.id) : [...prefs, p.id])}
                    className={cn('min-h-10 rounded-full px-4 text-sm font-semibold transition', on ? 'bg-primary text-on-primary' : 'bg-subtle text-ink hover:bg-line-strong')}>
                    {p.label}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )}
        {!certified && <p className="text-sm text-muted">La carpooling poți publica cel mult {options.rules.carpool_max_per_day} curse pe zi: e drumul tău, nu un serviciu de transport.</p>}
        {error && <p role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">{error}</p>}
        {done && (
          <p role="status" className="rounded-2xl bg-success-soft p-4 text-sm text-success">
            Cursa e publicată: {dayOf(done.departs_at)}, {hourOf(done.departs_at)}.
            {done.spot && ` Locul tău din parcarea NIBIRU: ${done.spot}.`}
            {done.kind === 'certified' && !done.spot && ' Toate locurile rezervate sunt ocupate la ora aceea: oprește la punctul de îmbarcare.'}
          </p>
        )}
        <Button type="submit" loading={busy} disabled={!place}>Publică cursa</Button>
      </form>
    </Card>
  )
}
