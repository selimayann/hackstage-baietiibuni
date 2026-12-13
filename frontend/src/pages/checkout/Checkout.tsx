// Owner: Alex. Task: docs/team/alex.md
// Checkout simulat: formular scurt cu validare pe loc, termeni clari, card sau rate cu taxa afișată imediat.
import FanOnly from '../../components/wallet/FanOnly'
import { AlertTriangle, CreditCard, Info, ShieldCheck, UserRound, Wallet } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ApiError, checkout } from '../../api/client'
import type { Contact, PaymentMethod } from '../../api/types'
import HoldTimer from '../../components/checkout/HoldTimer'
import Steps from '../../components/checkout/Steps'
import TotalsBreakdown from '../../components/checkout/TotalsBreakdown'
import { formatDay, formatRon, formatSelection } from '../../components/checkout/format'
import { saveOrder } from '../../components/checkout/orders'
import { useCartReady } from '../../components/checkout/useCartReady'
import { Button, Card, Checkbox, Input, PageSpinner, cn } from '../../components/ui'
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

const fieldId = (f: Field) => `co-${f}`

function addDays(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })
}

function CheckoutContent() {
  const { cart, replaceCart, setInsurance, loading: cartBusy } = useCart()
  const ready = useCartReady()
  const navigate = useNavigate()
  const [placed, setPlaced] = useState(false)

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
  /** bifa asigurării se schimbă la atingere, înainte să răspundă serverul */
  const [insuring, setInsuring] = useState<boolean | null>(null)
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [method, setMethod] = useState<PaymentMethod>('mock_card')
  const [count, setCount] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  /** 403 la checkout = presale: omul nu are încă acces la evenimentul din coș */
  const [presaleBlocked, setPresaleBlocked] = useState(false)

  const errors = useMemo(() => validate(contact, terms), [contact, terms])
  const options = cart?.installment_options ?? []
  const option = method === 'mock_installments' ? options.find((o) => o.count === count) ?? null : null
  const show = (f: Field) => ((submitted || touched[f]) && errors[f]) || undefined

  if (!ready) return <PageSpinner label="Încărcăm coșul…" />
  if (!placed && (!cart || cart.items.length === 0)) return <Navigate to="/cos" replace />
  if (!cart) return <PageSpinner label="Se finalizează comanda…" />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setServerError(null)
    const order: Field[] = ['email', 'first_name', 'last_name', 'phone', 'terms']
    const firstBad = order.find((f) => errors[f])
    if (firstBad) {
      document.getElementById(fieldId(firstBad))?.focus()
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
      setPresaleBlocked(err instanceof ApiError && err.status === 403)
      setBusy(false)
    }
  }

  const summary = (
    <div className="space-y-4">
      <ul className="space-y-2 text-sm">
        {cart.items.map((it) => (
          <li key={it.uid} className="flex justify-between gap-3">
            <span className="min-w-0">
              <span className="font-semibold text-ink">
                {it.qty} × {it.name}
              </span>
              {(it.event_title || it.selection) && (
                <span className="block truncate text-xs text-muted">{[it.event_title, formatSelection(it.selection)].filter(Boolean).join(' · ')}</span>
              )}
              {it.for_name && <span className="block text-xs font-semibold text-primary">pentru {it.for_name}</span>}
            </span>
            <span className="shrink-0 tabular-nums text-ink">{formatRon(it.line_total)}</span>
          </li>
        ))}
      </ul>
      <TotalsBreakdown totals={cart.totals} coupon={cart.coupon} installmentFee={option?.installment_fee} grandTotal={option?.grand_total} />
      <Link to="/cos" className="link text-sm">
        Modifică coșul
      </Link>
    </div>
  )

  const methodCard = (active: boolean, disabled = false) =>
    cn(
      'flex gap-3 rounded-3xl p-4 ring-1 ring-inset transition has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus',
      active ? 'bg-primary/10 ring-2 ring-primary' : 'bg-surface ring-line-strong hover:bg-subtle',
      disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
    )

  const days = [...new Set(cart.items.map((i) => i.selection?.day).filter((d): d is string => !!d))]

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Steps current={1} />
      <h1 className="mb-6 text-4xl text-ink sm:text-5xl">Detalii și plată</h1>

      <p className="mb-4 flex items-center gap-3 rounded-3xl bg-subtle px-5 py-3 text-sm text-ink ring-1 ring-inset ring-line-strong">
        <Info className="size-5 shrink-0 text-link" aria-hidden />
        <span>
          <strong>Plată simulată, nu se percep bani.</strong> <span className="text-muted">Proiect demo: nu introduce date de card.</span>
        </span>
      </p>

      <HoldTimer className="mb-4" />

      {/* Pe mobil: sumarul pliabil sus, cu totalul vizibil. */}
      <details className="mb-4 rounded-3xl bg-surface p-5 ring-1 ring-inset ring-line lg:hidden">
        <summary className="flex cursor-pointer items-center justify-between font-semibold text-ink">
          Comanda ta <span className="tabular-nums text-price">{formatRon(option?.grand_total ?? cart.totals.grand_total)}</span>
        </summary>
        <div className="mt-4">{summary}</div>
      </details>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <form onSubmit={onSubmit} noValidate className="space-y-6" aria-describedby={serverError ? 'server-err' : undefined}>
          <Card as="section" aria-labelledby="h-contact">
            <h2 id="h-contact" className="text-2xl text-ink">
              Datele tale
            </h2>
            <p className="mb-4 mt-1 text-sm text-muted">Doar ce ne trebuie ca să-ți trimitem biletele.</p>
            {user ? (
              <p className="mb-4 flex items-center gap-2 rounded-2xl bg-success-soft px-4 py-2 text-sm text-success">
                <UserRound className="size-4 shrink-0" aria-hidden /> Am completat datele din contul tău. Comanda va apărea și în contul tău.
              </p>
            ) : (
              <p className="mb-4 text-sm text-muted">
                Ai cont?{' '}
                <Link to="/autentificare?next=/checkout" className="link">
                  Intră în cont
                </Link>{' '}
                și completăm noi datele. Poți comanda și fără cont.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <div key={f.name} className={f.half ? '' : 'sm:col-span-2'}>
                  <Input
                    id={fieldId(f.name)}
                    label={f.label}
                    name={f.name}
                    type={f.type}
                    inputMode={f.inputMode}
                    autoComplete={f.autoComplete}
                    value={contact[f.name]}
                    onChange={(e) => setContact((c) => ({ ...c, [f.name]: e.target.value }))}
                    onBlur={() => setTouched((t) => ({ ...t, [f.name]: true }))}
                    error={show(f.name)}
                    required
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card as="section" aria-labelledby="h-pay">
            <h2 id="h-pay" className="mb-4 text-2xl text-ink">
              Cum plătești
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-labelledby="h-pay">
              <label className={methodCard(method === 'mock_card')}>
                <input type="radio" name="method" value="mock_card" checked={method === 'mock_card'} onChange={() => setMethod('mock_card')} className="sr-only" />
                <CreditCard className="size-6 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block font-semibold text-ink">Card (simulat)</span>
                  <span className="text-sm text-muted">Plătești tot acum: {formatRon(cart.totals.grand_total)}</span>
                </span>
              </label>
              <label className={methodCard(method === 'mock_installments', options.length === 0)}>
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
                <Wallet className="size-6 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block font-semibold text-ink">În rate (simulat)</span>
                  <span className="text-sm text-muted">
                    {options.length === 0
                      ? 'Indisponibil: unele produse din coș (ex. biletele de o zi) nu permit plata în rate.'
                      : `De la ${formatRon(options[options.length - 1].per_installment)} / lună`}
                  </span>
                </span>
              </label>
            </div>

            {method === 'mock_installments' && options.length > 0 && (
              <div className="mt-5">
                <p id="inst-label" className="mb-2 text-sm font-medium text-ink">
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
                      className={cn(
                        'rounded-2xl px-4 py-2 text-sm ring-1 ring-inset transition',
                        count === o.count ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink ring-line-strong hover:bg-subtle',
                      )}
                    >
                      <span className="block font-bold">{o.count} rate</span>
                      <span className="tabular-nums">{formatRon(o.per_installment)} / lună</span>
                    </button>
                  ))}
                </div>
                {option && (
                  <p className="mt-4 rounded-2xl bg-subtle p-4 text-sm text-ink" aria-live="polite">
                    Plătești{' '}
                    <strong>
                      {option.count} × {formatRon(option.per_installment)}
                    </strong>
                    : prima rată azi, ultima pe {addDays(30 * (option.count - 1))}. Taxa de rate e <strong>{formatRon(option.installment_fee)}</strong>, deci
                    totalul devine <strong className="text-price">{formatRon(option.grand_total)}</strong>.
                  </p>
                )}
              </div>
            )}
          </Card>

          {cart.insurance.available && (
            <Card as="section" aria-label="Asigurarea biletelor">
              <Checkbox
                checked={insuring ?? cart.insurance.selected}
                disabled={cartBusy || busy}
                onChange={(e) => {
                  setServerError(null)
                  setInsuring(e.target.checked)
                  setInsurance(e.target.checked)
                    .catch((err) => setServerError(err instanceof Error ? err.message : 'Asigurarea nu s-a putut schimba.'))
                    .finally(() => setInsuring(null))
                }}
                label={`Asigură biletele pentru ${formatRon(cart.insurance.amount)}`}
                hint={`Nu mai poți veni? Îți dăm înapoi în portofelul WAVEZ cât ai plătit pe bilet, până începe evenimentul. Costă ${cart.insurance.percent}% din preț și nu se returnează. Nu acoperă autobuzul, campingul sau mesele.`}
              />
            </Card>
          )}

          <Card>
            <Checkbox
              id={fieldId('terms')}
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              onBlur={() => setTouched((t) => ({ ...t, terms: true }))}
              label="Am citit și accept regulamentul evenimentului și politica de confidențialitate. Datele mele sunt folosite doar pentru această comandă."
              hint="Fără bife ascunse: nu te abonăm la nimic."
              error={show('terms')}
            />
          </Card>

          {serverError && (
            <p id="server-err" className="flex items-center gap-2 rounded-3xl bg-danger-soft p-4 text-sm font-medium text-danger ring-1 ring-inset ring-danger/30" role="alert">
              <AlertTriangle className="size-5 shrink-0" aria-hidden />
              <span>
                {serverError}
                {presaleBlocked && (
                  <>
                    {' '}
                    <Link to="/presale" className="link">
                      Vezi cine are acces la presale
                    </Link>
                  </>
                )}
              </span>
            </p>
          )}

          <Button type="submit" size="lg" fullWidth loading={busy} disabled={cartBusy} icon={<ShieldCheck className="size-5" aria-hidden />} className="min-h-14 text-lg">
            {busy ? 'Se procesează…' : `Plătește ${formatRon(option ? option.per_installment : cart.totals.grand_total)}${option ? ' acum' : ''} (demo)`}
          </Button>
          {days.length > 0 && (
            <p className="text-center text-xs text-muted">Biletele de o zi sunt valabile doar în ziua aleasă ({days.map((d) => formatDay(d)).join(', ')}).</p>
          )}
        </form>

        <Card as="section" aria-label="Comanda ta" className="hidden h-fit lg:sticky lg:top-24 lg:block">
          <h2 className="mb-4 text-2xl text-ink">Comanda ta</h2>
          {summary}
        </Card>
      </div>
    </section>
  )
}

/** Organizatorul și artistul nu cumpără și nu au portofel: văd în loc drumul spre uneltele lor. */
export default function Checkout() {
  return (
    <FanOnly>
      <CheckoutContent />
    </FanOnly>
  )
}
