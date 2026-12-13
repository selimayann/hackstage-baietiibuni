// Owner: Petru. Simulatorul de poartă: aceeași cerere ca ESP32 (hardware/README.md, 7.1), prin sendGateEvent.
// Cheia porții stă doar în sessionStorage (se pierde la închiderea filei) și nu ajunge niciodată în cod.
import { useState } from 'react'
import { DoorClosed, DoorOpen, KeyRound, Radar, Siren } from 'lucide-react'
import { ApiError, sendGateEvent } from '../../api/client'
import type { GateEventKind } from '../../api/types'
import { Badge, Button, Card, Input } from '../../components/ui'

const KEY_STORAGE = 'gate_api_key'
const ENTRY_GATE = 'Poarta 1'
const EXIT_GATE = 'Iesirea principala'

type SentKind = GateEventKind | 'zona'
type Sent = { id: number; at: string; event: SentKind; fan_name: string; gate: string; ok: boolean; message: string }

const LABELS: Record<SentKind, string> = {
  intrat: 'A intrat',
  iesit: 'A ieșit',
  trecere_fara_scanare: 'Trecere fără scanare',
  zona: 'Văzut în zonă',
}

// Zonele din backend/app/data/zones.json (Onete). Placa pusă într-o zonă trimite id-ul ei.
const ZONES = [
  { id: 'scena-plajei', name: 'NIBIRU Central Stage' },
  { id: 'fata-scenei', name: 'Fața scenei' },
  { id: 'faleza', name: 'Promenada NIBIRU' },
  { id: 'curtea-cu-nuci', name: 'Berăria NIBIRU' },
  { id: 'camping', name: 'Camping NIBIRU' },
  { id: 'intrarea-nord', name: 'Poarta de acces 1' },
]

// Punctul de zonă (WAVEZ 2): aceeași cerere ca ESP32 (hardware/README.md). Fallback local până apare în api/client.ts.
async function sendZoneSighting(apiKey: string, body: { fan_name: string; zone: string }): Promise<void> {
  const res = await fetch('/rest/v1/zone_sightings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: apiKey },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new ApiError(res.status, data.detail ?? 'Ceva n-a mers. Încearcă din nou.')
  }
}

function readKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return 'Cheia porții nu e bună.'
    if (e.status === 404) return 'Poarta nu e pornită pe server (lipsește GATE_API_KEY sau ruta nu e gata încă).'
    if (e.status === 429) return 'Prea multe cereri. Mai încearcă peste câteva secunde.'
    return e.message
  }
  return 'Serverul nu răspunde. Verifică conexiunea.'
}

export default function GateSimulator() {
  const [apiKey, setApiKey] = useState(readKey)
  const [fanName, setFanName] = useState('Andrei')
  const [busy, setBusy] = useState<SentKind | null>(null)
  const [zone, setZone] = useState(ZONES[0].id)
  const [sent, setSent] = useState<Sent[]>([])

  function updateKey(value: string) {
    setApiKey(value)
    try {
      if (value) sessionStorage.setItem(KEY_STORAGE, value)
      else sessionStorage.removeItem(KEY_STORAGE)
    } catch {
      /* fila privată fără sessionStorage: cheia rămâne doar în memorie */
    }
  }

  async function send(event: GateEventKind) {
    const body = {
      event,
      fan_name: event === 'trecere_fara_scanare' ? 'necunoscut' : fanName.trim(),
      gate: event === 'iesit' ? EXIT_GATE : ENTRY_GATE,
    }
    setBusy(event)
    let ok = true
    let message = 'Trimis'
    try {
      await sendGateEvent(apiKey.trim(), body)
    } catch (e) {
      ok = false
      message = errorMessage(e)
    } finally {
      setBusy(null)
    }
    const at = new Date().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setSent((list) => [{ id: Date.now(), at, ok, message, ...body }, ...list].slice(0, 10))
  }

  async function sendZone() {
    const body = { fan_name: fanName.trim(), zone }
    setBusy('zona')
    let ok = true
    let message = 'Trimis'
    try {
      await sendZoneSighting(apiKey.trim(), body)
    } catch (e) {
      ok = false
      message = errorMessage(e)
    } finally {
      setBusy(null)
    }
    const at = new Date().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    const gate = ZONES.find((z) => z.id === zone)?.name ?? zone
    setSent((list) => [{ id: Date.now(), at, ok, message, event: 'zona' as const, fan_name: body.fan_name, gate }, ...list].slice(0, 10))
  }

  const noKey = apiKey.trim() === ''
  const noName = fanName.trim() === ''

  return (
    <Card as="section" aria-labelledby="gate-sim-title" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="gate-sim-title" className="text-xl font-bold text-ink">
          Simulatorul porții
        </h2>
        <p className="text-sm text-muted">
          Intrarea și alerta pleacă de la „{ENTRY_GATE}”, ieșirea de la „{EXIT_GATE}”, ca pe placă.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Cheia porții"
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => updateKey(e.target.value)}
          hint="Rămâne doar în fila asta și dispare când o închizi."
        />
        <Input
          label="Numele de pe brățară"
          value={fanName}
          onChange={(e) => setFanName(e.target.value)}
          hint="Trebuie să fie numele din FANS de pe plăci (de exemplu Andrei)."
        />
      </div>

      {noKey && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <KeyRound aria-hidden="true" className="size-4" /> Scrie cheia porții ca să poți trimite.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Button
          size="lg"
          icon={<DoorOpen aria-hidden="true" className="size-5" />}
          loading={busy === 'intrat'}
          disabled={noKey || noName || busy !== null}
          onClick={() => send('intrat')}
        >
          {LABELS.intrat}
        </Button>
        <Button
          size="lg"
          variant="secondary"
          icon={<DoorClosed aria-hidden="true" className="size-5" />}
          loading={busy === 'iesit'}
          disabled={noKey || noName || busy !== null}
          onClick={() => send('iesit')}
        >
          {LABELS.iesit}
        </Button>
        <Button
          size="lg"
          variant="danger"
          icon={<Siren aria-hidden="true" className="size-5" />}
          loading={busy === 'trecere_fara_scanare'}
          disabled={noKey || busy !== null}
          onClick={() => send('trecere_fara_scanare')}
        >
          {LABELS.trecere_fara_scanare}
        </Button>
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium text-ink">
          Punct de zonă
          <select
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className="rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-ink"
          >
            {ZONES.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </label>
        <Button
          size="lg"
          variant="secondary"
          icon={<Radar aria-hidden="true" className="size-5" />}
          loading={busy === 'zona'}
          disabled={noKey || noName || busy !== null}
          onClick={() => void sendZone()}
        >
          Văzut aici
        </Button>
      </div>
      <p className="-mt-3 text-xs text-muted">
        Ca o placă pusă în zonă: prietenii și familia care îi pot vedea locul află că {fanName.trim() || 'fanul'} e acolo.
      </p>

      <div aria-live="polite">
        {sent.length > 0 && (
          <ol className="flex flex-col divide-y divide-line">
            {sent.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className="tabular-nums text-muted">{s.at}</span>
                <span className="font-semibold text-ink">{LABELS[s.event]}</span>
                <span className="text-muted">
                  {s.fan_name} · {s.gate}
                </span>
                <Badge tone={s.ok ? 'success' : 'danger'} className="ml-auto">
                  {s.message}
                </Badge>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  )
}
