import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { TransportTrip } from '../../api/types'
import { useCart } from '../../state/CartContext'
import AddedNotice, { type BookingResult } from '../places/AddedNotice'
import PriceLines from '../places/PriceLines'
import { errorMessage } from '../places/useLoad'
import { plural } from '../places/utils'
import { Button, Card, cn } from '../ui'

const hour = (iso: string) => iso.slice(11, 16) // ora locală a festivalului, oricare ar fi fusul browserului

interface Props {
  title: string
  day: string
  /** cursele aceleiași rute, într-o zi */
  trips: TransportTrip[]
  seats: number
  onAdded: () => Promise<void>
}

export default function TripCard({ title, day, trips, seats, onAdded }: Props) {
  const { addItem } = useCart()
  const [tripId, setTripId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<BookingResult | null>(null)

  if (!trips.length) return null
  const { product, from, to } = trips[0]
  const chosen = trips.find((t) => t.id === tripId && t.seats_left >= seats)

  const book = async () => {
    if (!chosen) return
    setBusy(true)
    try {
      const cart = await addItem(product.sku, seats, chosen.selection)
      setResult({ ok: true, warnings: cart.warnings })
      setTripId(null)
    } catch (e) {
      setResult({ ok: false, message: errorMessage(e) })
    }
    setBusy(false)
    await onAdded()
  }

  return (
    <Card as="section" aria-label={`${title}: ${from} – ${to}, ${day}`}>
      <div className="grid gap-5 md:grid-cols-[1fr_18rem]">
        <div>
          <h2 className="flex flex-wrap items-center gap-x-2 text-lg font-bold">
            {title}: {from} <ArrowRight aria-label="spre" className="size-4 text-primary" /> {to}
          </h2>
          <p className="mt-1 font-semibold">{day}</p>
          <p className="mt-1 text-sm text-muted">{product.description}</p>
          <p className="mt-1 text-sm text-muted">{product.perks.join(' · ')}</p>
          <div role="group" aria-label={`Ora de plecare, ${title.toLowerCase()}`} className="mt-4 flex flex-wrap gap-2">
            {trips.map((t) => {
              const full = t.seats_left < seats
              const active = chosen?.id === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={full}
                  aria-pressed={active}
                  onClick={() => {
                    setTripId(t.id)
                    setResult(null)
                  }}
                  className={cn(
                    'min-h-11 min-w-32 rounded-2xl px-3 py-2 text-center ring-1 ring-inset disabled:cursor-not-allowed disabled:text-muted disabled:ring-line',
                    active ? 'bg-primary text-on-primary ring-primary' : 'bg-surface ring-line-strong enabled:hover:bg-subtle',
                  )}
                >
                  <span className="block font-semibold">{hour(t.departs_at)}</span>
                  <span className="block text-xs">ajunge la {hour(t.arrives_at)}</span>
                  <span className="block text-xs">{t.seats_left === 0 ? 'plin' : plural(t.seats_left, 'loc liber', 'locuri libere')}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <PriceLines product={product} label={plural(seats, 'loc', 'locuri')} multiplier={seats} />
          <Button fullWidth loading={busy} disabled={!chosen} onClick={book} className="mt-3">
            {chosen ? `Rezervă la ${hour(chosen.departs_at)}` : 'Alege o oră'}
          </Button>
        </div>
      </div>
      <AddedNotice result={result} />
    </Card>
  )
}
