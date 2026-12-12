// Owner: Denis. Câmp text cu etichetă obligatorie (accesibilitate), indiciu și eroare.
import type { InputHTMLAttributes } from 'react'
import { cn } from './cn'
import { controlClasses, describedBy, FieldShell, useFieldIds, type FieldProps } from './Field'

type Props = FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>

export default function Input({ label, hint, error, hideLabel, id, className, required, ...rest }: Props) {
  const ids = useFieldIds(id)
  return (
    <FieldShell ids={ids} label={label} hint={hint} error={error} hideLabel={hideLabel} required={required}>
      <input
        id={ids.fieldId}
        className={cn(controlClasses, className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, hint, error)}
        required={required}
        {...rest}
      />
    </FieldShell>
  )
}
