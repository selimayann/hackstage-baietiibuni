// Owner: Ayan. Piese mici folosite de paginile de cont (până apar componentele lui Denis în components/ui).
import { AlertTriangle, Eye, EyeOff } from 'lucide-react'
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { buttonClasses, Card } from '../ui'
import { controlClasses } from '../ui/Field'

// Culorile vin din tokenii temei lui Denis (components/ui/README.md), nu din culori fixe.
export const inputClass = controlClasses
export const primaryButton = buttonClasses('primary', 'lg', 'w-full')
export const linkClass = 'link font-medium'

export function AuthCard({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10">
      <h1 className="text-3xl text-ink">{title}</h1>
      {intro && <p className="mt-2 text-muted">{intro}</p>}
      <Card className="mt-6">{children}</Card>
    </div>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string | null
}

export function Field({ label, hint, error, type, className, ...rest }: FieldProps) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'
  const described = [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          className={`${inputClass} ${isPassword ? 'pr-12' : ''} ${className ?? ''}`}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Ascunde parola' : 'Arată parola'}
            aria-pressed={visible}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-muted hover:text-ink"
          >
            {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-danger-soft p-3 text-sm font-medium text-danger ring-1 ring-danger/40 ring-inset" role="alert">
      <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden /> {message}
    </p>
  )
}

/** Unde mergem după login: doar căi din aplicație (nu linkuri externe primite în URL). */
export function safeNext(next: string | null, fallback = '/cont'): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback
}

export function errorText(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'Ceva n-a mers. Încearcă din nou.'
}
