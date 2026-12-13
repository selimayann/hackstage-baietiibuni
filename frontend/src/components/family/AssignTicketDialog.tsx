// Owner: Denis. Task: docs/team/denis.md, „WAVEZ” P2.9. Părintele dă un bilet cumpărat de el copilului legat.
import { useEffect, useState } from 'react'
import { Ticket as TicketIcon } from 'lucide-react'
import { assignTicket, getMyOrders } from '../../api/client'
import type { FamilyMember, Ticket } from '../../api/types'
import { Button, Dialog, EmptyState, Spinner, cn } from '../ui'
import { toast } from '../ui/Toast'

export default function AssignTicketDialog({
  child,
  open,
  onClose,
  onGiven,
}: {
  child: FamilyMember
  open: boolean
  onClose: () => void
  /** după ce biletul a trecut la copil: cardul își reîncarcă lista „Bilete date” */
  onGiven?: () => void
}) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null)
  const [giveError, setGiveError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Dialogul e montat din nou la fiecare deschidere (key în ParentHQ).
  useEffect(() => {
    if (!open) return
    let alive = true
    getMyOrders()
      .then((orders) => {
        if (!alive) return
        // Doar biletele încă valabile, pe care le poate administra (e cumpărătorul) și care nu sunt deja ale copilului.
        setTickets(
          orders
            .flatMap((o) => o.tickets)
            .filter((t) => t.status === 'valid' && t.can_manage !== false && t.assigned_to !== child.user_id),
        )
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : 'Nu am putut încărca biletele.'))
    return () => {
      alive = false
    }
  }, [open, child.user_id])

  const give = async () => {
    if (!chosen) return
    setBusy(true)
    setGiveError(null)
    try {
      await assignTicket(chosen, child.user_id)
      toast({ tone: 'success', title: `${child.first_name} are acum biletul`, body: 'Îl vede în contul său, la „Bilete”.' })
      onGiven?.()
      onClose()
    } catch (e) {
      // lista rămâne: omul poate încerca din nou sau alege alt bilet
      setGiveError(e instanceof Error ? e.message : 'N-a mers.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Dă un bilet lui ${child.first_name}`}
      description="Biletul trece în contul copilului, cu QR-ul lui. Tu rămâi cumpărătorul."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Renunță
          </Button>
          <Button onClick={give} loading={busy} disabled={!chosen}>
            Dă biletul
          </Button>
        </>
      }
    >
      {giveError && (
        <p role="alert" className="mb-3 rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
          Biletul n-a fost dat: {giveError}
        </p>
      )}
      {error ? (
        <p className="text-danger">{error}</p>
      ) : tickets === null ? (
        <Spinner label="Se încarcă biletele" />
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={<TicketIcon className="size-6" />}
          title="Nu ai bilete de dat"
          description="Cumpără întâi un bilet (sau un loc în autobuz), apoi îl poți da copilului de aici."
          action={<Button to="/evenimente" size="sm">Vezi evenimentele</Button>}
        />
      ) : (
        <fieldset>
          <legend className="sr-only">Alege biletul</legend>
          <ul className="flex flex-col gap-2">
            {tickets.map((t) => (
              <li key={t.code}>
                <label
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-card p-4 ring-1 transition-colors',
                    chosen === t.code ? 'bg-primary/10 ring-primary' : 'ring-line hover:bg-subtle',
                  )}
                >
                  <input type="radio" name="bilet" value={t.code} checked={chosen === t.code} onChange={() => setChosen(t.code)} className="size-5 accent-[var(--color-primary)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{t.event_title ?? t.product_name}</span>
                    <span className="block text-sm text-muted">
                      {t.product_name} · {t.code}
                      {t.assigned_to ? ` · acum e la ${t.holder_name ?? 'alt copil'}` : t.holder_name ? ` · pe numele ${t.holder_name}` : ''}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
    </Dialog>
  )
}
