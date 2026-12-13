// Owner: Alex. Task: docs/team/alex.md
// Coșul: produse grupate pe eveniment, cantitate, avertismente, cupon și totalul defalcat.
import FanOnly from '../../components/wallet/FanOnly'
import { AlertTriangle, ArrowRight, ShoppingBag, Sparkles, Tag, Trash2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { getMyDiscounts } from '../../api/client'
import type { CartItem, Discount } from '../../api/types'
import { CartAddOns, EmptyCartSuggestions } from '../../components/checkout/CartExtras'
import HoldTimer from '../../components/checkout/HoldTimer'
import Steps from '../../components/checkout/Steps'
import TotalsBreakdown from '../../components/checkout/TotalsBreakdown'
import { formatRon, formatSelection } from '../../components/checkout/format'
import { useCartReady } from '../../components/checkout/useCartReady'
import { Button, Card, EmptyState, Input, PageSpinner, QuantityStepper } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'
import { useCart } from '../../state/CartContext'

const MAX_QTY = 20

const KIND_GROUP: Record<string, string> = {
  camping: 'Camping',
  table: 'Mese rezervate',
  padel: 'Padel',
  transport: 'Transport',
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
        <p className="font-semibold text-ink">{item.name}</p>
        {sel && <p className="text-sm text-muted">{sel}</p>}
        {item.for_name && <p className="text-sm font-semibold text-primary">Pentru {item.for_name}: după plată, biletul ajunge în contul lui</p>}
        <p className="mt-1 text-xs text-muted">
          {formatRon(item.unit_base)} + {formatRon(feesPerUnit)} comisioane = <span className="font-semibold text-ink">{formatRon(item.unit_base + feesPerUnit)}</span> / buc.
        </p>
        {err && (
          <p className="mt-1 text-sm font-medium text-danger" role="alert">
            {err}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <QuantityStepper size="sm" value={item.qty} min={1} max={MAX_QTY} label={item.name} disabled={loading} onChange={(q) => act(() => updateItem(item.uid, q))} />
        <p className="w-24 text-right font-bold tabular-nums text-price">{formatRon(item.line_total)}</p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => act(() => removeItem(item.uid))}
          disabled={loading}
          className="px-3 text-muted hover:text-danger"
          aria-label={`Șterge ${item.name} din coș`}
          icon={<Trash2 className="size-4" aria-hidden />}
        />
      </div>
    </li>
  )
}

/** WAVEZ 2 (issue #125): reducerea nefolosită de la Helios, propusă cu un clic (cel mai mare procent, apoi cea care expiră prima). */
function useZirkaOffer(): Discount | undefined {
  const { user } = useAuth()
  const [offer, setOffer] = useState<Discount>()
  useEffect(() => {
    if (!user) return setOffer(undefined)
    let alive = true
    getMyDiscounts()
      .then((list) => alive && setOffer(list.filter((d) => d.usable).sort((a, b) => b.percent - a.percent || a.expires_at.localeCompare(b.expires_at))[0]))
      .catch(() => alive && setOffer(undefined))
    return () => {
      alive = false
    }
  }, [user])
  return offer
}

function CouponBox() {
  const { cart, applyCoupon, removeCoupon, loading } = useCart()
  const [code, setCode] = useState('')
  const [err, setErr] = useState<string | undefined>()
  const offer = useZirkaOffer()

  if (!cart) return null

  const apply = async (c: string) => {
    setErr(undefined)
    try {
      await applyCoupon(c)
      setCode('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Codul nu a putut fi aplicat.')
    }
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c) await apply(c)
  }

  if (cart.coupon) {
    return (
      <div className="flex items-center gap-2 rounded-2xl bg-success-soft px-4 py-2 text-sm text-success">
        <Tag className="size-4" aria-hidden />
        <span>
          Cod aplicat: <strong>{cart.coupon}</strong>
        </span>
        <button
          type="button"
          onClick={() => void removeCoupon().catch(() => {})}
          disabled={loading}
          className="ml-auto grid size-8 place-items-center rounded-full hover:bg-subtle"
          aria-label={`Scoate codul ${cart.coupon}`}
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {offer && offer.code.toUpperCase() !== cart.coupon?.toUpperCase() && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-primary/10 px-4 py-3 text-sm text-ink ring-1 ring-inset ring-primary/30">
          <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 flex-1">
            Ai de la Helios <strong>−{offer.percent}%</strong> (<code className="font-mono">{offer.code}</code>).
          </span>
          <Button size="sm" onClick={() => void apply(offer.code)} disabled={loading}>
            Folosește-o
          </Button>
        </div>
      )}
      <form onSubmit={onSubmit} noValidate className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Input label="Ai un cod de reducere?" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ex. VARA10" autoComplete="off" error={err} className=" placeholder:normal-case" />
        </div>
        <Button type="submit" variant="secondary" disabled={loading || !code.trim()} className="mt-7">
          Aplică
        </Button>
      </form>
    </div>
  )
}

function CartPageContent() {
  const { cart, error } = useCart()
  const ready = useCartReady()

  if (!ready) return <PageSpinner label="Încărcăm coșul…" />

  const items = cart?.items ?? []
  const warnings = cart?.warnings ?? []

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Steps current={0} />
      <h1 className="mb-6 text-4xl text-ink sm:text-5xl">Coșul tău</h1>

      {warnings.length > 0 && (
        <div className="mb-4 space-y-1 rounded-3xl bg-warning-soft p-4 text-sm text-warning ring-1 ring-inset ring-warning/40" role="alert">
          {warnings.map((w) => (
            <p key={w} className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {w}
            </p>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <>
          <EmptyState
            icon={<ShoppingBag className="size-7" />}
            title="Coșul e gol"
            description="Alege un eveniment și biletele tale apar aici, cu prețul final de la început."
            action={<Button to="/evenimente">Vezi evenimentele</Button>}
          />
          <EmptyCartSuggestions />
        </>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <HoldTimer />
            {groupItems(items).map((g) => (
              <Card as="section" key={g.title} padding="none" className="px-5" aria-label={g.title}>
                <h2 className="border-b border-line py-4 text-xl text-ink">
                  {g.slug ? (
                    <Link to={`/eveniment/${g.slug}`} className="hover:text-primary">
                      {g.title}
                    </Link>
                  ) : (
                    g.title
                  )}
                </h2>
                <ul className="divide-y divide-line">
                  {g.items.map((it) => (
                    <CartLine key={it.uid} item={it} />
                  ))}
                </ul>
              </Card>
            ))}
            <CartAddOns items={items} />
            {error && (
              <p className="text-sm font-medium text-danger" role="alert">
                {error}
                {/presale/i.test(error) && (
                  <>
                    {' '}
                    <Link to="/presale" className="link">
                      Vezi cine are acces la presale
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>

          <Card as="section" aria-label="Sumar" className="h-fit space-y-5 lg:sticky lg:top-24">
            <h2 className="text-2xl text-ink">Sumar</h2>
            <CouponBox />
            {cart && <TotalsBreakdown totals={cart.totals} coupon={cart.coupon} />}
            {cart && cart.installment_options.length > 0 && (
              <p className="text-xs text-muted">
                Poți plăti și în rate, de la {formatRon(cart.installment_options[cart.installment_options.length - 1].per_installment)} / lună.
              </p>
            )}
            <Button to="/checkout" size="lg" fullWidth>
              Continuă spre plată <ArrowRight className="size-5" aria-hidden />
            </Button>
          </Card>
        </div>
      )}
    </section>
  )
}

/** Organizatorul și artistul nu cumpără și nu au portofel: văd în loc drumul spre uneltele lor. */
export default function CartPage() {
  return (
    <FanOnly>
      <CartPageContent />
    </FanOnly>
  )
}
