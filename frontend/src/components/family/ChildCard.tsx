// Owner: Denis. Cardul copilului (WAVEZ P1.4): starea la poartă, ultima trecere, istoricul.
// Se actualizează singur: când brățara trece pe la poartă, cardul se schimbă sub ochii juriului.
import { useEffect, useRef, useState } from 'react'
import { Bus, ChevronDown, DoorOpen, LogOut, Plus, ShieldAlert, Ticket } from 'lucide-react'
import { getChildGateEvents } from '../../api/client'
import type { FamilyMember, GateEvent, Person } from '../../api/types'
import { Button, Card, Spinner, cn, formatRON } from '../ui'
import AssignTicketDialog from './AssignTicketDialog'
import ChildPlace from './ChildPlace'
import GivenTickets from './GivenTickets'
import TopUpDialog from './TopUpDialog'
import { toast } from '../ui/Toast'
import { EVENT_LABEL, STATUS_LABEL, formatDay, formatTime, statusOf } from './gate'
import { REFRESH_ON, usePoll } from './usePoll'

const STATUS_STYLE = {
  inside: 'bg-success-soft text-success ring-success/30',
  outside: 'bg-subtle text-ink ring-line-strong',
  unknown: 'bg-subtle text-muted ring-line',
}

function EventIcon({ e }: { e: GateEvent }) {
  const Icon = e.event === 'intrat' ? DoorOpen : e.event === 'iesit' ? LogOut : ShieldAlert
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full',
        e.event === 'intrat' ? 'bg-success-soft text-success' : e.event === 'iesit' ? 'bg-subtle text-ink' : 'bg-danger-soft text-danger',
      )}
    >
      <Icon className="size-4" />
    </span>
  )
}

function History({ child }: { child: FamilyMember }) {
  const { data, loading, error } = usePoll(() => getChildGateEvents(child.user_id), 5000, REFRESH_ON)
  const events = data ?? []
  if (loading) return <Spinner size="sm" label="Se încarcă istoricul" />
  if (error) return <p className="text-sm text-danger">{error}</p>
  if (events.length === 0) return <p className="text-sm text-muted">Nicio trecere pe la poartă încă.</p>
  return (
    <ol className="flex flex-col gap-3">
      {events.slice(0, 20).map((e) => (
        <li key={e.id} className="flex items-center gap-3">
          <EventIcon e={e} />
          <span className="min-w-0 flex-1 text-sm">
            <span className="font-semibold text-ink">{EVENT_LABEL[e.event]}</span>
            <span className="text-muted"> · {e.gate}</span>
          </span>
          <time dateTime={e.at} className="shrink-0 text-sm text-muted tabular-nums">
            {formatDay(e.at)}, {formatTime(e.at)}
          </time>
        </li>
      ))}
    </ol>
  )
}

export default function ChildCard({
  child,
  person,
  placeUnavailable,
  onRemove,
  onWalletChange,
}: {
  child: FamilyMember
  /** din getPeople(): ultimul loc, doar dacă și copilul își împarte locația (WAVEZ 2) */
  person?: Person
  placeUnavailable?: boolean
  onRemove?: () => void
  /** după ce părintele pune bani: reîncarcă familia ca soldul să fie cel de pe server */
  onWalletChange?: () => void
}) {
  const status = statusOf(child)
  const [open, setOpen] = useState(false)
  const [giving, setGiving] = useState(0)
  const [given, setGiven] = useState(0)
  const [toppingUp, setToppingUp] = useState(false)
  // Soldul afișat imediat după alimentare, până vine familia nouă de la server.
  const [added, setAdded] = useState<{ base: number; amount: number } | null>(null)
  // Când starea se schimbă (a intrat / a ieșit), cardul „pulsează” o dată.
  const prev = useRef(status)
  const [flash, setFlash] = useState(0)
  useEffect(() => {
    if (prev.current !== status) setFlash((f) => f + 1)
    prev.current = status
  }, [status])

  const last = child.last_event
  const historyId = `istoric-${child.user_id}`

  return (
    <Card as="article" padding="lg" key={flash} className={cn(flash > 0 && 'status-flash')} aria-labelledby={`copil-${child.user_id}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-primary font-[family-name:var(--font-display)] text-2xl text-on-primary">
            {child.first_name.charAt(0)}
          </span>
          <div>
            <h3 id={`copil-${child.user_id}`} className="text-xl">
              {child.first_name} {child.last_name}
            </h3>
            <p className="text-sm text-muted">{child.is_minor ? 'Sub 18 ani' : 'Cont legat'}</p>
          </div>
        </div>
        <p
          className={cn('inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ring-1', STATUS_STYLE[status])}
          aria-live="polite"
        >
          {status === 'inside' && (
            <span aria-hidden="true" className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-success" />
            </span>
          )}
          {STATUS_LABEL[status]}
        </p>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_auto]">
      <div className="rounded-card bg-subtle p-4">
        <p className="text-xs font-bold tracking-[0.15em] text-muted uppercase">Ultima trecere pe la poartă</p>
        {last ? (
          <p className="mt-1 text-lg font-bold text-ink">
            {EVENT_LABEL[last.event]} · {last.gate} ·{' '}
            <time dateTime={last.at} className="tabular-nums">
              {formatDay(last.at)}, {formatTime(last.at)}
            </time>
          </p>
        ) : (
          <p className="mt-1 text-ink">Încă nu. Vei primi o notificare când {child.first_name} intră în festival.</p>
        )}
      </div>
      {child.wallet_balance !== undefined && (
        <div className="flex flex-col items-start rounded-card bg-subtle p-4 sm:min-w-44">
          <p className="text-xs font-bold tracking-[0.15em] text-muted uppercase">Pe brățară</p>
          <p className="mt-1 text-lg font-bold text-price tabular-nums" aria-live="polite">
            {formatRON(added && added.base === child.wallet_balance ? child.wallet_balance + added.amount : child.wallet_balance)}
          </p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => setToppingUp(true)} icon={<Plus aria-hidden="true" className="size-4" />}>
            Pune bani
          </Button>
        </div>
      )}
      </div>

      <div className="mt-3">
        <ChildPlace child={child} person={person} unavailable={placeUnavailable} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={historyId}
          icon={<ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', open && 'rotate-180')} />}
        >
          Istoric
        </Button>
        <Button variant="secondary" size="sm" to="/transport" icon={<Bus aria-hidden="true" className="size-4" />}>
          Rezervă autobuzul
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setGiving((g) => g + 1)}
          icon={<Ticket aria-hidden="true" className="size-4" />}
        >
          Dă un bilet
        </Button>
        {onRemove && (
          <Button variant="ghost" size="sm" onClick={onRemove} className="ml-auto text-muted">
            Rupe legătura
          </Button>
        )}
      </div>
      <GivenTickets child={child} version={given} />
      {toppingUp && (
        <TopUpDialog
          child={child}
          onClose={() => setToppingUp(false)}
          onDone={(amount) => {
            setToppingUp(false)
            setAdded({ base: child.wallet_balance ?? 0, amount })
            toast({ title: `Ai pus ${formatRON(amount)} pe brățara lui ${child.first_name}`, body: `${child.first_name} a primit notificare.` })
            onWalletChange?.()
          }}
        />
      )}
      {giving > 0 && (
        <AssignTicketDialog key={giving} child={child} open onClose={() => setGiving(0)} onGiven={() => setGiven((g) => g + 1)} />
      )}
      {open && (
        <div id={historyId} className="mt-4 border-t border-line pt-4">
          <History child={child} />
        </div>
      )}
    </Card>
  )
}
