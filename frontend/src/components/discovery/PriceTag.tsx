// Owner: Robert. Prețul final, cu mențiunea că include comisioanele (diferențiatorul nostru).
import { formatRon } from './format'

export default function PriceTag({ amount, from = false, old, size = 'md' }: { amount: number; from?: boolean; old?: number; size?: 'sm' | 'md' | 'lg' }) {
  const big = size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-base' : 'text-xl'
  return (
    <div className="leading-tight">
      <div className="flex items-baseline gap-2">
        {from && <span className="text-sm text-slate-500">de la</span>}
        <span className={`${big} font-bold text-slate-900`}>{formatRon(amount)}</span>
        {old !== undefined && old > amount && <s className="text-sm text-slate-400">{formatRon(old)}</s>}
      </div>
      <span className="text-xs text-emerald-700">include toate comisioanele</span>
    </div>
  )
}
