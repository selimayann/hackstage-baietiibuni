// Owner: Alex. Task: docs/team/alex.md
// Coșul: produse grupate pe eveniment, cantitate, avertismente, cupon și totalul defalcat.
import { AlertTriangle, ArrowRight, Tag, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { CartItem } from '../../api/types'
import HoldTimer from '../../components/checkout/HoldTimer'
import Steps from '../../components/checkout/Steps'
import TotalsBreakdown from '../../components/checkout/TotalsBreakdown'
import { formatRon, formatSelection } from '../../components/checkout/format'
import { useCartReady } from '../../components/checkout/useCartReady'
import QuantityStepper from '../../components/discovery/QuantityStepper'
import { Empty, Loading } from '../../components/discovery/StateViews'
import { useCart } from '../../state/CartContext'

const MAX_QTY = 20

const KIND_GROUP: Record<string, string> = {
  camping: 'Camping',
  table: 'Mese rezervate',
  padel: 'Padel',
}

function groupItems(items: CartItem[]): { title: string; slug?: string; items: CartItem[] }[] {
  const groups = new Map<string, { title: string; slug?: string; items: CartItem[] }>()
  for (const it of items) {
    const key = it.event_title ?? KIND_GROUP[it.kind] ?? 'Alte produse'
    if (!groups.has(key)) groups.set(key, { title: key, slug: it.event_slug, items: [] })
    groups.get(key)!.items.push(it)
  }
  return [...groups.values()]
}

function CartLine({ item }: { item: CartItem }) {
  const { updateItem, removeItem, loading } = useCart()
  const [err, setErr] = useState<string | null>(null)
  const sel = formatSelection(item.selection)
  const feesPerUnit = item.unit_fees.reduce((s, f) => s + f.amount, 0)

  const act = async (fn: () => Promise<void>) => {
    setErr(null)
    try {
      await fn()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Nu am putut actualiza coșul.')
    }
  }

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium text-slate-900">{item.name}</p>
        {sel && <p className="text-sm text-slate-600">{sel}</p>}
        <p className="mt-1 text-xs text-slate-500">
          {formatRon(item.unit_base)} + {formatRon(feesPerUnit)} comisioane ={' '}
          <span className="font-medium text-slate-700">{formatRon(item.unit_base + feesPerUnit)}</span> / buc.
        </p>
        {err && <p className="mt-1 text-sm text-red-700" role="alert">{err}</p>}
      </div>
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className={loading ? 'pointer-events-none opacity-60' : ''}>
          <QuantityStepper
            value={item.qty}
            min={1}
            max={MAX_QTY}
            label={item.name}
            onChange={(q) => act(() => updateItem(item.uid, q))}
          />
        </div>
        <p className="w-24 text-right font-semibold tabular-nums text-slate-900">{formatRon(item.line_total)}</p>
        <button
          type="button"
          onClick={() => act(() => removeItem(item.uid))}
          disabled={loading}
          className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          aria-label={`Șterge ${item.name} din coș`}
        >
          <Trash2 size={18} />
        </button>
      </div>
    </li>
  )
}

function CouponBox() {
  const { cart, applyCoupon, removeCoupon, loading } = useCart()
  const [code, setCode] = useState('')
  const [err, setErr] = useState<string | null>(null)

  if (!cart) return null

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (!c) return
    setErr(null)
    try {
      await applyCoupon(c)
      setCode('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Codul nu a putut fi aplicat.')
    }
  }

  if (cart.coupon) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Tag size={16} className="text-emerald-700" aria-hidden />
        <span>
          Cod aplicat: <strong>{cart.coupon}</strong>
        </span>
        <button
          type="button"
          onClick={() => void removeCoupon().catch(() => {})}
          disabled={loading}
          className="ml-auto grid h-7 w-7 place-items-center rounded-full hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
          aria-label={`Scoate codul ${cart.coupon}`}
        >
          <X size={16} />
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <label htmlFor="coupon" className="mb-1 block text-sm font-medium text-slate-700">
        Ai un cod de reducere?
      </label>
      <div className="flex gap-2">
        <input
          id="coupon"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="ex. VARA10"
          autoComplete="off"
          aria-invalid={!!err}
          aria-describedby={err ? 'coupon-err' : undefined}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 uppercase placeholder:normal-case focus:border-sky-600 focus:outline-2 focus:outline-sky-600/30"
        />
        <button
          type="submit"
          disabled={loading || !code.trim()}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-600"
        >
          Aplică
        </button>
      </div>
      {err && (
        <p id="coupon-err" className="mt-1 text-sm text-red-700" role="alert">
          {err}
        </p>
      )}
    </form>
  )
}

export default function CartPage() {
  const { cart, error } = useCart()
  const ready = useCartReady()

  if (!ready) return <Loading label="Încărcăm coșul…" />

  const items = cart?.items ?? []
  const warnings = cart?.warnings ?? []

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <Steps current={0} />
      <h1 className="mb-4 text-2xl font-bold text-slate-900">Coșul tău</h1>

      {warnings.length > 0 && (
        <div className="mb-4 space-y-1 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
          {warnings.map((w) => (
            <p key={w} className="flex gap-2">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {w}
            </p>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <Empty title="Coșul e gol">
          <p className="text-sm">Alege un eveniment și biletele tale apar aici, cu prețul final de la început.</p>
          <Link to="/evenimente" className="mt-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800">
            Vezi evenimentele
          </Link>
        </Empty>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <HoldTimer />
            {groupItems(items).map((g) => (
              <section key={g.title} className="rounded-2xl border border-slate-200 bg-white px-4 sm:px-5" aria-labelledby={`g-${g.title}`}>
                <h2 id={`g-${g.title}`} className="border-b border-slate-100 py-3 font-semibold text-slate-900">
                  {g.slug ? (
                    <Link to={`/eveniment/${g.slug}`} className="hover:underline">
                      {g.title}
                    </Link>
                  ) : (
                    g.title
                  )}
                </h2>
                <ul className="divide-y divide-slate-100">
                  {g.items.map((it) => (
                    <CartLine key={it.uid} item={it} />
                  ))}
                </ul>
              </section>
            ))}
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          </div>

          <aside className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-4">
            <h2 className="font-semibold text-slate-900">Sumar</h2>
            <CouponBox />
            {cart && <TotalsBreakdown totals={cart.totals} coupon={cart.coupon} />}
            {cart && cart.installment_options.length > 0 && (
              <p className="text-xs text-slate-600">
                Poți plăti și în rate, de la {formatRon(cart.installment_options[cart.installment_options.length - 1].per_installment)} / lună.
              </p>
            )}
            <Link
              to="/checkout"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-3 font-semibold text-white hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              Continuă spre plată <ArrowRight size={18} aria-hidden />
            </Link>
          </aside>
        </div>
      )}
    </section>
  )
}
