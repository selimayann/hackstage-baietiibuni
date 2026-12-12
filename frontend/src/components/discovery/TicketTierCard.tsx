// Owner: Robert. O categorie de bilet: zone, beneficii, badge, stoc, sold out, val de preț și cantitate.
import { Check, ChevronDown, TrendingUp } from 'lucide-react'
import { useId, useState } from 'react'
import type { Product } from '../../api/types'
import { Price, PriceBreakdown, QuantityStepper } from '../ui'
import { formatDate, formatRon, relativeDays } from './format'

export default function TicketTierCard({ product, qty, onQty }: { product: Product; qty: number; onQty: (n: number) => void }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const lowStock = !product.sold_out && product.stock > 0 && product.stock <= 20
  // #218: stocul rămas, real. Cu capacitatea (stock_total, dacă o trimite serverul) arătăm procentul,
  // altfel numărul de bilete; sub 20 scrie „Ultimele bilete”.
  const total = (product as Product & { stock_total?: number }).stock_total
  const pct = total ? Math.max(1, Math.round((product.stock / total) * 100)) : null
  const de = (n: number) => (n % 100 >= 20 || n % 100 === 0 ? 'de ' : '')  // „60 de bilete”, dar „12 bilete”
  const wave = product.wave ? `${product.wave.current}: m` : 'M'
  const stockNote = product.sold_out || product.stock <= 0 ? null
    : lowStock ? `Ultimele bilete: mai ${product.stock === 1 ? 'e unul' : `sunt ${product.stock}`}`
    : pct !== null && pct <= 30 ? `${wave}ai sunt ${pct}%`
    : pct === null && product.stock <= 100 ? `${wave}ai sunt ${product.stock} ${de(product.stock)}bilete`
    : null
  const maxQty = Math.min(10, product.stock)
  const accent = product.highlight_color ?? '#111111'

  return (
    <article
      className={`rounded-2xl border bg-surface p-4 shadow-sm transition ${qty > 0 ? 'border-primary ring-1 ring-primary' : 'border-line'} ${product.sold_out ? 'opacity-60' : ''}`}
      style={{ borderTopWidth: 4, borderTopColor: accent }}
      aria-labelledby={`${id}-name`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={`${id}-name`} className="font-semibold text-ink">{product.name}</h3>
            {product.badge && (
              <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: accent, color: readableOn(accent) }}>{product.badge}</span>
            )}
            {product.wave && <span className="rounded-full bg-subtle px-2 py-0.5 text-xs text-muted">{product.wave.current}</span>}
          </div>
          {product.zones && product.zones.length > 0 && (
            <p className="mt-1 text-sm text-muted">Zone: {product.zones.join(', ')}</p>
          )}
        </div>
        <div className="text-right">
          <Price amount={product.price_total} oldAmount={product.old_price ?? undefined} />
          {product.installments && !product.sold_out && (
            <p className="mt-1 text-xs text-muted">
              sau {product.installments.max_count} rate de ≈ <strong className="text-ink">{formatRon(Math.ceil((product.price_total * (1 + product.installments.fee_percent / 100)) / product.installments.max_count))}</strong>
              <span className="block">taxă de rate {product.installments.fee_percent}%</span>
            </p>
          )}
        </div>
      </div>

      {product.perks.length > 0 && (
        <ul className="mt-3 grid gap-1 text-sm text-muted sm:grid-cols-2">
          {product.perks.map((p) => (
            <li key={p} className="flex items-start gap-1.5"><Check size={15} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />{p}</li>
          ))}
        </ul>
      )}

      {stockNote && (
        <p className={`mt-3 text-sm font-semibold ${lowStock ? 'text-danger' : 'text-warning'}`}>{stockNote}</p>
      )}

      {product.wave?.next_price && product.wave.next_starts_at && !product.sold_out && (
        <p className="mt-3 rounded-lg bg-primary/10 px-3 py-2 text-sm leading-snug text-warning">
          <TrendingUp size={15} aria-hidden="true" className="mr-1.5 inline-block align-[-2px]" />
          Prețul de bază crește la <strong>{formatRon(product.wave.next_price)}</strong> {relativeDays(product.wave.next_starts_at)} ({formatDate(product.wave.next_starts_at)})
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className="flex items-center gap-1 text-sm text-price underline-offset-2 hover:underline"
          aria-expanded={open}
          aria-controls={`${id}-fees`}
          onClick={() => setOpen((o) => !o)}
        >
          Ce include prețul <ChevronDown size={14} className={`transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {product.sold_out ? (
          <span className="rounded-full bg-subtle px-3 py-1 text-sm font-semibold text-muted">Sold out</span>
        ) : (
          <div className="flex items-center gap-3">
            <QuantityStepper value={qty} onChange={onQty} max={maxQty} label={product.name} />
          </div>
        )}
      </div>
      {open && (
        <div id={`${id}-fees`} className="mt-3 rounded-xl bg-surface p-3">
          <PriceBreakdown base={product.base_price} fees={product.fees} total={product.price_total} />
        </div>
      )}
    </article>
  )
}

/** Negru sau alb, după care are contrast mai mare cu fundalul (luminanța relativă WCAG). */
function readableOn(hex: string) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex)
  if (!m) return '#ffffff'
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#0b1020' : '#ffffff'
}
