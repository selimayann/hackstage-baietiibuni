// Owner: Petru. Istoricul propriu la poartă: fiecare fan își vede intrările și ieșirile (CLAUDE.md, GDPR).
import { useEffect, useState } from 'react'
import { DoorOpen } from 'lucide-react'
import type { GateEvent } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { Card, EmptyState, Spinner } from '../../components/ui'
import { EVENT_LABEL, formatDay, formatTime } from '../../components/family/gate'

// Fallback local până apare getMyGateEvents în api/client.ts (Ayan): același cookie de sesiune.
async function getMyGateEvents(): Promise<GateEvent[]> {
  const res = await fetch('/api/me/gate_events')
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

const REFRESH_MS = 5000

export default function MyGateHistory() {
  const { user } = useAuth()
  const [events, setEvents] = useState<GateEvent[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!user) return
    let alive = true
    const load = () =>
      getMyGateEvents()
        .then((e) => {
          if (!alive) return
          setEvents(e)
          setFailed(false)
        })
        .catch(() => alive && setFailed(true))
    load()
    const id = window.setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [user])

  if (!user) return null
  return (
    <section aria-labelledby="istoric-poarta" className="flex flex-col gap-4">
      <h2 id="istoric-poarta" className="text-xl font-bold text-ink">
        Intrările și ieșirile tale
      </h2>
      <Card>
        {events === null && !failed ? (
          <Spinner size="sm" label="Se încarcă istoricul" />
        ) : failed && events === null ? (
          <p className="text-sm text-muted">Nu am putut încărca istoricul. Încercăm din nou în câteva secunde.</p>
        ) : events && events.length > 0 ? (
          <ul className="flex flex-col divide-y divide-line">
            {events.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="font-semibold text-ink">{EVENT_LABEL[e.event]}</span>
                <span className="text-muted">
                  {e.gate} · {formatDay(e.at)}, {formatTime(e.at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<DoorOpen aria-hidden="true" />}
            title="Încă nu ai trecut pe la poartă"
            description="După prima scanare a brățării, intrările și ieșirile tale apar aici."
          />
        )}
      </Card>
    </section>
  )
}
