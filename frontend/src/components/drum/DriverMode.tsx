// Owner: Robert. Modul șofer: alege cursa de azi, o pornește, iar telefonul trimite GPS-ul la 5 secunde (ecranul
// rămâne aprins cât merge cursa) și scanează QR-urile la urcare (camera, cu BarcodeDetector, sau codul scris).
// Rolul `driver` vine de la Ayan (#276); până atunci îl poate folosi organizatorul.
import { Camera, CameraOff, CheckCircle2, MapPinned, ScanLine, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { Button, Input, Select } from '../ui'
import { getMyBus as getDriverBus, type BusView } from '../../api/staff'
import BusSeatMap from '../account/BusSeatMap'
import {
  driverFinish, driverPosition, driverScan, driverStart, getDepartures, getDriver, hhmm,
  LEVEL_COLOR, LEVEL_LABEL,
  type BusBooking, type BusLines, type BusOccupancy, type BusRun, type Departure, type ScanResult,
} from './busApi'
import { serviceDay } from './day'

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> }
const detectorCtor = () =>
  (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector ?? null
const SEND_EVERY_MS = 5000
// peste 10 km/h autobuzul e în mers: scanarea se blochează (telefonul nu se folosește la volan)
const MOVING_MS = 10 / 3.6
const toRad = Math.PI / 180
const metersBetween = (a: GeolocationCoordinates, b: GeolocationCoordinates) => {
  const x = (b.longitude - a.longitude) * toRad * Math.cos(((a.latitude + b.latitude) / 2) * toRad)
  const y = (b.latitude - a.latitude) * toRad
  return 6371000 * Math.hypot(x, y)
}

export default function DriverMode({ lines }: { lines: BusLines }) {
  const [run, setRun] = useState<BusRun | null>(null)
  const [passengers, setPassengers] = useState<BusBooking[]>([])
  // cât e de plin fiecare autobuz al cursei: scaune rezervate, în picioare, nerezervați urcați
  const [occupancy, setOccupancy] = useState<(BusOccupancy & { bus: number })[]>([])
  const [line, setLine] = useState(lines.lines[0].slug)
  const [direction, setDirection] = useState<'to' | 'back'>('to')
  const [deps, setDeps] = useState<Departure[]>([])
  const [gps, setGps] = useState<string | null>(null)
  const [result, setResult] = useState<ScanResult | null>(null)
  const [code, setCode] = useState('')
  const [camera, setCamera] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const lastSent = useRef(0)
  // în mers: după viteza dată de GPS sau, dacă lipsește, după distanța dintre ultimele două poziții
  const [moving, setMoving] = useState(false)
  const movingRef = useRef(false)
  const lastFix = useRef<GeolocationPosition | null>(null)
  // după o scanare bună: schița autobuzului (Ayan) cu locul celui care a urcat
  const [seatView, setSeatView] = useState<{ view: BusView; seat: number | null } | null>(null)

  const refresh = useCallback(
    () => getDriver().then((d) => { setRun(d.run); setPassengers(d.passengers); setOccupancy(d.occupancy ?? []) }).catch(() => {}),
    [],
  )
  useEffect(() => {
    void refresh()
  }, [refresh])

  // plecările de azi ale liniei, din prima stație (spre festival) sau din festival (înapoi)
  useEffect(() => {
    if (run) return
    const ln = lines.lines.find((l) => l.slug === line)!
    const stop = direction === 'to' ? ln.stops[0].slug : ln.stops[ln.stops.length - 1].slug
    getDepartures(line, stop, direction, serviceDay()).then((d) => setDeps(d.departures)).catch(() => setDeps([]))
  }, [line, direction, run, lines])

  // GPS-ul, cât merge cursa; ecranul rămâne aprins (altfel browserul oprește locația)
  useEffect(() => {
    if (!run || !navigator.geolocation) return
    let lock: { release: () => Promise<void> } | null = null
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
    wl?.request('screen').then((l) => (lock = l)).catch(() => {})
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const prev = lastFix.current
        let speed = p.coords.speed
        if ((speed === null || Number.isNaN(speed)) && prev) {
          const dt = (p.timestamp - prev.timestamp) / 1000
          speed = dt > 0 ? metersBetween(prev.coords, p.coords) / dt : null
        }
        lastFix.current = p
        if (speed !== null && !Number.isNaN(speed)) {
          movingRef.current = speed > MOVING_MS
          setMoving(speed > MOVING_MS)
        }
        const now = Date.now()
        if (now - lastSent.current < SEND_EVERY_MS) return
        lastSent.current = now
        driverPosition({ lat: p.coords.latitude, lng: p.coords.longitude, heading: p.coords.heading, speed: p.coords.speed })
          .then(() => setGps(`Locația trimisă la ${new Date().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`))
          .catch((e) => setGps(e instanceof ApiError ? e.message : 'Locația nu s-a trimis. Reîncerc.'))
      },
      () => setGps('Telefonul nu dă locația: dă-i voie din bara browserului.'),
      { enableHighAccuracy: true, maximumAge: 4000 },
    )
    return () => {
      navigator.geolocation.clearWatch(id)
      void lock?.release().catch(() => {})
    }
  }, [run])

  const scan = useCallback(
    async (token: string) => {
      if (!token.trim() || movingRef.current) return
      try {
        const r = await driverScan(token.trim())
        setResult(r)
        navigator.vibrate?.(r.ok ? 60 : [80, 60, 80])
        void refresh()
        if (r.ok && r.booking) {
          const seat = r.booking.kind === 'reserved' ? r.booking.seat : null
          getDriverBus(r.booking.bus ?? 1).then((view) => setSeatView({ view, seat })).catch(() => setSeatView(null))
        } else setSeatView(null)
      } catch (e) {
        setResult({ ok: false, reason: e instanceof ApiError ? e.message : 'Serverul nu răspunde.' })
      }
    },
    [refresh],
  )

  // camera: citește QR-ul de câteva ori pe secundă; după un cod, pauză cât stă rezultatul pe ecran
  useEffect(() => {
    const Ctor = detectorCtor()
    if (!camera || !Ctor) return
    let stream: MediaStream | null = null
    let stop = false
    let pause = 0
    const detector = new Ctor({ formats: ['qr_code'] })
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(async (s) => {
      stream = s
      if (videoRef.current) {
        videoRef.current.srcObject = s
        await videoRef.current.play().catch(() => {})
      }
      const loop = async () => {
        if (stop) return
        if (Date.now() > pause && !movingRef.current && videoRef.current?.readyState === 4) {
          const found = await detector.detect(videoRef.current).catch(() => [])
          if (found[0]?.rawValue) {
            pause = Date.now() + 2500
            void scan(found[0].rawValue)
          }
        }
        window.setTimeout(loop, 250)
      }
      void loop()
    }).catch(() => setCamera(false))
    return () => {
      stop = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [camera, scan])

  if (!run)
    return (
      <section aria-labelledby="sofer" className="flex flex-col gap-3 rounded-2xl border border-dashed border-line-strong p-4">
        <h2 id="sofer" className="font-display text-2xl text-ink">Modul șofer</h2>
        <p className="text-sm text-muted">Alege cursa pe care o faci acum. Pornită, telefonul își trimite locația și scanezi biletele la urcare.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Linia" value={line} onChange={(e) => setLine(e.target.value)} options={lines.lines.map((l) => ({ value: l.slug, label: l.name }))} />
          <Select label="Sensul" value={direction} onChange={(e) => setDirection(e.target.value as 'to' | 'back')}
            options={[{ value: 'to', label: 'Spre festival' }, { value: 'back', label: 'Înapoi de la festival' }]} />
        </div>
        <div className="flex flex-wrap gap-2">
          {deps.slice(0, 12).map((d) => (
            <Button key={d.id} size="sm" variant="secondary" onClick={() => driverStart(d.id).then(refresh)}>
              Pornesc cursa de la {hhmm(d.departs_at)}
            </Button>
          ))}
          {!deps.length && <p className="text-sm text-faint">Nu mai sunt plecări azi pe linia asta.</p>}
        </div>
      </section>
    )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void scan(code)
    setCode('')
  }
  const canCamera = detectorCtor() !== null && !!navigator.mediaDevices?.getUserMedia

  return (
    <section aria-labelledby="sofer" className="flex flex-col gap-4 rounded-2xl border border-primary/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sofer" className="font-display text-2xl text-ink">
          {run.line_name}, {hhmm(run.departs_at)} · {run.direction === 'to' ? 'spre festival' : 'înapoi'}
        </h2>
        <Button size="sm" variant="danger" onClick={() => driverFinish().then(() => { setCamera(false); setResult(null); void refresh() })}>Am ajuns</Button>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted"><MapPinned className="size-4" aria-hidden="true" />{gps ?? 'Aștept locația telefonului…'}</p>

      {result && (
        <div role="status" className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-lg font-semibold ${result.ok ? 'bg-success/15 text-success' : 'bg-danger-soft text-danger'}`}>
          {result.ok ? <CheckCircle2 className="size-7 shrink-0" aria-hidden="true" /> : <XCircle className="size-7 shrink-0" aria-hidden="true" />}
          {result.reason}
        </div>
      )}
      {seatView && (
        <div className="rounded-2xl bg-surface p-3">
          <p className="mb-2 text-center text-sm font-semibold text-ink">
            {seatView.seat ? `Locul ${seatView.seat}, pe schiță` : 'Pe schiță: cine a urcat până acum'}
          </p>
          <BusSeatMap key={`${seatView.seat}-${seatView.view.on_board}`} view={seatView.view} highlight={seatView.seat} />
        </div>
      )}
      {moving && (
        <p role="alert" className="rounded-2xl bg-warning-soft px-4 py-3 text-lg font-semibold text-warning">
          Autobuzul e în mers. Oprește ca să scanezi.
        </p>
      )}
      {camera && !moving && <video ref={videoRef} muted playsInline className="aspect-video w-full rounded-2xl bg-black object-cover" />}
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1"><Input label="Codul din QR" value={code} onChange={(e) => setCode(e.target.value)} placeholder="WZB.…" disabled={moving} /></div>
        <Button type="submit" disabled={moving} icon={<ScanLine className="size-4" aria-hidden="true" />}>Verifică</Button>
        {canCamera && (
          <Button type="button" variant="secondary" onClick={() => setCamera((c) => !c)}
            icon={camera ? <CameraOff className="size-4" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}>
            {camera ? 'Oprește camera' : 'Scanează cu camera'}
          </Button>
        )}
      </form>

      {occupancy.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="Cât e de plin autobuzul">
          {occupancy.map((o) => (
            <li key={o.bus} className="rounded-2xl bg-surface p-3 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-ink">{occupancy.length > 1 ? `Autobuzul ${o.bus}` : 'Autobuzul tău'}</span>
                <span style={{ color: LEVEL_COLOR[o.level] }} className="font-semibold">{LEVEL_LABEL[o.level]}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="meter" aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.round(o.share * 100)} aria-label="Locuri vândute">
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, o.share * 100)}%`, background: LEVEL_COLOR[o.level] }} />
              </div>
              <p className="mt-2 text-muted">
                {o.reserved}/{o.reserved_total} scaune rezervate · {o.standing}/{o.standing_total} în picioare
                {o.free_on_board ? ` · ${o.free_on_board} urcați cu nerezervat` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}

      <div>
        <h3 className="mb-2 font-semibold text-ink">Pasageri cu loc pe cursa asta ({passengers.length})</h3>
        <ul className="grid gap-1 text-sm">
          {passengers.map((p) => (
            <li key={p.code} className="flex justify-between rounded-xl bg-surface px-3 py-2">
              <span>{p.seat ? `Autobuzul ${p.bus}, locul ${p.seat}` : 'În picioare'} · {p.stop_name}{p.at ? `, ${hhmm(p.at)}` : ''}</span>
              <span className={p.status === 'used' ? 'text-success' : 'text-faint'}>{p.status === 'used' ? 'urcat' : 'așteaptă'}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
