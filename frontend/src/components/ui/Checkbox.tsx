// Owner: Denis. Checkbox nativ cu etichetă clicabilă (ex. „Accept termenii”).
import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from './cn'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode
  hint?: string
  error?: string
}

export default function Checkbox({ label, hint, error, id, className, ...rest }: Props) {
  const auto = useId()
  const fieldId = id ?? auto
  const hintId = hint ? `${fieldId}-hint` : undefined
  const errorId = error ? `${fieldId}-error` : undefined
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={fieldId} className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-ink">
        <input
          id={fieldId}
          type="checkbox"
          className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--color-primary)] [color-scheme:dark]"
          aria-invalid={error ? true : undefined}
          aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
          {...rest}
        />
        <span>{label}</span>
      </label>
      {hint && (
        <p id={hintId} className="pl-8 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="pl-8 text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
