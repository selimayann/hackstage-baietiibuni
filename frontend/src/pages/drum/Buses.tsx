// Owner: Robert. Tab-ul „Autobuze” din /drum: harta cu autobuzele care merg acum, plecările din stația ta (la
// 30 de minute, mai dese și cu mai multe autobuze la orele aglomerate), rezervarea (scaun rezervat la preț
// dublu, nerezervat, în picioare la jumătate), biletele mele cu QR și, pentru șofer, modul șofer.
// Serverul: backend/app/buses (#276). Prețurile depind de stație (distanța până la festival).
// Aspectul (Petru): întâi drumul tău (de unde, încotro, ce zi) și următorul autobuz, mare; apoi plecările ca un
// orar de gară, câte un rând pe cursă, cu harta alături (lipită la scroll) pe PC și deasupra orarului pe telefon.
import { ArrowLeftRight, Bus, ChevronRight, Clock } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getFamily } from '../../api/client'
import { useAuth } from '../../state/AuthContext'
import BookDialog from '../../components/drum/BookDialog'
import DriverMode from '../../components/drum/DriverMode'
import MyBusTickets from '../../components/drum/MyBusTickets'
import {
  getBusLines, getDepartures, getMyBus, hhmm,
  type BusBooking, type BusDirection, type BusKind, type BusLines, type Departure, type Departures,
} from '../../components/drum/busApi'
import { serviceDay } from '../../components/drum/day'
import { Button, PageSpinner } from '../../components/ui'

const BusMap = lazy(() => import('../../components/drum/BusMap'))
const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10)
const minutesBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000)
const WEEKDAY = ['dum', 'lun', 'mar', 'mie', 'joi', 'vin', 'sâm']
const dayLabel = (d: string, today: string) => {
  if (d === today) return 'Azi'
  if (d === addDays(today, 1)) return 'Mâine'
  const date = new Date(`${d}T12:00:00Z`)
  return `${WEEKDAY[date.getUTCDay()]} ${date.getUTCDate()}`
}
/** câte plecări arătăm înainte de „toate plecările” */
const FIRST_ROWS = 8

// un câmp de alegere fără chenarul de formular: eticheta mică deasupra, valoarea mare dedesubt
const fieldSelect =
  'w-full cursor-pointer appearance-none truncate bg-transparent pr-6 text-lg font-semibold text-ink outline-none focus-visible:underline'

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
  const [failed, setFailed] = useState(false)
  const [picked, setPicked] = useState<Departure | null>(null)
  const [booking, setBooking] = useState(false)
  const [mine, setMine] = useState<BusBooking[]>([])
  const [all, setAll] = useState(false)
  // din pagina Familie (?pentru=<id copil>): părintele rezervă locul copilului; biletul trece la el după plată
  const [forId, setForId] = useState(() => Number(params.get('pentru')) || null)
  const [forChild, setForChild] = useState<{ id: number; name: string } | null>(null)

  useEffect(() => {
    getBusLines().then(setLines).catch(() => setFailed(true))
  }, [])
  useEffect(() => {
    if (!user || !forId) return
    let alive = true
    getFamily()
      .then((list) => {
        const c = list.find((m) => m.relation === 'child' && m.user_id === forId)
        if (alive) setForChild(c ? { id: c.user_id, name: c.first_name } : null)
      })
      .catch(() => alive && setForChild(null))
    return () => {
      alive = false
    }
  }, [user, forId])
  const bookForMe = () => {
    setForId(null)
    setForChild(null)
    const next = new URLSearchParams(params)
    next.delete('pentru')
    setParams(next, { replace: true })
  }
  const loadMine = useCallback(() => {
    if (user) getMyBus().then(setMine).catch(() => {})
  }, [user])
  useEffect(() => {
    loadMine()
    const t = window.setInterval(loadMine, 30000) // „ajunge în X minute” se schimbă
    return () => window.clearInterval(t)
  }, [loadMine])
  useEffect(() => {
    setAll(false)
    getDepartures(line, stop, direction, day).then(setInfo).catch(() => setInfo(null))
  }, [line, stop, direction, day])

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

  if (failed) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface px-5 py-4 text-muted">
        <p>Orarul autobuzelor nu s-a încărcat.</p>
        <Button size="sm" variant="secondary" onClick={() => { setFailed(false); getBusLines().then(setLines).catch(() => setFailed(true)) }}>
          Încearcă din nou
        </Button>
      </div>
    )
  }
  if (!lines) return <PageSpinner />

  const today = serviceDay()
  const days = [0, 1, 2, 3, 4].map((n) => addDays(today, n))
  const changeLine = (slug: string) => {
    setLine(slug)
    setStop(lines.lines.find((l) => l.slug === slug)!.stops[0].slug)
  }
  const open = (d: Departure | null) => {
    setKindWanted(null)
    setPicked(d)
    setBooking(true)
  }

  const deps = info?.departures ?? []
  const now = Date.now()
  const next = deps.find((d) => new Date(d.at).getTime() > now) ?? null
  const inMin = next ? Math.max(0, Math.round((new Date(next.at).getTime() - now) / 60000)) : 0
  const shown = all ? deps : deps.slice(0, FIRST_ROWS)
  const cheapest = info ? Math.min(info.prices.free, info.prices.reserved, info.standing_ok ? info.prices.standing : Infinity) : 0

  const stopField = (
    <label className="relative block min-w-0 flex-1 rounded-2xl bg-subtle px-4 pt-2.5 pb-3">
      <span className="block text-xs text-muted">{direction === 'to' ? 'Urci la' : 'Cobori la'}</span>
      <select value={stop} onChange={(e) => setStop(e.target.value)} className={fieldSelect}>
        {(ln?.stops ?? []).map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
      </select>
      <ChevronRight aria-hidden="true" className="pointer-events-none absolute right-3 bottom-4 size-4 rotate-90 text-muted" />
    </label>
  )
  const festField = (
    <div className="min-w-0 flex-1 rounded-2xl bg-subtle px-4 pt-2.5 pb-3">
      <span className="block text-xs text-muted">{direction === 'to' ? 'Cobori la' : 'Urci la'}</span>
      <span className="block truncate text-lg font-semibold text-ink">{lines.festival.name}</span>
    </div>
  )

  return (
    <div className="flex flex-col gap-10">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
        {/* harta: pe PC în dreapta, lipită când derulezi orarul; pe telefon deasupra lui */}
        <section aria-label="Autobuzele pe hartă" className="lg:sticky lg:top-20 lg:order-2">
          <Suspense fallback={<div className="h-64 w-full rounded-3xl bg-surface sm:h-80 lg:h-[30rem]" />}>
            <BusMap lines={lines} line={line} stop={stop} runId={nextMine?.run_id} />
          </Suspense>
        </section>
        <div className="flex min-w-0 flex-col gap-6 lg:order-1">
          {forChild && (
            <section aria-label={`Rezervi pentru ${forChild.name}`} role="status"
              className="flex flex-wrap items-center gap-3 rounded-3xl bg-primary/10 px-5 py-4 ring-1 ring-inset ring-primary/40">
              <p className="min-w-0 flex-1 basis-64 text-ink">
                <strong>Rezervi pentru {forChild.name}.</strong>{' '}
                <span className="text-muted">Plătești tu (plată simulată). După plată, biletul ajunge în contul lui, cu QR-ul lui de urcare.</span>
              </p>
              <Button size="sm" variant="ghost" onClick={bookForMe}>Rezervă pentru mine</Button>
            </section>
          )}
          {/* drumul: de unde, încotro, pe ce linie, în ce zi */}
          <section aria-label="Drumul tău" className="flex flex-col gap-3 rounded-3xl bg-surface p-3 sm:p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              {direction === 'to' ? stopField : festField}
              <button type="button" onClick={() => setDirection((d) => (d === 'to' ? 'back' : 'to'))}
                aria-label={direction === 'to' ? 'Schimbă sensul: de la festival spre casă' : 'Schimbă sensul: spre festival'}
                className="grid size-11 shrink-0 place-items-center self-center rounded-full bg-raised text-ink ring-1 ring-line-strong transition hover:bg-subtle active:scale-95 max-sm:rotate-90">
                <ArrowLeftRight className="size-4" aria-hidden="true" />
              </button>
              {direction === 'to' ? festField : stopField}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-1">
              <label className="flex items-center gap-2 text-sm text-muted">
                Linia
                <span className="relative">
                  <select value={line} onChange={(e) => changeLine(e.target.value)}
                    className="cursor-pointer appearance-none rounded-full bg-subtle py-1.5 pr-8 pl-3 text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-focus">
                    {lines.lines.map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}
                  </select>
                  <ChevronRight aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 rotate-90 text-muted" />
                </span>
              </label>
              <div role="radiogroup" aria-label="Ziua" className="flex flex-wrap gap-1.5">
                {days.map((d) => (
                  <button key={d} type="button" role="radio" aria-checked={day === d} onClick={() => setDay(d)}
                    className={`min-h-9 rounded-full px-3.5 text-sm font-semibold transition ${day === d ? 'bg-ink text-canvas' : 'bg-subtle text-muted hover:text-ink'}`}>
                    {dayLabel(d, today)}
                  </button>
                ))}
                <label className={`relative flex min-h-9 items-center rounded-full px-3.5 text-sm font-semibold ${days.includes(day) ? 'bg-subtle text-muted' : 'bg-ink text-canvas'}`}>
                  {days.includes(day) ? 'Altă zi' : dayLabel(day, today)}
                  <input type="date" aria-label="Altă zi" value={day} min={today} max="2027-09-30"
                    onChange={(e) => e.target.value && setDay(e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
              </div>
            </div>
          </section>

          {/* următorul autobuz, mare: cât mai ai și rezervarea dintr-o apăsare */}
          {info && next && day === today && (
            <section aria-label="Următorul autobuz"
              className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary/25 via-surface to-surface p-5 sm:p-6">
              <Bus aria-hidden="true" className="pointer-events-none absolute -top-4 -right-4 size-28 text-primary/10" />
              <p className="flex items-center gap-1.5 text-sm font-semibold text-primary"><Clock className="size-4" aria-hidden="true" />Următorul autobuz</p>
              <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="font-display text-5xl leading-none text-ink tabular-nums sm:text-6xl">
                    {inMin === 0 ? 'acum' : inMin < 60 ? `${inMin} min` : hhmm(next.at)}
                  </p>
                  <p className="mt-2 text-muted">
                    pleacă la <strong className="text-ink tabular-nums">{hhmm(next.at)}</strong> din {direction === 'to' ? stopName : lines.festival.name}
                    {' · '}ajunge la {hhmm(next.arrives_at)}
                    {next.bookable && <> · <span className="text-ink">{next.reserved_left} scaune libere</span></>}
                  </p>
                </div>
                {user ? (
                  <Button onClick={() => open(next)}>Rezervă de la {next.bookable ? cheapest : info.prices.free} lei</Button>
                ) : (
                  <Button variant="secondary" to="/autentificare?next=/drum">Intră în cont ca să rezervi</Button>
                )}
              </div>
            </section>
          )}

          {nextMine?.eta && (
            <p role="status" className="rounded-2xl bg-warning-soft px-4 py-3 text-ink">
              Autobuzul tău spre {nextMine.direction === 'to' ? 'festival' : nextMine.stop_name} ajunge la {nextMine.stop_name}{' '}
              <strong>{nextMine.eta.minutes === 0 ? 'acum' : `în ${nextMine.eta.minutes} minute`}</strong>, la {hhmm(nextMine.eta.at)}.
            </p>
          )}

          {/* orarul: un rând pe cursă, ca pe tabla din gară */}
          <section aria-labelledby="plecari" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 id="plecari" className="text-2xl font-semibold text-ink">
                {deps.length ? `${deps.length} ${deps.length === 1 ? 'plecare' : 'plecări'}` : 'Plecări'}
                <span className="text-muted"> · {dayLabel(day, today).toLowerCase()}</span>
              </h2>
              {info && (
                <p className="text-sm text-muted">
                  Scaun rezervat <strong className="text-ink tabular-nums">{info.prices.reserved} lei</strong>
                  {' · '}nerezervat <strong className="text-ink tabular-nums">{info.prices.free} lei</strong>
                  {info.standing_ok && <>{' · '}în picioare <strong className="text-ink tabular-nums">{info.prices.standing} lei</strong></>}
                </p>
              )}
            </div>

            {!user && (
              <p className="text-sm text-muted">
                <Link to="/autentificare?next=/drum" className="link">Intră în cont</Link> ca să rezervi un loc.
              </p>
            )}

            {info && deps.length > 0 && (
              <ul className="overflow-hidden rounded-3xl bg-surface">
                {shown.map((d, i) => {
                  const extra = d.buses - d.planned_buses
                  const mins = minutesBetween(d.at, d.arrives_at)
                  const isNext = i === 0 && day === today
                  return (
                    <li key={d.id} className={i ? 'border-t border-line' : ''}>
                      <button type="button" disabled={!user} onClick={() => open(d)}
                        className="group grid w-full grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3.5 text-left transition hover:bg-subtle disabled:cursor-default disabled:hover:bg-transparent sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:px-5">
                        <span className="text-2xl font-semibold text-ink tabular-nums sm:text-[28px]">{hhmm(d.at)}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] text-ink">
                            ajunge la {hhmm(d.arrives_at)} <span className="text-muted">· {mins} min</span>
                            {isNext && <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">următoarea</span>}
                          </span>
                          <span className="block truncate text-sm text-muted">
                            {d.bookable ? `${d.reserved_left} scaune de rezervat` : 'doar locuri nerezervate'}
                            {info.standing_ok && d.bookable ? ` · ${d.standing_left} în picioare` : ''}
                            {d.buses > 1 ? ` · ${d.buses} autobuze` : ''}
                            {extra > 0 ? ` (+${extra} suplimentar)` : ''}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 text-sm text-muted">
                          <span className="max-sm:hidden">de la</span>
                          <strong className="text-base text-ink tabular-nums">{d.bookable ? cheapest : info.prices.free} lei</strong>
                          {user && <ChevronRight className="size-4 transition group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden="true" />}
                        </span>
                      </button>
                    </li>
                  )
                })}
                {deps.length > FIRST_ROWS && (
                  <li className="border-t border-line">
                    <button type="button" onClick={() => setAll((a) => !a)}
                      className="w-full px-5 py-3.5 text-left text-sm font-semibold text-link transition hover:bg-subtle hover:text-link-hover">
                      {all ? 'Arată mai puține' : `Toate cele ${deps.length} plecări`}
                    </button>
                  </li>
                )}
              </ul>
            )}

            {info && user && info.free_left > 0 && deps.length > 0 && (
              <p className="text-sm text-muted">
                Nu știi exact când pleci?{' '}
                <button type="button" onClick={() => open(null)} className="link">Ia un bilet nerezervat</button>
                , bun pe orice cursă a zilei, cu {info.prices.free} lei.
              </p>
            )}

            {info && !deps.length && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-surface px-5 py-4">
                <p className="text-ink">Nu mai sunt plecări {day === today ? 'azi' : 'în ziua asta'}.</p>
                <Button size="sm" variant="secondary" onClick={() => setDay(addDays(day, 1))}>Vezi ziua următoare</Button>
              </div>
            )}
            {!info && <div className="h-64 rounded-3xl bg-surface" aria-hidden="true" />}
          </section>
        </div>

      </div>

      {user && <MyBusTickets items={mine} onChange={loadMine} />}
      {driver && <DriverMode lines={lines} />}

      {info && (
        <BookDialog key={`${picked?.id ?? 'liber'}-${booking}`} open={booking} initialKind={kindWanted} forChild={forChild}
          reservedSeats={lines.bus.reserved_seats} seats={lines.bus.seats} onClose={() => setBooking(false)} dep={picked} info={info} stopName={stopName}
          onBooked={() => setBooking(false)} />
      )}
    </div>
  )
}
