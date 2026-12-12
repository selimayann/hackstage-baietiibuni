// Owner: Denis. Stare de eroare, cu buton opțional de reîncercare.
import type { ReactNode } from 'react'
import { AlertTriangle, RotateCw } from 'lucide-react'
import { cn } from './cn'
import Button from './Button'

type Props = {
  title?: string
  /** Mesajul tehnic sau prietenos. Acceptă și un Error. */
  error?: unknown
  description?: ReactNode
  onRetry?: () => void
  className?: string
}

function messageOf(error: unknown): string | undefined {
  if (!error) return undefined
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return undefined
}

export default function ErrorState({ title = 'Ceva n-a mers', error, description, onRetry, className }: Props) {
  const msg = messageOf(error)
  return (
    <div role="alert" className={cn('flex flex-col items-center gap-3 rounded-card bg-danger-soft ring-1 ring-danger/30 ring-inset px-6 py-10 text-center', className)}>
      <AlertTriangle aria-hidden="true" className="size-8 text-danger" />
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <div className="max-w-md text-sm text-ink">
        {description ?? 'Încearcă din nou peste câteva secunde.'}
        {msg && <p className="mt-1 text-xs text-muted">Detalii: {msg}</p>}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={<RotateCw aria-hidden="true" className="size-4" />} onClick={onRetry}>
          Reîncearcă
        </Button>
      )}
    </div>
  )
}
