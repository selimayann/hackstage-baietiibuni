// Owner: Alex. Task: docs/team/alex.md, „WAVEZ 2” 3 (issue #125). Contract: docs/API_CONTRACT.md, „WAVEZ 2” (reducerile).
// Organizatorul pune limitele în care Zirka poate da reduceri: pornit/oprit, procentul maxim, câte în total, câte ore.
// Serverul hotărăște fiecare reducere; Zirka doar cere. Pagina e doar pentru rolul organizator.
import { CheckCircle2, Percent, RotateCcw, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button, Card, Checkbox, EmptyState, ErrorState, Input, PageSpinner } from '../../components/ui'
import DemoNotice from '../../components/wallet/DemoNotice'
import LoginPrompt from '../../components/wallet/LoginPrompt'
import { messageOf } from '../../components/wallet/backend'
import { loadDiscountSettings, saveDiscountSettings, type DiscountSettings, type DiscountSettingsInput } from '../../components/wallet/discounts'
import { useAuth } from '../../state/AuthContext'

interface Form {
  enabled: boolean
  max_percent: string
  total_limit: string
  valid_hours: string
}

const toForm = (s: DiscountSettings): Form => ({
  enabled: s.enabled,
  max_percent: String(s.max_percent),
  total_limit: String(s.total_limit),
  valid_hours: String(s.valid_hours),
})

type Errors = Partial<Record<'max_percent' | 'total_limit' | 'valid_hours', string>>

function validate(f: Form): { errors: Errors; input?: DiscountSettingsInput } {
  const errors: Errors = {}
  const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN)
  const max = int(f.max_percent)
  const total = int(f.total_limit)
  const hours = int(f.valid_hours)
  if (!(max >= 1 && max <= 50)) errors.max_percent = 'Un număr întreg între 1 și 50.'
  if (!(total >= 0 && total <= 100_000)) errors.total_limit = 'Un număr întreg între 0 și 100.000.'
  if (!(hours >= 1 && hours <= 720)) errors.valid_hours = 'Un număr întreg între 1 și 720 (30 de zile).'
  if (Object.keys(errors).length) return { errors }
  return {
    errors,
    input: {
      enabled: f.enabled,
      max_percent: max,
      total_limit: total,
      valid_hours: hours,
    },
  }
}

const fmt = (n: number) => n.toLocaleString('ro-RO')

export default function OrganizerDiscounts() {
  const { user, loading: authLoading } = useAuth()
  const [settings, setSettings] = useState<DiscountSettings | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [demo, setDemo] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [saveErr, setSaveErr] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isOrganizer = user?.role === 'organizer'

  const apply = (r: { data: DiscountSettings; demo: boolean }) => {
    setSettings(r.data)
    setForm(toForm(r.data))
    setDemo(r.demo)
  }

  const load = useCallback(async () => {
    try {
      apply(await loadDiscountSettings())
    } catch (e) {
      setError(e)
    }
  }, [])

  useEffect(() => {
    if (!authLoading && isOrganizer) void load()
  }, [authLoading, isOrganizer, load])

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
          description="Aici se pun limitele reducerilor date de Zirka. Reducerile tale sunt în „Reducerile mele”."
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
        await saveDiscountSettings({
          ...input,
          ...(newRound ? { new_round: true } : {}),
        }),
      )
      setSaved(
        newRound ? 'Am pornit o rundă nouă. Reducerile date până acum rămân valabile.' : 'Setările sunt salvate. Zirka le folosește de la următoarea cerere.',
      )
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

  const left = Math.max(0, settings.total_limit - settings.granted)
  const pct = settings.total_limit > 0 ? Math.min(100, Math.round((settings.granted / settings.total_limit) * 100)) : 100

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-4xl text-ink sm:text-5xl">Reducerile lui Zirka</h1>
      <p className="mb-6 mt-2 max-w-2xl text-muted">
        Tu pui limitele, serverul hotărăște fiecare reducere, iar Zirka doar cere. Un cont primește cel mult una. Banii sunt simulați.
      </p>

      {demo && <DemoNotice />}

      <Card as="section" aria-labelledby="stat-h" className="mb-6">
        <h2 id="stat-h" className="mb-3 flex items-center gap-2 text-2xl text-ink">
          <Percent className="size-5 text-primary" aria-hidden /> Runda curentă
        </h2>
        <p className="text-sm text-muted">
          <strong className="text-2xl text-ink tabular-nums">{fmt(settings.granted)}</strong> din {fmt(settings.total_limit)} reduceri date
          {settings.used !== undefined && <> · {fmt(settings.used)} folosite la plată</>} · mai sunt {fmt(left)}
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
              ? 'Zirka poate da reduceri acum.'
              : 'S-au dat toate: Zirka refuză politicos până la o rundă nouă.'
            : 'Oprite: Zirka nu dă reduceri.'}
        </p>
      </Card>

      <Card as="section" aria-labelledby="set-h">
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <h2 id="set-h" className="text-2xl text-ink">
            Limitele
          </h2>
          <Checkbox label="Zirka poate da reduceri" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Procent maxim"
              hint="1–50%"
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
              value={form.total_limit}
              onChange={(e) => set('total_limit', e.target.value)}
              error={errors.total_limit}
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
    </section>
  )
}
