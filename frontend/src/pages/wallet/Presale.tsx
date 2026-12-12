// Owner: Alex. Task: docs/team/alex.md, „WAVEZ” P2: 9. Contract: docs/API_CONTRACT.md, „Presale și revânzare”.
// Presale: evenimentele cu acces înainte, starea fiecăruia și de ce ai sau nu ai acces, pe înțelesul omului.
import FanOnly from '../../components/wallet/FanOnly'
import { CheckCircle2, Clock, Lock, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getPresales } from '../../api/client'
import type { Presale as PresaleT } from '../../api/types'
import { formatDateTime } from '../../components/checkout/format'
import { Badge, Button, Card, EmptyState, ErrorState, PageSpinner, cn, type BadgeTone } from '../../components/ui'
import DemoNotice from '../../components/wallet/DemoNotice'
import { isNotReady } from '../../components/wallet/backend'
import { demoPresales } from '../../components/wallet/marketDemo'
import { useAuth } from '../../state/AuthContext'

const STATE: Record<PresaleT['state'], { label: string; tone: BadgeTone }> = {
  upcoming: { label: 'Începe curând', tone: 'neutral' },
  presale: { label: 'Presale acum', tone: 'primary' },
  public: { label: 'Vânzare liberă', tone: 'success' },
}

function When({ p }: { p: PresaleT }) {
  if (p.state === 'upcoming') return <>Presale de pe {formatDateTime(p.starts_at)}, pentru toți de pe {formatDateTime(p.public_sale_at)}.</>
  if (p.state === 'presale') return <>Pentru toți de pe {formatDateTime(p.public_sale_at)}. Până atunci, doar cu acces.</>
  return <>Vânzarea e deschisă tuturor din {formatDateTime(p.public_sale_at)}.</>
}

/** `bought` vine din PR-ul #87 (Ayan); până ajunge în types.ts îl citim opțional (issue #89). */
type PresaleItem = PresaleT & { bought?: number }

function PresaleContent() {
  const { user, loading: authLoading } = useAuth()
  const [list, setList] = useState<PresaleItem[] | null>(null)
  const [demo, setDemo] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(async () => {
    try {
      setList(await getPresales())
      setDemo(false)
    } catch (e) {
      if (isNotReady(e)) {
        setList(await demoPresales(user))
        setDemo(true)
      } else setError(e)
    }
  }, [user])

  useEffect(() => {
    if (!authLoading) void load()
  }, [authLoading, load])

  if (error) return <ErrorState error={error} onRetry={() => (setError(null), void load())} />
  if (!list) return <PageSpinner label="Încărcăm presale-urile…" />

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-4xl text-ink sm:text-5xl">Presale</h1>
      <p className="mb-6 mt-2 max-w-2xl text-muted">
        Fanii adevărați cumpără primii. Ai acces înaintea tuturor dacă ești abonat la un artist din lineup sau ai strâns cel puțin 500 de puncte. Așa nu mai rămân biletele la boți.
      </p>

      {demo && <DemoNotice />}

      {list.length === 0 ? (
        <EmptyState title="Niciun presale acum" description="Când un artist anunță un concert, presale-ul apare aici." action={<Button to="/evenimente">Vezi evenimentele</Button>} />
      ) : (
        <ul className="space-y-4">
          {list.map((p) => {
            const st = STATE[p.state]
            const open = p.state === 'public' || (p.state === 'presale' && p.eligible)
            // a luat deja tot ce se poate în presale: are acces, deci nu-i arătăm drumul spre puncte
            const full = p.state !== 'public' && (p.bought ?? 0) >= p.max_per_account
            return (
              <li key={p.event_slug}>
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-2xl text-ink">
                        <Link to={`/eveniment/${p.event_slug}`} className="hover:underline">
                          {p.event_title}
                        </Link>
                      </h2>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                        <Clock className="size-4 shrink-0" aria-hidden /> <When p={p} />
                      </p>
                    </div>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </div>

                  <p
                    className={cn(
                      'flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-medium',
                      p.eligible || full ? 'bg-success-soft text-success' : 'bg-subtle text-ink',
                    )}
                  >
                    {p.eligible || full ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Lock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />}
                    {p.reason}
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    {full ? (
                      <p className="flex items-center gap-1.5 text-sm font-medium text-success">
                        <CheckCircle2 className="size-4" aria-hidden /> Ai luat deja {p.bought} {p.bought === 1 ? 'bilet' : 'bilete'}, maximul din presale.
                      </p>
                    ) : open ? (
                      <Button to={`/eveniment/${p.event_slug}`}>Alege biletele</Button>
                    ) : !user ? (
                      <Button to="/autentificare?next=/presale">Intră în cont</Button>
                    ) : (
                      <Button variant="secondary" to="/puncte">
                        Cum strâng puncte
                      </Button>
                    )}
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      <ShieldCheck className="size-4" aria-hidden /> cel mult {p.max_per_account} bilete pe cont în presale
                    </span>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** Organizatorul și artistul nu cumpără și nu au portofel: văd în loc drumul spre uneltele lor. */
export default function Presale() {
  return (
    <FanOnly>
      <PresaleContent />
    </FanOnly>
  )
}
