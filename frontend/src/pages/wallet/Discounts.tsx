// Owner: Alex. Task: docs/team/alex.md, „WAVEZ 2” 1 (issue #125). Contract: docs/API_CONTRACT.md, „Reducerile de la Helios”.
// „Reducerile mele”: ce i-a dat Helios omului, cu procent, cod, până când e valabilă și „Pune-o în coș”.
import FanOnly from '../../components/wallet/FanOnly'
import { CheckCircle2, Clock, Copy, Sparkles, Tag } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatDateTime } from '../../components/checkout/format'
import { Badge, Button, Card, EmptyState, ErrorState, PageSpinner, cn } from '../../components/ui'
import LoginPrompt from '../../components/wallet/LoginPrompt'
import { isUnauthorized, messageOf } from '../../components/wallet/backend'
import { getMyDiscounts } from '../../api/client'
import type { Discount } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { useCart } from '../../state/CartContext'

/** Deschide asistentul cu o întrebare gata scrisă (AssistantWidget ascultă evenimentul `assistant:open`). */
export const askZirka = (prompt = 'Helios, îmi dai și mie o reducere?') => window.dispatchEvent(new CustomEvent('assistant:open', { detail: { prompt } }))

function Status({ d }: { d: Discount }) {
  if (d.used) return <Badge tone="neutral">Folosită</Badge>
  if (!d.usable) return <Badge tone="neutral">Expirată</Badge>
  return <Badge tone="success">Valabilă</Badge>
}

function DiscountCard({ d }: { d: Discount }) {
  const { cart, applyCoupon, loading } = useCart()
  const navigate = useNavigate()
  const [err, setErr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const usable = d.usable
  const inCart = cart?.coupon?.toUpperCase() === d.code.toUpperCase()

  const putInCart = async () => {
    setErr(null)
    // fără produse în coș nu avem pe ce aplica; coșul o propune singur când apar bilete
    if (!cart || cart.items.length === 0) return setErr('Coșul e gol. Alege întâi biletele: coșul îți propune reducerea singur.')
    try {
      await applyCoupon(d.code)
      navigate('/cos')
    } catch (e) {
      setErr(messageOf(e, 'Codul nu a putut fi pus în coș.'))
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(d.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* fără acces la clipboard: codul rămâne vizibil pe ecran */
    }
  }

  return (
    <Card className={cn('space-y-4', !usable && 'opacity-75')}>
      <div className="flex flex-wrap items-start gap-3">
        <span
          className={cn(
            'grid size-14 shrink-0 place-items-center rounded-2xl text-xl font-bold tabular-nums',
            usable ? 'bg-primary text-on-primary' : 'bg-subtle text-muted',
          )}
        >
          −{d.percent}%
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded-lg bg-subtle px-2 py-1 text-base font-semibold text-ink">{d.code}</code>
            <button
              type="button"
              onClick={() => void copy()}
              className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-xs font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
              aria-label={`Copiază codul ${d.code}`}
            >
              <Copy className="size-3.5" aria-hidden /> {copied ? 'Copiat' : 'Copiază'}
            </button>
          </p>
          {d.reason && <p className="mt-2 text-sm text-muted">Ai cerut: „{d.reason}”</p>}
        </div>
        <Status d={d} />
      </div>

      <p className="flex items-center gap-1.5 text-sm text-muted">
        <Clock className="size-4 shrink-0" aria-hidden />
        {d.used
          ? `Folosită${d.used_at ? ` pe ${formatDateTime(d.used_at)}` : ''}${d.used_order ? `, la comanda ${d.used_order}` : ''}.`
          : usable
            ? `Valabilă până pe ${formatDateTime(d.expires_at)}. Merge o singură dată, doar pe contul tău.`
            : `A expirat pe ${formatDateTime(d.expires_at)}.`}
      </p>

      {usable &&
        (inCart ? (
          <p className="flex items-center gap-1.5 text-sm font-medium text-success">
            <CheckCircle2 className="size-4" aria-hidden /> E deja în coș.{' '}
            <Button variant="ghost" size="sm" to="/cos">
              Vezi coșul
            </Button>
          </p>
        ) : (
          <Button onClick={() => void putInCart()} disabled={loading} icon={<Tag className="size-4" aria-hidden />}>
            Pune-o în coș
          </Button>
        ))}
      {err && (
        <p className="text-sm font-medium text-danger" role="alert">
          {err}
        </p>
      )}
    </Card>
  )
}

function DiscountsContent() {
  const { user, loading: authLoading } = useAuth()
  const [list, setList] = useState<Discount[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [needsLogin, setNeedsLogin] = useState(false)

  const load = useCallback(async () => {
    try {
      setList(await getMyDiscounts())
    } catch (e) {
      if (isUnauthorized(e)) setNeedsLogin(true)
      else setError(e)
    }
  }, [])

  useEffect(() => {
    if (!authLoading && user) void load()
  }, [authLoading, user, load])

  if (authLoading) return <PageSpinner label="Încărcăm reducerile…" />
  if (!user || needsLogin)
    return (
      <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <LoginPrompt what="reducerile" next="/reduceri" />
      </section>
    )
  if (error) return <ErrorState error={error} onRetry={() => (setError(null), void load())} />
  if (!list) return <PageSpinner label="Încărcăm reducerile…" />

  // valabilele primele, apoi cele folosite sau expirate, cele noi sus
  const sorted = [...list].sort((a, b) => Number(b.usable) - Number(a.usable) || b.created_at.localeCompare(a.created_at))

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-4xl text-ink sm:text-5xl">Reducerile mele</h1>
      <p className="mb-6 mt-2 max-w-2xl text-muted">
        Reducerile primite de la Helios. Fiecare cod e doar al tău, merge la o singură comandă și se pune în coș ca orice cupon. Plățile sunt simulate.
      </p>

      {sorted.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="size-7" />}
          title="Încă nicio reducere"
          description="Cere-i frumos lui Helios. Organizatorul hotărăște câte se dau și cât de mari, deci nu e sigur, dar merită încercat."
          action={<Button onClick={() => askZirka()}>Vorbește cu Helios</Button>}
        />
      ) : (
        <>
          <ul className="space-y-4">
            {sorted.map((d) => (
              <li key={d.code}>
                <DiscountCard d={d} />
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center text-sm text-muted">
            Helios dă cel mult o reducere pe cont.{' '}
            <button type="button" onClick={() => askZirka('Helios, ce reduceri am?')} className="link">
              Întreabă-l pe Helios
            </button>
          </p>
        </>
      )}
    </section>
  )
}

/** Organizatorul și artistul nu cumpără și nu au portofel: văd în loc drumul spre uneltele lor. */
export default function Discounts() {
  return (
    <FanOnly>
      <DiscountsContent />
    </FanOnly>
  )
}
