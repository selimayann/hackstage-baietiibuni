// Owner: Ayan. Organizatorul: certifică șoferi, vede parcarea, vârfurile prognozate și sesizările.
// Nu vede documentele șoferilor și nici de ce a picat o verificare: doar câte verificări au trecut.
import { BellRing, ParkingSquare, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { certifyDriver, getCarpoolAdmin, simulatePeak, type AdminDriver, type CarpoolAdmin, type Peak } from '../../api/carpool'
import { Badge, Button, Card, Checkbox, cn, Dialog, ErrorState, PageSpinner, type BadgeTone } from '../ui'
import { toast } from '../ui/Toast'
import { dateOf, dayOf, hourOf } from './format'
import { DriverTagBadge } from './RideCard'

const STATE: Record<AdminDriver['state'], { label: string; tone: BadgeTone }> = {
  verified: { label: 'Verificat', tone: 'success' },
  refused: { label: 'Verificare picată', tone: 'danger' },
  expired: { label: 'Verificare expirată', tone: 'warning' },
  suspended: { label: 'Oprit de note', tone: 'danger' },
}

export default function OrganizerPanel() {
  const [data, setData] = useState<CarpoolAdmin | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [target, setTarget] = useState<AdminDriver | null>(null)
  const [ticks, setTicks] = useState({ identity: false, car: false, contract: false })
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const load = () => getCarpoolAdmin().then(setData, setError)
  useEffect(() => { void load() }, [])

  async function act(call: () => Promise<CarpoolAdmin>, ok: string) {
    setBusy(true)
    setActionError(null)
    try {
      setData(await call())
      setTarget(null)
      toast({ title: ok, tone: 'success' })
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Nu a mers.')
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorState error={error} onRetry={() => { setError(null); void load() }} />
  if (!data) return <PageSpinner />
  const peak = (kind: Peak['kind']) => act(() => simulatePeak(kind, 115), 'Vârf simulat: șoferii certificați au fost anunțați')

  return (
    <div className="space-y-8">
      <Card as="section" aria-labelledby="sof-h" className="space-y-4">
        <h2 id="sof-h" className="flex items-center gap-2 text-2xl text-ink"><ShieldCheck className="size-6 text-primary" aria-hidden /> Șoferii</h2>
        <p className="max-w-prose text-sm text-muted">
          Un șofer certificat NIBIRU a trecut două verificări automate (permisul cu istoricul de la MAI, apoi dosarul de șofer profesionist)
          și a fost văzut de tine față în față. Doar ei pot face curse cu tarif fix. Tu nu vezi documentele, doar câte verificări au trecut.
        </p>
        {data.drivers.length === 0 ? <p className="text-muted">Niciun șofer încă.</p> : (
          <ul className="divide-y divide-line">
            {data.drivers.map((d) => (
              <li key={d.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="text-sm">
                  <p className="font-semibold text-ink">{d.name} <span className="font-normal text-muted">· {d.car} · {d.plate}</span></p>
                  <p className="text-muted">
                    Șofer: {d.passed} din {d.checks} verificări{d.pro_checks > 0 && ` · dosar profesionist: ${d.pro_passed} din ${d.pro_checks}`} · {dateOf(d.checked_at)}
                    {d.rating != null && ` · nota ${d.rating.toLocaleString('ro-RO')} (${d.ratings})`} · {d.rides_done} curse{d.demo && ' · demo'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {d.tag ? <DriverTagBadge tag={d.tag} /> : <Badge tone={STATE[d.state].tone}>{STATE[d.state].label}</Badge>}
                  {!d.certified && d.pro_status === 'pending' && <Badge tone="warning">Dosar trecut: de văzut</Badge>}
                  {d.certified
                    ? <Button size="sm" variant="ghost" loading={busy} onClick={() => act(() => certifyDriver(d.user_id, { approve: false }), 'Certificarea a fost retrasă')}>Retrage</Button>
                    : d.state === 'verified' && d.pro_status === 'pending' && <Button size="sm" onClick={() => { setTicks({ identity: false, car: false, contract: false }); setActionError(null); setTarget(d) }}>Certifică</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card as="section" aria-labelledby="varf-h" className="space-y-4">
          <h2 id="varf-h" className="flex items-center gap-2 text-2xl text-ink"><BellRing className="size-6 text-primary" aria-hidden /> Vârfuri prognozate</h2>
          <p className="text-sm text-muted">Din program: lumea vine cu o oră înaintea primului concert al serii și pleacă la sfârșitul ultimului. Șoferii certificați sunt anunțați cu două ore înainte.</p>
          {data.peaks.length === 0 ? <p className="text-sm text-muted">Niciun vârf în următoarele 3 zile (programul de demo e în vara lui 2027).</p> : (
            <ul className="space-y-2 text-sm">
              {data.peaks.map((p) => (
                <li key={p.id} className="text-muted"><strong className="text-ink">{dayOf(p.at)}, {hourOf(p.at)}</strong>: {p.kind === 'exit' ? 'plecări' : 'sosiri'}, „{p.title}”</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" loading={busy} onClick={() => peak('exit')}>Simulează plecări peste 2 ore</Button>
            <Button size="sm" variant="secondary" loading={busy} onClick={() => peak('arrival')}>Simulează sosiri peste 2 ore</Button>
          </div>
        </Card>

        <Card as="section" aria-labelledby="parc-h" className="space-y-4">
          <h2 id="parc-h" className="flex items-center gap-2 text-2xl text-ink"><ParkingSquare className="size-6 text-primary" aria-hidden /> Parcarea NIBIRU</h2>
          <p className="text-sm text-muted">Locurile rezervate șoferilor certificați. Ocupate acum: {data.parking.busy.length} din {data.parking.spots.length}.</p>
          <ul className="grid grid-cols-6 gap-2" aria-label="Locurile de parcare">
            {data.parking.spots.map((s) => {
              const busySpot = data.parking.busy.includes(s)
              return (
                <li key={s} aria-label={`${s}: ${busySpot ? 'ocupat' : 'liber'}`}
                  className={cn('grid aspect-square place-items-center rounded-field text-sm font-bold', busySpot ? 'bg-primary text-on-primary' : 'bg-subtle text-muted')}>{s}</li>
              )
            })}
          </ul>
        </Card>
      </div>

      <Card as="section" aria-labelledby="ses-h" className="space-y-3">
        <h2 id="ses-h" className="text-2xl text-ink">Sesizări</h2>
        {data.reports.length === 0 ? <p className="text-sm text-muted">Nicio sesizare.</p> : (
          <ul className="space-y-3">
            {data.reports.map((r) => (
              <li key={r.id} className="rounded-2xl bg-subtle p-4 text-sm">
                <p className="text-ink">{r.reason}</p>
                <p className="mt-1 text-muted">{dateOf(r.created_at)} · {r.by_driver ? 'scrisă de șofer' : `despre șoferul ${r.driver_name}`}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Dialog open={!!target} onClose={() => setTarget(null)} title={`Certifică: ${target?.name ?? ''}`}
        description="Bifează ce ai văzut cu ochii tăi. Toate trei sunt obligatorii."
        footer={<Button fullWidth loading={busy} disabled={!(ticks.identity && ticks.car && ticks.contract)}
          onClick={() => target && act(() => certifyDriver(target.user_id, { approve: true, ...ticks }), 'Șofer certificat')}>Certifică șoferul</Button>}>
        <div className="space-y-3">
          <Checkbox checked={ticks.identity} onChange={(e) => setTicks({ ...ticks, identity: e.target.checked })} label="L-am văzut față în față, cu actul de identitate și permisul: e omul din cont" />
          <Checkbox checked={ticks.car} onChange={(e) => setTicks({ ...ticks, car: e.target.checked })} label="Am văzut mașina: e cea din dosar, curată, cu centuri pe toate locurile și cu ecusoanele de transport alternativ" />
          <Checkbox checked={ticks.contract} onChange={(e) => setTicks({ ...ticks, contract: e.target.checked })} label="Are contract cu festivalul, prin operatorul lui de transport autorizat" />
          {actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}
        </div>
      </Dialog>
    </div>
  )
}
