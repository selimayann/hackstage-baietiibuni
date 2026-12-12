import { useState } from 'react'
import { getPadelSlots, getTableSlots } from '../../api/client'
import type { BookableSlot } from '../../api/types'
import { useCart } from '../../state/CartContext'
import AddedNotice, { type BookingResult } from './AddedNotice'
import { SEASON } from './season'
import { LoadError, Loading } from './Status'
import { errorMessage, useLoad } from './useLoad'
import { formatPrice } from './utils'

// BookableSlot nu conține numele produsului, deci îl ținem aici (aceleași sku-uri ca în bookables.json).
const NAMES: Record<string, { name: string; note: string }> = {
  'masa-gradina-4': { name: 'Masă pentru 4 persoane', note: 'Grădina de Bere, două ore' },
  'masa-gradina-8': { name: 'Masă lungă pentru 8 persoane', note: 'Grădina de Bere, două ore' },
  'padel-teren': { name: 'Teren de padel', note: 'Cel mult 4 jucători, 90 de minute, nocturnă inclusă' },
}

export default function SlotBooking({ kind }: { kind: 'mese' | 'padel' }) {
  const [date, setDate] = useState('2027-07-14')
  const valid = date >= SEASON.start && date <= SEASON.end
  const { data, error, loading, reload } = useLoad(valid ? `${kind}|${date}` : null, () =>
    kind === 'mese' ? getTableSlots(date) : getPadelSlots(date),
  )
  const slots = data ?? []
  const skus = [...new Set(slots.map((s) => s.sku))]

  return (
    <div>
      <label className="block max-w-xs font-medium">
        Data
        <input
          type="date"
          value={date}
          min={SEASON.start}
          max={SEASON.end}
          onChange={(e) => setDate(e.target.value)}
          className="mt-1 block w-full rounded-lg border border-slate-400 bg-white px-3 py-2.5 text-slate-900"
        />
      </label>
      {!valid && (
        <p role="alert" className="mt-4 rounded-lg bg-amber-100 p-3 text-amber-950">
          Alege o zi din sezonul 1 iulie – 31 august 2027.
        </p>
      )}
      {error !== undefined && <LoadError error={error} onRetry={reload} />}
      {loading && <Loading label="Se verifică orele libere…" />}
      <ul className="mt-6 grid gap-4">
        {skus.map((sku) => (
          <SlotCard key={`${sku}|${date}`} slots={slots.filter((s) => s.sku === sku)} onAdded={reload} />
        ))}
      </ul>
    </div>
  )
}

function SlotCard({ slots, onAdded }: { slots: BookableSlot[]; onAdded: () => Promise<void> }) {
  const { addItem } = useCart()
  const [time, setTime] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<BookingResult | null>(null)

  const { sku, date, price } = slots[0]
  const info = NAMES[sku] ?? { name: sku, note: '' }
  const chosen = slots.find((s) => s.time === time && s.qty_left > 0)

  const book = async () => {
    if (!chosen) return
    setBusy(true)
    try {
      const cart = await addItem(sku, 1, { date, time: chosen.time })
      setResult({ ok: true, warnings: cart.warnings })
      setTime(null)
    } catch (e) {
      setResult({ ok: false, message: errorMessage(e) })
    }
    setBusy(false)
    await onAdded()
  }

  return (
    <li className="rounded-xl border border-slate-300 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-lg font-bold">{info.name}</h2>
        <p><strong>{formatPrice(price)}</strong>, cu comisioane</p>
      </div>
      <p className="mt-1 text-slate-700">{info.note}</p>
      <div role="group" aria-label={`Ora pentru ${info.name}`} className="mt-4 flex flex-wrap gap-2">
        {slots.map((s) => (
          <button
            key={s.time}
            type="button"
            disabled={s.qty_left === 0}
            aria-pressed={chosen?.time === s.time}
            onClick={() => {
              setTime(s.time)
              setResult(null)
            }}
            className="min-w-24 rounded-lg border border-slate-400 px-3 py-2 hover:border-sky-800 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 aria-pressed:border-sky-800 aria-pressed:bg-sky-800 aria-pressed:text-white"
          >
            <span className="block font-semibold">{s.time}</span>
            <span className="block text-xs">{s.qty_left === 0 ? 'ocupat' : s.qty_left === 1 ? '1 liber' : `${s.qty_left} libere`}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={!chosen || busy}
        onClick={book}
        className="mt-4 rounded-lg bg-sky-800 px-5 py-3 font-semibold text-white hover:bg-sky-900 disabled:bg-slate-300 disabled:text-slate-600"
      >
        {busy ? 'Se adaugă…' : chosen ? `Rezervă la ${chosen.time}` : 'Alege o oră'}
      </button>
      <AddedNotice result={result} />
    </li>
  )
}
