// Owner: Ayan. /sofer: pagina șoferului de autobuz.
// - cu `?cod=...` e linkul de intrare primit de la organizator (o singură folosire, fără parolă);
// - odată intrat: autobuzul lui (câte scaune are, setat de el), schița cu cine stă pe fiecare loc și cât e de plin.
// Cursa se pornește și biletele se scanează în „Modul șofer” al lui Robert (/drum?tab=autobuze).
import { Bus, ScanLine, Settings2, TriangleAlert, Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getMyBus, setMyBus, type BusView } from '../../api/staff'
import BusSeatMap, { LevelBar } from '../../components/account/BusSeatMap'
import { Button, Card, cn, EmptyState, ErrorState, Input, PageHeader, PageSpinner } from '../../components/ui'
import { toast } from '../../components/ui/Toast'
import { useAuth } from '../../state/AuthContext'

const REFRESH_MS = 8000
const hhmm = (iso: string) => iso.slice(11, 16)

export default function DriverHome() {
  const { user, loading, driverLink } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const code = params.get('cod')
  const used = useRef(false)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [view, setView] = useState<BusView | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [bus, setBus] = useState(1)
  const [seats, setSeats] = useState('')
  const [standing, setStanding] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)

  // linkul de intrare: se consumă o singură dată, apoi dispare din adresă
  useEffect(() => {
    if (!code || used.current) return
    used.current = true
    driverLink(code).then(
      () => navigate('/sofer', { replace: true }),
      (e) => setLinkError(e instanceof Error ? e.message : 'Linkul nu mai e bun.'),
    )
  }, [code, driverLink, navigate])

  const isDriver = user?.role === 'driver'
  const load = useCallback(() => {
    getMyBus(bus).then((v) => {
      setView(v)
      setError(null)
    }, setError)
  }, [bus])
  useEffect(() => {
    if (!isDriver) return
    load()
    const t = window.setInterval(load, REFRESH_MS)
    return () => window.clearInterval(t)
  }, [isDriver, load])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSaveError(null)
    try {
      setView(await setMyBus({ seats: Number(seats), standing: Number(standing) }))
      setEditing(false)
      toast({ title: 'Autobuzul tău e salvat', tone: 'success' })
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Nu am putut salva.')
    } finally {
      setSaving(false)
    }
  }

  if (code && !linkError) return <PageSpinner />
  if (linkError) {
    return (
      <section className="mx-auto max-w-xl p-4 sm:p-6">
        <EmptyState icon={<TriangleAlert className="size-8" aria-hidden />} title="Linkul nu mai e bun"
          description={`${linkError} Un link merge o singură dată și ține 72 de ore.`} />
      </section>
    )
  }
  if (loading) return <PageSpinner />
  if (!isDriver) {
    return (
      <section className="mx-auto max-w-xl p-4 sm:p-6">
        <EmptyState icon={<Bus className="size-8" aria-hidden />} title="Pagina șoferilor de autobuz"
          description="Contul de șofer îl face organizatorul. Deschide linkul primit de la el: intri direct, fără parolă."
          action={!user ? <Button to="/autentificare" variant="secondary">Am alt fel de cont</Button> : undefined} />
      </section>
    )
  }
  if (error && !view) return <ErrorState error={error} onRetry={load} />
  if (!view) return <PageSpinner />

  const s = view.settings
  const run = view.run
  return (
    <section className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeader eyebrow="Șofer" title="Autobuzul meu"
        description={run ? `${run.line_name}, plecare la ${hhmm(run.departs_at)}, sosire la ${hhmm(run.arrives_at)}.` : 'Nu faci nicio cursă acum. Pornește una din „Modul șofer”.'}
        actions={<Button to="/drum?tab=autobuze" icon={<ScanLine className="size-4" aria-hidden />}>Modul șofer: cursă și scanare</Button>} />

      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-ink"><Settings2 className="size-5 text-primary" aria-hidden />
            <span><strong>{s.seats} scaune</strong> și {s.standing} locuri în picioare{!s.custom && <span className="text-muted"> (autobuzul din orar)</span>}</span></p>
          <Button size="sm" variant="secondary" onClick={() => { setSeats(String(s.seats)); setStanding(String(s.standing)); setSaveError(null); setEditing(!editing) }}>
            {editing ? 'Închide' : 'Schimbă'}
          </Button>
        </div>
        {editing && (
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Input label="Scaune în autobuz" type="number" min={s.limits.seats_min} max={s.limits.seats_max} value={seats} onChange={(e) => setSeats(e.target.value)} required />
            <Input label="Locuri în picioare" type="number" min={0} max={s.limits.standing_max} value={standing} onChange={(e) => setStanding(e.target.value)} required />
            <Button type="submit" loading={saving}>Salvează</Button>
            {saveError && <p role="alert" className="text-sm text-danger sm:col-span-3">{saveError}</p>}
            <p className="text-sm text-muted sm:col-span-3">Schița de mai jos arată exact atâtea scaune, numerotate. Câte locuri se vând pe o cursă rămâne cum e în orar.</p>
          </form>
        )}
      </Card>

      {view.warnings.map((w) => (
        <p key={w} role="alert" className="flex gap-2 rounded-2xl bg-warning-soft p-4 text-sm text-warning"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{w}</p>
      ))}

      <div className="grid gap-3 sm:grid-cols-2">
        <LevelBar title="Tot autobuzul" level={view.levels.all} hint={run ? `${view.on_board} la bord, ${view.expected} așteptați` : undefined} />
        <LevelBar title="Scaune cu număr" level={view.levels.numbered} hint="vândute" />
        <LevelBar title="Scaune la liber" level={view.levels.open} hint="urcați" />
        <LevelBar title="În picioare" level={view.levels.standing} hint="vândute" />
      </div>

      {view.buses > 1 && (
        <div role="radiogroup" aria-label="Autobuzul de pe cursă" className="flex flex-wrap gap-2">
          {Array.from({ length: view.buses }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" role="radio" aria-checked={view.bus === n} onClick={() => setBus(n)}
              className={cn('min-h-11 rounded-full px-4 text-sm font-semibold transition', view.bus === n ? 'bg-ink text-canvas' : 'bg-subtle text-ink hover:bg-line-strong')}>
              Autobuzul {n}
            </button>
          ))}
        </div>
      )}

      <Card padding="md"><BusSeatMap view={view} /></Card>

      {view.standing && view.standing.length > 0 && (
        <Card padding="md" className="space-y-2">
          <h2 className="flex items-center gap-2 text-lg text-ink"><Users className="size-5 text-primary" aria-hidden /> În picioare</h2>
          <ul className="divide-y divide-line text-sm">
            {view.standing.map((p, i) => (
              <li key={i} className="flex justify-between gap-3 py-2"><span className="text-ink">{p.name}{p.stop && <span className="text-muted"> · urcă la {p.stop}</span>}</span>
                <span className={p.boarded ? 'text-ink' : 'text-muted'}>{p.boarded ? 'a urcat' : 'așteptat'}</span></li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-center text-xs text-muted">Se actualizează singur la câteva secunde. Scanează doar cu autobuzul oprit în stație.</p>
    </section>
  )
}
