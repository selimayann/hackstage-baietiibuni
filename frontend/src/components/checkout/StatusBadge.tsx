// Owner: Alex. Statusul biletului, în cuvinte și culoare.
import type { TicketStatus } from '../../api/types'
import { Badge, type BadgeTone } from '../ui'

const MAP: Record<TicketStatus, { label: string; tone: BadgeTone }> = {
  valid: { label: 'Valid', tone: 'success' },
  checked_in: { label: 'Check-in făcut', tone: 'neutral' },
  cancelled: { label: 'Anulat', tone: 'danger' },
}

export default function StatusBadge({ status }: { status: TicketStatus }) {
  const s = MAP[status]
  return (
    <Badge tone={s.tone} className="shrink-0">
      {s.label}
    </Badge>
  )
}
