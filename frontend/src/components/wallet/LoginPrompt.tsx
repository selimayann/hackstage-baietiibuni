// Owner: Alex. Stare pentru vizitatori: portofelul și punctele cer cont.
import { UserRound } from 'lucide-react'
import { Button, EmptyState } from '../ui'

export default function LoginPrompt({ what, next }: { what: string; next: string }) {
  return (
    <EmptyState
      icon={<UserRound className="size-7" />}
      title={`Intră în cont ca să-ți vezi ${what}`}
      description="Contul ține la un loc biletele, banii de festival și punctele tale."
      action={<Button to={`/autentificare?next=${encodeURIComponent(next)}`}>Intră în cont</Button>}
    />
  )
}
