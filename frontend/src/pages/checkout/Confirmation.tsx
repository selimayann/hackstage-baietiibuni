// Owner: Alex. Task: docs/team/alex.md
// Confirmarea: mulțumire, numărul comenzii, totalul, graficul de rate și biletele cu QR.
import { CalendarClock, Check, Copy, PartyPopper, Ticket as TicketIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, getOrder } from '../../api/client'
import type { Order } from '../../api/types'
import Steps from '../../components/checkout/Steps'
import TicketCard from '../../components/checkout/TicketCard'
import TotalsBreakdown from '../../components/checkout/TotalsBreakdown'
import { formatDay, formatRon } from '../../components/checkout/format'
import { saveOrder } from '../../components/checkout/orders'
import { Button, Card, ErrorState, PageSpinner } from '../../components/ui'

export default function Confirmation() {
  const { number = '' } = useParams()
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    getOrder(number)
      .then((o) => {
        if (!alive) return
        setOrder(o)
        saveOrder(o.number)
      })
      .catch((e) => alive && setError(e ?? new Error('Nu am găsit comanda.')))
    return () => {
      alive = false
    }
  }, [number])

  if (error)
    return (
      <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        {error instanceof ApiError && error.status === 404 ? (
          <ErrorState
            title="Nu putem deschide comanda aici"
            description="Din motive de siguranță, o comandă se vede doar pe dispozitivul cu care ai cumpărat sau în contul tău. Deschide-o de acolo sau intră în cont."
          />
        ) : (
          <ErrorState title="Nu am găsit comanda" error={error} />
        )}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button to="/biletele-mele" variant="secondary">
            Mergi la biletele mele
          </Button>
          <Button to={`/autentificare?next=/comanda/${number}`} variant="ghost">
            Intră în cont
          </Button>
        </div>
      </section>
    )
  if (!order) return <PageSpinner label="Încărcăm comanda…" />

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.number)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard indisponibil: numărul rămâne vizibil pe ecran */
    }
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Steps current={2} />

      <div className="bg-waves mb-8 rounded-3xl p-8 text-center ring-1 ring-inset ring-line-strong">
        <PartyPopper className="mx-auto mb-3 size-10 text-primary" aria-hidden />
        <h1 className="text-3xl text-ink sm:text-4xl">Mulțumim, {order.contact.first_name}! Comanda e confirmată.</h1>
        <p className="mt-2 text-muted">
          Biletele sunt mai jos și le găsești oricând în <Link to="/biletele-mele" className="link">Biletele mele</Link>.
        </p>
        <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-raised px-5 py-2 ring-1 ring-inset ring-line-strong">
          <span className="text-sm text-muted">Comanda</span>
          <strong className="font-mono tabular-nums text-ink">{order.number}</strong>
          <button
            type="button"
            onClick={copy}
            className="grid size-8 place-items-center rounded-full text-ink hover:bg-subtle"
            aria-label="Copiază numărul comenzii"
          >
            {copied ? <Check size={16} className="text-success" /> : <Copy size={16} />}
          </button>
          <span className="sr-only" aria-live="polite">{copied ? 'Copiat' : ''}</span>
        </div>
        <p className="mt-3 text-xs text-muted">Plată simulată: nu s-au perceput bani.</p>
      </div>

      <section className="mb-8" aria-labelledby="tickets-h">
        <h2 id="tickets-h" className="mb-2 flex items-center gap-2 text-2xl text-ink">
          <TicketIcon size={20} aria-hidden /> Biletele tale ({order.tickets.length})
        </h2>
        <p className="mb-4 text-sm text-muted">Apasă pe un bilet ca să-l personalizezi, să faci check-in sau să-l trimiți unui prieten.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {order.tickets.map((t) => (
            <TicketCard key={t.code} ticket={t} />
          ))}
        </div>
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <Card as="section" aria-labelledby="total-h">
          <h2 id="total-h" className="mb-4 text-2xl text-ink">Ce ai plătit</h2>
          <TotalsBreakdown totals={order.totals} />
          <p className="mt-3 text-sm text-muted">
            {order.payment_method === 'mock_installments' ? 'Plată în rate (simulată)' : 'Card (simulat)'} · trimis la {order.contact.email}
          </p>
        </Card>

        {order.installments && (
          <Card as="section" aria-labelledby="inst-h">
            <h2 id="inst-h" className="mb-4 flex items-center gap-2 text-2xl text-ink">
              <CalendarClock size={18} aria-hidden /> Graficul de rate
            </h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="pb-2 font-medium">Rata</th>
                  <th className="pb-2 font-medium">Scadență</th>
                  <th className="pb-2 text-right font-medium">Suma</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-ink">
                {order.installments.schedule.map((r, i) => (
                  <tr key={r.due_date}>
                    <td className="py-1.5">{i + 1}</td>
                    <td className="py-1.5">{i === 0 ? 'Azi (plătită)' : formatDay(r.due_date, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td className="py-1.5 text-right tabular-nums text-price">{formatRon(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </section>
  )
}
