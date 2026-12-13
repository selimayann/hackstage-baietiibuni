// Owner: Denis (zona părinților); refăcută de Ayan pe 12 dec. Ce vede părintele pe /familie:
// copilul pe harta 3D NIBIRU (harta lui Onete), drumul până la el, brățara cu limita zilei, ziua lui și cererea de ajutor.
// Regulile rămân cele din docs/WAVEZ2.md: locul se vede doar cât timp copilul și-l împarte; la plăți se vede suma, nu produsul.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Ban, BellRing, Bus, Check, DoorOpen, Footprints, LifeBuoy, LogOut, MapPin, MapPinOff, Navigation, Plus, ShieldCheck, Ticket, Undo2, Wallet, X,
} from 'lucide-react'
import {
  acknowledgeHelp, callChild, closeHelp, getChildDay, getMyLocation, getZones, setChildDailyLimit, topUpWallet,
} from '../../api/client'
import type { DayEvent, FamilyMember, Person } from '../../api/types'
import { LEVELS } from '../festival/levels'
import { timeAgo } from '../layout/notifications'
import type { LivePerson } from '../livemap/LiveMap3D'
import { GATE_ZONE, NIBIRU, NIBIRU_ZONES, placePhrase, zoneLabel, zonePhrase } from '../livemap/zones'
import { Button, Dialog, PageSpinner, cn, formatRON } from '../ui'
import { toast } from '../ui/Toast'
import AssignTicketDialog from './AssignTicketDialog'
import GivenTickets from './GivenTickets'
import TopUpDialog from './TopUpDialog'
import { EVENT_LABEL, STATUS_LABEL, formatDay, formatTime, statusOf } from './gate'
import { REFRESH_ON, usePoll } from './usePoll'
import './family.css'

const LiveMap3D = lazy(() => import('../livemap/LiveMap3D'))

const QUICK_TOPUP = [20, 50, 100]
const LIMITS = [50, 100, 200]
const fail = (e: unknown) => toast({ title: 'N-a mers', body: e instanceof Error ? e.message : 'Încearcă din nou.' })

const DAY_ICON: Record<DayEvent['kind'], typeof DoorOpen> = {
  gate_in: DoorOpen, gate_out: LogOut, topup: Plus, purchase: Wallet, refund: Undo2, refused: Ban,
}
const DAY_TONE: Record<DayEvent['kind'], string> = {
  gate_in: 'bg-success-soft text-success',
  gate_out: 'bg-subtle text-ink',
  topup: 'bg-[#10262c] text-pop-cyan',
  purchase: 'bg-subtle text-ink',
  refund: 'bg-subtle text-ink',
  refused: 'bg-danger-soft text-danger',
}

interface Props {
  /** copiii legați de cont */
  list: FamilyMember[]
  /** din getPeople(): ultimul loc al fiecărui copil, doar dacă și-l împarte */
  people?: Person[]
  onRemove: (child: FamilyMember) => void
  reload: () => void
}

export default function ParentHQ({ list, people, onRemove, reload }: Props) {
  const [params, setParams] = useSearchParams()
  const wanted = Number(params.get('copil'))
  const child = list.find((c) => c.user_id === wanted) ?? list.find((c) => c.sos) ?? list[0]
  const pick = (id: number) => setParams(list.length > 1 ? { copil: String(id) } : {}, { replace: true })

  const me = usePoll(getMyLocation, 15000, REFRESH_ON)
  const zones = usePoll(() => getZones(NIBIRU), 30000)
  const day = usePoll(() => getChildDay(child.user_id).then((d) => ({ ...d, for: child.user_id })), 6000, REFRESH_ON)
  // ziua altui copil nu se arată cât timp vine cea nouă
  const dayData = day.data?.for === child.user_id ? day.data : undefined
  // la schimbarea copilului, ziua se cere din nou (nu și la prima încărcare, pe care o face deja usePoll)
  const dayReload = day.reload
  const dayFor = useRef(child.user_id)
  useEffect(() => {
    if (dayFor.current === child.user_id) return
    dayFor.current = child.user_id
    dayReload()
  }, [child.user_id, dayReload])

  const [route, setRoute] = useState(false)
  // minutele de mers țin de copilul pentru care s-au calculat: la alt copil, drumul se calculează din nou.
  // Harta le trimite după fiecare randare (onRoute e o funcție nouă de fiecare dată): aceleași minute nu schimbă
  // starea, altfel pagina se randa la nesfârșit și ieșirea din /familie rămânea agățată
  const [walk, setWalk] = useState<{ id: number; minutes: number | null } | null>(null)
  const minutes = walk?.id === child.user_id ? walk.minutes : null
  const [no3d, setNo3d] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [topUp, setTopUp] = useState(false)
  const [calling, setCalling] = useState(false)
  const [giving, setGiving] = useState(0)
  const [given, setGiven] = useState(0)

  const person = people?.find((p) => p.user_id === child.user_id && p.relation === 'family')
  const place = person?.sharing ? person.place : null
  const myZone = me.data?.place?.zone ?? null
  const startZone = myZone ?? GATE_ZONE
  const status = statusOf(child)
  const sos = child.sos ?? null
  const level = zones.data?.find((z) => z.slug === place?.zone)?.level

  // când apare o cerere de ajutor, drumul până la copil se desenează singur
  const hadSos = useRef(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o singură dată, la apariția cererii
    if (sos && !hadSos.current) setRoute(true)
    hadSos.current = !!sos
  }, [sos])

  const onMap = useMemo<LivePerson[]>(() => {
    const kids = list.flatMap((c): LivePerson[] => {
      const p = people?.find((x) => x.user_id === c.user_id && x.relation === 'family')
      const pl = p?.sharing ? p.place : null
      return pl?.zone ? [{ id: String(c.user_id), name: c.first_name, kind: 'family', zone: pl.zone, live: pl.live, alert: !!c.sos, note: c.sos ? 'cere ajutor' : timeAgo(pl.seen_at) }] : []
    })
    const mine: LivePerson[] = route && place?.zone ? [{ id: 'me', name: 'Tu', kind: 'me', zone: startZone, live: !!myZone, note: myZone ? undefined : 'de la intrare' }] : []
    return [...kids, ...mine]
  }, [list, people, route, place?.zone, startZone, myZone])

  const run = async (key: string, job: () => Promise<unknown>, done?: () => void) => {
    setBusy(key)
    try {
      await job()
      done?.()
      reload()
      day.reload()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(null)
    }
  }

  const name = child.first_name
  // „a cheltuit” arată suma pozitivă; serverul o poate da negativă (ieșiri din portofel), iar 0 venea ca „-0 RON”
  const spent = Math.abs(child.spent_today ?? 0) || 0
  const limit = child.daily_limit ?? null
  const balance = child.wallet_balance ?? 0
  const headline = sos ? `${name} are nevoie de tine` : status === 'inside' ? `${name} e în festival` : status === 'outside' ? `${name} e în afara festivalului` : `${name} nu a intrat încă`

  return (
    <div className="flex flex-col gap-5">
      {list.length > 1 && (
        <div role="tablist" aria-label="Copilul afișat" className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {list.map((c) => (
            <button
              key={c.user_id} type="button" role="tab" aria-selected={c.user_id === child.user_id} onClick={() => pick(c.user_id)}
              className={cn('flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', c.user_id === child.user_id ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink ring-line-strong hover:bg-subtle')}
            >
              {c.sos && <span aria-hidden className="size-2.5 rounded-full bg-danger" />}
              {c.first_name}
            </button>
          ))}
        </div>
      )}

      {sos && (
        <section role="alert" className="fam-sos flex flex-wrap items-center gap-4 p-5 text-white">
          <span className="fam-sos__dot"><LifeBuoy aria-hidden className="size-7" /></span>
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-2xl leading-tight font-bold">{name} a cerut ajutor</h2>
            <p className="mt-1 text-white/85">
              <time dateTime={sos.at}>{timeAgo(sos.at)}</time>
              {sos.zone ? `, ${zonePhrase(place?.planet ?? NIBIRU, sos.zone, sos.zone_name)}` : ', fără loc: nu își împarte locația'}
              {sos.note && <> · „{sos.note}”</>}
            </p>
            {sos.ack_by && <p className="mt-1 text-sm font-semibold text-white">I-ai spus că vii. {name} te așteaptă acolo.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {!sos.ack_by && (
              <Button loading={busy === 'ack'} onClick={() => run('ack', () => acknowledgeHelp(child.user_id), () => setRoute(true))} icon={<Navigation aria-hidden className="size-4" />}>
                Vin la tine
              </Button>
            )}
            <Button variant="secondary" loading={busy === 'close'} onClick={() => run('close', () => closeHelp(child.user_id), () => toast({ title: 'Alerta e închisă', body: `${name} a fost anunțat.` }))} icon={<Check aria-hidden className="size-4" />}>
              {sos.ack_by ? 'Am ajuns' : 'E în regulă, închide'}
            </Button>
          </div>
        </section>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(20rem,1fr)]">
        {/* ------------------------------------------------ harta */}
        <section aria-label={`Unde e ${name}`} className="fam-map relative h-[62dvh] min-h-[26rem] bg-canvas lg:sticky lg:top-20 lg:h-[min(48rem,calc(100dvh-6.5rem))]" data-alert={!!sos}>
          {no3d ? (
            <div className="grid size-full place-items-center p-8 text-center">
              <p className="max-w-xs text-muted">
                Dispozitivul tău nu poate desena harta 3D.{' '}
                {place ? <span className="font-semibold text-ink">{name} e {placePhrase(place)}.</span> : `${name} nu își împarte locația.`}
              </p>
            </div>
          ) : (
            <Suspense fallback={<div className="grid size-full place-items-center"><PageSpinner label="Se pregătește harta…" /></div>}>
              <LiveMap3D
                planet={NIBIRU} zones={zones.data ?? []} people={onMap} focus={place?.zone ? String(child.user_id) : null}
                onFocus={(id) => id !== 'me' && pick(Number(id))} routeFrom={route && place?.zone ? startZone : null} onMinutes={(m) => setWalk((w) => (w?.id === child.user_id && w.minutes === m ? w : { id: child.user_id, minutes: m }))}
                onBroken={() => setNo3d(true)} className="absolute inset-0 size-full"
              />
            </Suspense>
          )}

          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-start gap-2 p-3 pr-16 [&>*]:pointer-events-auto">
            <p className="fam-glass flex max-w-full items-center gap-2.5 rounded-full py-2 pr-4 pl-3 text-sm font-semibold text-white" aria-live="polite">
              {place ? (
                <>
                  <span aria-hidden className="relative flex size-2.5 shrink-0">
                    {place.live && <span className="absolute inline-flex size-full animate-ping rounded-full bg-pop-pink opacity-70" />}
                    <span className={cn('relative inline-flex size-2.5 rounded-full', place.live ? 'bg-pop-pink' : 'bg-muted')} />
                  </span>
                  <span className="truncate">
                    {name} e {placePhrase(place)} · <time dateTime={place.seen_at}>{timeAgo(place.seen_at)}</time>
                  </span>
                </>
              ) : (
                <>
                  <MapPinOff aria-hidden className="size-4 shrink-0 text-muted" />
                  <span className="truncate">{person?.sharing ? `${name} își împarte locația, dar încă nu apare pe hartă` : `${name} nu își împarte locația`}</span>
                </>
              )}
            </p>
            {place && level && level !== 'ok' && (
              <p className="fam-glass rounded-full px-3 py-1.5 text-xs font-semibold text-white">
                <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full align-middle" style={{ background: LEVELS[level].color }} />
                Zona: {LEVELS[level].label.toLowerCase()} <span className="font-normal text-white/70">(date simulate)</span>
              </p>
            )}
          </div>

          {/* drumul până la copil (pornit din „Du-mă acolo” sau de cererea de ajutor) */}
          {place?.zone && !no3d && route && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end gap-2 p-3 pr-16 [&>*]:pointer-events-auto">
              <p className="fam-glass flex items-center gap-3 rounded-3xl py-2.5 pr-2 pl-4 text-white">
                <Footprints aria-hidden className="size-5 shrink-0 text-primary" />
                <span>
                  <span className="block text-lg leading-tight font-bold">{minutes === null ? 'Calculez drumul…' : minutes === 0 ? 'Ești chiar lângă' : `${minutes} min pe jos`}</span>
                  <span className="block text-xs text-white/75">până la {name}, {myZone ? `din locul tău (${zoneLabel(NIBIRU, myZone)})` : `de la ${zoneLabel(NIBIRU, GATE_ZONE)}`}</span>
                </span>
                <button type="button" aria-label="Ascunde drumul" onClick={() => setRoute(false)} className="grid size-11 place-items-center rounded-full hover:bg-white/10">
                  <X aria-hidden className="size-4" />
                </button>
              </p>
            </div>
          )}
        </section>

        {/* ------------------------------------------------ panoul copilului */}
        <div className="flex flex-col gap-5">
          <section aria-labelledby="fam-cine" className="rounded-[28px] bg-surface p-5 sm:p-6">
            <div className="flex items-center gap-4">
              <span aria-hidden className={cn('grid size-16 shrink-0 place-items-center rounded-full font-[family-name:var(--font-display)] text-3xl font-bold ring-4', sos ? 'bg-danger text-canvas ring-danger/30' : status === 'inside' ? 'bg-pop-pink text-canvas ring-pop-pink/25' : 'bg-subtle text-ink ring-line-strong')}>
                {name.charAt(0)}
              </span>
              <div className="min-w-0">
                <h2 id="fam-cine" className="text-2xl leading-tight font-bold">{headline}</h2>
                <p className="mt-1 text-sm text-muted" aria-live="polite">
                  {child.last_event ? (
                    <>
                      {EVENT_LABEL[child.last_event.event]} · {child.last_event.gate} · <time dateTime={child.last_event.at}>{formatDay(child.last_event.at)}, {formatTime(child.last_event.at)}</time>
                    </>
                  ) : (
                    STATUS_LABEL.unknown
                  )}
                </p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button variant="secondary" disabled={!place?.zone || no3d} onClick={() => setRoute(true)} icon={<Navigation aria-hidden className="size-4" />}>
                Du-mă acolo
              </Button>
              <Button variant="secondary" onClick={() => setCalling(true)} icon={<BellRing aria-hidden className="size-4" />}>
                Cheamă
              </Button>
            </div>
          </section>

          <section aria-labelledby="fam-bani" className="rounded-[28px] bg-surface p-5 sm:p-6">
            <div className="flex items-center gap-5">
              <SpendRing spent={spent} limit={limit} />
              <div className="min-w-0 flex-1">
                <h2 id="fam-bani" className="text-xs font-bold tracking-[0.15em] text-muted uppercase">Pe brățară</h2>
                <p className="font-[family-name:var(--font-display)] text-4xl leading-tight font-bold tabular-nums" aria-live="polite">{formatRON(balance)}</p>
                <p className="text-sm text-muted">
                  Azi a cheltuit <span className="font-semibold text-ink tabular-nums">{formatRON(spent)}</span>
                  {limit !== null && <> din {formatRON(limit)}</>}
                </p>
              </div>
            </div>

            <p className="mt-5 text-sm font-semibold">Pune bani</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {QUICK_TOPUP.map((a) => (
                <button
                  key={a} type="button" disabled={busy !== null}
                  onClick={() => run(`top${a}`, () => topUpWallet(a, child.user_id), () => toast({ title: `${name} a primit ${formatRON(a)} pe brățară`, body: 'I-am trimis și o notificare. Plată simulată.', tone: 'success' }))}
                  className="min-h-11 rounded-full bg-primary px-4 text-sm font-bold text-on-primary transition-transform hover:bg-primary-hover active:scale-95 disabled:opacity-60"
                >
                  + {a} lei
                </button>
              ))}
              <button type="button" onClick={() => setTopUp(true)} className="min-h-11 rounded-full bg-subtle px-4 text-sm font-semibold hover:bg-line-strong">Altă sumă</button>
            </div>

            <p className="mt-5 text-sm font-semibold" id="fam-limita">Cât poate cheltui pe zi</p>
            <div role="group" aria-labelledby="fam-limita" className="mt-2 flex flex-wrap gap-2">
              {[null, ...LIMITS].map((l) => (
                <button
                  key={l ?? 'fara'} type="button" aria-pressed={limit === l} disabled={busy !== null}
                  onClick={() => limit !== l && run(`lim${l}`, () => setChildDailyLimit(child.user_id, l), () => toast({ title: l === null ? 'Ai scos limita' : `Limită nouă: ${formatRON(l)} pe zi`, body: `${name} a primit notificare.`, tone: 'success' }))}
                  className="min-h-11 rounded-full bg-subtle px-4 text-sm font-semibold ring-1 ring-transparent ring-inset hover:bg-line-strong aria-pressed:bg-ink aria-pressed:text-canvas disabled:opacity-60"
                >
                  {l === null ? 'Fără limită' : `${l} lei`}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-faint">Bani simulați: nu se face nicio plată reală.</p>
          </section>

          <section aria-labelledby="fam-protectii" className="rounded-[28px] bg-surface p-5 sm:p-6">
            <h2 id="fam-protectii" className="flex items-center gap-2 text-lg font-bold">
              <ShieldCheck aria-hidden className="size-5 text-primary" /> Ce îl protejează
            </h2>
            <ul className="mt-3 flex flex-col gap-3 text-sm">
              <Guard on title={child.is_minor ? 'Alcoolul e blocat pe brățară' : 'Cont de adult'} text={child.is_minor ? 'La stand, brățara refuză produsele 18+ și tu afli pe loc.' : 'Brățara nu blochează nimic.'} />
              <Guard on title="Alerte la poartă" text="Cipul brățării e citit la intrare și la ieșire. Primești o notificare de fiecare dată." />
              <Guard on={!!person?.sharing} title={person?.sharing ? 'Locul pe hartă: pornit' : 'Locul pe hartă: oprit de el'} text={person?.sharing ? 'Vezi doar ultimul loc, fără istoric. El vede că îl vezi.' : `Îl vezi doar dacă ${name} pornește „Împarte locația mea”.`} />
              <Guard on title="Buton de ajutor" text={`${name} te poate chema dintr-o apăsare, din pagina lui „Familie”.`} />
            </ul>
          </section>
        </div>
      </div>

      {/* ------------------------------------------------ ziua copilului */}
      <section aria-labelledby="fam-zi" className="rounded-[28px] bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="fam-zi" className="text-2xl font-bold">Ziua de azi: {name}</h2>
          <p className="text-sm text-muted">Ultimele 24 de ore. La plăți vezi suma, nu și ce a cumpărat.</p>
        </div>
        <DayList key={child.user_id} events={dayData?.events} loading={day.loading} error={day.error} name={name} />

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {/* rezervarea din „Drum”, pentru copil: plătește părintele (simulat), biletul cu QR trece în contul copilului */}
          <Button variant="secondary" size="sm" to={`/drum?tab=autobuze&pentru=${child.user_id}`} icon={<Bus aria-hidden className="size-4" />}>Rezervă autobuzul</Button>
          <Button variant="secondary" size="sm" onClick={() => setGiving((g) => g + 1)} icon={<Ticket aria-hidden className="size-4" />}>Dă un bilet</Button>
          <Button variant="ghost" size="sm" onClick={() => onRemove(child)} className="ml-auto text-muted">Rupe legătura</Button>
        </div>
        <GivenTickets child={child} version={given} />
      </section>

      {topUp && (
        <TopUpDialog
          child={child} onClose={() => setTopUp(false)}
          onDone={(amount) => {
            setTopUp(false)
            toast({ title: `${name} a primit ${formatRON(amount)} pe brățară`, body: 'I-am trimis și o notificare. Plată simulată.', tone: 'success' })
            reload()
            day.reload()
          }}
        />
      )}
      {giving > 0 && <AssignTicketDialog key={giving} child={child} open onClose={() => setGiving(0)} onGiven={() => setGiven((g) => g + 1)} />}
      {calling && <CallDialog child={child} myZone={myZone} onClose={() => setCalling(false)} />}
    </div>
  )
}

/** Inelul cu banii de azi: cât a cheltuit din limită. Fără limită, e doar un semn de portofel. */
function SpendRing({ spent, limit }: { spent: number; limit: number | null }) {
  const r = 34
  const around = 2 * Math.PI * r
  const part = limit ? Math.min(1, spent / limit) : 0
  return (
    <span className="relative grid size-24 shrink-0 place-items-center" role="img" aria-label={limit ? `A cheltuit ${Math.round(part * 100)}% din limita de azi` : 'Fără limită pe zi'}>
      <svg viewBox="0 0 84 84" className="fam-ring absolute inset-0 size-full" aria-hidden>
        <circle className="fam-ring__track" cx="42" cy="42" r={r} />
        <circle className="fam-ring__value" data-full={part >= 1} cx="42" cy="42" r={r} strokeDasharray={around} strokeDashoffset={around * (1 - part)} />
      </svg>
      {limit ? <span className="text-lg font-bold tabular-nums">{Math.round(part * 100)}%</span> : <Wallet aria-hidden className="size-7 text-muted" />}
    </span>
  )
}

function Guard({ on, title, text }: { on: boolean; title: string; text: string }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full', on ? 'bg-primary text-on-primary' : 'bg-subtle text-muted')}>
        {on ? <Check className="size-4" /> : <MapPinOff className="size-3.5" />}
      </span>
      <span>
        <span className="block font-semibold text-ink">{title}</span>
        <span className="block text-muted">{text}</span>
      </span>
    </li>
  )
}

function DayList({ events, loading, error, name }: { events?: DayEvent[]; loading: boolean; error: string | null; name: string }) {
  // rândurile apărute după prima încărcare intră cu o mișcare scurtă, ca părintele să le observe
  const seen = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    if (!events) return
    const before = seen.current
    seen.current = new Set(events.map((e) => e.id))
    if (before) setFresh(new Set(events.filter((e) => !before.has(e.id)).map((e) => e.id)))
  }, [events])

  if (loading && !events) return <div className="mt-4"><PageSpinner label="Se încarcă ziua" /></div>
  if (error && !events) return <p className="mt-4 text-sm text-danger">{error}</p>
  if (!events?.length) return <p className="mt-4 text-muted">Nimic încă. Aici apar intrările și ieșirile pe la poartă, banii primiți și plățile lui {name}.</p>
  return (
    <ol className="fam-day mt-5 flex flex-col gap-3">
      {events.map((e) => {
        const Icon = DAY_ICON[e.kind]
        return (
          <li key={e.id} data-new={fresh.has(e.id)} className="flex items-center gap-3">
            <span aria-hidden className={cn('relative z-10 grid size-10 shrink-0 place-items-center rounded-full', DAY_TONE[e.kind])}>
              <Icon className="size-[1.125rem]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn('block font-semibold', e.kind === 'refused' ? 'text-danger' : 'text-ink')}>{e.title}</span>
              {e.detail && <span className="block truncate text-sm text-muted">{e.detail}</span>}
            </span>
            <time dateTime={e.at} className="shrink-0 text-sm text-muted tabular-nums">{timeAgo(e.at)}</time>
          </li>
        )
      })}
    </ol>
  )
}

/** „Vino la mine”: părintele alege unde se văd; copilul primește notificarea și drumul. */
function CallDialog({ child, myZone, onClose }: { child: FamilyMember; myZone: string | null; onClose: () => void }) {
  const [zone, setZone] = useState<string>(myZone && NIBIRU_ZONES.some((z) => z.zone === myZone) ? myZone : GATE_ZONE)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      await callChild(child.user_id, zone, note.trim() || undefined)
      toast({ title: `Chemarea a plecat la ${child.first_name}`, body: `Primește acum notificarea, cu drumul până la ${zoneLabel(NIBIRU, zone)}.`, tone: 'success' })
      onClose()
    } catch (e) {
      // dialogul e în top layer: un toast ar rămâne ascuns sub fundal
      setError(e instanceof Error ? e.message : 'Încearcă din nou.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open onClose={onClose} title={`Cheamă: ${child.first_name}`} size="sm"
      description={`${child.first_name} primește o notificare și vede drumul pe hartă. Îți răspunde cu „Vin acum”.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Renunță</Button>
          <Button loading={busy} onClick={send} icon={<BellRing aria-hidden className="size-4" />}>Trimite</Button>
        </>
      }
    >
      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
          Chemarea n-a plecat: {error}
        </p>
      )}
      <p id="fam-unde" className="text-sm font-semibold">Unde vă vedeți</p>
      <div role="radiogroup" aria-labelledby="fam-unde" className="mt-2 flex flex-wrap gap-2">
        {NIBIRU_ZONES.map((z) => (
          <button
            key={z.zone} type="button" role="radio" aria-checked={zone === z.zone} onClick={() => setZone(z.zone)}
            className="flex min-h-11 items-center gap-1.5 rounded-full bg-subtle px-4 text-sm font-semibold hover:bg-line-strong aria-checked:bg-primary aria-checked:text-on-primary"
          >
            <MapPin aria-hidden className="size-4" /> {z.name}{z.zone === myZone && ' (ești aici)'}
          </button>
        ))}
      </div>
      <label className="mt-4 block text-sm font-semibold" htmlFor="fam-mesaj">Un mesaj scurt (opțional)</label>
      <input
        id="fam-mesaj" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="Plecăm în 10 minute"
        className="mt-2 min-h-12 w-full rounded-2xl bg-subtle px-4 placeholder:text-faint focus:outline-2 focus:outline-focus"
      />
    </Dialog>
  )
}
