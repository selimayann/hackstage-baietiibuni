// Owner: Denis. Selector de cantitate − / +, cu limite și anunț pentru cititoarele de ecran.
import { Minus, Plus } from 'lucide-react'
import { cn } from './cn'

type Props = {
  value: number
  onChange: (next: number) => void
  min?: number
  max?: number
  /** Ce numărăm, pentru etichete (ex. „bilete Early Bird”). */
  label: string
  disabled?: boolean
  size?: 'sm' | 'md'
  className?: string
}

export default function QuantityStepper({ value, onChange, min = 0, max = 10, label, disabled, size = 'md', className }: Props) {
  const btn = cn(
    'flex items-center justify-center rounded-full bg-surface text-ink ring-1 ring-line-strong ring-inset hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40',
    size === 'sm' ? 'size-9' : 'size-11',
  )
  const set = (n: number) => onChange(Math.min(max, Math.max(min, n)))

  return (
    <div role="group" aria-label={`Cantitate: ${label}`} className={cn('inline-flex items-center gap-2', className)}>
      <button type="button" className={btn} onClick={() => set(value - 1)} disabled={disabled || value <= min} aria-label={`Scade ${label}`}>
        <Minus aria-hidden="true" className="size-4" />
      </button>
      <output aria-live="polite" aria-atomic="true" className="min-w-8 text-center text-base font-semibold tabular-nums">
        <span className="sr-only">{label}: </span>
        {value}
      </output>
      <button type="button" className={btn} onClick={() => set(value + 1)} disabled={disabled || value >= max} aria-label={`Adaugă ${label}`}>
        <Plus aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}
