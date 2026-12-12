// Owner: Alex. Task: docs/team/alex.md
// Biletele din comenzile plasate în acest browser (numerele de comandă stau în localStorage), grupate pe eveniment.
import FanOnly from '../../components/wallet/FanOnly'
import { HeartHandshake, Ticket as TicketIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, getMyOrders, getOrder } from '../../api/client'
import type { Order, Ticket } from '../../api/types'
import TicketCard from '../../components/checkout/TicketCard'
import { fetchFamilyTickets } from '../../components/checkout/familyTickets'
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

function MyTicketsContent() {
  const { user, loading: authLoading } = useAuth()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [failed, setFailed] = useState(0)
  /** biletele date de un părinte (#89); le gestionează părintele, deci `can_manage` e false */
  const [fromFamily, setFromFamily] = useState<Ticket[]>([])
  const userId = user?.id ?? null

  useEffect(() => {
    if (authLoading) return
    let alive = true
    ;(async () => {
      // Cu cont: comenzile contului, plus cele de vizitator de pe acest dispozitiv care nu sunt deja acolo.
      let mine: Order[] = []
      let family: Ticket[] = []
      let bad = 0
      if (userId !== null) {
        const [orders, given] = await Promise.allSettled([getMyOrders(), fetchFamilyTickets()])
        if (orders.status === 'fulfilled') mine = orders.value
        else bad++
        if (given.status === 'fulfilled') family = given.value
      }
      const saved = await loadSaved(new Set(mine.map((o) => o.number)))
      if (!alive) return
      setOrders([...mine, ...saved.ok])
      // un bilet care e deja într-o comandă a contului nu apare de două ori
      const own = new Set([...mine, ...saved.ok].flatMap((o) => o.tickets.map((t) => t.code)))
      setFromFamily(family.filter((t) => !own.has(t.code)))
      setFailed(bad + saved.bad)
    })()
    return () => {
      alive = false
    }
  }, [authLoading, userId])

  if (!orders) return <PageSpinner label="Încărcăm biletele…" />

  const groups = groupByEvent(orders)
  const total = groups.reduce((n, g) => n + g.tickets.length, 0) + fromFamily.length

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
          {fromFamily.length > 0 && (
            <section aria-labelledby="mt-family">
              <h2 id="mt-family" className="mb-1 flex items-center gap-2 text-2xl text-ink">
                <HeartHandshake className="size-6 text-primary" aria-hidden /> Primite de la familie{' '}
                <span className="font-sans text-base text-muted">({fromFamily.length})</span>
              </h2>
              <p className="mb-3 text-sm text-muted">Biletele pe care ți le-a dat un părinte. Le arăți la intrare ca pe ale tale; doar el le poate schimba.</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {fromFamily.map((t) => (
                  <TicketCard key={t.code} ticket={t} />
                ))}
              </div>
            </section>
          )}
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
          {orders.length > 0 && <p className="text-xs text-muted">Comenzi: {orders.map((o) => o.number).join(', ')}</p>}
        </div>
      )}
    </section>
  )
}

/** Organizatorul și artistul nu cumpără și nu au portofel: văd în loc drumul spre uneltele lor. */
export default function MyTickets() {
  return (
    <FanOnly>
      <MyTicketsContent />
    </FanOnly>
  )
}
