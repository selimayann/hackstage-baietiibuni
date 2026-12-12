// Owner: Alex. Task: docs/team/alex.md
// Confirmarea: mulțumire, numărul comenzii, totalul, graficul de rate și biletele cu QR.
import { CalendarClock, Check, Copy, PartyPopper, Ticket as TicketIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getOrder } from '../../api/client'
import type { Order } from '../../api/types'
import Steps from '../../components/checkout/Steps'
import TicketCard from '../../components/checkout/TicketCard'
import TotalsBreakdown from '../../components/checkout/TotalsBreakdown'
import { formatDay, formatRon } from '../../components/checkout/format'
import { saveOrder } from '../../components/checkout/orders'
import { ErrorView, Loading } from '../../components/discovery/StateViews'

export default function Confirmation() {
  const { number = '' } = useParams()
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    getOrder(number)
      .then((o) => {
        if (!alive) return
        setOrder(o)
        saveOrder(o.number)
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : 'Nu am găsit comanda.'))
    return () => {
      alive = false
    }
  }, [number])

  if (error)
    return (
      <section className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <ErrorView message={error} />
        <Link to="/biletele-mele" className="mt-4 inline-block text-sky-800 underline">
          Mergi la biletele mele
        </Link>
      </section>
    )
  if (!order) return <Loading label="Încărcăm comanda…" />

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
    <section className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <Steps current={2} />

      <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <PartyPopper className="mx-auto mb-2 text-emerald-700" size={36} aria-hidden />
        <h1 className="text-2xl font-bold text-slate-900">Mulțumim, {order.contact.first_name}! Comanda e confirmată.</h1>
        <p className="mt-1 text-slate-700">
          Biletele sunt mai jos și le găsești oricând în <Link to="/biletele-mele" className="underline">Biletele mele</Link>.
        </p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 ring-1 ring-emerald-200">
          <span className="text-sm text-slate-600">Comanda</span>
          <strong className="font-mono tabular-nums">{order.number}</strong>
          <button
            type="button"
            onClick={copy}
            className="grid h-8 w-8 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sky-600"
            aria-label="Copiază numărul comenzii"
          >
            {copied ? <Check size={16} className="text-emerald-700" /> : <Copy size={16} />}
          </button>
          <span className="sr-only" aria-live="polite">{copied ? 'Copiat' : ''}</span>
        </div>
        <p className="mt-3 text-xs text-slate-500">Plată simulată: nu s-au perceput bani.</p>
      </div>

      <section className="mb-6" aria-labelledby="tickets-h">
        <h2 id="tickets-h" className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
          <TicketIcon size={20} aria-hidden /> Biletele tale ({order.tickets.length})
        </h2>
        <p className="mb-3 text-sm text-slate-600">Apasă pe un bilet ca să-l personalizezi, să faci check-in sau să-l trimiți unui prieten.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {order.tickets.map((t) => (
            <TicketCard key={t.code} ticket={t} />
          ))}
        </div>
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="total-h">
          <h2 id="total-h" className="mb-3 font-semibold text-slate-900">Ce ai plătit</h2>
          <TotalsBreakdown totals={order.totals} />
          <p className="mt-3 text-sm text-slate-600">
            {order.payment_method === 'mock_installments' ? 'Plată în rate (simulată)' : 'Card (simulat)'} · trimis la {order.contact.email}
          </p>
        </section>

        {order.installments && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="inst-h">
            <h2 id="inst-h" className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
              <CalendarClock size={18} aria-hidden /> Graficul de rate
            </h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="pb-2 font-medium">Rata</th>
                  <th className="pb-2 font-medium">Scadență</th>
                  <th className="pb-2 text-right font-medium">Suma</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.installments.schedule.map((r, i) => (
                  <tr key={r.due_date}>
                    <td className="py-1.5">{i + 1}</td>
                    <td className="py-1.5">{i === 0 ? 'Azi (plătită)' : formatDay(r.due_date, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatRon(r.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </section>
  )
}
