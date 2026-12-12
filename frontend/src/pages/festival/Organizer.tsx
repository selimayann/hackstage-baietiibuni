// Owner: Onete. Task: docs/team/onete.md, secțiunea „WAVEZ”. Contract: docs/API_CONTRACT.md, partea „WAVEZ”.
import { useState } from 'react'
import { AlertTriangle, DoorOpen, Flame, Minus, RotateCcw, ShieldCheck, Thermometer, TrendingDown, TrendingUp, Users } from 'lucide-react'
import { ApiError, getGateOverview, getOrganizerLive, simulateScenario } from '../../api/client'
import type { CrowdZone, SafetyAlert } from '../../api/types'
import { LEVELS } from '../../components/festival/levels'
import { useLive } from '../../components/festival/useLive'
import { errorMessage } from '../../components/places/useLoad'
import { plural } from '../../components/places/utils'
import { Badge, Button, Card, cn, EmptyState, ErrorState, PageHeader, PageSpinner } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'

type Scenario = Parameters<typeof simulateScenario>[0]

const SCENARIOS: { id: Scenario; label: string; icon: typeof Flame }[] = [
  { id: 'surge', label: 'Se umple fața scenei', icon: Users },
  { id: 'heat', label: 'Caniculă', icon: Flame },
  { id: 'normal', label: 'Înapoi la normal', icon: RotateCcw },
]

const TRENDS = {
  up: { label: 'crește', icon: TrendingUp },
  down: { label: 'scade', icon: TrendingDown },
  steady: { label: 'stabil', icon: Minus },
}

const number = (n: number) => n.toLocaleString('ro-RO')
const time = (iso: string) => new Date(iso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })

export default function Organizer() {
  const { user, loading } = useAuth()
  const isOrganizer = user?.role === 'organizer'
  const { data, error, reload, setData } = useLive(getOrganizerLive, 3, isOrganizer)
  const [busy, setBusy] = useState<Scenario | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  if (loading) return <PageSpinner label="Se verifică contul…" />
  // 401: sesiunea a expirat cât pagina era deschisă
  const expired = error instanceof ApiError && error.status === 401
  if (!isOrganizer || expired) {
    const guest = !user || expired
    return (
      <section className="mx-auto max-w-3xl p-4 sm:p-6">
        <EmptyState
          icon={<ShieldCheck className="size-7" />}
          level={1}
          title="Pagina e doar pentru organizatori"
          description={guest ? 'Intră cu un cont de organizator ca să vezi tabloul live.' : 'Contul tău nu e de organizator. Aglomerația o vezi pe hartă.'}
          action={guest ? <Button to="/autentificare?next=/organizator">Intră în cont</Button> : <Button to="/harta">Deschide harta</Button>}
        />
      </section>
    )
  }

  const start = async (scenario: Scenario) => {
    setBusy(scenario)
    setFailed(null)
    try {
      setData(await simulateScenario(scenario))
    } catch (e) {
      setFailed(errorMessage(e))
    }
    setBusy(null)
  }

  return (
    <section className="mx-auto max-w-7xl p-4 sm:p-6">
      <PageHeader
        eyebrow="Organizator"
        title="Tabloul organizatorului"
        actions={
          <>
            <Badge tone="accent">Date simulate</Badge>
            {data && (
              <span className="inline-flex items-center gap-1.5 text-lg font-semibold">
                <Thermometer aria-hidden className={cn('size-5', data.temperature_c >= 35 ? 'text-danger' : 'text-muted')} />
                {data.temperature_c.toLocaleString('ro-RO', { maximumFractionDigits: 1 })} °C
              </span>
            )}
          </>
        }
      />

      {error !== undefined && !data && <ErrorState className="mt-4" error={error} onRetry={reload} />}
      {error !== undefined && data && (
        <p role="status" className="mt-4 rounded-2xl bg-warning-soft p-3 text-warning">
          Nu mai primim date. Vezi situația de la {time(data.updated_at)}.
        </p>
      )}
      {!data && error === undefined && <PageSpinner label="Se încarcă datele live…" />}

      {data && (
        <>
          <div role="region" aria-label="Avertizări" aria-live="assertive" className="mt-5 grid gap-3">
            {data.alerts.map((a) => <Alert key={a.id} alert={a} />)}
            {data.alerts.length === 0 && (
              <p className="flex items-center gap-3 rounded-3xl bg-success-soft p-5 text-success">
                <ShieldCheck aria-hidden className="size-6 shrink-0" /> Nicio zonă nu devine periculoasă în următoarele 30 de minute.
              </p>
            )}
          </div>

          <h2 className="mt-8 text-lg font-bold">Zonele</h2>
          <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.zones.map((z) => <Zone key={z.slug} zone={z} />)}
          </ul>

          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            <Gates />
            <Card as="section" aria-labelledby="h-demo">
              <h2 id="h-demo" className="text-lg font-bold">Scenarii de demo</h2>
              <p className="mt-1 text-sm text-muted">
                Schimbă datele simulate pentru toată lumea. Timpul e accelerat: 30 de minute trec în 2.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {SCENARIOS.map(({ id, label, icon: Icon }) => (
                  <Button
                    key={id}
                    variant="secondary"
                    loading={busy === id}
                    disabled={busy !== null}
                    icon={<Icon aria-hidden className="size-4" />}
                    onClick={() => start(id)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              {failed && <p role="alert" className="mt-3 text-sm text-danger">{failed}</p>}
            </Card>
          </div>
        </>
      )}
    </section>
  )
}

function Alert({ alert }: { alert: SafetyAlert }) {
  const critical = alert.severity === 'critical'
  const Icon = alert.kind === 'heat' ? Flame : AlertTriangle
  return (
    <div className={cn('flex gap-4 rounded-3xl p-5 ring-1 ring-inset', critical ? 'bg-danger-soft ring-danger' : 'bg-warning-soft ring-warning/50')}>
      <Icon aria-hidden className={cn('size-8 shrink-0', critical ? 'text-danger' : 'text-warning')} />
      <div>
        <p className="text-lg font-bold">{alert.title}</p>
        <p className="mt-1 text-muted">{alert.body}</p>
        {alert.kind === 'crowd' && alert.zone_slug && <SendOffer slug={alert.zone_slug} className="mt-3" />}
      </div>
    </div>
  )
}

const FULL = new Set(['crowded', 'danger'])

/** #245: din alertă sau din zona plină, direct în formularul „Ofertă nouă”, cu zona deja aleasă (Alex). */
function SendOffer({ slug, className }: { slug: string; className?: string }) {
  return (
    <Button to={`/organizator/reduceri?zona=${encodeURIComponent(slug)}`} size="sm" className={className}>
      Trimite ofertă
    </Button>
  )
}

function Zone({ zone: z }: { zone: CrowdZone }) {
  const { label, color, tone } = LEVELS[z.level]
  const { label: trend, icon: Trend } = TRENDS[z.trend]
  const percent = Math.round(z.density * 100)
  const worse = z.forecast_level && z.forecast_level !== z.level && (z.forecast_density ?? 0) > z.density
  return (
    <Card as="li">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-bold">{z.name}</h3>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <p className="mt-2 tabular-nums">
        <strong className="text-2xl">{number(z.people)}</strong> <span className="text-muted">din {number(z.capacity)} ({percent}%)</span>
      </p>
      <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-subtle">
        <div className="h-full rounded-full transition-[width] duration-1000 motion-reduce:transition-none" style={{ width: `${Math.min(100, percent)}%`, background: color }} />
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-sm text-muted">
        <Trend aria-hidden className="size-4" /> {trend}
        {worse && z.forecast_level && <span className="text-ink">· în 30 de minute: {LEVELS[z.forecast_level].label.toLowerCase()}</span>}
      </p>
      {(FULL.has(z.level) || FULL.has(z.forecast_level ?? '')) && <SendOffer slug={z.slug} className="mt-3" />}
    </Card>
  )
}

function Gates() {
  const { data, error } = useLive(getGateOverview, 3)
  return (
    <Card as="section" aria-labelledby="h-gates">
      <h2 id="h-gates" className="flex items-center gap-2 text-lg font-bold">
        <DoorOpen aria-hidden className="size-5 text-primary" /> La porți
      </h2>
      {!data && <p className="mt-2 text-muted">{error === undefined ? 'Se încarcă…' : 'Porțile nu trimit date momentan.'}</p>}
      {data && (
        <>
          <p className="mt-2"><strong className="text-2xl tabular-nums">{number(data.inside)}</strong> <span className="text-muted">înăuntru acum</span></p>
          <p className={cn('mt-2', data.alerts.length ? 'font-semibold text-danger' : 'text-success')}>
            {data.alerts.length ? `${plural(data.alerts.length, 'trecere', 'treceri')} fără scanare` : 'Nicio trecere fără scanare'}
          </p>
          <ul className="mt-2 text-sm text-muted">
            {data.alerts.slice(0, 5).map((e) => <li key={e.id}>{e.gate}, la {time(e.at)}</li>)}
          </ul>
        </>
      )}
    </Card>
  )
}
