// Owner: Robert. Banda de presale de pe pagina evenimentului (#93): spune dinainte cine poate cumpăra și de ce,
// în loc ca omul să afle abia la „Adaugă în coș”. Textul (`reason`) vine gata scris din backend.
// Fără presale (404) sau după ce vânzarea e pentru toți, nu afișăm nimic.
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Presale } from '../../api/types'
import { formatDate, formatTime } from './format'
import { presaleActive } from './presale'

export default function PresaleBand({ presale: p }: { presale: Presale | null | undefined }) {
  if (!presaleActive(p)) return null
  const open = p.state === 'presale'
  const when = `${formatDate(p.public_sale_at, { day: 'numeric', month: 'long' })}, ${formatTime(p.public_sale_at)}`
  return (
    <div role="note" aria-label="Presale" className={`mb-5 rounded-2xl border p-4 sm:p-5 ${p.eligible ? 'border-success/50 bg-success/10' : 'border-primary/40 bg-primary/10'}`}>
      <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-price">
        {p.eligible ? <ShieldCheck size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />}
        {open ? 'Presale în desfășurare' : 'Presale în curând'}
      </p>
      <p className="mt-1.5 font-semibold text-ink">{p.reason}</p>
      <p className="mt-1 text-sm text-muted">
        Vânzarea pentru toți începe pe {when}. În presale, cel mult {p.max_per_account} bilete pe cont, ca să nu ajungă la boți.
      </p>
      {!p.eligible && (
        <Link to="/presale" className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-link">
          Cum intri în presale <ArrowRight size={15} aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}
