// Owner: Denis. Task: docs/team/denis.md, „WAVEZ” P1.3. Toate notificările din aplicație.
// Datele vin din NotificationsProvider (Layout), care le cere din nou la 5 secunde.
import { useState } from 'react'
import { Bell } from 'lucide-react'
import { NotificationRow, type AnyNotificationKind } from '../../components/layout/NotificationBell'
import { useNotifications } from '../../components/layout/notifications'
import { Button, EmptyState, PageSpinner, Tabs } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'

const FILTERS: { id: string; label: string; kinds?: AnyNotificationKind[] }[] = [
  { id: 'toate', label: 'Toate' },
  { id: 'familie', label: 'Familie', kinds: ['gate', 'family', 'location'] },
  { id: 'artisti', label: 'Artiști', kinds: ['community', 'presale'] },
  { id: 'bani', label: 'Bani și puncte', kinds: ['wallet', 'points', 'resale'] },
  { id: 'siguranta', label: 'Siguranță', kinds: ['safety', 'system'] },
]

export default function Notifications() {
  const { user, loading } = useAuth()
  const { items, unread, loaded, unavailable, markRead } = useNotifications()
  const [filter, setFilter] = useState('toate')

  if (loading) return <PageSpinner />
  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          level={1}
          icon={<Bell className="size-6" />}
          title="Intră în cont ca să-ți vezi notificările"
          description="Aici afli când copilul tău trece pe la poarta festivalului, când un artist pe care îl urmărești are presale sau îți scrie."
          action={<Button to="/autentificare?next=/notificari">Intră în cont</Button>}
        />
      </div>
    )
  }

  const kinds = FILTERS.find((f) => f.id === filter)?.kinds
  const shown = kinds ? items.filter((n) => kinds.includes(n.kind as AnyNotificationKind)) : items

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl sm:text-5xl">Notificări</h1>
          <p className="mt-2 text-muted" aria-live="polite">
            {unread > 0 ? `${unread} ${unread === 1 ? 'necitită' : 'necitite'}` : 'Le-ai citit pe toate.'} Se actualizează singure.
          </p>
        </div>
        {unread > 0 && (
          <Button variant="secondary" size="sm" onClick={() => markRead()}>
            Marchează toate citite
          </Button>
        )}
      </div>

      <Tabs
        className="mt-8"
        label="Filtrează notificările"
        tabs={FILTERS.map((f) => ({ id: f.id, label: f.label }))}
        value={filter}
        onChange={setFilter}
      >
        {!loaded ? (
          <PageSpinner />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<Bell className="size-6" />}
            title={items.length === 0 ? 'Nicio notificare încă' : 'Nimic în categoria asta'}
            description={
              unavailable
                ? 'Notificările pornesc în curând. Vor apărea aici și ca mesaj scurt pe ecran.'
                : 'Când copilul trece pe la poartă, când apare un presale sau când îți scrie un artist, afli aici și printr-un mesaj scurt pe ecran.'
            }
          />
        ) : (
          <ul className="flex flex-col gap-1 rounded-card bg-surface p-2 ring-1 ring-line">
            {shown.map((n) => (
              <li key={n.id} onClick={() => !n.read && markRead([n.id])}>
                <NotificationRow n={n} highlight={!n.read} />
              </li>
            ))}
          </ul>
        )}
      </Tabs>
      <p className="mt-6 text-xs text-muted">
        Notificările sunt doar în aplicație: nu trimitem SMS-uri, emailuri sau notificări push.
      </p>
    </div>
  )
}
