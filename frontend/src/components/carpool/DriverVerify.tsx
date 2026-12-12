// Owner: Ayan. Verificarea șoferului: permisul, istoricul de sancțiuni din HUB MAI și mașina.
// Documentele pleacă la server doar pentru citire și nu se păstrează; rămâne doar ce verificări au trecut.
import { CheckCircle2, ExternalLink, FileText, IdCard, ShieldCheck, XCircle } from 'lucide-react'
import { useState } from 'react'
import { verifyDriver, type CarpoolOptions, type DriverStatus, type Vehicle, type VerifyResult } from '../../api/carpool'
import { Button, Card, Checkbox, Input, Select } from '../ui'
import { dateOf, HUB_MAI_URL, imageToDataUrl, pdfToDataUrl } from './format'

interface Props {
  options: CarpoolOptions
  /** verificarea de acum, dacă există (pentru reverificare) */
  current: DriverStatus | null
  onDone: (driver: DriverStatus) => void
}

const fileInput = 'block w-full rounded-field bg-subtle p-3 text-sm text-ink file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:font-semibold file:text-on-primary'

export function CheckList({ driver, reasons = [] }: { driver: DriverStatus; reasons?: string[] }) {
  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {driver.checks.map((c) => (
          <li key={c.key} className="flex gap-2 text-sm">
            {c.ok
              ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label="Trecut" />
              : <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-label="Picat" />}
            <span className={c.ok ? 'text-ink' : 'text-danger'}>{c.label}</span>
          </li>
        ))}
      </ul>
      {reasons.length > 0 && (
        <div role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">
          <p className="font-semibold">De ce nu a trecut (vezi doar tu, o singură dată):</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </div>
  )
}

export default function DriverVerify({ options, current, onDone }: Props) {
  const r = options.rules
  const [licence, setLicence] = useState<File | null>(null)
  const [history, setHistory] = useState<File | null>(null)
  const [demoCase, setDemoCase] = useState('')
  const [car, setCar] = useState<Vehicle>(current?.vehicle ?? { plate: '', make: '', color: '', seats: 5, rca_until: '', itp_until: '' })
  const [declared, setDeclared] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<VerifyResult | null>(null)
  const set = <K extends keyof Vehicle>(k: K, v: Vehicle[K]) => setCar((c) => ({ ...c, [k]: v }))
  const withDocs = !demoCase

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setResult(null)
    if (withDocs && (!licence || !history)) return setError('Alege poza permisului și PDF-ul cu istoricul.')
    if (withDocs && history && history.size > 3_000_000) return setError('PDF-ul are peste 3 MB. Descarcă-l din nou din HUB MAI.')
    setBusy(true)
    try {
      const body = withDocs
        ? { licence: await imageToDataUrl(licence!), history: await pdfToDataUrl(history!), vehicle: car, declared }
        : { vehicle: car, declared, demo_case: demoCase }
      const out = await verifyDriver(body)
      setResult(out)
      if (out.driver.state === 'verified') onDone(out.driver)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verificarea nu a mers. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section" aria-labelledby="verif-h" className="space-y-5">
      <div>
        <h2 id="verif-h" className="flex items-center gap-2 text-2xl text-ink"><ShieldCheck className="size-6 text-primary" aria-hidden /> Verificarea de șofer</h2>
        <p className="mt-2 max-w-prose text-muted">
          Înainte să iei pe cineva în mașină, verificăm că ai permis valabil de cel puțin {r.min_experience_years} ani și că în
          ultimii {r.serious_lookback_years} ani nu ai avut permisul suspendat pentru alcool, substanțe sau fugă de la accident.
          Pasagerii văd doar că ai trecut, nu și documentele. Verificarea ține {r.valid_days} de zile.
        </p>
      </div>

      <ol className="space-y-3 text-sm text-muted">
        <li className="flex gap-3"><IdCard className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden />
          <span><strong className="text-ink">Permisul.</strong> O poză clară cu fața permisului. Numele trebuie să fie cel din contul tău.</span></li>
        <li className="flex gap-3"><FileText className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden />
          <span><strong className="text-ink">Istoricul de sancțiuni.</strong> Amenzile și starea permisului nu sunt publice, dar ți le poți scoate singur, gratuit:
            intră în{' '}
            <a href={HUB_MAI_URL} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1">HUB MAI <ExternalLink className="size-3.5" aria-hidden /></a>,
            la „Șoferi și vehicule” → „Istoric sancțiuni rutiere”, și descarcă PDF-ul semnat electronic. Trebuie să fie emis în ultimele {r.history_max_age_days} de zile.
            Încarcă fișierul original, nu o poză.</span></li>
      </ol>

      <form onSubmit={submit} className="space-y-5">
        {options.demo_cases.length > 0 && (
          <Select label="Demo: fără acte reale" hint="Pentru juriu: alege un caz de test în loc să încarci documente adevărate."
            value={demoCase} onChange={(e) => setDemoCase(e.target.value)} placeholder="Încarc documentele mele"
            options={options.demo_cases.map((c) => ({ value: c.id, label: `Document de test: ${c.label}` }))} />
        )}
        {withDocs && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-ink">Poza permisului
              <input type="file" accept="image/jpeg,image/png,image/webp" className={`${fileInput} mt-2`}
                onChange={(e) => setLicence(e.target.files?.[0] ?? null)} />
            </label>
            <label className="block text-sm font-semibold text-ink">Istoricul din HUB MAI (PDF)
              <input type="file" accept="application/pdf" className={`${fileInput} mt-2`}
                onChange={(e) => setHistory(e.target.files?.[0] ?? null)} />
            </label>
            {!options.ai && <p className="text-sm text-warning sm:col-span-2">Citirea automată a documentelor nu e pornită pe acest server. Folosește un caz de test.</p>}
          </div>
        )}

        <fieldset className="space-y-4">
          <legend className="text-lg font-bold text-ink">Mașina</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Număr de înmatriculare" placeholder="B 123 ABC" value={car.plate} onChange={(e) => set('plate', e.target.value)} required />
            <Input label="Marca și modelul" placeholder="Dacia Logan" value={car.make} onChange={(e) => set('make', e.target.value)} required />
            <Input label="Culoarea" placeholder="alb" value={car.color} onChange={(e) => set('color', e.target.value)} required />
            <Input label="Locuri, cu tot cu șofer" type="number" min={2} max={7} value={car.seats} onChange={(e) => set('seats', Number(e.target.value))} required />
            <Input label="RCA valabil până la" type="date" value={car.rca_until} onChange={(e) => set('rca_until', e.target.value)} required />
            <Input label="ITP valabil până la" type="date" value={car.itp_until} onChange={(e) => set('itp_until', e.target.value)} required />
          </div>
          <p className="text-sm text-muted">RCA-ul îl poate verifica orice pasager, după numărul mașinii, în baza publică AIDA.</p>
        </fieldset>

        <Checkbox checked={declared} onChange={(e) => setDeclared(e.target.checked)}
          label="Declar că datele sunt reale, că mașina are RCA și ITP valabile și că la carpooling doar împart costurile drumului, fără profit." />

        {error && <p role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">{error}</p>}
        <Button type="submit" loading={busy} disabled={!declared}>{current ? 'Reia verificarea' : 'Verifică-mă'}</Button>
        {busy && withDocs && <p className="text-sm text-muted">Citim documentele. Durează până la un minut.</p>}
      </form>

      {result && (
        <div className="space-y-3 border-t border-line pt-5">
          <h3 className="text-lg text-ink">{result.driver.state === 'verified' ? 'Ai trecut verificarea' : 'Verificarea nu a trecut'}</h3>
          <CheckList driver={result.driver} reasons={result.reasons} />
          {result.driver.valid_until && <p className="text-sm text-muted">Valabilă până pe {dateOf(result.driver.valid_until)}.</p>}
        </div>
      )}
    </Card>
  )
}
