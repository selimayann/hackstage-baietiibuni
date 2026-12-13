// Owner: Ayan. Contul meu: datele de profil și comenzile contului (cu biletele lor).
import { CheckCircle2, Loader2, LogOut, ShieldCheck, Ticket as TicketIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getMyOrders } from '../../api/client'
import type { Order } from '../../api/types'
import { errorText, Field, FormError, linkClass, primaryButton } from '../../components/account/ui'
import { Badge, Button, Card, EmptyState, PageSpinner, Select } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'

const ron = (n: number) => `${n.toLocaleString('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} lei`
const day = (iso: string) => new Date(iso).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })
const today = () => new Date().toISOString().slice(0, 10)

// Limba în care răspunde asistentul și în care ajung mesajele artiștilor.
const LANGUAGES = [
  ['ro', 'Română'], ['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['it', 'Italiano'], ['es', 'Español'],
  ['hu', 'Magyar'], ['bg', 'Български'], ['uk', 'Українська'], ['pl', 'Polski'], ['nl', 'Nederlands'], ['tr', 'Türkçe'],
]
const COUNTRIES = [
  ['RO', 'România'], ['MD', 'Republica Moldova'], ['BG', 'Bulgaria'], ['HU', 'Ungaria'], ['DE', 'Germania'], ['AT', 'Austria'],
  ['IT', 'Italia'], ['FR', 'Franța'], ['ES', 'Spania'], ['GB', 'Marea Britanie'], ['NL', 'Țările de Jos'], ['PL', 'Polonia'],
  ['UA', 'Ucraina'], ['TR', 'Turcia'], ['US', 'Statele Unite'],
]
/** Lista, plus valoarea contului dacă nu e în ea (ca să nu se piardă la salvare). */
const options = (list: string[][], current: string) =>
  (current && !list.some(([v]) => v === current) ? [...list, [current, current]] : list).map(([value, label]) => ({ value, label }))
const ROLE_LABEL: Record<string, string> = { artist: 'Cont de artist', organizer: 'Cont de organizator', driver: 'Cont de șofer' }

export default function Account() {
  const { user, loading, logout, updateProfile } = useAuth()
  const navigate = useNavigate()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  const [form, setForm] = useState({ first_name: '', last_name: '', phone: '', language: 'ro', country: '', birth_date: '' })
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!loading && !user) navigate('/autentificare?next=/cont', { replace: true })
  }, [loading, user, navigate])

  useEffect(() => {
    if (!user) return
    setForm({
      first_name: user.first_name, last_name: user.last_name, phone: user.phone ?? '',
      language: user.language || 'ro', country: user.country ?? '', birth_date: user.birth_date ?? '',
    })
    let alive = true
    getMyOrders()
      .then((o) => alive && setOrders(o))
      .catch((e) => alive && setOrdersError(errorText(e)))
    return () => {
      alive = false
    }
  }, [user])

  if (loading || !user)
    return <PageSpinner />

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setSaved(false)
    setError(null)
    if (!form.first_name.trim() || !form.last_name.trim()) {
      setError('Numele și prenumele sunt obligatorii.')
      return
    }
    if (form.birth_date && (form.birth_date > today() || form.birth_date < '1900-01-01')) {
      setError('Data nașterii nu pare corectă.')
      return
    }
    setBusy(true)
    try {
      await updateProfile({
        first_name: form.first_name.trim(), last_name: form.last_name.trim(), phone: form.phone.trim() || undefined,
        language: form.language || undefined, country: form.country || undefined,
        birth_date: user?.birth_date ? undefined : form.birth_date || undefined, // se pune o singură dată
      })
      setSaved(true)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function onLogout() {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl text-ink">Salut, {user.first_name}!</h1>
          <p className="mt-1 break-all text-muted">{user.email}</p>
          {(ROLE_LABEL[user.role] || user.is_minor) && (
            <p className="mt-2 flex flex-wrap gap-2">
              {ROLE_LABEL[user.role] && <Badge tone="accent">{ROLE_LABEL[user.role]}</Badge>}
              {user.is_minor && (
                <Badge tone="success">
                  <ShieldCheck size={14} aria-hidden /> Cont protejat (sub 18 ani)
                </Badge>
              )}
            </p>
          )}
        </div>
        <Button variant="secondary" onClick={onLogout} icon={<LogOut size={18} aria-hidden />}>
          Ieși din cont
        </Button>
      </div>

      {/* șoferul de autobuz își setează aici autobuzul; organizatorul ține de aici conturile de șoferi */}
      {user.role === 'driver' && (
        <Card className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-muted"><strong className="text-ink">Autobuzul meu.</strong> Setează câte scaune are și vezi cine stă pe fiecare loc.</p>
          <Button to="/sofer">Deschide autobuzul meu</Button>
        </Card>
      )}
      {user.role === 'organizer' && (
        <Card className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-muted"><strong className="text-ink">Șoferii de autobuz.</strong> Adaugă, modifică sau șterge conturile lor și dă-le linkul de intrare.</p>
          <Button to="/organizator/soferi" variant="secondary">Conturile de șoferi</Button>
        </Card>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="comenzi">
          <h2 id="comenzi" className="text-xl text-ink">
            Comenzile mele
          </h2>
          <div className="mt-3 space-y-3">
            {ordersError && <FormError message={ordersError} />}
            {!orders && !ordersError && (
              <p className="flex items-center gap-2 text-muted" role="status">
                <Loader2 className="animate-spin" size={18} aria-hidden /> Încărcăm comenzile…
              </p>
            )}
            {orders?.length === 0 && (
              <EmptyState
                title="Nu ai încă nicio comandă"
                description="Comenzile făcute cât ești în cont apar aici."
                action={<Button to="/evenimente">Vezi evenimentele</Button>}
              />
            )}
            {orders?.map((o) => (
              <Card as="article" key={o.number}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold text-ink">Comanda {o.number}</h3>
                  <p className="font-semibold tabular-nums text-price">{ron(o.totals.grand_total)}</p>
                </div>
                <p className="text-sm text-muted">{day(o.created_at)}</p>
                <ul className="mt-3 space-y-1 text-sm text-muted">
                  {o.items.map((i) => (
                    <li key={i.uid}>
                      {i.qty} × {i.event_title ? `${i.event_title}: ` : ''}
                      {i.name}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  {o.tickets.map((t, n) => (
                    <Link
                      key={t.code}
                      to={`/bilet/${t.code}`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-subtle px-3 py-1.5 text-sm font-medium text-ink ring-1 ring-line-strong ring-inset hover:bg-surface"
                    >
                      <TicketIcon size={15} aria-hidden /> Biletul {n + 1}
                      {t.status === 'checked_in' && <span className="text-muted">(folosit)</span>}
                    </Link>
                  ))}
                </div>
                <Link to={`/comanda/${o.number}`} className={`${linkClass} mt-3 inline-block text-sm`}>
                  Detaliile comenzii
                </Link>
              </Card>
            ))}
          </div>
        </section>

        <section aria-labelledby="profil">
          <h2 id="profil" className="text-xl text-ink">
            Datele mele
          </h2>
          <form onSubmit={onSave} noValidate className="mt-3 space-y-4 rounded-3xl bg-surface p-5">
            <Field label="Prenume" name="first_name" autoComplete="given-name" value={form.first_name} onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))} />
            <Field label="Nume" name="last_name" autoComplete="family-name" value={form.last_name} onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))} />
            <Field label="Telefon" type="tel" name="phone" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} hint="Îl folosim ca să completăm mai repede comanda." />
            <Select
              label="Limba"
              name="language"
              value={form.language}
              onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
              options={options(LANGUAGES, form.language)}
              hint="În ea îți răspunde asistentul și îți ajung mesajele artiștilor."
            />
            <Select
              label="Țara"
              name="country"
              value={form.country}
              onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
              options={options(COUNTRIES, form.country)}
              placeholder="Alege țara"
            />
            {user.birth_date ? (
              <p className="text-sm text-muted">
                Data nașterii: <span className="font-medium text-ink">{day(user.birth_date)}</span>. Nu se mai poate schimba.
              </p>
            ) : (
              <Field
                label="Data nașterii"
                type="date"
                name="birth_date"
                autoComplete="bday"
                max={today()}
                value={form.birth_date}
                onChange={(e) => setForm((f) => ({ ...f, birth_date: e.target.value }))}
                hint="Se pune o singură dată. Sub 18 ani primești un cont protejat."
              />
            )}
            <FormError message={error} />
            {saved && (
              <p className="flex items-center gap-2 text-sm text-success" role="status">
                <CheckCircle2 size={16} aria-hidden /> Datele au fost salvate.
              </p>
            )}
            <button type="submit" disabled={busy} className={primaryButton}>
              {busy && <Loader2 size={18} className="animate-spin" aria-hidden />} Salvează
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
