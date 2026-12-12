// Owner: Denis. Avertizarea de aglomerație pentru participanți, pe tot site-ul (#210).
// Citește `/live` (public; datele sunt SIMULATE) și arată cea mai importantă avertizare, plus zona liberă cea mai
// potrivită, cu link la hartă. Orice avertizare nouă din `live_status()` (de exemplu porțile) apare aici singură.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Sun, X } from 'lucide-react'
import { getLive } from '../../api/client'
import type { CrowdZone, SafetyAlert } from '../../api/types'
import { usePoll } from '../family/usePoll'
import { cn } from '../ui'

const RANK: Record<SafetyAlert['severity'], number> = { critical: 0, warning: 1, info: 2 }
const SEEN_KEY = 'wavez-avertizari-inchise'

function readSeen(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

/** Zona cea mai liberă, alta decât cea aglomerată. Doar dacă e cu adevărat liberă. */
function freeZone(zones: CrowdZone[], except?: string | null): CrowdZone | undefined {
  return zones
    .filter((z) => z.slug !== except && z.level === 'ok')
    .sort((a, b) => a.density - b.density)[0]
}

export default function CrowdBanner() {
  const live = usePoll(getLive, 15000)
  const [seen, setSeen] = useState<string[]>(readSeen)

  const alert = live.data?.alerts
    .filter((a) => !seen.includes(a.id))
    .sort((a, b) => RANK[a.severity] - RANK[b.severity])[0]
  if (!alert || !live.data) return null

  const heat = alert.kind === 'heat'
  const free = heat ? undefined : freeZone(live.data.zones, alert.zone_slug)
  const tone = alert.severity === 'critical' ? 'danger' : alert.severity === 'warning' ? 'warning' : 'link'
  const Icon = heat ? Sun : AlertTriangle

  const close = () => {
    const next = [...seen, alert.id]
    setSeen(next)
    try {
      sessionStorage.setItem(SEEN_KEY, JSON.stringify(next))
    } catch {
      /* fără sessionStorage: se închide doar până la reîncărcare */
    }
  }

  return (
    <div
      role="status"
      className={cn(
        'border-b px-[var(--m,1rem)] py-2.5',
        tone === 'danger' && 'border-danger/40 bg-danger-soft',
        tone === 'warning' && 'border-warning/40 bg-warning-soft',
        tone === 'link' && 'border-line bg-subtle',
      )}
    >
      <div className="mx-auto flex max-w-[1200px] items-start gap-3 text-sm">
        <Icon
          aria-hidden="true"
          className={cn('mt-0.5 size-5 shrink-0', tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-link')}
        />
        <p className="min-w-0 flex-1">
          <strong className="font-semibold text-ink">{alert.title}.</strong>{' '}
          <span className="text-muted">{alert.body}</span>{' '}
          {free && (
            <span className="text-ink">
              Liber acum: <strong className="font-semibold">{free.name}</strong>.{' '}
            </span>
          )}
          <Link to="/harta" className="font-semibold whitespace-nowrap text-link underline underline-offset-2">
            Vezi pe hartă
          </Link>
        </p>
        <button
          type="button"
          onClick={close}
          aria-label="Închide avertizarea"
          className="-m-2 flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  )
}
