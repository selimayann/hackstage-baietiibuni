// Owner: Petru. Ecranul standului (#164): vânzătorul alege produsul, fanul apropie brățara, ecranul arată mare
// ✓ „Andrei · rămas 32 lei” sau ✕ „Doar 18+”. Plata o face serverul (#163, Ayan): POST /api/wallet/band-pay,
// cu aceeași cheie ca poarta. Fără cititor, „Simulează brățara” trimite numele fanului în loc de UID.
import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, CreditCard, Nfc, XCircle } from 'lucide-react'
import { ApiError, getWalletMenu } from '../../api/client'
import type { WalletMenuItem } from '../../api/types'
import { Badge, Button, Card } from '../../components/ui'

const KEY_STORAGE = 'gate_api_key' // aceeași cheie ca în simulatorul porții, doar în sessionStorage
const DEMO_FANS = ['Andrei', 'Maria', 'Ioana']
const RESULT_MS = 6000

type BandPayBody = { rfid_uid?: string; fan_name?: string; sku: string; qty: number; stand: string }
type BandPayResult = { ok: boolean; name?: string; balance?: number; reason?: string }

// Fallback local până apare bandPay în api/client.ts (#163)
async function bandPay(apiKey: string, body: BandPayBody): Promise<BandPayResult> {
  const res = await fetch('/api/wallet/band-pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: apiKey },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (res.ok) return data as BandPayResult
  // un refuz al regulilor (sold, 18+) poate veni și ca 4xx cu mesaj: îl arătăm ca refuz, nu ca eroare
  if ((res.status === 400 || res.status === 402 || res.status === 403) && typeof data.detail === 'string')
    return { ok: false, reason: data.detail }
  throw new ApiError(res.status, typeof data.detail === 'string' ? data.detail : 'Ceva n-a mers.')
}

function readKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}

function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return 'Cheia porții nu e bună. Pune-o în simulatorul de mai sus.'
    if (e.status === 404) return 'Plata cu brățara nu e încă pornită pe server.'
    if (e.status === 429) return 'Prea multe plăți deodată. Mai încearcă peste câteva secunde.'
    return e.message
  }
  return 'Serverul nu răspunde. Verifică conexiunea.'
}

const lei = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)} lei`

export default function StandPanel() {
  const [menu, setMenu] = useState<WalletMenuItem[] | null>(null)
  const [menuError, setMenuError] = useState(false)
  const [sku, setSku] = useState<string | null>(null)
  const [paying, setPaying] = useState<string | null>(null)
  const [result, setResult] = useState<(BandPayResult & { fan: string }) | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getWalletMenu()
      .then((m) => alive && setMenu(m))
      .catch(() => alive && setMenuError(true))
    return () => {
      alive = false
    }
  }, [])

  // rezultatul stă mare pe ecran câteva secunde, apoi standul e gata de următorul client
  useEffect(() => {
    if (!result) return
    const id = window.setTimeout(() => setResult(null), RESULT_MS)
    return () => window.clearTimeout(id)
  }, [result])

  const item = useMemo(() => menu?.find((m) => m.sku === sku) ?? null, [menu, sku])
  const stands = useMemo(() => [...new Set((menu ?? []).map((m) => m.vendor))], [menu])

  async function pay(fan: string) {
    if (!item) return
    const key = readKey()
    if (!key) {
      setError('Pune cheia porții în simulatorul de mai sus, apoi apropie brățara.')
      return
    }
    setPaying(fan)
    setError(null)
    setResult(null)
    try {
      const r = await bandPay(key, { fan_name: fan, sku: item.sku, qty: 1, stand: item.vendor })
      setResult({ ...r, fan })
    } catch (e) {
      setError(errorText(e))
    } finally {
      setPaying(null)
    }
  }

  return (
    <Card as="section" aria-labelledby="stand-title" className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <CreditCard aria-hidden="true" className="mt-1 size-6 shrink-0 text-primary" />
        <div>
          <h2 id="stand-title" className="text-xl font-bold text-ink">
            Standul: plata cu brățara
          </h2>
          <p className="text-sm text-muted">
            Alegi produsul, clientul apropie brățara. Banii vin din portofelul lui, pus de el sau de părinte, iar băutura
            cu alcool e refuzată pentru minori.
          </p>
        </div>
      </div>

      {menuError ? (
        <p className="text-sm text-danger">Nu am putut încărca meniul. Reîncarcă pagina.</p>
      ) : !menu ? (
        <p className="text-sm text-muted">Se încarcă meniul…</p>
      ) : (
        <div className="flex flex-col gap-4">
          {stands.map((stand) => (
            <fieldset key={stand} className="flex flex-col gap-2">
              <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{stand}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {menu
                  .filter((m) => m.vendor === stand)
                  .map((m) => (
                    <button
                      key={m.sku}
                      type="button"
                      aria-pressed={sku === m.sku}
                      onClick={() => {
                        setSku(m.sku)
                        setResult(null)
                        setError(null)
                      }}
                      className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none ${
                        sku === m.sku ? 'border-primary bg-primary/10' : 'border-line-strong hover:bg-subtle'
                      }`}
                    >
                      <span className="font-semibold text-ink">{m.name}</span>
                      <span className="flex items-center gap-2 text-muted">
                        {lei(m.price)}
                        {m.adults_only && <Badge tone="warning">18+</Badge>}
                      </span>
                    </button>
                  ))}
              </div>
            </fieldset>
          ))}
        </div>
      )}

      <div
        aria-live="polite"
        className={`flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl p-6 text-center ${
          result ? (result.ok ? 'bg-success-soft' : 'bg-danger-soft') : 'bg-subtle'
        }`}
      >
        {result ? (
          result.ok ? (
            <>
              <CheckCircle2 aria-hidden="true" className="size-14 text-success" />
              <p className="text-2xl font-bold text-ink">
                {result.name ?? result.fan}
                {typeof result.balance === 'number' && ` · rămas ${lei(result.balance)}`}
              </p>
              <p className="text-sm text-muted">Plătit: {item?.name}</p>
            </>
          ) : (
            <>
              <XCircle aria-hidden="true" className="size-14 text-danger" />
              <p className="text-2xl font-bold text-ink">{result.reason ?? 'Plată refuzată'}</p>
              <p className="text-sm text-muted">{result.name ?? result.fan}</p>
            </>
          )
        ) : item ? (
          <>
            <Nfc aria-hidden="true" className="size-12 animate-pulse text-primary motion-reduce:animate-none" />
            <p className="text-2xl font-bold text-ink">Apropie brățara</p>
            <p className="text-sm text-muted">
              {item.name} · {lei(item.price)}
            </p>
          </>
        ) : (
          <p className="text-muted">Alege un produs din meniu.</p>
        )}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted">Fără cititor: simulează brățara</p>
        <div className="flex flex-wrap gap-2">
          {DEMO_FANS.map((fan) => (
            <Button
              key={fan}
              variant="secondary"
              disabled={!item || paying !== null}
              loading={paying === fan}
              onClick={() => void pay(fan)}
            >
              Brățara lui {fan}
            </Button>
          ))}
        </div>
      </div>
    </Card>
  )
}
