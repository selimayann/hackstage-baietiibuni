import type { Product } from '../../api/types'
import { formatRON } from '../ui'

interface Props {
  product: Product
  /** Ce înseamnă prețul de bază, de exemplu „3 nopți × 2”. */
  label: string
  /** De câte ori se plătește produsul (nopți × unități). */
  multiplier?: number
}

/** Prețul de bază, fiecare comision și totalul, la fel pentru camping, mese și padel. */
export default function PriceLines({ product, label, multiplier = 1 }: Props) {
  return (
    <dl className="space-y-1 text-sm">
      <Row label={label} value={product.base_price * multiplier} />
      {product.fees.map((f) => <Row key={f.type} label={f.label} value={f.amount * multiplier} />)}
      <div className="flex justify-between border-t border-line pt-2 text-base font-bold">
        <dt>Total</dt>
        <dd className="text-price tabular-nums">{formatRON(product.price_total * multiplier)}</dd>
      </div>
    </dl>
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
