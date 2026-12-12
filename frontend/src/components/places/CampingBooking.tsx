import { useState } from 'react'
import { getCampingAvailability } from '../../api/client'
import type { CampingOption } from '../../api/types'
import { useCart } from '../../state/CartContext'
import AddedNotice, { type BookingResult } from './AddedNotice'
import { addDays, MAX_GUESTS, MAX_NIGHTS, nightsBetween, SEASON } from './season'
import { LoadError, Loading } from './Status'
import { errorMessage, useLoad } from './useLoad'
import { formatPrice, plural } from './utils'

const field = 'mt-1 block w-full rounded-lg border border-slate-400 bg-white px-3 py-2.5 text-slate-900'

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
        <label className="font-medium">
          Sosire
          <input
            type="date"
            value={from}
            min={SEASON.start}
            max={SEASON.end}
            onChange={(e) => {
              const next = e.target.value
              setFrom(next)
              if (next && nightsBetween(next, to) < 1) setTo(addDays(next, 1))
            }}
            className={field}
          />
        </label>
        <label className="font-medium">
          Plecare
          <input
            type="date"
            value={to}
            min={from ? addDays(from, 1) : SEASON.start}
            max={lastDeparture}
            onChange={(e) => setTo(e.target.value)}
            className={field}
          />
        </label>
        <label className="font-medium">
          Persoane
          <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className={field}>
            {Array.from({ length: MAX_GUESTS }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
      </div>

      {!valid && (
        <p role="alert" className="mt-4 rounded-lg bg-amber-100 p-3 text-amber-950">
          Alege între 1 și {MAX_NIGHTS} nopți, în sezonul 1 iulie – 31 august 2027.
        </p>
      )}
      {error !== undefined && <LoadError error={error} onRetry={reload} />}
      {loading && <Loading label="Se verifică locurile libere…" />}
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
    <li className="rounded-xl border border-slate-300 p-5">
      <div className="grid gap-5 md:grid-cols-[1fr_18rem]">
        <div>
          <h2 className="text-lg font-bold">{product.name}</h2>
          <p className="mt-1 text-slate-700">{product.description}</p>
          <p className="mt-2 text-sm text-slate-600">{product.perks.join(' · ')}</p>
          <p className="mt-3">
            <strong>{formatPrice(product.price_total)}</strong> pe noapte, pentru cel mult {plural(capacity, 'persoană', 'persoane')}
          </p>
          <p className={`mt-1 text-sm ${enough ? 'text-emerald-800' : 'font-semibold text-red-800'}`}>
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
            <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatPrice(total)}</dd>
            </div>
          </dl>
          <button
            type="button"
            disabled={!enough || busy}
            onClick={add}
            className="mt-3 w-full rounded-lg bg-sky-800 px-4 py-3 font-semibold text-white hover:bg-sky-900 disabled:bg-slate-300 disabled:text-slate-600"
          >
            {busy ? 'Se adaugă…' : enough ? 'Adaugă în coș' : 'Indisponibil'}
          </button>
        </div>
      </div>
      <AddedNotice result={result} />
    </li>
  )
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd>{formatPrice(value)}</dd>
    </div>
  )
}
