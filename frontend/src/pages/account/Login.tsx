// Owner: Ayan. Intrarea în cont. Dacă emailul nu e încă confirmat, urmează pasul cu codul.
import { Loader2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import CodeStep from '../../components/account/CodeStep'
import { AuthCard, errorText, Field, FormError, linkClass, primaryButton, safeNext } from '../../components/account/ui'
import { useAuth } from '../../state/AuthContext'

export default function Login() {
  const { user, loading, login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ email: string; demo?: string | null } | null>(null)

  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true })
  }, [loading, user, next, navigate])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Scrie emailul și parola.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const r = await login(email.trim(), password)
      if (r.needs_verification) setPending({ email: r.email, demo: r.demo_code })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  if (pending)
    return (
      <AuthCard title="Confirmă adresa de email" intro="Mai e un singur pas până intri în cont.">
        <CodeStep email={pending.email} demoCode={pending.demo} onDone={() => navigate(next, { replace: true })} onBack={() => setPending(null)} />
      </AuthCard>
    )

  return (
    <AuthCard title="Intră în cont" intro="Vezi biletele și comenzile tale de pe orice dispozitiv.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Email" type="email" name="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Field label="Parolă" type="password" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <FormError message={error} />
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy && <Loader2 size={18} className="animate-spin" aria-hidden />} Intră în cont
        </button>
      </form>
      <p className="mt-5 text-sm text-slate-600">
        Nu ai cont?{' '}
        <Link to={`/inregistrare${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className={linkClass}>
          Creează unul
        </Link>
        . Poți cumpăra bilete și fără cont.
      </p>
    </AuthCard>
  )
}
