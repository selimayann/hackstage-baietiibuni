// Owner: Ayan. Pasul cu codul de confirmare, folosit la cont nou și la login cu cont neconfirmat.
// Emailul e SIMULAT: backend-ul întoarce codul (`demo_code`) și îl arătăm aici, clar marcat ca demo.
import { FlaskConical, Loader2, MailCheck } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../state/AuthContext'
import { errorText, FormError, inputClass, linkClass, primaryButton } from './ui'

interface Props {
  email: string
  demoCode?: string | null
  onDone: () => void
  onBack: () => void
}

export default function CodeStep({ email, demoCode, onDone, onBack }: Props) {
  const { verify, resend } = useAuth()
  const [code, setCode] = useState('')
  const [demo, setDemo] = useState(demoCode ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (code.length < 6) {
      setError('Scrie toate cele 6 cifre ale codului.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await verify(email, code)
      onDone()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function onResend() {
    setError(null)
    setInfo(null)
    try {
      const r = await resend(email)
      setDemo(r.demo_code ?? null)
      setCode('')
      setInfo('Ți-am trimis un cod nou.')
      setWait(30)
    } catch (err) {
      setError(errorText(err))
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <p className="flex items-start gap-2 text-muted">
        <MailCheck size={20} className="mt-0.5 shrink-0 text-link" aria-hidden />
        <span>
          Am trimis un cod din 6 cifre la <strong className="break-all text-ink">{email}</strong>. Scrie-l mai jos ca să confirmăm că
          adresa e a ta.
        </span>
      </p>

      {demo && (
        <div className="rounded-2xl bg-warning-soft p-3 text-sm text-ink ring-1 ring-warning/40 ring-inset">
          <p className="flex items-center gap-2 font-medium text-warning">
            <FlaskConical size={16} aria-hidden /> Demo: nu trimitem emailuri reale
          </p>
          <p className="mt-1">
            Codul tău este <strong className="font-mono text-base tracking-widest">{demo}</strong>.{' '}
            <button type="button" onClick={() => setCode(demo)} className="link font-medium">
              Completează-l
            </button>
          </p>
        </div>
      )}

      <div>
        <label htmlFor="otp" className="mb-1.5 block text-sm font-medium text-ink">
          Codul de confirmare
        </label>
        <input
          id="otp"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          aria-invalid={error ? true : undefined}
          autoFocus
          placeholder="000000"
          className={`${inputClass} text-center font-mono text-2xl tracking-[0.4em]`}
        />
        <p className="mt-1.5 text-xs text-muted">Codul e valabil 10 minute.</p>
      </div>

      <FormError message={error} />
      {info && (
        <p className="text-sm text-success" role="status">
          {info}
        </p>
      )}

      <button type="submit" disabled={busy} className={primaryButton}>
        {busy && <Loader2 size={18} className="animate-spin" aria-hidden />} Confirmă contul
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" onClick={onResend} disabled={wait > 0} className={`${linkClass} disabled:cursor-not-allowed disabled:text-muted disabled:no-underline`}>
          {wait > 0 ? `Poți cere alt cod în ${wait} s` : 'Trimite alt cod'}
        </button>
        <button type="button" onClick={onBack} className={linkClass}>
          Schimbă adresa de email
        </button>
      </div>
    </form>
  )
}
