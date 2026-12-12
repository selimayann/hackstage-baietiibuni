import { useState } from 'react'
import { getPadelSlots, getTableSlots } from '../../api/client'
import type { BookableSlot } from '../../api/types'
import { useCart } from '../../state/CartContext'
import { Button, Card, cn, ErrorState, Input, PageSpinner } from '../ui'
import AddedNotice, { type BookingResult } from './AddedNotice'
import PriceLines from './PriceLines'
import { SEASON } from './season'
import { errorMessage, useLoad } from './useLoad'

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

  const { sku, date, product } = slots[0]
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

  if (!product) return null // câmp opțional în contract; backend-ul nostru îl trimite mereu

  return (
    <Card as="li">
      <div className="grid gap-5 md:grid-cols-[1fr_18rem]">
        <div>
          <h2 className="text-lg font-bold">{product.name}</h2>
          <p className="mt-1 text-muted">{product.description}</p>
          <p className="mt-2 text-sm text-muted">{product.perks.join(' · ')}</p>
          <div role="group" aria-label={`Ora pentru ${product.name}`} className="mt-4 flex flex-wrap gap-2">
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
        </div>
        <div>
          <PriceLines product={product} label="Rezervare" />
          <Button fullWidth loading={busy} disabled={!chosen} onClick={book} className="mt-3">
            {chosen ? `Rezervă la ${chosen.time}` : 'Alege o oră'}
          </Button>
        </div>
      </div>
      <AddedNotice result={result} />
    </Card>
  )
}
