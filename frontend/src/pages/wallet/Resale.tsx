// Owner: Alex. Task: docs/team/alex.md, „WAVEZ” P2: 8. Contract: docs/API_CONTRACT.md, „Presale și revânzare”.
// Revânzarea: anunțurile active, cu prețul de la casă alături. Prețul nu poate trece de cât a costat biletul.
import FanOnly from '../../components/wallet/FanOnly'
import { BadgeCheck, Repeat, ShieldCheck, Ticket } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { buyResale, cancelResale, getResale } from '../../api/client'
import type { ResaleListing } from '../../api/types'
import { formatDateTime, formatRon, formatValidOn } from '../../components/checkout/format'
import { saveOrder } from '../../components/checkout/orders'
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, PageSpinner } from '../../components/ui'
import DemoNotice from '../../components/wallet/DemoNotice'
import { isNotReady, messageOf } from '../../components/wallet/backend'
import { demoResale } from '../../components/wallet/marketDemo'
import { useAuth } from '../../state/AuthContext'

function PriceVsFace({ l }: { l: ResaleListing }) {
  const off = Math.round((1 - l.price / l.face_value) * 100)
  return (
    <div className="text-right">
      <p className="text-2xl font-extrabold tabular-nums text-price">{formatRon(l.price)}</p>
      <p className="text-xs text-muted">
        la casă <span className={off > 0 ? 'line-through' : ''}>{formatRon(l.face_value)}</span>
      </p>
      {off > 0 && <p className="text-xs font-bold text-success">cu {off}% mai ieftin</p>}
    </div>
  )
}

function ResaleContent() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [listings, setListings] = useState<ResaleListing[] | null>(null)
  const [demo, setDemo] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [pick, setPick] = useState<ResaleListing | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setListings(await getResale())
      setDemo(false)
    } catch (e) {
      if (isNotReady(e)) {
        setListings(demoResale.list())
        setDemo(true)
      } else setError(e)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState error={error} onRetry={() => (setError(null), void load())} />
  if (!listings) return <PageSpinner label="Încărcăm biletele la revânzare…" />

  const buy = async () => {
    if (!pick) return
    if (!user) return navigate(`/autentificare?next=/revanzare`)
    setBusy(pick.id)
    setActionError(null)
    try {
      if (demo) {
        demoResale.buy(pick.id)
        setDone(`Ai cumpărat „${pick.product_name}” (date de probă). Pe server, primești un bilet nou, iar cel vechi se anulează.`)
        setPick(null)
        void load()
      } else {
        const order = await buyResale(pick.id)
        saveOrder(order.number)
        navigate(`/comanda/${order.number}`)
      }
    } catch (e) {
      setActionError(messageOf(e, 'Biletul nu a putut fi cumpărat.'))
    } finally {
      setBusy(null)
    }
  }

  const withdraw = async (l: ResaleListing) => {
    setBusy(l.id)
    setActionError(null)
    try {
      if (demo) demoResale.cancel(l.id)
      else await cancelResale(l.id)
      setDone('Ai retras biletul de la revânzare. E din nou doar al tău.')
      void load()
    } catch (e) {
      setActionError(messageOf(e, 'Anunțul nu a putut fi retras.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-4xl text-ink sm:text-5xl">Revânzare</h1>
      <p className="mb-6 mt-2 max-w-2xl text-muted">Nu mai poți ajunge? Revinde biletul aici, cel mult cu cât l-ai plătit. Cine îl cumpără primește un bilet nou, iar cel vechi nu mai intră.</p>

      {demo && <DemoNotice />}

      <ul className="mb-6 grid gap-3 text-sm sm:grid-cols-3">
        {[
          { icon: ShieldCheck, text: 'Niciodată peste prețul de la casă' },
          { icon: Repeat, text: 'Biletul vechi se anulează la vânzare' },
          { icon: BadgeCheck, text: 'Banii ajung în portofelul vânzătorului' },
        ].map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-2 rounded-2xl bg-surface p-3 ring-1 ring-inset ring-line">
            <Icon className="size-5 shrink-0 text-primary" aria-hidden />
            <span className="text-ink">{text}</span>
          </li>
        ))}
      </ul>

      {done && (
        <p role="status" className="mb-4 rounded-2xl bg-success-soft px-4 py-3 text-sm font-medium text-success">
          {done}
        </p>
      )}
      {actionError && !pick && (
        <p role="alert" className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          {actionError}
        </p>
      )}

      {listings.length === 0 ? (
        <EmptyState
          icon={<Ticket className="size-8" aria-hidden />}
          title="Niciun bilet la revânzare acum"
          description="Revino mai târziu sau ia un bilet de la casă."
          action={<Button to="/evenimente">Vezi evenimentele</Button>}
        />
      ) : (
        <ul className="space-y-3">
          {listings.map((l) => (
            <li key={l.id}>
              <Card className="flex flex-wrap items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">
                    {l.event_slug ? (
                      <Link to={`/eveniment/${l.event_slug}`} className="hover:underline">
                        {l.event_title ?? l.product_name}
                      </Link>
                    ) : (
                      (l.event_title ?? l.product_name)
                    )}
                  </p>
                  <p className="text-sm text-muted">
                    {l.product_name}
                    {l.valid_on ? ` · ${formatValidOn(l.valid_on)}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {l.mine ? 'Anunțul tău' : `Vândut de ${l.seller_first_name}`} · pus pe {formatDateTime(l.created_at)}
                  </p>
                </div>
                <PriceVsFace l={l} />
                {l.mine ? (
                  <div className="flex items-center gap-2">
                    <Badge tone="primary">Al tău</Badge>
                    {l.seller_gets !== undefined && <span className="text-sm text-muted">Primești <strong className="tabular-nums text-price">{formatRon(l.seller_gets)}</strong></span>}
                    <Button variant="secondary" size="sm" loading={busy === l.id} disabled={busy !== null} onClick={() => withdraw(l)}>
                      Retrage
                    </Button>
                  </div>
                ) : (
                  <Button disabled={busy !== null} onClick={() => (setActionError(null), setDone(null), setPick(l))}>
                    Cumpără
                  </Button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={pick !== null}
        onClose={() => setPick(null)}
        title="Cumperi biletul?"
        description={pick ? `${pick.event_title ?? ''} · ${pick.product_name}. Plătești ${formatRon(pick.price)} (plată simulată).` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPick(null)}>
              Nu acum
            </Button>
            <Button loading={busy !== null} onClick={buy}>
              {user ? `Plătește ${pick ? formatRon(pick.price) : ''}` : 'Intră în cont ca să cumperi'}
            </Button>
          </>
        }
      >
        {actionError && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-2 text-sm font-medium text-danger">
            {actionError}
          </p>
        )}
      </Dialog>
    </section>
  )
}

/** Organizatorul și artistul nu cumpără și nu au portofel: văd în loc drumul spre uneltele lor. */
export default function Resale() {
  return (
    <FanOnly>
      <ResaleContent />
    </FanOnly>
  )
}
