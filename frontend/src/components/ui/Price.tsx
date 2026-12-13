// Owner: Denis. Prețuri în RON. Regula noastră (RECON §9): prețul afișat e prețul final, comisioanele incluse.
import type { Fee } from '../../api/types'
import { cn } from './cn'

const fmtInt = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', maximumFractionDigits: 0 })
const fmtDec = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 149 → „149 RON”, 149.5 → „149,50 RON”. */
export function formatRON(amount: number) {
  // serverul poate trimite -0 (de ex. „cât a cheltuit azi” = minus suma cheltuielilor, adică -0 când n-a cheltuit nimic),
  // iar Intl scrie „-0 RON”; la fel orice rest de rotunjire sub un ban
  if (Math.abs(amount) < 0.005) amount = 0
  return Number.isInteger(amount) ? fmtInt.format(amount) : fmtDec.format(amount)
}

type PriceProps = {
  /** Prețul final, cu tot cu comisioane (ex. Product.price_total). */
  amount: number
  /** Preț vechi, tăiat (reducere / val anterior). */
  oldAmount?: number
  /** Arată mențiunea „include comisioane”. Implicit da. */
  showFeesNote?: boolean
  /** Prefix: „de la” pentru prețuri minime. */
  from?: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizes = { sm: 'text-base', md: 'text-xl', lg: 'text-3xl' }

export default function Price({ amount, oldAmount, showFeesNote = true, from, size = 'md', className }: PriceProps) {
  return (
    <span className={cn('inline-flex flex-col', className)}>
      <span className="inline-flex flex-wrap items-baseline gap-x-2">
        {from && <span className="text-sm text-muted">de la</span>}
        <span className={cn('font-extrabold tabular-nums text-price', sizes[size])}>{formatRON(amount)}</span>
        {oldAmount !== undefined && oldAmount > amount && (
          <s className="text-sm text-muted tabular-nums">
            <span className="sr-only">preț vechi </span>
            {formatRON(oldAmount)}
          </s>
        )}
      </span>
      {showFeesNote && <span className="text-xs text-muted">include comisioane</span>}
    </span>
  )
}

type BreakdownProps = {
  /** Prețul de bază, fără comisioane. */
  base: number
  fees: Fee[]
  /** Totalul (dacă lipsește: base + comisioane). */
  total?: number
  /** Pentru câte bucăți (înmulțește tot). */
  qty?: number
  className?: string
}

/** Defalcarea transparentă a prețului: bază + fiecare comision = total. */
export function PriceBreakdown({ base, fees, total, qty = 1, className }: BreakdownProps) {
  const sum = total ?? base + fees.reduce((s, f) => s + f.amount, 0)
  return (
    <dl className={cn('grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm', className)}>
      <dt className="text-muted">Preț bilet{qty > 1 && ` × ${qty}`}</dt>
      <dd className="text-right tabular-nums">{formatRON(base * qty)}</dd>
      {fees.map((f) => (
        <div key={f.type + f.label} className="contents">
          <dt className="text-muted">{f.label}</dt>
          <dd className="text-right tabular-nums">{formatRON(f.amount * qty)}</dd>
        </div>
      ))}
      <dt className="mt-1 border-t border-line pt-2 font-semibold">Total</dt>
      <dd className="mt-1 border-t border-line pt-2 text-right font-extrabold text-price tabular-nums">{formatRON(sum * qty)}</dd>
    </dl>
  )
}
