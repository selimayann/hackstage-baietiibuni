// Owner: Robert. Tab-ul „Autobuze” din /drum: harta cu autobuzele care merg acum, plecările din stația ta (la
// 30 de minute, mai dese și cu mai multe autobuze la orele aglomerate), rezervarea (scaun rezervat la preț
// dublu, nerezervat, în picioare la jumătate), biletele mele cu QR și, pentru șofer, modul șofer.
// Serverul: backend/app/buses (#276). Prețurile depind de stație (distanța până la festival).
import { ArrowRightLeft, Bus } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../state/AuthContext'
import BookDialog from '../../components/drum/BookDialog'
import DriverMode from '../../components/drum/DriverMode'
import MyBusTickets from '../../components/drum/MyBusTickets'
import {
  getBusLines, getDepartures, getMyBus, hhmm,
  type BusBooking, type BusDirection, type BusKind, type BusLines, type Departure, type Departures,
} from '../../components/drum/busApi'
import { serviceDay } from '../../components/drum/day'
import { Button, Input, PageSpinner, Select } from '../../components/ui'

const BusMap = lazy(() => import('../../components/drum/BusMap'))
const nextDay = (d: string) => new Date(new Date(`${d}T12:00:00Z`).getTime() + 86400_000).toISOString().slice(0, 10)

export default function Buses() {
  const { user } = useAuth()
  // Helios (book_bus) trimite aici rezervarea completată: ?linie=&statie=&sens=&zi=&cursa=&fel=
  const [params, setParams] = useSearchParams()
  const [lines, setLines] = useState<BusLines | null>(null)
  const [direction, setDirection] = useState<BusDirection>(params.get('sens') === 'back' ? 'back' : 'to')
  const [line, setLine] = useState(params.get('linie') ?? 'nord')
  const [stop, setStop] = useState(params.get('statie') ?? 'constanta')
  const [day, setDay] = useState(() => params.get('zi') ?? serviceDay())
  const [kindWanted, setKindWanted] = useState<BusKind | null>((params.get('fel') as BusKind | null) ?? null)
  const [info, setInfo] = useState<Departures | null>(null)
  const [picked, setPicked] = useState<Departure | null>(null)
  const [booking, setBooking] = useState(false)
  const [mine, setMine] = useState<BusBooking[]>([])
  const [done, setDone] = useState<BusBooking | null>(null)

  useEffect(() => {
    getBusLines().then(setLines).catch(() => {})
  }, [])
  const loadMine = useCallback(() => {
    if (user) getMyBus().then(setMine).catch(() => {})
  }, [user])
  useEffect(() => {
    loadMine()
    const t = window.setInterval(loadMine, 30000) // „ajunge în X minute” se schimbă
    return () => window.clearInterval(t)
  }, [loadMine])
  useEffect(() => {
    getDepartures(line, stop, direction, day).then(setInfo).catch(() => setInfo(null))
  }, [line, stop, direction, day, done])

  // rezervarea pregătită de Helios: se deschide singură când au venit plecările, o singură dată
  useEffect(() => {
    if (!info || !params.get('fel')) return
    const cursa = params.get('cursa')
    const dep = cursa ? info.departures.find((d) => d.id === cursa) ?? null : null
    if (cursa && !dep) return
    setPicked(dep)
    setBooking(true)
    setParams({ tab: 'autobuze' }, { replace: true })
  }, [info, params, setParams])

  const ln = lines?.lines.find((l) => l.slug === line)
  const stopName = ln?.stops.find((s) => s.slug === stop)?.name ?? stop
  const driver = user?.role === 'organizer' || (user?.role as string | undefined) === 'driver'
  // autobuzul meu care vine în următoarele 2 ore (mai devreme, minutele nu spun nimic)
  const nextMine = useMemo(() => mine.find((b) => b.status === 'paid' && b.eta && b.eta.minutes <= 120), [mine])

  if (!lines) return <PageSpinner />

  const changeLine = (slug: string) => {
    setLine(slug)
    setStop(lines.lines.find((l) => l.slug === slug)!.stops[0].slug)
  }
  const open = (d: Departure | null) => {
    setKindWanted(null)
    setPicked(d)
    setBooking(true)
  }

  return (
    <div className="flex flex-col gap-8">
      {/* pe PC: harta pătrată în stânga (rămâne pe loc când derulezi), plecările în dreapta */}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-20">
        <Suspense fallback={<div className="aspect-square w-full rounded-2xl bg-surface" />}>
          <BusMap lines={lines} line={line} stop={stop} runId={nextMine?.run_id} />
        </Suspense>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
      {nextMine?.eta && (
        <p role="status" className="rounded-2xl bg-warning-soft px-4 py-3 text-ink">
          Autobuzul tău spre {nextMine.direction === 'to' ? 'festival' : nextMine.stop_name} ajunge la {nextMine.stop_name}{' '}
          {nextMine.eta.minutes === 0 ? 'acum' : `în ${nextMine.eta.minutes} minute`}, la {hhmm(nextMine.eta.at)}.
        </p>
      )}

      {done && (
        <p role="status" className="rounded-2xl bg-success/15 px-4 py-3 font-semibold text-success">
          Gata, ai locul{done.seat ? ` ${done.seat}, în autobuzul ${done.bus}` : ''}. Codul QR e mai jos, la biletele tale.
        </p>
      )}

      <section aria-labelledby="plecari" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="plecari" className="font-display text-2xl text-ink">
            {direction === 'to' ? `Din ${stopName} spre NIBIRU` : `De la NIBIRU spre ${stopName}`}
          </h2>
          <Button size="sm" variant="secondary" icon={<ArrowRightLeft className="size-4" aria-hidden="true" />}
            onClick={() => setDirection((d) => (d === 'to' ? 'back' : 'to'))}>
            {direction === 'to' ? 'Vezi întoarcerea' : 'Vezi drumul spre festival'}
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          <Select label="Linia" value={line} onChange={(e) => changeLine(e.target.value)} options={lines.lines.map((l) => ({ value: l.slug, label: l.name }))} />
          <Select label={direction === 'to' ? 'Urci la' : 'Cobori la'} value={stop} onChange={(e) => setStop(e.target.value)}
            options={(ln?.stops ?? []).map((s) => ({ value: s.slug, label: `${s.name} · ${s.minutes} min` }))} />
          <Input label="Ziua" type="date" value={day} min={serviceDay()} max="2027-09-30" onChange={(e) => e.target.value && setDay(e.target.value)} />
        </div>

        {info && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-surface px-3 py-1.5"><strong className="text-ink">{info.prices.reserved} lei</strong> scaun rezervat</span>
              <span className="rounded-full bg-surface px-3 py-1.5"><strong className="text-ink">{info.prices.free} lei</strong> nerezervat</span>
              {info.standing_ok && <span className="rounded-full bg-surface px-3 py-1.5"><strong className="text-ink">{info.prices.standing} lei</strong> în picioare</span>}
              <span className="text-muted">
                {user ? (
                  info.free_left > 0 && <button type="button" onClick={() => open(null)} className="link">Bilet nerezervat, pe orice cursă a zilei</button>
                ) : (
                  <Link to="/autentificare?next=/drum" className="link">Intră în cont ca să rezervi</Link>
                )}
              </span>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {info.departures.map((d) => {
                const extra = d.buses - d.planned_buses
                return (
                  <li key={d.id}>
                    <button type="button" disabled={!user} onClick={() => open(d)}
                      className="flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left transition hover:ring-2 hover:ring-primary/50 disabled:cursor-default disabled:hover:ring-0">
                      <span className="font-display text-2xl text-ink">{hhmm(d.at)}</span>
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="flex items-center gap-1.5 text-ink">
                          <Bus className="size-4" aria-hidden="true" /> {d.buses} {d.buses === 1 ? 'autobuz' : 'autobuze'}
                          {extra > 0 && <span className="rounded-full bg-primary/15 px-2 text-xs font-semibold text-primary">+{extra} suplimentat</span>}
                        </span>
                        <span className="block text-muted">
                          {d.bookable ? `${d.reserved_left} scaune` : 'doar nerezervat'}
                          {info.standing_ok && d.bookable ? ` · ${d.standing_left} în picioare` : ''}
                        </span>
                      </span>
                      <span className="text-xs text-faint">ajunge {hhmm(d.arrives_at)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {!info.departures.length && (
              <div className="flex flex-wrap items-center gap-3 text-muted">
                <p>Nu mai sunt plecări în ziua asta.</p>
                <Button size="sm" variant="secondary" onClick={() => setDay(nextDay(day))}>Vezi plecările de mâine</Button>
              </div>
            )}
          </>
        )}
      </section>
      </div>
      </div>

      {user && <MyBusTickets items={mine} onChange={loadMine} />}
      {driver && <DriverMode lines={lines} />}

      {info && (
        <BookDialog key={`${picked?.id ?? 'liber'}-${booking}`} open={booking} initialKind={kindWanted}
          reservedSeats={lines.bus.reserved_seats} seats={lines.bus.seats} onClose={() => setBooking(false)} dep={picked} info={info} stopName={stopName}
          onBooked={(b) => {
            setBooking(false)
            setDone(b)
            loadMine()
          }} />
      )}
    </div>
  )
}
