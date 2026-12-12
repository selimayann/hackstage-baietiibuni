import { useState } from 'react'
import { getPadelSlots, getTableSlots } from '../../api/client'
import type { BookableSlot } from '../../api/types'
import { useCart } from '../../state/CartContext'
import { Button, Card, cn, ErrorState, Input, PageSpinner, Price } from '../ui'
import AddedNotice, { type BookingResult } from './AddedNotice'
import { SEASON } from './season'
import { errorMessage, useLoad } from './useLoad'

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
      <div className="max-w-xs">
        <Input
          label="Data"
          type="date"
          value={date}
          min={SEASON.start}
          max={SEASON.end}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      {!valid && (
        <p role="alert" className="mt-4 rounded-2xl bg-warning-soft p-3 text-warning">
          Alege o zi din sezonul 1 iulie – 31 august 2027.
        </p>
      )}
      {error !== undefined && <ErrorState className="mt-4" error={error} onRetry={reload} />}
      {loading && <PageSpinner label="Se verifică orele libere…" />}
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
    <Card as="li">
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <h2 className="text-lg font-bold">{info.name}</h2>
        <Price amount={price} />
      </div>
      <p className="mt-1 text-muted">{info.note}</p>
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
            className={cn(
              'min-h-11 min-w-24 rounded-2xl px-3 py-2 ring-1 ring-inset disabled:cursor-not-allowed disabled:text-muted disabled:ring-line',
              chosen?.time === s.time ? 'bg-primary text-on-primary ring-primary' : 'bg-surface ring-line-strong enabled:hover:bg-subtle',
            )}
          >
            <span className="block font-semibold">{s.time}</span>
            <span className="block text-xs">{s.qty_left === 0 ? 'ocupat' : s.qty_left === 1 ? '1 liber' : `${s.qty_left} libere`}</span>
          </button>
        ))}
      </div>
      <Button loading={busy} disabled={!chosen} onClick={book} className="mt-4">
        {chosen ? `Rezervă la ${chosen.time}` : 'Alege o oră'}
      </Button>
      <AddedNotice result={result} />
    </Card>
  )
}
