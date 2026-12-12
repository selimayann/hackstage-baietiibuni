// Owner: Alex. Cardul „biletul și banii în același loc” din Biletele mele: soldul portofelului și link spre /portofel.
import { ArrowRight, WalletCards } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatRon } from '../checkout/format'
import { useWallet } from './useWallet'

export default function WalletSummaryCard() {
  const { status, wallet, demo } = useWallet()
  if (status === 'error') return null
  const text =
    status === 'loading'
      ? 'Se încarcă…'
      : status === 'guest'
        ? 'Intră în cont ca să plătești la standuri din telefon.'
        : `Sold: ${formatRon(wallet?.balance ?? 0)}${demo ? ' (date de probă)' : ''}`
  return (
    <Link
      to="/portofel"
      className="mb-8 flex items-center gap-4 rounded-3xl bg-primary/10 p-4 text-ink ring-1 ring-inset ring-primary/40 transition hover:ring-primary"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-on-primary">
        <WalletCards className="size-6" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">Portofelul de festival</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
      <ArrowRight className="size-5 text-primary" aria-hidden />
    </Link>
  )
}
