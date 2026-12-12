// Owner: Denis. Task: docs/team/denis.md, „WAVEZ” P2.8. O bandă care se schimbă după om:
// fan („Artiștii tăi”), părinte (starea copilului), artist (spre Studio), organizator (spre Tablou).
// Se pune pe Acasă: <RoleBand /> (Home.tsx e a lui Robert).
import { Link } from 'react-router-dom'
import { ArrowRight, Gauge, HeartHandshake, Mic2, type LucideIcon } from 'lucide-react'
import { getFamily } from '../../api/client'
import { useAuth } from '../../state/AuthContext'
import { STATUS_LABEL, formatTime, statusOf } from '../family/gate'
import { usePoll } from '../family/usePoll'

interface Band {
  icon: LucideIcon
  eyebrow: string
  title: string
  to: string
  cta: string
  live?: boolean
}

export default function RoleBand({ className }: { className?: string }) {
  const { user } = useAuth()
  // Doar adulții cu rol de fan pot fi părinți; restul nu cer familia.
  const family = usePoll(user && (user.role ?? 'fan') === 'fan' && !user.is_minor ? getFamily : null, 10000)
  if (!user) return null

  let band: Band
  const children = (family.data ?? []).filter((m) => m.relation === 'child')
  if (user.role === 'artist') {
    band = { icon: Mic2, eyebrow: 'Studio', title: 'Vezi ce spun fanii tăi azi', to: '/studio', cta: 'Deschide studioul' }
  } else if (user.role === 'organizer') {
    band = { icon: Gauge, eyebrow: 'Tablou live', title: 'Mulțimea, porțile și alertele, în timp real', to: '/organizator', cta: 'Deschide tabloul' }
  } else if (children.length > 0) {
    const c = children[0]
    const last = c.last_event ? ` · ${c.last_event.gate}, ${formatTime(c.last_event.at)}` : ''
    band = {
      icon: HeartHandshake,
      eyebrow: children.length > 1 ? `${children.length} copii legați` : 'Familia ta',
      title: `${c.first_name}: ${STATUS_LABEL[statusOf(c)].toLowerCase()}${last}`,
      to: '/familie',
      cta: 'Vezi familia',
      live: statusOf(c) === 'inside',
    }
  } else {
    // Fanul fără copii: noutățile artiștilor sunt deja pe Acasă, în „Noutăți”. Nu le repetăm.
    return null
  }

  return (
    <section aria-label="Pentru tine" className={className}>
      <Link
        to={band.to}
        className="group flex items-center gap-4 rounded-[28px] bg-surface p-4 transition-colors hover:bg-subtle sm:p-6"
      >
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-card bg-primary text-on-primary">
          <band.icon className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[13px] font-medium text-muted">
            {band.live && <span aria-hidden="true" className="size-2 rounded-full bg-success" />}
            {band.eyebrow}
          </span>
          <span className="mt-1 block text-lg font-bold text-ink">{band.title}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-link">
          <span className="max-sm:sr-only">{band.cta}</span>
          <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
        </span>
      </Link>
    </section>
  )
}
