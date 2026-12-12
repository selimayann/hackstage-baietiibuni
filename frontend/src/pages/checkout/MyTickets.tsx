// Owner: Alex. Task: docs/team/alex.md
// Biletele din comenzile plasate în acest browser (numerele de comandă stau în localStorage), grupate pe eveniment.
import { Ticket as TicketIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, getMyOrders, getOrder } from '../../api/client'
import type { Order, Ticket } from '../../api/types'
import TicketCard from '../../components/checkout/TicketCard'
import { forgetOrder, savedOrders } from '../../components/checkout/orders'
import { Button, EmptyState, ErrorState, PageSpinner } from '../../components/ui'
import WalletSummaryCard from '../../components/wallet/WalletSummaryCard'
import { useAuth } from '../../state/AuthContext'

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

/** Comenzile din browser (vizitator), încărcate pe rând după număr. Cele care nu mai există sunt uitate. */
async function loadSaved(skip: Set<string>): Promise<{ ok: Order[]; bad: number }> {
  const numbers = savedOrders().filter((n) => !skip.has(n))
  const res = await Promise.allSettled(numbers.map((n) => getOrder(n)))
  const ok: Order[] = []
  let bad = 0
  res.forEach((r, i) => {
    if (r.status === 'fulfilled') ok.push(r.value)
    else if (r.reason instanceof ApiError && r.reason.status === 404) forgetOrder(numbers[i])
    else bad++
  })
  return { ok, bad }
}

export default function MyTickets() {
  const { user, loading: authLoading } = useAuth()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [failed, setFailed] = useState(0)
  const userId = user?.id ?? null

  useEffect(() => {
    if (authLoading) return
    let alive = true
    ;(async () => {
      // Cu cont: comenzile contului, plus cele de vizitator de pe acest dispozitiv care nu sunt deja acolo.
      let mine: Order[] = []
      let bad = 0
      if (userId !== null) {
        try {
          mine = await getMyOrders()
        } catch {
          bad++
        }
      }
      const saved = await loadSaved(new Set(mine.map((o) => o.number)))
      if (!alive) return
      setOrders([...mine, ...saved.ok])
      setFailed(bad + saved.bad)
    })()
    return () => {
      alive = false
    }
  }, [authLoading, userId])

  if (!orders) return <PageSpinner label="Încărcăm biletele…" />

  const groups = groupByEvent(orders)
  const total = groups.reduce((n, g) => n + g.tickets.length, 0)

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="mb-2 flex items-center gap-3 text-4xl text-ink sm:text-5xl">
        <TicketIcon className="size-8 text-primary" aria-hidden /> Biletele mele
      </h1>
      <p className="mb-8 text-sm text-muted">
        {user ? (
          <>Biletele din contul tău ({user.email}) și din comenzile făcute pe acest dispozitiv.</>
        ) : (
          <>
            Biletele din comenzile făcute pe acest dispozitiv.{' '}
            <Link to="/autentificare?next=/biletele-mele" className="link">
              Intră în cont
            </Link>{' '}
            ca să le vezi pe orice telefon.
          </>
        )}
      </p>

      <WalletSummaryCard />

      {failed > 0 && (
        <div className="mb-4">
          <ErrorState
            title={`Nu am putut încărca ${failed === 1 ? 'o comandă' : `${failed} comenzi`}`}
            description="Verifică conexiunea și încearcă din nou."
            onRetry={() => location.reload()}
          />
        </div>
      )}

      {total === 0 ? (
        <EmptyState
          icon={<TicketIcon className="size-7" />}
          title="Încă nu ai bilete"
          description="După ce plasezi o comandă, biletele apar aici."
          action={<Button to="/evenimente">Vezi evenimentele</Button>}
        />
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.title} aria-labelledby={`mt-${g.title}`}>
              <h2 id={`mt-${g.title}`} className="mb-3 text-2xl text-ink">
                {g.slug ? (
                  <Link to={`/eveniment/${g.slug}`} className="hover:text-primary">
                    {g.title}
                  </Link>
                ) : (
                  g.title
                )}{' '}
                <span className="font-sans text-base text-muted">({g.tickets.length})</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {g.tickets.map((t) => (
                  <TicketCard key={t.code} ticket={t} />
                ))}
              </div>
            </section>
          ))}
          <p className="text-xs text-muted">Comenzi: {orders.map((o) => o.number).join(', ')}</p>
        </div>
      )}
    </section>
  )
}
