// Owner: Alex. Task: docs/team/alex.md, „WAVEZ 2” 3 (issue #125). Contract: docs/API_CONTRACT.md, „Reducerile de la Helios”.
// Organizatorul pune limitele în care Helios poate da reduceri: pornit/oprit, procentul maxim, câte în total, câte ore.
// Serverul hotărăște fiecare reducere; Helios doar cere. Pagina e doar pentru rolul organizator.
import { CheckCircle2, ChevronDown, Percent, RotateCcw, ShieldCheck, Users } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button, Card, Checkbox, EmptyState, ErrorState, Input, PageSpinner } from '../../components/ui'
import { getDiscountSettings, setDiscountSettings } from '../../api/client'
import type { DiscountSettings } from '../../api/types'
import { formatRon } from '../../components/checkout/format'
import CrowdCampaigns from '../../components/wallet/CrowdCampaigns'
import PointsEconomyCard from '../../components/wallet/PointsEconomyCard'
import LoginPrompt from '../../components/wallet/LoginPrompt'
import { messageOf } from '../../components/wallet/backend'
import { useAuth } from '../../state/AuthContext'

interface Form {
  enabled: boolean
  max_percent: string
  total: string
  valid_hours: string
}

/**
 * Ofertele anti-aglomerație (#210): când o zonă se umple, serverul trimite celor din ea o reducere într-o zonă liberă.
 * Organizatorul le pornește sau le oprește aici și vede câte s-au trimis și câte s-au folosit.
 */
function CrowdOffers({ settings, onSaved }: { settings: DiscountSettings; onSaved: (d: DiscountSettings) => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const toggle = async (on: boolean) => {
    setBusy(true)
    setErr(null)
    try {
      onSaved(await setDiscountSettings({ crowd_enabled: on }))
    } catch (e) {
      setErr(messageOf(e, 'Nu am putut salva.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section" aria-labelledby="crowd-h" className="mb-6 space-y-3">
      <h2 id="crowd-h" className="flex items-center gap-2 text-2xl text-ink">
        <Users className="size-5 text-primary" aria-hidden /> Oferte anti-aglomerație
      </h2>
      <p className="text-sm text-muted">
        Când o zonă se umple, cei aflați acolo primesc o reducere într-o zonă liberă din apropiere, pentru câteva minute. Ofertele respectă limitele de mai jos. Datele de mulțime
        sunt simulate.
      </p>
      <Checkbox label="Trimite oferte anti-aglomerație" checked={settings.crowd_enabled} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
      <p className="text-sm text-muted">
        <strong className="text-ink tabular-nums">{fmt(settings.crowd_sent)}</strong> oferte trimise · <strong className="text-ink tabular-nums">{fmt(settings.crowd_used)}</strong>{' '}
        folosite la plată
      </p>
      {settings.crowd_revenue !== undefined && (
        <div className="rounded-2xl bg-raised p-4 ring-1 ring-inset ring-line">
          <p className="text-sm text-muted">Încasat la standuri prin oferte</p>
          <p className="text-3xl font-extrabold tabular-nums text-price">{formatRon(settings.crowd_revenue)}</p>
          {settings.crowd_sales !== undefined && (
            <p className="mt-1 text-sm text-muted">
              din <strong className="tabular-nums text-ink">{fmt(settings.crowd_sales)}</strong> {settings.crowd_sales === 1 ? 'plată' : 'plăți'} cu ofertă: lumea pleacă din zona
              plină și cumpără în altă parte
            </p>
          )}
        </div>
      )}
      {err && (
        <p className="text-sm font-medium text-danger" role="alert">
          {err}
        </p>
      )}
    </Card>
  )
}

const toForm = (s: DiscountSettings): Form => ({
  enabled: s.enabled,
  max_percent: String(s.max_percent),
  total: String(s.total),
  valid_hours: String(s.valid_hours),
})

type Input = Pick<DiscountSettings, 'enabled' | 'max_percent' | 'total' | 'valid_hours'>

type Errors = Partial<Record<'max_percent' | 'total' | 'valid_hours', string>>

function validate(f: Form): { errors: Errors; input?: Input } {
  const errors: Errors = {}
  const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN)
  const max = int(f.max_percent)
  const total = int(f.total)
  const hours = int(f.valid_hours)
  if (!(max >= 5 && max <= 50 && max % 5 === 0)) errors.max_percent = 'Din 5 în 5, între 5 și 50.'
  if (!(total >= 0 && total <= 100_000)) errors.total = 'Un număr întreg între 0 și 100.000.'
  if (!(hours >= 1 && hours <= 168)) errors.valid_hours = 'Un număr întreg între 1 și 168 (o săptămână).'
  if (Object.keys(errors).length) return { errors }
  return {
    errors,
    input: {
      enabled: f.enabled,
      max_percent: max,
      total: total,
      valid_hours: hours,
    },
  }
}

const fmt = (n: number) => n.toLocaleString('ro-RO')

export default function OrganizerDiscounts() {
  const { user, loading: authLoading } = useAuth()
  const [settings, setSettings] = useState<DiscountSettings | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [saveErr, setSaveErr] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isOrganizer = user?.role === 'organizer'

  const apply = (d: DiscountSettings) => {
    setSettings(d)
    setForm(toForm(d))
  }

  const load = useCallback(async () => {
    try {
      apply(await getDiscountSettings())
    } catch (e) {
      setError(e)
    }
  }, [])

  useEffect(() => {
    if (!authLoading && isOrganizer) void load()
  }, [authLoading, isOrganizer, load])

  // contoarele (date, folosite, încasat) se schimbă cât pagina e deschisă: le reîncărcăm la 20 de secunde,
  // fără să atingem formularul de limite pe care organizatorul poate să-l scrie chiar atunci
  useEffect(() => {
    if (authLoading || !isOrganizer) return
    const id = window.setInterval(() => {
      getDiscountSettings()
        .then(setSettings)
        .catch(() => {})
    }, 20000)
    return () => window.clearInterval(id)
  }, [authLoading, isOrganizer])

  if (authLoading) return <PageSpinner label="Încărcăm setările…" />
  if (!user)
    return (
      <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <LoginPrompt what="setările reducerilor" next="/organizator/reduceri" />
      </section>
    )
  if (!isOrganizer)
    return (
      <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <EmptyState
          icon={<ShieldCheck className="size-7" />}
          title="Doar pentru organizatori"
          description="Aici se pun limitele reducerilor date de Helios. Reducerile tale sunt în „Reducerile mele”."
          action={<Button to="/reduceri">Reducerile mele</Button>}
        />
      </section>
    )
  if (error) return <ErrorState error={error} onRetry={() => (setError(null), void load())} />
  if (!settings || !form) return <PageSpinner label="Încărcăm setările…" />

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm({ ...form, [k]: v })
    setSaved(null)
  }

  const save = async (newRound = false) => {
    const { errors: errs, input } = validate(form)
    setErrors(errs)
    setSaveErr(null)
    setSaved(null)
    if (!input) return
    setBusy(true)
    try {
      apply(
        await setDiscountSettings({
          ...input,
          ...(newRound ? { new_round: true } : {}),
        }),
      )
      setSaved(newRound ? 'Am pornit o rundă nouă. Reducerile date până acum rămân valabile.' : 'Setările sunt salvate. Helios le folosește de la următoarea cerere.')
    } catch (e) {
      setSaveErr(messageOf(e, 'Nu am putut salva setările.'))
    } finally {
      setBusy(false)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void save()
  }

  const left = settings.left
  const pct = settings.total > 0 ? Math.min(100, Math.round((settings.given / settings.total) * 100)) : 100

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-4xl text-ink sm:text-5xl">Reduceri pentru fani</h1>
      <p className="mb-6 mt-2 max-w-2xl text-muted">
        Sus e ce poți face acum: zonele pline și ofertele care îi mută pe oameni. Mai jos sunt ofertele automate și limitele lui Helios. Banii sunt simulați.
      </p>

      <div className="mb-6">
        <CrowdCampaigns />
      </div>

      <CrowdOffers settings={settings} onSaved={apply} />

      <PointsEconomyCard />

      <details className="group rounded-[28px] bg-surface">
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-[28px] p-[22px] text-ink [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2 text-2xl">
            <Percent className="size-5 text-primary" aria-hidden /> Reducerile lui Helios
          </span>
          <span className="flex items-center gap-2 text-sm text-muted">
            runda {settings.round} · {fmt(settings.given)} din {fmt(settings.total)} date · {settings.enabled ? 'pornite' : 'oprite'}
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          </span>
        </summary>
        <div className="space-y-6 px-[22px] pb-[22px]">
          <p className="text-sm text-muted">Tu pui limitele, serverul hotărăște fiecare reducere, iar Helios doar cere. Un cont primește cel mult una.</p>

          <Card as="section" aria-labelledby="stat-h" className="bg-raised">
            <h2 id="stat-h" className="mb-3 flex items-center gap-2 text-2xl text-ink">
              <Percent className="size-5 text-primary" aria-hidden /> Runda {settings.round}
            </h2>
            <p className="text-sm text-muted">
              <strong className="text-2xl text-ink tabular-nums">{fmt(settings.given)}</strong> din {fmt(settings.total)} reduceri date · {fmt(settings.used)} folosite la plată ·
              mai sunt {fmt(left)}
            </p>
            <div
              className="mt-3 h-3 overflow-hidden rounded-full bg-subtle"
              role="progressbar"
              aria-label="Reduceri date din total"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-3 text-sm text-muted">
              {settings.enabled
                ? left > 0
                  ? 'Helios poate da reduceri acum.'
                  : 'S-au dat toate: Helios refuză politicos până la o rundă nouă.'
                : 'Oprite: Helios nu dă reduceri.'}
            </p>
          </Card>

          <Card as="section" aria-labelledby="set-h" className="bg-raised">
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <h2 id="set-h" className="text-2xl text-ink">
                Limitele
              </h2>
              <Checkbox label="Helios poate da reduceri" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Procent maxim"
                  hint="din 5 în 5, până la 50%"
                  inputMode="numeric"
                  value={form.max_percent}
                  onChange={(e) => set('max_percent', e.target.value)}
                  error={errors.max_percent}
                  required
                />
                <Input
                  label="Câte în total"
                  hint="în runda asta"
                  inputMode="numeric"
                  value={form.total}
                  onChange={(e) => set('total', e.target.value)}
                  error={errors.total}
                  required
                />
                <Input
                  label="Valabilă (ore)"
                  hint="după ce e dată"
                  inputMode="numeric"
                  value={form.valid_hours}
                  onChange={(e) => set('valid_hours', e.target.value)}
                  error={errors.valid_hours}
                  required
                />
              </div>

              {saveErr && (
                <p className="text-sm font-medium text-danger" role="alert">
                  {saveErr}
                </p>
              )}
              {saved && (
                <p className="flex items-center gap-1.5 text-sm font-medium text-success" role="status">
                  <CheckCircle2 className="size-4" aria-hidden /> {saved}
                </p>
              )}

              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={busy}>
                  Salvează
                </Button>
                <Button type="button" variant="secondary" disabled={busy} onClick={() => void save(true)} icon={<RotateCcw className="size-4" aria-hidden />}>
                  Rundă nouă
                </Button>
              </div>
              <p className="text-xs text-muted">„Rundă nouă” pune contorul la zero cu limitele de mai sus. Cine are deja o reducere o păstrează.</p>
            </form>
          </Card>
        </div>
      </details>
    </section>
  )
}
