// Owner: Alex. Bilet compact (confirmare, biletele mele): QR mic, produs, zi, titular, status.
import { QRCodeSVG } from 'qrcode.react'
import { ChevronRight, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Ticket } from '../../api/types'
import StatusBadge from './StatusBadge'
import { formatValidOn } from './format'

export default function TicketCard({ ticket }: { ticket: Ticket }) {
  return (
    <Link
      to={`/bilet/${ticket.code}`}
      className="flex min-w-0 items-center gap-4 rounded-3xl bg-surface p-3 text-ink transition hover:-translate-y-0.5 hover:ring-line-strong"
    >
      {/* QR-ul rămâne negru pe alb, ca să se poată scana. */}
      {ticket.device_bound ? (
        // Activat pe telefon: QR-ul fix nu mai trece de poartă, deci nu-l arătăm
        <span className="grid size-[76px] shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/30">
          <ShieldCheck className="size-8" aria-hidden />
        </span>
      ) : (
        <span className="rounded-2xl bg-white p-1.5">
          <QRCodeSVG value={ticket.qr_payload} size={64} aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate font-semibold">{ticket.product_name}</span>
          <StatusBadge status={ticket.status} />
        </span>
        {ticket.valid_on && <span className="block text-sm text-muted">{formatValidOn(ticket.valid_on)}</span>}
        {ticket.device_bound && <span className="block text-sm font-medium text-primary">Activat pe telefon</span>}
        <span className="block truncate text-sm text-muted">
          {ticket.holder_name ? `Titular: ${ticket.holder_name}` : ticket.can_personalize ? 'Nepersonalizat' : `Cod ${ticket.code}`}
        </span>
      </span>
      <ChevronRight className="size-5 text-muted" aria-hidden />
    </Link>
  )
}
