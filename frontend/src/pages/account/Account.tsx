// Owner: Ayan. Contul meu: datele de profil și comenzile contului (cu biletele lor).
import { CheckCircle2, Loader2, LogOut, Ticket as TicketIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getMyOrders } from '../../api/client'
import type { Order } from '../../api/types'
import { errorText, Field, FormError, linkClass, primaryButton } from '../../components/account/ui'
import { useAuth } from '../../state/AuthContext'

const ron = (n: number) => `${n.toLocaleString('ro-RO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} lei`
const day = (iso: string) => new Date(iso).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })

export default function Account() {
  const { user, loading, logout, updateProfile } = useAuth()
  const navigate = useNavigate()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  const [form, setForm] = useState({ first_name: '', last_name: '', phone: '' })
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!loading && !user) navigate('/autentificare?next=/cont', { replace: true })
  }, [loading, user, navigate])

  useEffect(() => {
    if (!user) return
    setForm({ first_name: user.first_name, last_name: user.last_name, phone: user.phone ?? '' })
    let alive = true
    getMyOrders()
      .then((o) => alive && setOrders(o))
      .catch((e) => alive && setOrdersError(errorText(e)))
    return () => {
      alive = false
    }
  }, [user])

  if (loading || !user)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-slate-500" role="status">
        <Loader2 className="animate-spin" size={20} aria-hidden /> Se încarcă…
      </div>
    )

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setSaved(false)
    setError(null)
    if (!form.first_name.trim() || !form.last_name.trim()) {
      setError('Numele și prenumele sunt obligatorii.')
      return
    }
    setBusy(true)
    try {
      await updateProfile({ first_name: form.first_name.trim(), last_name: form.last_name.trim(), phone: form.phone.trim() || undefined })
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
          <h1 className="text-2xl font-bold text-slate-900">Salut, {user.first_name}!</h1>
          <p className="mt-1 break-all text-slate-600">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-sky-600"
        >
          <LogOut size={18} aria-hidden /> Ieși din cont
        </button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="comenzi">
          <h2 id="comenzi" className="text-lg font-semibold text-slate-900">
            Comenzile mele
          </h2>
          <div className="mt-3 space-y-3">
            {ordersError && <FormError message={ordersError} />}
            {!orders && !ordersError && (
              <p className="flex items-center gap-2 text-slate-500" role="status">
                <Loader2 className="animate-spin" size={18} aria-hidden /> Încărcăm comenzile…
              </p>
            )}
            {orders?.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                <p className="font-medium text-slate-700">Nu ai încă nicio comandă.</p>
                <p className="mt-1 text-sm text-slate-500">Biletele cumpărate cu acest email apar aici automat.</p>
                <Link to="/evenimente" className={`${linkClass} mt-3 inline-block`}>
                  Vezi evenimentele
                </Link>
              </div>
            )}
            {orders?.map((o) => (
              <article key={o.number} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">Comanda {o.number}</h3>
                  <p className="font-semibold tabular-nums text-slate-900">{ron(o.totals.grand_total)}</p>
                </div>
                <p className="text-sm text-slate-500">{day(o.created_at)}</p>
                <ul className="mt-3 space-y-1 text-sm text-slate-700">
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-900 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-600"
                    >
                      <TicketIcon size={15} aria-hidden /> Biletul {n + 1}
                      {t.status === 'checked_in' && <span className="text-slate-500">(folosit)</span>}
                    </Link>
                  ))}
                </div>
                <Link to={`/comanda/${o.number}`} className={`${linkClass} mt-3 inline-block text-sm`}>
                  Detaliile comenzii
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="profil">
          <h2 id="profil" className="text-lg font-semibold text-slate-900">
            Datele mele
          </h2>
          <form onSubmit={onSave} noValidate className="mt-3 space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <Field label="Prenume" name="first_name" autoComplete="given-name" value={form.first_name} onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))} />
            <Field label="Nume" name="last_name" autoComplete="family-name" value={form.last_name} onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))} />
            <Field label="Telefon" type="tel" name="phone" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} hint="Îl folosim ca să completăm mai repede comanda." />
            <FormError message={error} />
            {saved && (
              <p className="flex items-center gap-2 text-sm text-emerald-800" role="status">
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
