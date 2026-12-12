// Owner: Denis. Biletele date copilului de părinte (WAVEZ P2.9), cu „Ia înapoi”.
// Lista vine din comenzile părintelui: un bilet e al copilului când are `assigned_to` = id-ul lui.
import { useEffect, useState } from 'react'
import { Undo2 } from 'lucide-react'
import { assignTicket, getMyOrders } from '../../api/client'
import type { FamilyMember, Ticket } from '../../api/types'
import { Button } from '../ui'
import { toast } from '../ui/Toast'

export default function GivenTickets({ child, version }: { child: FamilyMember; version: number }) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let alive = true
    getMyOrders()
      .then((orders) => {
        if (!alive) return
        setTickets(orders.flatMap((o) => o.tickets).filter((t) => t.assigned_to === child.user_id && t.status !== 'cancelled'))
      })
      .catch(() => alive && setTickets([]))
    return () => {
      alive = false
    }
  }, [child.user_id, version, nonce])

  const takeBack = async (t: Ticket) => {
    setBusy(t.code)
    try {
      await assignTicket(t.code, null)
      toast({ title: 'Biletul s-a întors la tine', body: `${t.event_title ?? t.product_name} nu mai e în contul lui ${child.first_name}.` })
      setNonce((n) => n + 1)
    } catch (e) {
      toast({ title: 'Nu am putut lua biletul înapoi', body: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  // Nimic de arătat până nu există un bilet dat: cardul rămâne curat.
  if (!tickets || tickets.length === 0) return null
  return (
    <section className="mt-4 rounded-card bg-subtle p-4" aria-labelledby={`bilete-${child.user_id}`}>
      <h4 id={`bilete-${child.user_id}`} className="text-xs font-bold tracking-[0.15em] text-muted uppercase">
        Bilete date lui {child.first_name}
      </h4>
      <ul className="mt-2 flex flex-col gap-2">
        {tickets.map((t) => (
          <li key={t.code} className="flex flex-wrap items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">{t.event_title ?? t.product_name}</span>
              <span className="block text-sm text-muted">
                {t.product_name} · {t.code}
                {t.status === 'checked_in' ? ' · a intrat cu el' : ''}
              </span>
            </span>
            {t.status === 'valid' && (
              <Button
                variant="ghost"
                size="sm"
                loading={busy === t.code}
                onClick={() => takeBack(t)}
                icon={<Undo2 aria-hidden="true" className="size-4" />}
                aria-label={`Ia înapoi biletul ${t.code}`}
              >
                Ia înapoi
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
