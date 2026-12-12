// Owner: Robert. O categorie de bilet: zone, beneficii, badge, stoc, sold out, val de preț și cantitate.
import { Check, ChevronDown, TrendingUp } from 'lucide-react'
import { useId, useState } from 'react'
import type { Product } from '../../api/types'
import FeeBreakdown from './FeeBreakdown'
import { formatDate, formatRon, relativeDays } from './format'
import PriceTag from './PriceTag'
import QuantityStepper from './QuantityStepper'

export default function TicketTierCard({ product, qty, onQty }: { product: Product; qty: number; onQty: (n: number) => void }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const lowStock = !product.sold_out && product.stock > 0 && product.stock <= 20
  const maxQty = Math.min(10, product.stock)
  const accent = product.highlight_color ?? '#0f172a'

  return (
    <article
      className={`rounded-2xl border bg-white/[0.04] p-4 shadow-sm transition ${qty > 0 ? 'border-amber-400 ring-1 ring-amber-400' : 'border-white/10'} ${product.sold_out ? 'opacity-60' : ''}`}
      style={{ borderTopWidth: 4, borderTopColor: accent }}
      aria-labelledby={`${id}-name`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={`${id}-name`} className="font-semibold text-white">{product.name}</h3>
            {product.badge && (
              <span className="rounded-full px-2 py-0.5 text-xs font-semibold text-white" style={{ background: accent }}>{product.badge}</span>
            )}
            {product.wave && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/70">{product.wave.current}</span>}
          </div>
          {product.zones && product.zones.length > 0 && (
            <p className="mt-1 text-sm text-white/55">Zone: {product.zones.join(', ')}</p>
          )}
        </div>
        <PriceTag amount={product.price_total} old={product.old_price} />
      </div>

      {product.perks.length > 0 && (
        <ul className="mt-3 grid gap-1 text-sm text-white/80 sm:grid-cols-2">
          {product.perks.map((p) => (
            <li key={p} className="flex items-start gap-1.5"><Check size={15} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />{p}</li>
          ))}
        </ul>
      )}

      {product.wave?.next_price && product.wave.next_starts_at && !product.sold_out && (
        <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
          <TrendingUp size={15} aria-hidden="true" />
          Prețul de bază crește la <strong>{formatRon(product.wave.next_price)}</strong> {relativeDays(product.wave.next_starts_at)}
          <span className="text-amber-300/80">({formatDate(product.wave.next_starts_at)})</span>
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className="flex items-center gap-1 text-sm text-amber-300 underline-offset-2 hover:underline"
          aria-expanded={open}
          aria-controls={`${id}-fees`}
          onClick={() => setOpen((o) => !o)}
        >
          Ce include prețul <ChevronDown size={14} className={`transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {product.sold_out ? (
          <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-semibold text-white/70">Sold out</span>
        ) : (
          <div className="flex items-center gap-3">
            {lowStock && <span className="text-xs font-medium text-red-300">Doar {product.stock} rămase</span>}
            <QuantityStepper value={qty} onChange={onQty} max={maxQty} label={product.name} />
          </div>
        )}
      </div>
      {open && (
        <div id={`${id}-fees`} className="mt-3 rounded-xl bg-white/5 p-3">
          <FeeBreakdown base={product.base_price} fees={product.fees} />
        </div>
      )}
    </article>
  )
}
