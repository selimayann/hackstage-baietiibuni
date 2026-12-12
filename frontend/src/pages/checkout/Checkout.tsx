// Owner: Alex. Task: docs/team/alex.md
// Checkout simulat: formular scurt cu validare pe loc, termeni clari, card sau rate cu taxa afișată imediat.
import { AlertTriangle, CreditCard, Info, Loader2, ShieldCheck, UserRound, Wallet } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { checkout } from '../../api/client'
import type { Contact, PaymentMethod } from '../../api/types'
import HoldTimer from '../../components/checkout/HoldTimer'
import Steps from '../../components/checkout/Steps'
import TotalsBreakdown from '../../components/checkout/TotalsBreakdown'
import { formatDay, formatRon, formatSelection } from '../../components/checkout/format'
import { saveOrder } from '../../components/checkout/orders'
import { useCartReady } from '../../components/checkout/useCartReady'
import { Loading } from '../../components/discovery/StateViews'
import { useAuth } from '../../state/AuthContext'
import { useCart } from '../../state/CartContext'

type Field = keyof Contact | 'terms'
type Errors = Partial<Record<Field, string>>

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,24}$/

function validate(c: Contact, terms: boolean): Errors {
  const e: Errors = {}
  if (!c.email.trim()) e.email = 'Scrie adresa de email: acolo trimitem biletele.'
  else if (!EMAIL.test(c.email.trim())) e.email = 'Adresa de email nu pare validă (ex. nume@exemplu.ro).'
  if (!c.first_name.trim()) e.first_name = 'Scrie prenumele.'
  if (!c.last_name.trim()) e.last_name = 'Scrie numele de familie.'
  const digits = c.phone.replace(/\D/g, '')
  if (!c.phone.trim()) e.phone = 'Scrie numărul de telefon.'
  else if (!/^\+?[0-9 ]+$/.test(c.phone.trim()) || digits.length < 9 || digits.length > 15)
    e.phone = 'Numărul trebuie să aibă între 9 și 15 cifre (ex. 0712 345 678).'
  if (!terms) e.terms = 'Ca să continui, trebuie să accepți termenii.'
  return e
}

const FIELDS: { name: keyof Contact; label: string; type: string; autoComplete: string; inputMode?: 'email' | 'tel'; half?: boolean }[] = [
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', inputMode: 'email' },
  { name: 'first_name', label: 'Prenume', type: 'text', autoComplete: 'given-name', half: true },
  { name: 'last_name', label: 'Nume', type: 'text', autoComplete: 'family-name', half: true },
  { name: 'phone', label: 'Telefon', type: 'tel', autoComplete: 'tel', inputMode: 'tel' },
]

function addDays(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function Checkout() {
  const { cart, replaceCart } = useCart()
  const ready = useCartReady()
  const navigate = useNavigate()
  const [placed, setPlaced] = useState(false)
  const refs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({})

  const { user } = useAuth()
  const [contact, setContact] = useState<Contact>({ email: '', first_name: '', last_name: '', phone: '' })
  // Precompletare din cont: o singură dată per utilizator, fără să suprascrie ce a scris omul deja.
  const [prefilledFor, setPrefilledFor] = useState<number | null>(null)
  if (user && prefilledFor !== user.id) {
    setPrefilledFor(user.id)
    setContact((c) => ({
      email: c.email || user.email,
      first_name: c.first_name || user.first_name,
      last_name: c.last_name || user.last_name,
      phone: c.phone || (user.phone ?? ''),
    }))
  }
  const [terms, setTerms] = useState(false)
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [method, setMethod] = useState<PaymentMethod>('mock_card')
  const [count, setCount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const errors = useMemo(() => validate(contact, terms), [contact, terms])
  const options = cart?.installment_options ?? []
  const option = method === 'mock_installments' ? options.find((o) => o.count === count) ?? null : null
  const show = (f: Field) => (submitted || touched[f]) && errors[f]

  if (!ready) return <Loading label="Încărcăm coșul…" />
  if (!placed && (!cart || cart.items.length === 0)) return <Navigate to="/cos" replace />
  if (!cart) return <Loading label="Se finalizează comanda…" />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setServerError(null)
    const order: Field[] = ['email', 'first_name', 'last_name', 'phone', 'terms']
    const firstBad = order.find((f) => errors[f])
    if (firstBad) {
      refs.current[firstBad]?.focus()
      return
    }
    if (method === 'mock_installments' && !option) {
      setServerError('Alege în câte rate vrei să plătești.')
      return
    }
    setBusy(true)
    try {
      const o = await checkout(cart.id, {
        contact: {
          email: contact.email.trim(),
          first_name: contact.first_name.trim(),
          last_name: contact.last_name.trim(),
          phone: contact.phone.trim(),
        },
        accept_terms: terms,
        payment_method: method,
        installments_count: option?.count,
      })
      setPlaced(true)
      saveOrder(o.number)
      navigate(`/comanda/${o.number}`, { replace: true })
      replaceCart(null)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Comanda nu a putut fi plasată. Încearcă din nou.')
      setBusy(false)
    }
  }

  const input =
    'w-full rounded-lg border px-3 py-2.5 text-base focus:outline-2 focus:outline-sky-600/30 aria-[invalid=true]:border-red-500 border-slate-300 focus:border-sky-600'

  const summary = (
    <div className="space-y-4">
      <ul className="space-y-2 text-sm">
        {cart.items.map((it) => (
          <li key={it.uid} className="flex justify-between gap-3">
            <span className="min-w-0">
              <span className="font-medium text-slate-800">
                {it.qty} × {it.name}
              </span>
              {(it.event_title || it.selection) && (
                <span className="block truncate text-xs text-slate-500">
                  {[it.event_title, formatSelection(it.selection)].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
            <span className="shrink-0 tabular-nums">{formatRon(it.line_total)}</span>
          </li>
        ))}
      </ul>
      <TotalsBreakdown
        totals={cart.totals}
        coupon={cart.coupon}
        installmentFee={option?.installment_fee}
        grandTotal={option?.grand_total}
      />
      <Link to="/cos" className="block text-sm text-sky-800 underline">
        Modifică coșul
      </Link>
    </div>
  )

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <Steps current={1} />
      <h1 className="mb-4 text-2xl font-bold text-slate-900">Detalii și plată</h1>

      <p className="mb-4 flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900">
        <Info size={18} className="shrink-0" aria-hidden />
        <span>
          <strong>Plată simulată, nu se percep bani.</strong> Proiect demo: nu introduce date de card.
        </span>
      </p>

      <HoldTimer className="mb-4" />

      {/* Pe mobil: sumarul pliabil sus, cu totalul vizibil. */}
      <details className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 lg:hidden">
        <summary className="flex cursor-pointer items-center justify-between font-semibold text-slate-900">
          Comanda ta <span className="tabular-nums">{formatRon(option?.grand_total ?? cart.totals.grand_total)}</span>
        </summary>
        <div className="mt-4">{summary}</div>
      </details>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <form onSubmit={onSubmit} noValidate className="space-y-6" aria-describedby={serverError ? 'server-err' : undefined}>
          <fieldset className="rounded-2xl border border-slate-200 bg-white p-5">
            <legend className="px-1 font-semibold text-slate-900">Datele tale</legend>
            <p className="mb-4 text-sm text-slate-600">Doar ce ne trebuie ca să-ți trimitem biletele.</p>
            {user ? (
              <p className="mb-4 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                <UserRound size={16} aria-hidden /> Am completat datele din contul tău. Comanda va apărea și în contul tău.
              </p>
            ) : (
              <p className="mb-4 text-sm text-slate-600">
                Ai cont?{' '}
                <Link to="/autentificare?next=/checkout" className="font-medium text-sky-800 underline">
                  Intră în cont
                </Link>{' '}
                și completăm noi datele. Poți comanda și fără cont.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <div key={f.name} className={f.half ? '' : 'sm:col-span-2'}>
                  <label htmlFor={f.name} className="mb-1 block text-sm font-medium text-slate-700">
                    {f.label}
                  </label>
                  <input
                    id={f.name}
                    ref={(el) => {
                      refs.current[f.name] = el
                    }}
                    name={f.name}
                    type={f.type}
                    inputMode={f.inputMode}
                    autoComplete={f.autoComplete}
                    value={contact[f.name]}
                    onChange={(e) => setContact((c) => ({ ...c, [f.name]: e.target.value }))}
                    onBlur={() => setTouched((t) => ({ ...t, [f.name]: true }))}
                    aria-invalid={!!show(f.name)}
                    aria-describedby={show(f.name) ? `${f.name}-err` : undefined}
                    required
                    className={input}
                  />
                  {show(f.name) && (
                    <p id={`${f.name}-err`} className="mt-1 text-sm text-red-700">
                      {errors[f.name]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset className="rounded-2xl border border-slate-200 bg-white p-5">
            <legend className="px-1 font-semibold text-slate-900">Cum plătești</legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Metoda de plată">
              <label
                className={`flex cursor-pointer gap-3 rounded-xl border p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-600 ${method === 'mock_card' ? 'border-sky-600 bg-sky-50' : 'border-slate-300'}`}
              >
                <input type="radio" name="method" value="mock_card" checked={method === 'mock_card'} onChange={() => setMethod('mock_card')} className="sr-only" />
                <CreditCard className="shrink-0 text-sky-800" aria-hidden />
                <span>
                  <span className="block font-medium text-slate-900">Card (simulat)</span>
                  <span className="text-sm text-slate-600">Plătești tot acum: {formatRon(cart.totals.grand_total)}</span>
                </span>
              </label>
              <label
                className={`flex gap-3 rounded-xl border p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-600 ${options.length === 0 ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${method === 'mock_installments' ? 'border-sky-600 bg-sky-50' : 'border-slate-300'}`}
              >
                <input
                  type="radio"
                  name="method"
                  value="mock_installments"
                  checked={method === 'mock_installments'}
                  disabled={options.length === 0}
                  onChange={() => {
                    setMethod('mock_installments')
                    setCount((c) => c ?? options[0]?.count ?? null)
                  }}
                  className="sr-only"
                />
                <Wallet className="shrink-0 text-sky-800" aria-hidden />
                <span>
                  <span className="block font-medium text-slate-900">În rate (simulat)</span>
                  <span className="text-sm text-slate-600">
                    {options.length === 0
                      ? 'Indisponibil: unele produse din coș (ex. biletele de o zi) nu permit plata în rate.'
                      : `De la ${formatRon(options[options.length - 1].per_installment)} / lună`}
                  </span>
                </span>
              </label>
            </div>

            {method === 'mock_installments' && options.length > 0 && (
              <div className="mt-4">
                <p id="inst-label" className="mb-2 text-sm font-medium text-slate-700">
                  În câte rate?
                </p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="inst-label">
                  {options.map((o) => (
                    <button
                      key={o.count}
                      type="button"
                      role="radio"
                      aria-checked={count === o.count}
                      onClick={() => setCount(o.count)}
                      className={`rounded-lg border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-sky-600 ${count === o.count ? 'border-sky-600 bg-sky-700 text-white' : 'border-slate-300 hover:bg-slate-50'}`}
                    >
                      <span className="block font-semibold">{o.count} rate</span>
                      <span className="tabular-nums">{formatRon(o.per_installment)} / lună</span>
                    </button>
                  ))}
                </div>
                {option && (
                  <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700" aria-live="polite">
                    Plătești <strong>{option.count} × {formatRon(option.per_installment)}</strong>: prima rată azi, ultima pe{' '}
                    {addDays(30 * (option.count - 1))}. Taxa de rate e <strong>{formatRon(option.installment_fee)}</strong>, deci totalul
                    devine <strong>{formatRon(option.grand_total)}</strong>.
                  </p>
                )}
              </div>
            )}
          </fieldset>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <label className="flex items-start gap-3 text-sm text-slate-700">
              <input
                type="checkbox"
                ref={(el) => {
                  refs.current.terms = el
                }}
                checked={terms}
                onChange={(e) => setTerms(e.target.checked)}
                onBlur={() => setTouched((t) => ({ ...t, terms: true }))}
                aria-invalid={!!show('terms')}
                aria-describedby={show('terms') ? 'terms-err' : undefined}
                className="mt-0.5 h-5 w-5 shrink-0 accent-sky-700"
              />
              <span>
                Am citit și accept regulamentul evenimentului și politica de confidențialitate. Datele mele sunt folosite doar pentru
                această comandă.
              </span>
            </label>
            {show('terms') && (
              <p id="terms-err" className="mt-1 pl-8 text-sm text-red-700">
                {errors.terms}
              </p>
            )}
            <p className="mt-2 pl-8 text-xs text-slate-500">Fără bife ascunse: nu te abonăm la nimic.</p>
          </div>

          {serverError && (
            <p id="server-err" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
              <AlertTriangle size={18} aria-hidden /> {serverError}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-3.5 text-lg font-semibold text-white hover:bg-sky-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            {busy ? <Loader2 className="animate-spin" size={20} aria-hidden /> : <ShieldCheck size={20} aria-hidden />}
            {busy ? 'Se procesează…' : `Plătește ${formatRon(option ? option.per_installment : cart.totals.grand_total)}${option ? ' acum' : ''} (demo)`}
          </button>
          {cart.items.some((i) => i.selection?.day) && (
            <p className="text-center text-xs text-slate-500">
              Biletele de o zi sunt valabile doar în ziua aleasă ({[...new Set(cart.items.map((i) => i.selection?.day).filter((d): d is string => !!d))].map((d) => formatDay(d)).join(', ')}).
            </p>
          )}
        </form>

        <aside className="hidden h-fit rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-4 lg:block">
          <h2 className="mb-4 font-semibold text-slate-900">Comanda ta</h2>
          {summary}
        </aside>
      </div>
    </section>
  )
}
