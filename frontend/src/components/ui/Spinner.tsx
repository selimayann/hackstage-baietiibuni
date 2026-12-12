// Owner: Denis. Indicator de încărcare, anunțat cititoarelor de ecran.
import { cn } from './cn'

const sizes = { sm: 'size-4 border-2', md: 'size-6 border-2', lg: 'size-10 border-3' }

export default function Spinner({ size = 'md', label = 'Se încarcă…', className }: { size?: keyof typeof sizes; label?: string; className?: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center', className)}>
      <span aria-hidden="true" className={cn('animate-spin-slow rounded-full border-current border-r-transparent', sizes[size])} />
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** Spinner centrat pentru o pagină sau o secțiune întreagă. */
export function PageSpinner({ label = 'Se încarcă…' }: { label?: string }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-muted">
      <Spinner size="lg" label={label} />
      <p aria-hidden="true" className="text-sm">
        {label}
      </p>
    </div>
  )
}
