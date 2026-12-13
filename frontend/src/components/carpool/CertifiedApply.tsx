// Owner: Ayan. Dosarul pentru eticheta „Șofer certificat NIBIRU”: aceleași acte pe care legea transportului
// alternativ le cere șoferilor de Uber și Bolt, apoi întâlnirea față în față cu organizatorul.
// Documentele pleacă la server doar pentru citire și nu se păstrează.
import { Hourglass, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { applyCertified, type CarpoolOptions, type DriverStatus, type VerifyResult } from '../../api/carpool'
import { Button, Card, Input, Select } from '../ui'
import { CheckList } from './DriverVerify'
import { dateOf, docToDataUrl } from './format'

interface Props {
  options: CarpoolOptions
  driver: DriverStatus
  onDone: () => void
}

const DOCS = [
  ['atestat', 'Atestatul profesional', 'Certificatul de pregătire profesională pentru transport de persoane, de la ARR.'],
  ['cazier', 'Cazierul judiciar', 'Emis în ultimele 6 luni. Îl scoți online, din HUB MAI sau de pe ghiseul.ro.'],
  ['aviz', 'Avizul medical și psihologic', 'Cel pentru conducători auto, cu „apt”.'],
  ['copie', 'Copia conformă a mașinii', 'Copia conformă a autorizației de transport alternativ, pe numărul mașinii tale.'],
] as const

type DocKey = (typeof DOCS)[number][0]

const fileInput = 'mt-2 block w-full rounded-field bg-subtle p-3 text-sm text-ink file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:font-semibold file:text-on-primary'

export default function CertifiedApply({ options, driver, onDone }: Props) {
  const r = options.rules
  const pro = driver.pro ?? null
  const [files, setFiles] = useState<Partial<Record<DocKey, File>>>({})
  const [demoCase, setDemoCase] = useState('')
  const [year, setYear] = useState('')
  const [itp, setItp] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<VerifyResult | null>(null)
  const withDocs = !demoCase
  const shown = result?.driver.pro ?? pro

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setResult(null)
    if (withDocs && DOCS.some(([k]) => !files[k])) return setError('Alege toate cele patru documente.')
    if (withDocs && Object.values(files).some((f) => f && f.type === 'application/pdf' && f.size > 3_000_000)) return setError('Un PDF are peste 3 MB.')
    setBusy(true)
    try {
      const docs: Partial<Record<DocKey, string>> = {}
      if (withDocs) for (const [k] of DOCS) docs[k] = await docToDataUrl(files[k]!)
      const out = await applyCertified({ ...docs, car_year: Number(year), itp_on: itp, demo_case: demoCase || undefined })
      setResult(out)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dosarul nu a putut fi verificat. Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card as="section" aria-labelledby="dosar-h" className="space-y-5">
      <div>
        <h2 id="dosar-h" className="flex items-center gap-2 text-2xl text-ink"><ShieldCheck className="size-6 text-primary" aria-hidden /> Eticheta „Șofer certificat NIBIRU”</h2>
        <p className="mt-2 max-w-prose text-muted">
          Pentru curse cu tarif fix îți cerem ce cere legea transportului alternativ de la șoferii de Uber și Bolt: cel puțin {r.pro_min_age} de ani,
          atestat profesional, cazier fără înscrieri, aviz medical și psihologic și o mașină autorizată, de cel mult {r.car_max_age_years} ani și cel mult {r.certified_car_max_seats} locuri,
          cu ITP-ul făcut în ultimele 6 luni. După ce dosarul trece, organizatorul te vede față în față, cu actele și cu mașina.
        </p>
      </div>

      {shown && (
        <div className="space-y-3 rounded-2xl bg-subtle p-4">
          <p className="flex items-center gap-2 font-semibold text-ink">
            {shown.status === 'pending' && <><Hourglass className="size-5 text-warning" aria-hidden /> Dosarul a trecut. Urmează întâlnirea cu organizatorul.</>}
            {shown.status === 'refused' && 'Dosarul nu a trecut'}
            {shown.status === 'approved' && 'Dosar aprobat'}
          </p>
          <CheckList driver={{ ...driver, checks: shown.checks }} reasons={result?.reasons} />
          <p className="text-sm text-muted">Depus pe {dateOf(shown.applied_at)}.{shown.demo && ' Dosar de test.'} Documentele nu se păstrează.</p>
        </div>
      )}

      {shown?.status !== 'pending' && (
        <form onSubmit={submit} className="space-y-5">
          {options.pro_demo_cases.length > 0 && (
            <Select label="Demo: fără acte reale" hint="Pentru juriu: alege un dosar de test în loc să încarci documente adevărate."
              value={demoCase} onChange={(e) => setDemoCase(e.target.value)} placeholder="Încarc documentele mele"
              options={options.pro_demo_cases.map((c) => ({ value: c.id, label: `Dosar de test: ${c.label}` }))} />
          )}
          {withDocs && (
            <div className="grid gap-4 sm:grid-cols-2">
              {DOCS.map(([key, label, hint]) => (
                <label key={key} className="block text-sm font-semibold text-ink">{label}
                  <span className="mt-1 block font-normal text-muted">{hint}</span>
                  <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className={fileInput}
                    onChange={(e) => setFiles((f) => ({ ...f, [key]: e.target.files?.[0] }))} />
                </label>
              ))}
              {!options.ai && <p className="text-sm text-warning sm:col-span-2">Citirea automată a documentelor nu e pornită pe acest server. Folosește un dosar de test.</p>}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Anul de fabricație al mașinii" type="number" min={1980} max={new Date().getFullYear() + 1} value={year}
              onChange={(e) => setYear(e.target.value)} hint={driver.vehicle ? `${driver.vehicle.make}, ${driver.vehicle.plate}` : undefined} required />
            <Input label="Data ultimului ITP" type="date" value={itp} onChange={(e) => setItp(e.target.value)} hint="La transportul de persoane, ITP-ul se face la 6 luni." required />
          </div>
          {error && <p role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">{error}</p>}
          <Button type="submit" loading={busy}>{pro ? 'Depune din nou dosarul' : 'Depune dosarul'}</Button>
          {busy && withDocs && <p className="text-sm text-muted">Citim documentele. Durează până la un minut.</p>}
        </form>
      )}
    </Card>
  )
}
