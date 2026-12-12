// Owner: Robert. Defalcarea prețului: „120 RON bilet + 6 RON emitere + 3 RON platformă = 129 RON”.
import type { Fee } from '../../api/types'
import { formatRon } from './format'

export default function FeeBreakdown({ base, fees, qty = 1, className = '' }: { base: number; fees: Fee[]; qty?: number; className?: string }) {
  const total = base + fees.reduce((s, f) => s + f.amount, 0)
  const row = 'flex justify-between gap-4'
  return (
    <dl className={`space-y-1 text-sm text-slate-600 ${className}`}>
      <div className={row}>
        <dt>Bilet{qty > 1 ? ` × ${qty}` : ''}</dt>
        <dd>{formatRon(base * qty)}</dd>
      </div>
      {fees.map((f) => (
        <div key={f.type + f.label} className={row}>
          <dt>{f.label}{qty > 1 ? ` × ${qty}` : ''}</dt>
          <dd>{formatRon(f.amount * qty)}</dd>
        </div>
      ))}
      <div className={`${row} border-t border-slate-200 pt-1 font-semibold text-slate-900`}>
        <dt>Total</dt>
        <dd>{formatRon(total * qty)}</dd>
      </div>
    </dl>
  )
}
