// Owner: Denis. Clopoțelul din antet: numărul celor necitite și un panou cu ultimele.
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, CalendarClock, Coins, DoorOpen, HeartHandshake, MapPin, MessageCircle, Repeat, ShieldAlert, Star, Ticket, type LucideIcon } from 'lucide-react'
import type { AppNotification, NotificationKind } from '../../api/types'
import { cn } from '../ui'
import { timeAgo, useNotifications } from './notifications'

/**
 * WAVEZ 2: `location` (copilul a oprit împărțirea locației, a intrat într-un grup). Îl tratăm de pe acum,
 * chiar dacă `NotificationKind` din types.ts nu îl are încă (#127): merge din clipa în care îl trimite serverul.
 */
export type AnyNotificationKind = NotificationKind | 'location'

const ICONS: Record<AnyNotificationKind, LucideIcon> = {
  gate: DoorOpen,
  family: HeartHandshake,
  community: MessageCircle,
  wallet: Coins,
  presale: Ticket,
  resale: Repeat,
  points: Star,
  safety: ShieldAlert,
  system: CalendarClock,
  location: MapPin,
}

/** Un rând de notificare (în panou și pe pagina /notificari). */
export function NotificationRow({ n, highlight, onNavigate }: { n: AppNotification; highlight?: boolean; onNavigate?: () => void }) {
  const kind = n.kind as AnyNotificationKind
  const Icon = ICONS[kind] ?? Bell
  // Notificările despre locația copilului duc la familie, chiar dacă serverul nu a pus link.
  // Editorul de planete nu are încă pagină (/organizator/planete dă 404): până atunci, galaxia de pe Acasă.
  const link = n.link === '/organizator/planete' ? '/#galaxie' : n.link ?? (kind === 'location' ? '/familie' : null)
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full',
          n.kind === 'safety' ? 'bg-danger-soft text-danger' : highlight ? 'bg-primary text-on-primary' : 'bg-subtle text-muted',
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn('text-sm text-ink', highlight ? 'font-bold' : 'font-semibold')}>{n.title}</span>
          <time dateTime={n.created_at} className="shrink-0 text-xs text-muted">
            {timeAgo(n.created_at)}
          </time>
        </span>
        <span className="mt-0.5 block text-sm text-muted">{n.body}</span>
      </span>
      {highlight && <span className="sr-only">(necitită)</span>}
    </>
  )
  const cls = cn('flex w-full items-start gap-3 rounded-card px-3 py-3 text-left', highlight && 'bg-primary/5')
  return link ? (
    <Link to={link} onClick={onNavigate} className={cn(cls, 'hover:bg-subtle')}>
      {content}
    </Link>
  ) : (
    <div className={cls}>{content}</div>
  )
}

export default function NotificationBell() {
  const { items, unread, unavailable, markRead } = useNotifications()
  const location = useLocation()
  const [openFor, setOpenFor] = useState<string | null>(null)
  const open = openFor === location.pathname
  // Ce era necitit în clipa deschiderii: rămâne evidențiat cât panoul e deschis.
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  const toggle = () => {
    if (open) return setOpenFor(null)
    const ids = items.filter((n) => !n.read).map((n) => n.id)
    setFresh(new Set(ids))
    setOpenFor(location.pathname)
    if (ids.length) markRead(ids)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenFor(null)
        button.current?.focus()
      }
    }
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpenFor(null)
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  const latest = items.slice(0, 6)

  return (
    <div ref={box} className="sm:relative">
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={unread > 0 ? `Notificări, ${unread} ${unread === 1 ? 'necitită' : 'necitite'}` : 'Notificări'}
        className="relative flex size-11 items-center justify-center rounded-full text-ink hover:bg-subtle"
      >
        <Bell aria-hidden="true" className={cn('size-5', unread > 0 && 'bell-ring')} />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-xs font-bold text-white tabular-nums"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="Ultimele notificări"
          className="popover-in absolute inset-x-2 top-full mt-2 rounded-card bg-raised p-2 shadow-card ring-1 ring-line-strong sm:inset-x-auto sm:right-0 sm:w-96"
        >
          <div className="flex items-center justify-between px-3 pt-2 pb-1">
            <h2 className="text-lg">Notificări</h2>
            <Link to="/notificari" onClick={() => setOpenFor(null)} className="link text-sm font-semibold">
              Vezi toate
            </Link>
          </div>
          {latest.length === 0 ? (
            <p className="px-3 py-6 text-sm text-muted">
              {unavailable
                ? 'Notificările pornesc în curând. Aici vei afla când copilul trece pe la poartă, când apare un presale sau când îți scrie un artist.'
                : 'Nicio notificare încă. Aici vei afla când copilul trece pe la poartă, când apare un presale sau când îți scrie un artist.'}
            </p>
          ) : (
            <ul className="flex max-h-[60dvh] flex-col overflow-y-auto">
              {latest.map((n) => (
                <li key={n.id}>
                  <NotificationRow n={n} highlight={fresh.has(n.id)} onNavigate={() => setOpenFor(null)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
