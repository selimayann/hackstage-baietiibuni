// Owner: Alex (issue #225, preluat de la Petru cu acordul echipei). Scanerul de bilete de la poartă.
// Personalul lipește sau scanează QR-ul (cu cititorul, care tastează și apasă Enter, sau cu camera telefonului).
// Biletul legat de telefon intră doar cu QR-ul viu `VALURI2.<COD>.<secunde>.<semnătură>` (20 de secunde);
// o captură de ecran sau QR-ul de pe alt telefon sunt refuzate, iar organizatorul primește alerta.
// Contract: docs/API_CONTRACT.md, „Biletul legat de telefon”.
import { Camera, CameraOff, CheckCircle2, ScanLine, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError, staffCheckin } from '../../api/client'
import { Button, Card, Input } from '../../components/ui'

const KEY_STORAGE = 'gate_api_key' // aceeași cheie ca simulatorul porții și standul, doar în sessionStorage
const GATE_STORAGE = 'gate_name'
const RESULT_MS = 6000
const QR_INPUT_ID = 'ticket-scanner-qr'

type Result = { ok: true; name: string; detail: string } | { ok: false; text: string }

/** BarcodeDetector: există în Chrome pe Android și pe desktop, nu în toate browserele. */
type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> }
const detectorCtor = () =>
  (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector ?? null

function readStore(k: string, fallback = ''): string {
  try {
    return sessionStorage.getItem(k) ?? fallback
  } catch {
    return fallback
  }
}
function writeStore(k: string, v: string) {
  try {
    sessionStorage.setItem(k, v)
  } catch {
    /* fără sessionStorage: valoarea rămâne doar în pagină */
  }
}

/** Codul biletului e a doua bucată din QR, la ambele formate (`VALURI1.<COD>…` și `VALURI2.<COD>…`). */
function codeOf(qr: string): string | null {
  const parts = qr.trim().split('.')
  return parts.length >= 2 && /^VALURI\d$/i.test(parts[0]) && parts[1] ? parts[1] : null
}

function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403) return 'Cheia personalului nu e bună. Verifică cheia porții.'
    if (e.status === 404) return 'Biletul nu există.'
    if (e.status === 429) return 'Prea multe scanări deodată. Mai încearcă peste câteva secunde.'
    return e.message
  }
  return 'Serverul nu răspunde. Verifică conexiunea.'
}

export default function TicketScanner() {
  const [key, setKey] = useState(() => readStore(KEY_STORAGE))
  const [gate, setGate] = useState(() => readStore(GATE_STORAGE, 'Poarta 1'))
  const [qr, setQr] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [camera, setCamera] = useState(false)
  const [camError, setCamError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const busyRef = useRef(false)
  const canCamera = typeof window !== 'undefined' && detectorCtor() !== null && !!navigator.mediaDevices?.getUserMedia

  // rezultatul stă mare pe ecran câteva secunde, apoi poarta e gata de următorul om
  useEffect(() => {
    if (!result) return
    const id = window.setTimeout(() => setResult(null), RESULT_MS)
    return () => window.clearTimeout(id)
  }, [result])

  const scan = useCallback(
    async (raw: string) => {
      const value = raw.trim()
      if (!value || busyRef.current) return
      const code = codeOf(value)
      if (!code) return setResult({ ok: false, text: 'Nu e un bilet WAVEZ. QR-ul trebuie să înceapă cu VALURI1 sau VALURI2.' })
      if (!key.trim()) return setResult({ ok: false, text: 'Pune cheia personalului (cheia porții) mai sus.' })
      busyRef.current = true
      setBusy(true)
      setResult(null)
      try {
        const t = await staffCheckin(code, value, key.trim(), gate.trim() || undefined)
        setResult({
          ok: true,
          name: t.holder_name || 'bilet fără nume',
          detail: [t.product_name, t.event_title].filter(Boolean).join(' · '),
        })
      } catch (e) {
        setResult({ ok: false, text: errorText(e) })
      } finally {
        busyRef.current = false
        setBusy(false)
        setQr('')
        // cititorul de la poartă tastează în câmp: focusul rămâne acolo pentru următorul bilet
        document.getElementById(QR_INPUT_ID)?.focus()
      }
    },
    [key, gate],
  )

  // camera: citim QR-ul cu BarcodeDetector de câteva ori pe secundă; după un cod, pauză cât stă rezultatul pe ecran
  useEffect(() => {
    if (!camera) return
    const Ctor = detectorCtor()
    if (!Ctor) return
    const detector = new Ctor({ formats: ['qr_code'] })
    let stream: MediaStream | null = null
    let stopped = false
    let last = ''
    let lastAt = 0
    let timer = 0
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop())
        stream = s
        const v = videoRef.current
        if (!v) return
        v.srcObject = s
        void v.play()
        const tick = async () => {
          if (stopped) return
          try {
            if (v.readyState >= 2 && !busyRef.current) {
              const [hit] = await detector.detect(v)
              const now = Date.now()
              // același cod citit de mai multe ori la rând nu se trimite de două ori
              if (hit?.rawValue && (hit.rawValue !== last || now - lastAt > RESULT_MS)) {
                last = hit.rawValue
                lastAt = now
                void scan(hit.rawValue)
              }
            }
          } catch {
            /* un cadru necitit: încercăm la următorul */
          }
          timer = window.setTimeout(() => void tick(), 300)
        }
        void tick()
      })
      .catch(() => {
        setCamError('Nu am primit acces la cameră. Lipește codul sau folosește cititorul.')
        setCamera(false)
      })
    return () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [camera, scan])

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void scan(qr)
  }

  return (
    <Card as="section" aria-labelledby="scan-h" className="space-y-4">
      <div>
        <h2 id="scan-h" className="flex items-center gap-2 text-2xl text-ink">
          <ScanLine className="size-5 text-primary" aria-hidden /> Scanează bilet
        </h2>
        <p className="mt-1 text-sm text-muted">
          Biletul activat pe telefon intră doar cu codul viu, care se schimbă la câteva secunde. O captură de ecran e refuzată, iar organizatorul primește alerta.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Cheia personalului"
          type="password"
          autoComplete="off"
          hint="merge și cheia porții"
          value={key}
          onChange={(e) => {
            setKey(e.target.value)
            writeStore(KEY_STORAGE, e.target.value)
          }}
        />
        <Input
          label="Poarta"
          value={gate}
          hint="apare în alerta organizatorului"
          onChange={(e) => {
            setGate(e.target.value)
            writeStore(GATE_STORAGE, e.target.value)
          }}
        />
      </div>

      <form onSubmit={onSubmit} noValidate className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input
            id={QR_INPUT_ID}
            label="Codul din QR"
            placeholder="VALURI2.…"
            autoComplete="off"
            spellCheck={false}
            value={qr}
            onChange={(e) => setQr(e.target.value)}
          />
        </div>
        <Button type="submit" loading={busy} disabled={!qr.trim()}>
          Verifică
        </Button>
      </form>

      {canCamera && (
        <div className="space-y-2">
          <Button
            variant="secondary"
            onClick={() => {
              setCamError(null)
              setCamera((c) => !c)
            }}
            icon={camera ? <CameraOff className="size-4" aria-hidden /> : <Camera className="size-4" aria-hidden />}
          >
            {camera ? 'Oprește camera' : 'Scanează cu camera'}
          </Button>
          {camera && <video ref={videoRef} muted playsInline className="aspect-square w-full max-w-sm rounded-2xl bg-black object-cover" aria-label="Camera scanerului" />}
        </div>
      )}
      {camError && <p className="text-sm text-muted">{camError}</p>}

      <div aria-live="assertive" role="status">
        {result &&
          (result.ok ? (
            <div className="flex items-center gap-4 rounded-3xl bg-success-soft p-5 text-success ring-2 ring-inset ring-success">
              <CheckCircle2 className="size-12 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="text-3xl font-extrabold">Intră: {result.name}</p>
                {result.detail && <p className="text-sm font-medium">{result.detail}</p>}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-4 rounded-3xl bg-danger-soft p-5 text-danger ring-2 ring-inset ring-danger">
              <XCircle className="size-12 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="text-3xl font-extrabold">Oprit</p>
                <p className="text-base font-semibold">{result.text}</p>
              </div>
            </div>
          ))}
      </div>
    </Card>
  )
}
