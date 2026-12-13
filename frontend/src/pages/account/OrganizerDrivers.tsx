// Owner: Ayan. /organizator/soferi: organizatorul ține conturile de șofer de autobuz.
// Adaugă un șofer, îi dă linkul de intrare (ca QR sau copiat), îl modifică, îl dezactivează sau îl șterge.
// Contract: backend/app/core/staff.py.
import { Bus, Copy, Link2, Pencil, Plus, Trash2, UserCheck, UserX } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import {
  createDriver, deleteDriver, driverLinkUrl, getDrivers, newDriverLink, updateDriver,
  type DriverAccount, type DriverLink,
} from '../../api/staff'
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Input, PageHeader, PageSpinner } from '../../components/ui'
import { toast } from '../../components/ui/Toast'
import { useAuth } from '../../state/AuthContext'

const DAY = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const when = (iso: string) => DAY.format(new Date(iso))
const EMPTY = { first_name: '', last_name: '', email: '', phone: '', note: '', seats: '', standing: '' }

export default function OrganizerDrivers() {
  const { user, loading } = useAuth()
  const [drivers, setDrivers] = useState<DriverAccount[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [form, setForm] = useState<{ id: number | null; values: typeof EMPTY } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<{ driver: DriverAccount; link: DriverLink } | null>(null)
  const [removing, setRemoving] = useState<DriverAccount | null>(null)

  const organizer = user?.role === 'organizer'
  const load = () => getDrivers().then(setDrivers, setError)
  useEffect(() => { if (organizer) void load() }, [organizer])

  const set = (k: keyof typeof EMPTY, v: string) => setForm((f) => f && { ...f, values: { ...f.values, [k]: v } })
  const edit = (d: DriverAccount) => {
    setFormError(null)
    setForm({ id: d.id, values: { first_name: d.first_name, last_name: d.last_name, email: d.email, phone: d.phone ?? '', note: d.note ?? '',
      seats: d.seats ? String(d.seats) : '', standing: d.standing != null ? String(d.standing) : '' } })
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    setBusy(true)
    setFormError(null)
    const v = form.values
    try {
      if (form.id === null) {
        const out = await createDriver({ first_name: v.first_name, last_name: v.last_name, email: v.email, phone: v.phone || undefined, note: v.note || undefined })
        setLink(out)       // primul link de intrare, de arătat șoferului pe loc
      } else {
        await updateDriver(form.id, { first_name: v.first_name, last_name: v.last_name, phone: v.phone, note: v.note,
          seats: v.seats ? Number(v.seats) : undefined, standing: v.standing ? Number(v.standing) : undefined })
        toast({ title: 'Șofer modificat', tone: 'success' })
      }
      setForm(null)
      await load()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Nu a mers. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  async function act(call: () => Promise<unknown>, ok: string) {
    setBusy(true)
    try {
      await call()
      toast({ title: ok, tone: 'success' })
      await load()
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Nu a mers.' })
    } finally {
      setBusy(false)
    }
  }

  async function freshLink(d: DriverAccount) {
    setBusy(true)
    try {
      setLink({ driver: d, link: await newDriverLink(d.id) })
      await load()
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Nu am putut face linkul.' })
    } finally {
      setBusy(false)
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast({ title: 'Link copiat', body: 'Trimite-l doar șoferului: cine îl deschide intră în contul lui.', tone: 'success' })
    } catch { /* fără acces la clipboard: linkul e scris pe ecran */ }
  }

  if (loading) return <PageSpinner />
  if (!organizer) {
    return <section className="mx-auto max-w-xl p-4 sm:p-6"><EmptyState title="Doar pentru organizator" description="Conturile de șoferi le ține organizatorul." /></section>
  }
  if (error) return <ErrorState error={error} onRetry={() => { setError(null); void load() }} />
  if (!drivers) return <PageSpinner />

  const url = link ? driverLinkUrl(link.link.token) : ''
  return (
    <section className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <PageHeader eyebrow="Organizator" title="Șoferii de autobuz"
        description="Șoferii nu își fac singuri cont. Îi adaugi tu, iar ei intră cu un link de o singură folosire, fără parolă. Fiecare bilet scanat rămâne legat de șoferul care l-a scanat."
        actions={<Button icon={<Plus className="size-4" aria-hidden />} onClick={() => { setFormError(null); setForm({ id: null, values: EMPTY }) }}>Adaugă șofer</Button>} />

      {drivers.length === 0 ? (
        <EmptyState icon={<Bus className="size-8" aria-hidden />} title="Niciun șofer încă" description="Adaugă primul șofer și arată-i linkul de intrare." />
      ) : (
        <ul className="space-y-3">
          {drivers.map((d) => (
            <Card as="li" key={d.id} padding="md" className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl text-ink">{d.first_name} {d.last_name}</h2>
                  <p className="text-sm text-muted">{d.email}{d.phone && ` · ${d.phone}`}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone={d.active ? 'success' : 'neutral'}>{d.active ? 'Activ' : 'Dezactivat'}</Badge>
                  {d.active && !d.last_login && <Badge tone="warning">N-a intrat încă</Badge>}
                  {d.demo && <Badge tone="neutral">cont de demo</Badge>}
                </div>
              </div>
              <p className="text-sm text-muted">
                {d.note && <><span className="text-ink">{d.note}</span> · </>}
                {d.seats ? `autobuz cu ${d.seats} scaune` : 'autobuzul din orar'}
                {d.last_login ? ` · ultima intrare: ${when(d.last_login)}` : ''}
                {d.link_expires ? ` · link nefolosit, bun până pe ${when(d.link_expires)}` : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" icon={<Pencil className="size-4" aria-hidden />} onClick={() => edit(d)}>Modifică</Button>
                {d.active && <Button size="sm" variant="secondary" icon={<Link2 className="size-4" aria-hidden />} loading={busy} onClick={() => freshLink(d)}>Link de intrare</Button>}
                {d.active
                  ? <Button size="sm" variant="ghost" icon={<UserX className="size-4" aria-hidden />} loading={busy} onClick={() => act(() => updateDriver(d.id, { active: false }), 'Cont dezactivat: șoferul a fost scos din aplicație')}>Dezactivează</Button>
                  : <Button size="sm" variant="ghost" icon={<UserCheck className="size-4" aria-hidden />} loading={busy} onClick={() => act(() => updateDriver(d.id, { active: true }), 'Cont activat: dă-i un link nou')}>Activează</Button>}
                <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" aria-hidden />} onClick={() => setRemoving(d)}>Șterge</Button>
              </div>
            </Card>
          ))}
        </ul>
      )}

      <Dialog open={!!form} onClose={() => setForm(null)} title={form?.id === null ? 'Șofer nou' : 'Modifică șoferul'}
        description={form?.id === null ? 'După salvare primești linkul lui de intrare.' : undefined}>
        {form && (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Prenume" value={form.values.first_name} onChange={(e) => set('first_name', e.target.value)} required maxLength={60} />
              <Input label="Nume" value={form.values.last_name} onChange={(e) => set('last_name', e.target.value)} required maxLength={60} />
            </div>
            <Input label="Email" type="email" value={form.values.email} onChange={(e) => set('email', e.target.value)} required disabled={form.id !== null}
              hint={form.id === null ? 'Doar ca să deosebim conturile: nu-i trimitem nimic pe email.' : 'Emailul nu se schimbă.'} />
            <Input label="Telefon" type="tel" value={form.values.phone} onChange={(e) => set('phone', e.target.value)} maxLength={20} />
            <Input label="Notă" placeholder="Linia Nord, tura de noapte" value={form.values.note} onChange={(e) => set('note', e.target.value)} maxLength={120} />
            {form.id !== null && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Scaune în autobuz" type="number" min={8} max={90} value={form.values.seats} onChange={(e) => set('seats', e.target.value)} hint="Gol: autobuzul din orar. Și-l poate seta și șoferul." />
                <Input label="Locuri în picioare" type="number" min={0} max={60} value={form.values.standing} onChange={(e) => set('standing', e.target.value)} />
              </div>
            )}
            {formError && <p role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">{formError}</p>}
            <Button type="submit" loading={busy} fullWidth>{form.id === null ? 'Creează contul' : 'Salvează'}</Button>
          </form>
        )}
      </Dialog>

      <Dialog open={!!link} onClose={() => setLink(null)} title={`Link de intrare: ${link?.driver.first_name ?? ''}`}
        description="Șoferul îl scanează cu camera telefonului sau îl primește de la tine. Merge o singură dată."
        footer={<Button fullWidth icon={<Copy className="size-4" aria-hidden />} onClick={() => copy(url)}>Copiază linkul</Button>}>
        {link && (
          <div className="space-y-4 text-center">
            <div className="mx-auto w-fit rounded-2xl bg-white p-4"><QRCodeSVG value={url} size={208} aria-label="Cod QR cu linkul de intrare" /></div>
            <p className="break-all rounded-2xl bg-subtle p-3 text-left text-xs text-muted">{url}</p>
            <p className="text-sm text-muted">Bun până pe {when(link.link.expires_at)}. Un link nou îl anulează pe acesta. Nu-l mai putem arăta a doua oară: dacă închizi, faci altul.</p>
          </div>
        )}
      </Dialog>

      <Dialog open={!!removing} onClose={() => setRemoving(null)} title={`Ștergi contul lui ${removing?.first_name ?? ''}?`}
        footer={<Button variant="danger" fullWidth loading={busy} onClick={() => removing && act(() => deleteDriver(removing.id), 'Șofer șters').then(() => setRemoving(null))}>Da, șterge</Button>}>
        <p className="text-sm text-muted">
          {removing?.managed && !removing.demo
            ? 'Contul dispare cu totul și șoferul e scos din aplicație pe loc. Biletele scanate de el rămân scanate.'
            : 'Contul ăsta exista dinainte, așa că rămâne, dar pierde rolul de șofer și e scos din aplicație pe loc.'}
          {' '}Dacă vrei doar să-l oprești o vreme, folosește „Dezactivează”.
        </p>
      </Dialog>
    </section>
  )
}
