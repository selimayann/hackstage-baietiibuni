// Owner: Alex. Task: docs/team/alex.md
// Biletele din comenzile plasate în acest browser (numerele de comandă stau în localStorage), grupate pe eveniment.
import { Ticket as TicketIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, getOrder } from '../../api/client'
import type { Order, Ticket } from '../../api/types'
import TicketCard from '../../components/checkout/TicketCard'
import { forgetOrder, savedOrders } from '../../components/checkout/orders'
import { Empty, ErrorView, Loading } from '../../components/discovery/StateViews'

function groupByEvent(orders: Order[]): { title: string; slug?: string; tickets: Ticket[] }[] {
  const groups = new Map<string, { title: string; slug?: string; tickets: Ticket[] }>()
  for (const o of orders)
    for (const t of o.tickets) {
      const key = t.event_title ?? 'Rezervări și extra'
      if (!groups.has(key)) groups.set(key, { title: key, slug: t.event_slug, tickets: [] })
      groups.get(key)!.tickets.push(t)
    }
  return [...groups.values()]
}

export default function MyTickets() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [failed, setFailed] = useState(0)

  useEffect(() => {
    let alive = true
    const numbers = savedOrders()
    Promise.allSettled(numbers.map((n) => getOrder(n))).then((res) => {
      if (!alive) return
      const ok: Order[] = []
      let bad = 0
      res.forEach((r, i) => {
        if (r.status === 'fulfilled') ok.push(r.value)
        else if (r.reason instanceof ApiError && r.reason.status === 404) forgetOrder(numbers[i])
        else bad++
      })
      setOrders(ok)
      setFailed(bad)
    })
    return () => {
      alive = false
    }
  }, [])

  if (!orders) return <Loading label="Încărcăm biletele…" />

  const groups = groupByEvent(orders)
  const total = groups.reduce((n, g) => n + g.tickets.length, 0)

  return (
    <section className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold text-slate-900">
        <TicketIcon aria-hidden /> Biletele mele
      </h1>
      <p className="mb-6 text-sm text-slate-600">
        Biletele din comenzile făcute pe acest dispozitiv. Fără cont: păstrează link-ul fiecărui bilet ca să-l deschizi și de pe alt telefon.
      </p>

      {failed > 0 && (
        <div className="mb-4">
          <ErrorView message={`Nu am putut încărca ${failed === 1 ? 'o comandă' : `${failed} comenzi`}. Verifică conexiunea și reîncarcă pagina.`} />
        </div>
      )}

      {total === 0 ? (
        <Empty title="Încă nu ai bilete">
          <p className="text-sm">După ce plasezi o comandă, biletele apar aici.</p>
          <Link to="/evenimente" className="mt-2 rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800">
            Vezi evenimentele
          </Link>
        </Empty>
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.title} aria-labelledby={`mt-${g.title}`}>
              <h2 id={`mt-${g.title}`} className="mb-3 text-lg font-semibold text-slate-900">
                {g.slug ? (
                  <Link to={`/eveniment/${g.slug}`} className="hover:underline">
                    {g.title}
                  </Link>
                ) : (
                  g.title
                )}{' '}
                <span className="text-sm font-normal text-slate-500">({g.tickets.length})</span>
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {g.tickets.map((t) => (
                  <TicketCard key={t.code} ticket={t} />
                ))}
              </div>
            </section>
          ))}
          <p className="text-xs text-slate-500">Comenzi: {orders.map((o) => o.number).join(', ')}</p>
        </div>
      )}
    </section>
  )
}
