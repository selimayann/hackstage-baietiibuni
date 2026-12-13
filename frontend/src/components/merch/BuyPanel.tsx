// Owner: Ayan. Produsul, culoarea, mărimea și cumpărarea (plată SIMULATĂ din portofelul de festival).
import { Check, ShoppingBag, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import type { MerchOptions, MerchOrder, MerchPrices, MerchProduct } from '../../api/merch'
import { useAuth } from '../../state/AuthContext'
import { Button, cn, formatRON, QuantityStepper } from '../ui'

export interface BuyResult { order: MerchOrder; balance: number }

interface Props {
  options: MerchOptions
  product: MerchProduct
  color: string
  onProduct: (p: MerchProduct) => void
  onColor: (c: string) => void
  /** comandă designul (îl salvează întâi, dacă e nevoie) */
  onBuy: (size: string, qty: number) => Promise<BuyResult>
  /** designul e aprobat de artist: o parte din preț merge la el */
  approved?: boolean
  disabled?: string | null
  /** prețurile designului (pe artist); altfel prețurile de pornire */
  prices?: MerchPrices
}

export function Swatches({ options, color, onColor }: { options: MerchOptions; color: string; onColor: (c: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Culoarea" className="flex flex-wrap gap-2">
      {options.colors.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={color === c.id} aria-label={c.name} title={c.name}
          onClick={() => onColor(c.id)}
          className={cn('size-10 rounded-full ring-2 ring-offset-2 ring-offset-surface transition',
            color === c.id ? 'ring-primary' : 'ring-transparent hover:ring-line-strong')}
          style={{ background: c.hex }} />
      ))}
    </div>
  )
}

export function ProductPicker({ options, product, onProduct, prices }: { options: MerchOptions; product: MerchProduct; onProduct: (p: MerchProduct) => void; prices?: MerchPrices }) {
  return (
    <div role="radiogroup" aria-label="Produsul" className="grid grid-cols-2 gap-2">
      {options.products.map((p) => (
        <button key={p.id} type="button" role="radio" aria-checked={product === p.id} onClick={() => onProduct(p.id)}
          className={cn('rounded-2xl px-4 py-3 text-left transition',
            product === p.id ? 'bg-primary text-on-primary' : 'bg-subtle hover:bg-line-strong')}>
          <span className="block font-semibold">{p.name}</span>
          <span className="text-sm opacity-80">{formatRON(prices?.[p.id] ?? p.price)}</span>
        </button>
      ))}
    </div>
  )
}

export default function BuyPanel({ options, product, color, onProduct, onColor, onBuy, approved, disabled, prices }: Props) {
  const { user } = useAuth()
  const [size, setSize] = useState('M')
  const [qty, setQty] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ text: string; wallet: boolean } | null>(null)
  const [done, setDone] = useState<BuyResult | null>(null)
  // stocul de la stand: îl luăm din opțiuni și îl scădem pe loc după o comandă
  const [stock, setStock] = useState(options.stock)
  const left = (s: string) => stock?.[product]?.[color]?.[s] ?? Infinity
  const price = prices?.[product] ?? options.products.find((p) => p.id === product)?.price ?? 0
  const total = price * qty
  const here = left(size)
  const soldOut = here <= 0

  async function buy() {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const r = await onBuy(size, qty)
      setDone(r)
      setStock((st) => st && { ...st, [product]: { ...st[product], [color]: { ...st[product][color], [size]: Math.max(0, st[product][color][size] - r.order.qty) } } })
    } catch (e) {
      const text = e instanceof Error ? e.message : 'Comanda nu a mers. Încearcă din nou.'
      setError({ text, wallet: e instanceof ApiError && e.status === 409 && /portofel/i.test(text) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <ProductPicker options={options} product={product} onProduct={onProduct} prices={prices} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Swatches options={options} color={color} onColor={onColor} />
        <QuantityStepper value={qty} onChange={setQty} min={1} max={5} label="Bucăți" />
      </div>
      <div role="radiogroup" aria-label="Mărimea" className="flex flex-wrap gap-1.5">
        {options.sizes.map((s) => {
          const out = left(s) <= 0
          return (
            <button key={s} type="button" role="radio" aria-checked={size === s} onClick={() => setSize(s)}
              aria-label={out ? `${s}, stoc epuizat` : s} title={out ? 'Stoc epuizat' : undefined}
              className={cn('min-h-10 min-w-12 rounded-full px-3 text-sm font-semibold transition',
                size === s ? 'bg-ink text-canvas' : 'bg-subtle hover:bg-line-strong', out && 'text-faint line-through')}>
              {s}
            </button>
          )
        })}
      </div>
      {soldOut ? <p className="text-sm text-danger">Nu mai avem mărimea {size} în culoarea asta. Alege altă mărime sau culoare.</p>
        : here <= options.low_stock && <p className="text-sm text-warning">{here === 1 ? 'Ultima bucată' : `Ultimele ${here} bucăți`} pe mărimea {size}.</p>}

      <div className="flex items-end justify-between gap-4 border-t border-line pt-4">
        <div>
          <p className="text-sm text-muted">Total</p>
          <p className="font-display text-3xl">{formatRON(total)}</p>
          {approved && (
            <p className="mt-1 text-xs text-muted">
              {formatRON(total * options.artist_share)} merg la artist · autorul primește {options.designer_points * qty} de puncte
            </p>
          )}
        </div>
        {user ? (
          <Button onClick={buy} loading={busy} disabled={!!disabled || busy || soldOut || qty > here} icon={<ShoppingBag className="size-4" aria-hidden />}>
            Cumpără
          </Button>
        ) : (
          <Button to={`/autentificare?next=${encodeURIComponent('/merch')}`}>Intră în cont</Button>
        )}
      </div>
      {disabled && <p className="text-sm text-muted">{disabled}</p>}
      <p className="text-xs text-faint">Plată simulată din portofelul de festival. Ridici produsul de la Standul de merch, cu codul comenzii.</p>

      {error && (
        <div role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">
          {error.text}
          {error.wallet && (
            <Link to="/portofel" className="mt-2 flex items-center gap-1.5 font-semibold underline">
              <Wallet className="size-4" aria-hidden /> Alimentează portofelul
            </Link>
          )}
        </div>
      )}
      {done && (
        <div role="status" className="rounded-2xl bg-success-soft p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold text-success"><Check className="size-4" aria-hidden /> Comanda e plătită</p>
          <p className="mt-1 text-ink">
            {done.order.qty} × {done.order.product_name}, mărimea {done.order.size}. Codul de ridicare: <strong className="font-mono">{done.order.code}</strong>
          </p>
          <p className="mt-1 text-muted">Ți-au rămas {formatRON(done.balance)} în portofel.</p>
        </div>
      )}
    </div>
  )
}
