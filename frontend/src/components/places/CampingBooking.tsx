import { useState } from 'react'
import { getCampingAvailability } from '../../api/client'
import type { CampingOption } from '../../api/types'
import { useCart } from '../../state/CartContext'
import { Button, Card, cn, ErrorState, formatRON, Input, PageSpinner, Select } from '../ui'
import AddedNotice, { type BookingResult } from './AddedNotice'
import { addDays, MAX_GUESTS, MAX_NIGHTS, nightsBetween, SEASON } from './season'
import { errorMessage, useLoad } from './useLoad'
import { plural } from './utils'

const GUEST_OPTIONS = Array.from({ length: MAX_GUESTS }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))

export default function CampingBooking() {
  const [from, setFrom] = useState('2027-07-14')
  const [to, setTo] = useState('2027-07-17')
  const [guests, setGuests] = useState(2)

  const nights = nightsBetween(from, to)
  const lastDeparture = addDays(SEASON.end, 1)
  const inSeason = from >= SEASON.start && to <= lastDeparture
  const valid = nights >= 1 && nights <= MAX_NIGHTS && inSeason
  const key = valid ? `${from}|${to}|${guests}` : null
  const { data, error, loading, reload } = useLoad(key, () => getCampingAvailability(from, to, guests))

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Sosire"
          type="date"
          value={from}
          min={SEASON.start}
          max={SEASON.end}
          onChange={(e) => {
            const next = e.target.value
            setFrom(next)
            if (next && nightsBetween(next, to) < 1) setTo(addDays(next, 1))
          }}
        />
        <Input
          label="Plecare"
          type="date"
          value={to}
          min={from ? addDays(from, 1) : SEASON.start}
          max={lastDeparture}
          onChange={(e) => setTo(e.target.value)}
        />
        <Select
          label="Persoane"
          value={guests}
          onChange={(e) => setGuests(Number(e.target.value))}
          options={GUEST_OPTIONS}
        />
      </div>

      {!valid && (
        <p role="alert" className="mt-4 rounded-2xl bg-warning-soft p-3 text-warning">
          Alege între 1 și {MAX_NIGHTS} nopți, în sezonul 1 iulie – 31 august 2027.
        </p>
      )}
      {error !== undefined && <ErrorState className="mt-4" error={error} onRetry={reload} />}
      {loading && <PageSpinner label="Se verifică locurile libere…" />}
      {data && (
        <ul className="mt-6 grid gap-4">
          {data.map((o) => (
            // cheia include căutarea: mesajul „adăugat” dispare când schimbi datele
            <Option key={`${o.product.sku}|${key}`} option={o} from={from} to={to} guests={guests} onAdded={reload} />
          ))}
        </ul>
      )}
    </div>
  )
}

interface OptionProps {
  option: CampingOption
  from: string
  to: string
  guests: number
  onAdded: () => Promise<void>
}

function Option({ option, from, to, guests, onAdded }: OptionProps) {
  const { addItem } = useCart()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<BookingResult | null>(null)

  const { product, capacity, availability } = option
  const nights = availability.length
  const units = Math.ceil(guests / capacity)
  const left = Math.min(...availability.map((a) => a.qty_left))
  const enough = left >= units
  const total = availability.reduce((sum, a) => sum + a.price, 0) * units
  const multiplier = nights * units

  const add = async () => {
    setBusy(true)
    try {
      const cart = await addItem(product.sku, units, { from, to, guests: String(guests) })
      setResult({ ok: true, warnings: cart.warnings })
    } catch (e) {
      setResult({ ok: false, message: errorMessage(e) })
    }
    setBusy(false)
    await onAdded()
  }

  return (
    <Card as="li">
      <div className="grid gap-5 md:grid-cols-[1fr_18rem]">
        <div>
          <h2 className="text-lg font-bold">{product.name}</h2>
          <p className="mt-1 text-muted">{product.description}</p>
          <p className="mt-2 text-sm text-muted">{product.perks.join(' · ')}</p>
          <p className="mt-3">
            <strong className="text-lg text-price">{formatRON(product.price_total)}</strong> pe noapte, pentru cel mult {plural(capacity, 'persoană', 'persoane')}
          </p>
          <p className={cn('mt-1 text-sm', enough ? 'text-success' : 'font-semibold text-danger')}>
            {enough
              ? `${plural(left, 'loc liber', 'locuri libere')} în toate nopțile alese`
              : left === 0
                ? 'Ocupat în cel puțin una dintre nopți'
                : `Grupul are nevoie de ${units}, dar mai ${left === 1 ? 'e liber doar 1' : `sunt libere doar ${left}`}`}
          </p>
        </div>
        <div>
          <dl className="space-y-1 text-sm">
            <Row label={`${plural(nights, 'noapte', 'nopți')}${units > 1 ? ` × ${units}` : ''}`} value={product.base_price * multiplier} />
            {product.fees.map((f) => <Row key={f.type} label={f.label} value={f.amount * multiplier} />)}
            <div className="flex justify-between border-t border-line pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd className="text-price tabular-nums">{formatRON(total)}</dd>
            </div>
          </dl>
          <Button fullWidth loading={busy} disabled={!enough} onClick={add} className="mt-3">
            {enough ? 'Adaugă în coș' : 'Indisponibil'}
          </Button>
        </div>
      </div>
      <AddedNotice result={result} />
    </Card>
  )
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums">{formatRON(value)}</dd>
    </div>
  )
}
