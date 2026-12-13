// Owner: Ayan. Cont nou în doi pași: datele, apoi codul de confirmare (simulat, vezi CodeStep).
// După data nașterii, pagina îi spune omului ce cont primește (adult sau copil, sub 18 ani), iar un adult poate bifa
// că e părinte: după confirmare ajunge direct în Familie, unde își leagă copilul.
import { Loader2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { claimReferral } from '../../api/client'
import CodeStep from '../../components/account/CodeStep'
import { AuthCard, errorText, Field, FormError, linkClass, primaryButton, safeNext } from '../../components/account/ui'
import { useAuth } from '../../state/AuthContext'

type Errors = Partial<Record<'first_name' | 'last_name' | 'email' | 'phone' | 'password' | 'birth_date', string>>

const today = () => new Date().toISOString().slice(0, 10)

/** Vârsta în ani împliniți, din AAAA-LL-ZZ; null dacă data lipsește sau e greșită. */
function ageOf(birth: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null
  const [y, m, d] = birth.split('-').map(Number)
  const now = new Date()
  let age = now.getFullYear() - y
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--
  return age >= 0 && age < 130 ? age : null
}

function validate(f: { first_name: string; last_name: string; email: string; phone: string; password: string; birth_date: string }): Errors {
  const e: Errors = {}
  if (!f.first_name.trim()) e.first_name = 'Scrie prenumele.'
  if (!f.last_name.trim()) e.last_name = 'Scrie numele.'
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(f.email.trim())) e.email = 'Adresa de email nu pare validă.'
  if (f.phone.trim() && !/^\+?[0-9 ]{9,18}$/.test(f.phone.trim())) e.phone = 'Numărul trebuie să aibă între 9 și 15 cifre.'
  if (!f.birth_date) e.birth_date = 'Alege data nașterii.'
  else if (f.birth_date > today() || f.birth_date < '1900-01-01') e.birth_date = 'Data nașterii nu pare corectă.'
  if (f.password.length < 8) e.password = 'Parola trebuie să aibă cel puțin 8 caractere.'
  else if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) e.password = 'Parola trebuie să conțină cel puțin o literă și o cifră.'
  return e
}

export default function Register() {
  const { user, loading, register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', phone: '', password: '', birth_date: '' })
  // codul unui prieten (din linkul lui, ?cod=, sau scris de mână): se folosește singur după confirmarea contului
  const [referral, setReferral] = useState(() => new URLSearchParams(window.location.search).get('cod') ?? '')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ email: string; demo?: string | null } | null>(null)
  const [parent, setParent] = useState(false)
  const age = ageOf(form.birth_date)
  const minor = age !== null && age < 18
  // părintele ajunge în Familie, ca să-și lege copilul; ceilalți merg unde voiau
  const after = parent && !minor ? '/familie' : next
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
        birth_date: form.birth_date,
        // limba telefonului: în ea răspunde asistentul și ajung mesajele artiștilor (se schimbă din cont)
        language: /^[a-z]{2}/i.test(navigator.language) ? navigator.language.slice(0, 2).toLowerCase() : undefined,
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
        <CodeStep email={pending.email} demoCode={pending.demo} onBack={() => setPending(null)} onDone={async () => {
          // contul e confirmat și omul e logat: codul prietenului dă puncte amândurora (un cod greșit nu oprește intrarea)
          if (referral.trim()) await claimReferral(referral.trim()).catch(() => undefined)
          navigate(after, { replace: true })
        }} />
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
          label="Data nașterii"
          type="date"
          name="birth_date"
          autoComplete="bday"
          max={today()}
          value={form.birth_date}
          onChange={set('birth_date')}
          error={show('birth_date')}
          required
        />
        {/* cine ești: adult sau copil după vârstă, iar un adult poate fi și părinte */}
        <fieldset className="rounded-2xl border border-line p-4">
          <legend className="px-1 text-sm font-semibold">Cine ești?</legend>
          <div className="flex flex-wrap gap-2" aria-live="polite">
            {(['Adult', 'Copil'] as const).map((k) => {
              const on = age !== null && (k === 'Copil') === minor
              return (
                <span key={k} className={`rounded-full px-4 py-2 text-sm font-semibold ${on ? 'bg-primary text-on-primary' : 'bg-subtle text-faint'}`}>
                  {k}{k === 'Copil' ? ' (sub 18 ani)' : ''}
                </span>
              )
            })}
          </div>
          <p className="mt-2 text-sm text-muted">
            {age === null
              ? 'Se alege singur după data nașterii.'
              : minor
                ? 'Primești un cont protejat: fără alcool în portofel și fără reclame pentru adulți. Un părinte îți poate lega contul din Familie.'
                : 'Cont de adult.'}
          </p>
          {!minor && (
            <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" checked={parent} onChange={(e) => setParent(e.target.checked)} className="mt-0.5 size-5 accent-[var(--color-primary)]" />
              <span><span className="font-semibold">Sunt părinte.</span> Vreau să pun bani pe brățara copilului și să știu când intră sau iese pe poartă.</span>
            </label>
          )}
        </fieldset>
        <Field
          label="Cod de la un prieten (opțional)"
          name="referral"
          autoComplete="off"
          value={referral}
          onChange={(e: { target: { value: string } }) => setReferral(e.target.value)}
          hint="Primiți amândoi câte 100 de puncte."
        />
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
      <p className="mt-5 text-sm text-muted">
        Ai deja cont?{' '}
        <Link to={`/autentificare${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className={linkClass}>
          Intră în cont
        </Link>
      </p>
    </AuthCard>
  )
}
