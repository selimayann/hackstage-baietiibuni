// Owner: Denis. Învelișul comun pentru Input/Select: etichetă, indiciu și eroare legate prin aria.
import { useId, type ReactNode } from 'react'

export type FieldProps = {
  label: string
  /** Text ajutător sub câmp. */
  hint?: string
  /** Mesajul de eroare. Când există, câmpul e marcat aria-invalid. */
  error?: string
  /** Ascunde vizual eticheta (rămâne pentru cititoarele de ecran). */
  hideLabel?: boolean
  required?: boolean
}

export function useFieldIds(id?: string) {
  const auto = useId()
  const fieldId = id ?? auto
  return { fieldId, hintId: `${fieldId}-hint`, errorId: `${fieldId}-error` }
}

export function describedBy(ids: ReturnType<typeof useFieldIds>, hint?: string, error?: string) {
  return [hint && ids.hintId, error && ids.errorId].filter(Boolean).join(' ') || undefined
}

export const controlClasses =
  'w-full min-h-11 rounded-xl bg-surface px-4 text-ink ring-1 ring-line ring-inset placeholder:text-faint hover:ring-line-strong ' +
  'focus:ring-2 focus:ring-focus focus:outline-none aria-invalid:ring-danger disabled:opacity-60 [&>option]:bg-raised transition-shadow'

export function FieldShell({
  ids,
  label,
  hint,
  error,
  hideLabel,
  required,
  children,
}: FieldProps & { ids: ReturnType<typeof useFieldIds>; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={ids.fieldId} className={hideLabel ? 'sr-only' : 'text-[13px] font-medium text-muted'}>
        {label}
        {required && (
          <span className="text-danger" aria-hidden="true">
            {' '}*
          </span>
        )}
      </label>
      {children}
      {hint && (
        <p id={ids.hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={ids.errorId} className="text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
