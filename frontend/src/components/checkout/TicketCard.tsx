// Owner: Alex. Bilet compact (confirmare, biletele mele): QR mic, produs, zi, titular, status.
import { QRCodeSVG } from 'qrcode.react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Ticket } from '../../api/types'
import StatusBadge from './StatusBadge'
import { formatValidOn } from './format'

export default function TicketCard({ ticket }: { ticket: Ticket }) {
  return (
    <Link
      to={`/bilet/${ticket.code}`}
      className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-3 hover:border-sky-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
    >
      <span className="rounded-lg bg-white p-1.5 ring-1 ring-slate-200">
        <QRCodeSVG value={ticket.qr_payload} size={64} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate font-medium text-slate-900">{ticket.product_name}</span>
          <StatusBadge status={ticket.status} />
        </span>
        {ticket.valid_on && <span className="block text-sm text-slate-600">{formatValidOn(ticket.valid_on)}</span>}
        <span className="block truncate text-sm text-slate-500">{ticket.holder_name ? `Titular: ${ticket.holder_name}` : ticket.can_personalize ? 'Nepersonalizat' : `Cod ${ticket.code}`}</span>
      </span>
      <ChevronRight size={18} className="text-slate-400" aria-hidden />
    </Link>
  )
}
