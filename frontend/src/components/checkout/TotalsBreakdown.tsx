// Owner: Alex. Totalul defalcat, la fel peste tot: bază, comisioane pe tip, reducere, rate, total.
import type { CartTotals } from '../../api/types'
import { formatRon } from './format'

export default function TotalsBreakdown({ totals, coupon, installmentFee, grandTotal }: { totals: CartTotals; coupon?: string | null; installmentFee?: number; grandTotal?: number }) {
  const row = 'flex justify-between gap-4'
  const instFee = installmentFee ?? totals.installment_fee
  const grand = grandTotal ?? totals.grand_total
  return (
    <dl className="space-y-1.5 text-sm text-muted">
      <div className={row}>
        <dt>Produse (fără comisioane)</dt>
        <dd className="tabular-nums text-ink">{formatRon(totals.subtotal_base)}</dd>
      </div>
      {totals.fees.map((f) => (
        <div key={f.type} className={row}>
          <dt>{f.label}</dt>
          <dd className="tabular-nums text-ink">{formatRon(f.amount)}</dd>
        </div>
      ))}
      {totals.discount > 0 && (
        <div className={`${row} text-success`}>
          <dt>Reducere{coupon ? ` (${coupon})` : ''}</dt>
          <dd className="tabular-nums">−{formatRon(totals.discount)}</dd>
        </div>
      )}
      {instFee > 0 && (
        <div className={row}>
          <dt>Taxă plată în rate</dt>
          <dd className="tabular-nums text-ink">{formatRon(instFee)}</dd>
        </div>
      )}
      <div className={`${row} items-baseline border-t border-line pt-2 text-base font-bold text-ink`}>
        <dt>Total de plată</dt>
        <dd className="text-xl tabular-nums text-price">{formatRon(grand)}</dd>
      </div>
      <p className="pt-1 text-xs">Toate comisioanele sunt incluse. Nu apar taxe noi la plată.</p>
    </dl>
  )
}
