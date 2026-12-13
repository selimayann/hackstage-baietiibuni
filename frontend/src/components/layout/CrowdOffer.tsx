// Owner: Denis. Oferta anti-aglomerație primită de fan (#210), pe tot site-ul, sub antet.
// Serverul o trimite singur când zona în care ești se umple (backend/app/core/crowdflow.py): −X% la standul dintr-o
// zonă liberă, câteva zeci de minute. Se aplică singură la plata cu portofelul sau cu brățara la standul acela.
import { Link } from 'react-router-dom'
import { Tag } from 'lucide-react'
import { getMyDiscounts } from '../../api/client'
import type { Discount } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { usePoll } from '../family/usePoll'

const PREFIX = 'anti-aglomerație:'

/** „anti-aglomerație: Fața scenei → Faleza Valurilor, la Limonăria” → { from, to } */
function parse(reason: string | null): { from: string; to: string } | null {
  if (!reason?.startsWith(PREFIX)) return null
  const [from, to] = reason.slice(PREFIX.length).split('→').map((s) => s.trim())
  return from && to ? { from, to } : null
}

const minutesLeft = (d: Discount) => Math.max(1, Math.ceil((Date.parse(d.expires_at) - Date.now()) / 60000))

export default function CrowdOffer() {
  const { user } = useAuth()
  // după o notificare „safety” (oferta nouă) sau „wallet” (oferta folosită), lista se cere imediat
  const mine = usePoll(user ? getMyDiscounts : null, 30000, ['safety', 'wallet'])
  const offer = mine.data
    ?.filter((d) => d.usable && parse(d.reason) && Date.parse(d.expires_at) > Date.now())
    .sort((a, b) => b.percent - a.percent)[0]
  if (!offer) return null
  const where = parse(offer.reason)!

  return (
    <div role="status" className="border-b border-success/40 bg-success-soft px-[var(--m,1rem)] py-2.5">
      <div className="mx-auto flex max-w-[1200px] items-start gap-3 text-sm">
        <Tag aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
        <p className="min-w-0 flex-1">
          <strong className="font-semibold text-ink">
            −{offer.percent}% în {where.to}
          </strong>{' '}
          <span className="text-muted">
            cât e plin la {where.from}. Mai ai {minutesLeft(offer)} min; se aplică singur când plătești cu portofelul sau
            brățara.
          </span>{' '}
          <Link to="/harta" className="font-semibold whitespace-nowrap text-link underline underline-offset-2">
            Du-mă acolo
          </Link>
        </p>
      </div>
    </div>
  )
}
