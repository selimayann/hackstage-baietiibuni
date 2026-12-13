// Owner: Alex. Task: docs/team/alex.md, secțiunea „WAVEZ” (P1: 1–5, P2: 10). Contract: docs/API_CONTRACT.md, „Portofelul de festival”.
// Portofelul de festival: sold, alimentare simulată, plata la stand, refuzul pentru minori și returnarea la final.
import FanOnly from '../../components/wallet/FanOnly'
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Coffee, Lock, Plus, RotateCcw, Shirt, Ticket, UtensilsCrossed, Wine, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Wallet, WalletMenuItem, WalletTx } from '../../api/types'
import { formatDateTime, formatRon } from '../../components/checkout/format'
import { Button, Card, Dialog, EmptyState, ErrorState, PageSpinner, Spinner, cn } from '../../components/ui'
import DemoNotice from '../../components/wallet/DemoNotice'
import LoginPrompt from '../../components/wallet/LoginPrompt'
import { messageOf } from '../../components/wallet/backend'
import { useChildren } from '../../components/wallet/useChildren'
import { useWallet } from '../../components/wallet/useWallet'
import { useAuth } from '../../state/AuthContext'

const QUICK_AMOUNTS = [50, 100, 200]

const CATEGORIES: { key: WalletMenuItem['category']; label: string; icon: LucideIcon }[] = [
  { key: 'drink', label: 'Băuturi', icon: Coffee },
  { key: 'food', label: 'Mâncare', icon: UtensilsCrossed },
  { key: 'alcohol', label: 'Alcool', icon: Wine },
  { key: 'merch', label: 'Merch', icon: Shirt },
]

/** `sku` = mesajul aparține unui produs și se arată chiar sub el (refuzul pentru minori trebuie să se vadă pe loc). */
type Feedback = { tone: 'success' | 'danger'; text: string; sku?: string } | null

function TxRow({ tx }: { tx: WalletTx }) {
  const incoming = tx.amount > 0
  const Icon = tx.type === 'refund' ? RotateCcw : incoming ? ArrowDownLeft : ArrowUpRight
  return (
    <li className="flex items-center gap-3 py-3">
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', incoming ? 'bg-success-soft text-success' : 'bg-subtle text-muted')}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-ink">{tx.description}</span>
        <span className="block text-xs text-muted">
          {[tx.vendor, formatDateTime(tx.at)].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className={cn('shrink-0 font-semibold tabular-nums', incoming ? 'text-success' : 'text-ink')}>
        {incoming ? '+' : '−'}
        {formatRon(Math.abs(tx.amount))}
      </span>
    </li>
  )
}

/** Meniul standurilor, compact: categoriile ca taburi, produsele ca plăci (2 pe rând pe telefon, 3 pe desktop). Placa e butonul de plată. */
function StandMenu({
  menu,
  canBuyAlcohol,
  busy,
  feedback,
  onPay,
}: {
  menu: WalletMenuItem[]
  canBuyAlcohol: boolean
  busy: string | null
  feedback: Feedback
  onPay: (m: WalletMenuItem) => void
}) {
  const cats = CATEGORIES.filter((c) => menu.some((m) => m.category === c.key))
  const [cat, setCat] = useState(cats[0]?.key)
  const active = cats.some((c) => c.key === cat) ? cat : cats[0]?.key
  const items = menu.filter((m) => m.category === active)
  const fb = feedback?.sku && menu.some((m) => m.sku === feedback.sku) ? feedback : null

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Categorii">
        {cats.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={active === key}
            onClick={() => setCat(key)}
            className={cn(
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ring-1 ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
              active === key ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink ring-line hover:ring-line-strong',
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((m) => {
          const locked = m.adults_only && !canBuyAlcohol
          return (
            <li key={m.sku}>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => onPay(m)}
                aria-label={`Plătește ${m.name}, ${formatRon(m.price)}${locked ? ', doar pentru adulți' : ''}`}
                className={cn(
                  'flex h-full w-full flex-col items-start gap-1 rounded-2xl p-3 text-left ring-1 ring-inset transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait',
                  locked ? 'bg-subtle/50 ring-line' : 'bg-subtle ring-line hover:ring-primary active:scale-[0.98]',
                )}
              >
                <span className={cn('line-clamp-2 text-sm font-semibold leading-snug', locked ? 'text-muted' : 'text-ink')}>{m.name}</span>
                <span className="line-clamp-1 text-xs text-muted">{m.vendor}</span>
                <span className="mt-auto flex w-full items-center justify-between gap-2 pt-1">
                  <span className="font-bold tabular-nums text-price">{formatRon(m.price)}</span>
                  {busy === m.sku ? (
                    <Spinner size="sm" label="Se plătește…" />
                  ) : locked ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning">
                      <Lock className="size-3" aria-hidden /> 18+
                    </span>
                  ) : (
                    <span className="grid size-7 place-items-center rounded-full bg-primary text-on-primary" aria-hidden>
                      <Plus className="size-4" />
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {fb && (
        <p
          role={fb.tone === 'danger' ? 'alert' : 'status'}
          className={cn(
            'mt-3 flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-semibold',
            fb.tone === 'danger' ? 'bg-danger-soft text-danger ring-1 ring-inset ring-danger/40' : 'bg-success-soft text-success',
          )}
        >
          {fb.tone === 'danger' ? <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />}
          {fb.text}
        </p>
      )}
      <p className="mt-3 text-xs text-muted">Apeși pe produs și plătești pe loc. Banii sunt simulați.</p>
    </div>
  )
}

/**
 * Textul după o plată la stand: cu o ofertă anti-aglomerație (#231) sau cu un voucher din puncte (#243) arată cât s-a economisit,
 * apoi punctele primite.
 */
function paidText(name: string, price: number, r: Pick<Wallet, 'discount_percent' | 'charged' | 'voucher' | 'saved' | 'points_earned' | 'points_quiet'>) {
  const pct = r.discount_percent ?? 0
  const charged = r.charged ?? price
  let text =
    pct > 0
      ? `Ai plătit ${name}: ${formatRon(charged)} în loc de ${formatRon(price)}, cu −${pct}% ofertă anti-aglomerație.`
      : r.voucher
        ? `Ai plătit ${name}: ${formatRon(charged)}. Voucher: ${r.voucher}, ai economisit ${formatRon(r.saved ?? price - charged)}.`
        : `Ai plătit ${name}: ${formatRon(charged)}.`
  // `points_quiet` (#247): serverul spune când punctele au fost înmulțite pentru că standul e într-o zonă liberă
  const pts = r.points_earned ?? 0
  if (pts > 0) text += ` +${pts} ${pts === 1 ? 'punct' : 'puncte'}${r.points_quiet ? ' (mai multe, pentru că ai cumpărat dintr-o zonă liberă)' : ''}.`
  return text
}

function WalletPageContent() {
  const w = useWallet()
  const [busy, setBusy] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [confirmRefund, setConfirmRefund] = useState(false)
  const [refunded, setRefunded] = useState<number | null>(null)
  /** null = alimentez portofelul meu; altfel id-ul copilului */
  const [forChild, setForChild] = useState<number | null>(null)
  const { user } = useAuth()
  const family = useChildren(user !== null)
  // pe datele de probă nu alimentăm copii: serverul nu are portofelul
  const kids = { ...family, children: w.demo ? [] : family.children }
  const target = kids.children.find((c) => c.user_id === forChild) ?? null

  if (w.status === 'loading') return <PageSpinner label="Încărcăm portofelul…" />

  const shell = (children: ReactNode) => (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="mb-6 text-4xl text-ink sm:text-5xl">Portofelul de festival</h1>
      {children}
    </section>
  )

  if (w.status === 'guest') return shell(<LoginPrompt what="portofelul" next="/portofel" />)
  if (w.status === 'error' || !w.wallet) return shell(<ErrorState error={w.error} onRetry={() => void w.reload()} />)

  const wallet = w.wallet
  // `ok` poate depinde de răspuns: la plată, serverul spune dacă s-a aplicat o ofertă anti-aglomerație
  const act = async <T,>(key: string, fn: () => Promise<T>, ok: string | ((r: T) => string), sku?: string) => {
    setBusy(key)
    setFeedback(null)
    setRefunded(null)
    try {
      const r = await fn()
      setFeedback({ tone: 'success', text: typeof ok === 'function' ? ok(r) : ok, sku })
    } catch (e) {
      setFeedback({ tone: 'danger', text: messageOf(e), sku })
    } finally {
      setBusy(null)
    }
  }

  const onRefund = async () => {
    const amount = wallet.balance
    setBusy('refund')
    setFeedback(null)
    try {
      await w.refund()
      setRefunded(amount)
      setConfirmRefund(false)
    } catch (e) {
      setFeedback({ tone: 'danger', text: messageOf(e) })
      setConfirmRefund(false)
    } finally {
      setBusy(null)
    }
  }

  return shell(
    <>
      {w.demo && <DemoNotice />}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {/* Soldul, mare, sus. */}
          <div className="bg-waves rounded-3xl p-6 ring-1 ring-inset ring-line-strong sm:p-8">
            <p className="text-sm font-semibold text-primary">Sold disponibil</p>
            <p className="mt-1 text-5xl font-extrabold tabular-nums text-ink sm:text-6xl" aria-live="polite">
              {formatRon(wallet.balance)}
            </p>
            <p className="mt-2 text-sm text-muted">Plătești la standuri din telefon. Ce nu cheltui se întoarce singur pe card la final.</p>

            <div className="mt-6">
              {kids.children.length > 0 && (
                <fieldset className="mb-4">
                  <legend className="mb-2 text-sm font-medium text-ink">Pentru cine alimentezi</legend>
                  <div className="flex flex-wrap gap-2">
                    {[{ id: null, label: 'Pentru mine', balance: wallet.balance }, ...kids.children.map((c) => ({ id: c.user_id, label: c.first_name, balance: c.wallet_balance ?? 0 }))].map((o) => (
                      <label
                        key={o.id ?? 'me'}
                        className={cn(
                          'flex cursor-pointer flex-col rounded-2xl px-4 py-2 ring-1 ring-inset transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                          forChild === o.id ? 'bg-primary/15 ring-primary' : 'bg-surface/60 ring-line hover:ring-line-strong',
                        )}
                      >
                        <input type="radio" name="for-whom" className="sr-only" checked={forChild === o.id} onChange={() => setForChild(o.id)} />
                        <span className="font-semibold text-ink">{o.label}</span>
                        <span className="text-xs tabular-nums text-muted">sold {formatRon(o.balance)}</span>
                      </label>
                    ))}
                  </div>
                  {target && <p className="mt-2 text-xs text-muted">Banii ajung în portofelul lui {target.first_name}. Vezi soldul, nu și ce cumpără.</p>}
                </fieldset>
              )}
              <p className="mb-2 text-sm font-medium text-ink">{target ? `Alimentează pentru ${target.first_name}` : 'Alimentează'}</p>
              <div className="flex flex-wrap gap-2">
                {QUICK_AMOUNTS.map((a) => (
                  <Button
                    key={a}
                    variant="secondary"
                    loading={busy === `top-${a}`}
                    disabled={busy !== null}
                    icon={<Plus className="size-4" aria-hidden />}
                    onClick={() =>
                      target
                        ? act(`top-${a}`, () => w.topUp(a, target.user_id).then(kids.reload), `Ai trimis ${formatRon(a)} în portofelul lui ${target.first_name}.`)
                        : act(`top-${a}`, () => w.topUp(a), `Ai alimentat ${formatRon(a)}.`)
                    }
                  >
                    {a} lei
                  </Button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Plată simulată: nu se percep bani și nu ai nevoie de card.</p>
            </div>
          </div>

          {feedback && !feedback.sku && (
            <p
              role={feedback.tone === 'danger' ? 'alert' : 'status'}
              className={cn(
                'flex items-start gap-2 rounded-3xl p-4 text-sm font-medium ring-1 ring-inset',
                feedback.tone === 'danger' ? 'bg-danger-soft text-danger ring-danger/40' : 'bg-success-soft text-success ring-success/30',
              )}
            >
              {feedback.tone === 'danger' ? <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />}
              {feedback.text}
            </p>
          )}

          {refunded !== null && (
            <p role="status" className="flex items-start gap-2 rounded-3xl bg-success-soft p-4 text-sm font-medium text-success ring-1 ring-inset ring-success/30">
              <RotateCcw className="mt-0.5 size-4 shrink-0" aria-hidden />
              {refunded > 0 ? `${formatRon(refunded)} s-au întors pe card (simulat). Mulțumim că ai fost la festival!` : 'Nu aveai bani rămași în portofel, deci nu e nimic de întors.'}
            </p>
          )}

          {/* Plata la stand. */}
          <Card as="section" aria-labelledby="menu-h">
            <h2 id="menu-h" className="text-2xl text-ink">
              Plătește la stand
            </h2>
            <p className="mb-4 mt-1 text-sm text-muted">Arată confirmarea vânzătorului. Soldul scade pe loc.</p>
            {!wallet.can_buy_alcohol && (
              <p className="mb-4 flex items-center gap-2 rounded-2xl bg-subtle px-4 py-2 text-sm text-ink">
                <Lock className="size-4 shrink-0 text-warning" aria-hidden /> Cont de minor: produsele pentru adulți nu se pot cumpăra din portofel.
              </p>
            )}
            {w.menu.length === 0 ? (
              <EmptyState title="Meniul standurilor nu e disponibil" description="Încearcă din nou peste câteva minute." />
            ) : (
              <StandMenu
                menu={w.menu}
                canBuyAlcohol={wallet.can_buy_alcohol}
                busy={busy}
                feedback={feedback}
                onPay={(m) => act(m.sku, () => w.pay(m.sku), (r) => paidText(m.name, m.price, r), m.sku)}
              />
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card as="section" aria-labelledby="tx-h">
            <h2 id="tx-h" className="text-2xl text-ink">
              Tranzacții
            </h2>
            {wallet.transactions.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Încă nimic. Alimentează portofelul ca să plătești la standuri.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {wallet.transactions.map((tx) => (
                  <TxRow key={tx.id} tx={tx} />
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-xl text-ink">La final</h2>
            <p className="text-sm text-muted">Ce rămâne necheltuit se întoarce pe card. Pentru demo, poți încheia festivalul acum.</p>
            <Button variant="secondary" fullWidth disabled={busy !== null} icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => setConfirmRefund(true)}>
              Încheie festivalul (demo)
            </Button>
          </Card>

          <Link to="/biletele-mele" className="flex items-center gap-3 rounded-3xl bg-surface p-4 text-ink ring-1 ring-inset ring-line hover:ring-line-strong">
            <Ticket className="size-5 text-primary" aria-hidden />
            <span className="flex-1 font-semibold">Biletele mele</span>
            <span className="text-sm text-muted">Biletul și banii, în același loc</span>
          </Link>
        </div>
      </div>

      <Dialog
        open={confirmRefund}
        onClose={() => setConfirmRefund(false)}
        title="Închei festivalul?"
        description={`${formatRon(wallet.balance)} se vor întoarce pe card (simulat), iar soldul devine zero.`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmRefund(false)}>
              Nu încă
            </Button>
            <Button loading={busy === 'refund'} onClick={onRefund}>
              Da, întoarce banii
            </Button>
          </>
        }
      />
    </>,
  )
}

/** Organizatorul și artistul nu cumpără și nu au portofel: văd în loc drumul spre uneltele lor. */
export default function WalletPage() {
  return (
    <FanOnly>
      <WalletPageContent />
    </FanOnly>
  )
}
