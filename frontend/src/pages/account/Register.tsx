// Owner: Ayan. Cont nou în doi pași: datele, apoi codul de confirmare (simulat, vezi CodeStep).
import { Loader2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import CodeStep from '../../components/account/CodeStep'
import { AuthCard, errorText, Field, FormError, linkClass, primaryButton, safeNext } from '../../components/account/ui'
import { useAuth } from '../../state/AuthContext'

type Errors = Partial<Record<'first_name' | 'last_name' | 'email' | 'phone' | 'password', string>>

function validate(f: { first_name: string; last_name: string; email: string; phone: string; password: string }): Errors {
  const e: Errors = {}
  if (!f.first_name.trim()) e.first_name = 'Scrie prenumele.'
  if (!f.last_name.trim()) e.last_name = 'Scrie numele.'
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(f.email.trim())) e.email = 'Adresa de email nu pare validă.'
  if (f.phone.trim() && !/^\+?[0-9 ]{9,18}$/.test(f.phone.trim())) e.phone = 'Numărul trebuie să aibă între 9 și 15 cifre.'
  if (f.password.length < 8) e.password = 'Parola trebuie să aibă cel puțin 8 caractere.'
  else if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) e.password = 'Parola trebuie să conțină cel puțin o literă și o cifră.'
  return e
}

export default function Register() {
  const { user, loading, register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', phone: '', password: '' })
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ email: string; demo?: string | null } | null>(null)
  const errors = validate(form)
  const show = (k: keyof Errors) => (submitted ? (errors[k] ?? null) : null)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  useEffect(() => {
    if (!loading && user && !pending) navigate(next, { replace: true })
  }, [loading, user, pending, next, navigate])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (Object.keys(errors).length) return
    setBusy(true)
    setError(null)
    try {
      const r = await register({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim() || undefined,
      })
      setPending({ email: r.email, demo: r.demo_code })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  if (pending)
    return (
      <AuthCard title="Confirmă adresa de email" intro="Pasul 2 din 2">
        <CodeStep email={pending.email} demoCode={pending.demo} onDone={() => navigate(next, { replace: true })} onBack={() => setPending(null)} />
      </AuthCard>
    )

  return (
    <AuthCard title="Creează cont" intro="Durează un minut. Biletele tale rămân salvate în cont.">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prenume" name="first_name" autoComplete="given-name" value={form.first_name} onChange={set('first_name')} error={show('first_name')} required />
          <Field label="Nume" name="last_name" autoComplete="family-name" value={form.last_name} onChange={set('last_name')} error={show('last_name')} required />
        </div>
        <Field label="Email" type="email" name="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} error={show('email')} required />
        <Field label="Telefon (opțional)" type="tel" name="phone" autoComplete="tel" inputMode="tel" value={form.phone} onChange={set('phone')} error={show('phone')} />
        <Field
          label="Parolă"
          type="password"
          name="password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
          error={show('password')}
          hint="Cel puțin 8 caractere, cu o literă și o cifră."
          required
        />
        <FormError message={error} />
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy && <Loader2 size={18} className="animate-spin" aria-hidden />} Continuă
        </button>
      </form>
      <p className="mt-5 text-sm text-slate-600">
        Ai deja cont?{' '}
        <Link to={`/autentificare${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className={linkClass}>
          Intră în cont
        </Link>
      </p>
    </AuthCard>
  )
}
