// Owner: Ayan. Intrarea în cont. Dacă emailul nu e încă confirmat, urmează pasul cu codul.
// Cu demo-ul pornit pe server (DEMO_SEED=1), sub formular sunt conturile de demo: părinte, copil, adult, turist,
// artist, organizator, șofer. Intri dintr-un click; parola rămâne pe server.
import { Baby, BadgeCheck, Bus, Globe2, HeartHandshake, Loader2, Mic2, ShieldCheck, User as UserIcon, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getDemoAccounts } from '../../api/client'
import type { DemoAccount } from '../../api/types'
import CodeStep from '../../components/account/CodeStep'
import { AuthCard, errorText, Field, FormError, linkClass, primaryButton, safeNext } from '../../components/account/ui'
import { useAuth } from '../../state/AuthContext'

const KIND_ICON: Record<DemoAccount['kind'], LucideIcon> = { parent: HeartHandshake, child: Baby, adult: UserIcon, artist: Mic2, organizer: ShieldCheck, driver: Bus }

function DemoAccounts({ onPick, busy }: { onPick: (email: string) => void; busy: string | null }) {
  const [list, setList] = useState<DemoAccount[]>([])
  useEffect(() => {
    let alive = true
    getDemoAccounts().then((r) => alive && setList(r.enabled ? r.accounts : [])).catch(() => {})
    return () => { alive = false }
  }, [])
  if (!list.length) return null
  return (
    <section aria-labelledby="demo-titlu" className="mt-8 border-t border-line pt-6">
      <h2 id="demo-titlu" className="flex items-center gap-2 text-lg font-bold"><BadgeCheck size={20} aria-hidden="true" className="text-primary" /> Conturi de demo</h2>
      <p className="mt-1 text-sm text-muted">Intră dintr-un click și vezi aplicația ca fiecare dintre ei. Banii și datele sunt simulate.</p>
      <ul className="mt-4 grid gap-2">
        {list.map((a) => {
          const Icon = a.label === 'Turist' ? Globe2 : KIND_ICON[a.kind]
          return (
            <li key={a.email}>
              <button type="button" onClick={() => onPick(a.email)} disabled={busy !== null}
                className="flex h-full w-full items-start gap-3 rounded-2xl border border-line bg-subtle p-3 text-left transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none disabled:opacity-60">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-on-primary">
                  {busy === a.email ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-bold tracking-wider text-primary uppercase">{a.label}</span>
                  <span className="block font-semibold">{a.first_name} {a.last_name}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-muted">{a.about}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function Login() {
  const { user, loading, login, demoLogin } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ email: string; demo?: string | null } | null>(null)
  const [demoBusy, setDemoBusy] = useState<string | null>(null)

  async function pickDemo(demoEmail: string) {
    setDemoBusy(demoEmail)
    setError(null)
    try {
      await demoLogin(demoEmail) // după logare, efectul de mai sus duce omul mai departe
    } catch (err) {
      setError(errorText(err))
    } finally {
      setDemoBusy(null)
    }
  }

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
      <p className="mt-5 text-sm text-muted">
        Nu ai cont?{' '}
        <Link to={`/inregistrare${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className={linkClass}>
          Creează unul
        </Link>
        . Poți cumpăra bilete și fără cont.
      </p>
      <DemoAccounts onPick={(e) => void pickDemo(e)} busy={demoBusy} />
    </AuthCard>
  )
}
