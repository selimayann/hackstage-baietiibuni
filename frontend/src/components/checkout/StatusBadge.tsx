// Owner: Alex. Statusul biletului, în cuvinte și culoare.
import type { TicketStatus } from '../../api/types'

const MAP: Record<TicketStatus, { label: string; cls: string }> = {
  valid: { label: 'Valid', cls: 'bg-emerald-100 text-emerald-800' },
  checked_in: { label: 'Check-in făcut', cls: 'bg-slate-200 text-slate-700' },
  cancelled: { label: 'Anulat', cls: 'bg-red-100 text-red-800' },
}

export default function StatusBadge({ status }: { status: TicketStatus }) {
  const s = MAP[status]
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>
}
