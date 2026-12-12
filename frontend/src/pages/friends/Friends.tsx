// Owner: Robert. Task: docs/team/robert.md, „WAVEZ 2” (1, 2). /prieteni: găsește-ți oamenii pe harta-radar.
// Date: serverul de locație al lui Ayan (getMyLocation, getPeopleOffline, getGroups, …) și zonele planetei alese
// (getZones, Onete). GPS-ul și rezerva fără semnal le face startLocationSharing() din src/api/location.ts.
import { Copy, Lock, LogIn, LogOut, MapPin, Navigation, Plus, Share2, Star, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ApiError, clearMeetingPoint, createGroup, getGroups, getMyLocation, getZones, joinGroup, leaveGroup, sendLocation, setMeetingPoint,
} from '../../api/client'
import { getPeopleOffline, startLocationSharing, stopLocationSharing, type LocationProblem } from '../../api/location'
import type { FriendGroup, LocationStatus, Person, Zone } from '../../api/types'
import RadarMap, { type RadarDot } from '../../components/hud/RadarMap'
import BluetoothNearby from './BluetoothNearby'
import '../../components/hud/hud.css'
import '../../components/community/community.css'
import { PersonAvatar } from '../../components/community/Avatar'
import { shareCode } from '../../components/community/FriendsCard'
import { SOURCE_LABEL, chosenPlanet, readMeetings, rememberMeetingPoint, seenAgo } from '../../components/hud/people'
import { toast } from '../../components/ui/Toast'
import { useAuth } from '../../state/AuthContext'
import '../../components/discovery/type.css'

const zonesKey = (planet: string) => `wavez-zone-${planet}` // ultimele zone, ca radarul să se vadă și fără semnal

const PROBLEM: Record<LocationProblem, string> = {
  denied: 'Telefonul nu dă voie la locație. Alege zona pe radar și apasă „Sunt aici”.',
  unavailable: 'Nu avem GPS aici. Alege zona pe radar și apasă „Sunt aici”.',
  offline: 'Fără semnal: locul tău e ținut minte și se trimite când revine rețeaua.',
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback)

export default function Friends() {
  const { user, loading } = useAuth()
  const online = useOnline()
  const [params] = useSearchParams()
  const [planet] = useState(chosenPlanet)
  const [zones, setZones] = useState<Zone[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(zonesKey(chosenPlanet())) ?? '[]') as Zone[]
    } catch {
      return []
    }
  })
  const [status, setStatus] = useState<LocationStatus | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const [stale, setStale] = useState(false)
  const [groups, setGroups] = useState<FriendGroup[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [problem, setProblem] = useState<LocationProblem | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const watch = useRef<(() => void) | null>(null)
  const focusId = params.get('om')

  const keepGroups = useCallback((g: FriendGroup[]) => {
    setGroups(g)
    for (const x of g) rememberMeetingPoint(x.id, x.meeting_point)
  }, [])

  const refresh = useCallback(async () => {
    setNow(Date.now())
    const p = await getPeopleOffline().catch(() => null)
    if (p) {
      setPeople(p.people)
      setStale(p.stale)
    }
    if (!navigator.onLine) return
    getMyLocation().then(setStatus).catch(() => {})
    getGroups().then(keepGroups).catch(() => {})
    getZones(planet).then((z) => {
      setZones(z)
      localStorage.setItem(zonesKey(planet), JSON.stringify(z))
    }).catch(() => {})
  }, [planet, keepGroups])

  useEffect(() => {
    if (!user) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prima încărcare, apoi la 10 secunde
    void refresh()
    const t = window.setInterval(() => document.visibilityState === 'visible' && void refresh(), 10_000)
    return () => window.clearInterval(t)
  }, [user, refresh])

  // cât e pagina deschisă și împărțirea pornită, trimitem locul din GPS (și pe cel ținut minte fără semnal)
  const startWatch = useCallback(() => {
    watch.current?.()
    watch.current = startLocationSharing({ onStatus: (s) => { setStatus(s); setProblem(null) }, onProblem: setProblem })
  }, [])
  useEffect(() => {
    if (status?.sharing && !watch.current) startWatch()
  }, [status?.sharing, startWatch])
  useEffect(() => () => watch.current?.(), [])

  // omul căutat (?om=, de exemplu din „arată-mi-l pe hartă” de la Helios): îi alegem zona pe radar
  const focusZone = people.find((x) => String(x.user_id) === focusId)?.place?.zone ?? null
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o singură dată, când apare omul căutat
    if (focusZone) setSelected(focusZone)
  }, [focusZone])

  const group = groups.find((g) => g.id === activeId) ?? groups[0] ?? null
  // #210: un prieten e într-o zonă plină: propunem o zonă liberă, cea mai apropiată, ca loc de întâlnire
  const crowdedZones = new Set(zones.filter((z) => z.level === 'crowded' || z.level === 'danger').map((z) => z.slug))
  const friendInCrowd = people.find((p) => p.place?.zone && crowdedZones.has(p.place.zone))
  const calmSpot = (() => {
    const from = zones.find((z) => z.slug === friendInCrowd?.place?.zone)
    if (!from) return null
    return zones.filter((z) => z.level === 'ok').sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0] ?? null
  })()
  // fără semnal, punctul de întâlnire vine din telefon
  const meeting = group?.meeting_point ?? (group ? readMeetings()[group.id] ?? null : null)
  const zoneName = (slug: string | null | undefined) => zones.find((z) => z.slug === slug)?.name ?? slug ?? ''
  const zoneSlugs = new Set(zones.map((z) => z.slug))
  // #152: drumul pe /harta (Onete) merge doar pe zonele VALURI; în link punem zona, niciodată numele omului
  const routeZones = new Set(zones.filter((z) => z.planet === 'valuri').map((z) => z.slug))

  if (loading) return <div className="min-h-[70vh] bg-canvas" />
  if (!user)
    return (
      <div className="min-h-[70vh] bg-canvas px-[var(--m)] py-16 text-ink">
        <div className="mx-auto max-w-md rounded-[28px] bg-surface p-8 text-center">
          <div className="flex justify-center -space-x-3" aria-hidden="true">
            {['M', 'A', 'R', 'S'].map((n) => <PersonAvatar key={n} name={n} seed={n + 'x'} className="size-14 border-4 border-surface text-xl" />)}
          </div>
          <h1 className="mt-5 font-display text-4xl font-bold tracking-tight">Găsește-ți oamenii</h1>
          <p className="mt-2 text-muted">Adaugă-ți prietenii și vedeți-vă pe harta festivalului.</p>
          <Link to={`/autentificare?next=${encodeURIComponent('/prieteni' + window.location.search)}`} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-on-primary transition-transform hover:bg-primary-hover active:scale-95">
            <LogIn size={18} aria-hidden="true" /> Intră în cont
          </Link>
        </div>
      </div>
    )

  const dots: RadarDot[] = [
    ...(status?.place?.zone && zoneSlugs.has(status.place.zone) ? [{ id: 'me', name: 'Tu', kind: 'me' as const, zone: status.place.zone, live: status.place.live }] : []),
    ...people.filter((p) => p.place?.zone && zoneSlugs.has(p.place.zone)).map((p) => ({
      id: String(p.user_id), name: p.first_name, kind: p.relation, zone: p.place!.zone!, live: online && !stale && p.place!.live,
    })),
  ]

  const pick = (slug: string) => setSelected((s) => (s === slug ? null : slug))
  const imHere = async () => {
    if (!selected) return
    try {
      setStatus(await sendLocation({ zone: selected }))
      toast({ title: `Ești la ${zoneName(selected)}`, body: 'Grupul tău și familia te văd acolo.', tone: 'success' })
    } catch (e) {
      toast({ title: 'Nu am putut trimite locul', body: e instanceof ApiError && e.status === 409 ? 'Pornește întâi „Împarte locația mea”.' : errText(e, 'Încearcă din nou.') })
    }
  }
  const meetAt = async (slug: string, name: string) => {
    if (!group) return
    try {
      keepGroups(await setMeetingPoint(group.id, { zone: slug }))
      toast({ title: 'Punct de întâlnire nou', body: `${name}. Grupul a fost anunțat.`, tone: 'success' })
    } catch (e) {
      toast({ title: 'Nu am putut pune punctul de întâlnire', body: errText(e, 'Încearcă din nou.') })
    }
  }
  const meetHere = async () => {
    if (!group || !selected) return
    try {
      keepGroups(await setMeetingPoint(group.id, { zone: selected }))
      toast({ title: 'Punct de întâlnire nou', body: `${zoneName(selected)}. Grupul a fost anunțat.`, tone: 'success' })
    } catch (e) {
      toast({ title: 'Nu am putut pune punctul de întâlnire', body: errText(e, 'Încearcă din nou.') })
    }
  }

  return (
    <div className="min-h-full bg-canvas text-ink">
      <section className="mx-auto max-w-[1200px] px-[var(--m)] pt-6 pb-20 sm:pt-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.95] font-bold tracking-tight">Prietenii tăi</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              {online && !stale ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-wave">
                  <span className="relative flex size-2" aria-hidden="true"><span className="absolute inset-0 animate-ping rounded-full bg-wave opacity-60" /><span className="relative size-2 rounded-full bg-wave" /></span>
                  Live
                </span>
              ) : (
                <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1.5 font-semibold text-warning"><WifiOff size={15} aria-hidden="true" /> Fără semnal · vezi ultimele locuri știute</span>
              )}
              {problem && problem !== 'offline' && <span className="text-sm text-warning">{PROBLEM[problem]}</span>}
            </div>
          </div>
        </header>

        {/* #210: prietenul e într-o zonă plină: propunem să vă întâlniți într-una liberă, din apropiere */}
        {friendInCrowd && calmSpot && (
          <div role="status" className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm">
            <span className="min-w-0 flex-1 text-ink">
              <strong>{friendInCrowd.first_name}</strong> e la {friendInCrowd.place?.zone_name ?? 'o zonă'}, unde e aglomerat. Întâlniți-vă la <strong>{calmSpot.name}</strong>, e liber.
            </span>
            {group && (
              <button type="button" onClick={() => meetAt(calmSpot.slug, calmSpot.name)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ink px-4 font-semibold text-canvas transition-transform active:scale-95">
                <Star size={15} aria-hidden="true" /> Ne întâlnim acolo
              </button>
            )}
          </div>
        )}

        {/* doar în aplicația de Android: prietenii auziți direct prin Bluetooth, și fără internet */}
        <BluetoothNearby />

        <AddFriends groups={groups} active={group} onActive={setActiveId} onGroups={keepGroups}
          startOpen={params.get('adauga') === '1'} prefill={params.get('cod') ?? ''} />

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex flex-col items-center rounded-[28px] bg-surface p-4 sm:p-6">
            {zones.length ? (
              <RadarMap zones={zones} dots={dots} meetingZone={meeting?.zone ?? null} selected={selected} focus={focusId} onSelect={pick} />
            ) : (
              <p className="py-20 text-muted">{online ? 'Se încarcă harta…' : 'Harta apare după prima conectare.'}</p>
            )}
            <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-[13px] text-muted">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-pop-cyan" aria-hidden="true" /> tu</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-pop-lime" aria-hidden="true" /> prieteni</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-pop-pink" aria-hidden="true" /> familie</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-dashed border-muted" aria-hidden="true" /> ultimul loc</span>
              <span className="flex items-center gap-1.5"><Star size={13} className="fill-pop-sun text-pop-sun" aria-hidden="true" /> întâlnire</span>
            </div>
            {selected && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button type="button" onClick={imHere} className="flex min-h-11 items-center gap-2 rounded-full bg-pop-cyan px-5 text-sm font-semibold text-canvas transition-transform active:scale-95">
                  <MapPin size={16} aria-hidden="true" /> Sunt aici: {zoneName(selected)}
                </button>
                {group && (
                  <button type="button" onClick={meetHere} className="flex min-h-11 items-center gap-2 rounded-full bg-pop-sun px-5 text-sm font-semibold text-canvas transition-transform active:scale-95">
                    <Star size={15} aria-hidden="true" /> Ne întâlnim aici
                  </button>
                )}
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <ShareToggle status={status} zoneName={zoneName}
              onStart={startWatch}
              onStop={async () => { watch.current?.(); watch.current = null; setStatus(await stopLocationSharing()) }} />
            <GroupPanel groups={groups} active={group} onActive={setActiveId} meetingZone={meeting ? (meeting.zone_name ?? zoneName(meeting.zone)) : null} meetingNote={meeting?.note}
              meetingRoute={meeting?.zone && routeZones.has(meeting.zone) ? routeTo(meeting.zone) : null}
              onGroups={keepGroups} />
            <PeopleList people={people} stale={stale || !online} focus={focusId} now={now} canRoute={(z) => routeZones.has(z)} />
          </aside>
        </div>
        <p className="mt-6 flex items-start gap-2 text-[13px] text-faint">
          <Lock size={13} aria-hidden="true" className="mt-0.5 shrink-0" /> Locația e oprită până o pornești. Doar gașca și familia te văd, iar ultimul loc dispare după 24 de ore.
        </p>
      </section>
    </div>
  )
}

function ShareToggle({ status, zoneName, onStart, onStop }: { status: LocationStatus | null; zoneName: (s: string | null) => string; onStart: () => void; onStop: () => Promise<void> }) {
  const on = !!status?.sharing
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try {
      if (on) {
        await onStop()
        toast({ title: 'Nu-ți mai împarți locația', body: 'Ultimul tău loc a fost șters.' })
      } else {
        onStart()
        toast({ title: 'Îți împarți locația', body: 'Doar grupurile tale și familia te văd.' })
      }
    } finally {
      setBusy(false)
    }
  }
  const place = status?.place
  return (
    <div className="rounded-[28px] bg-surface p-5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-display text-lg font-bold tracking-tight">Locația mea</p>
          <p className={`mt-0.5 text-sm ${on ? 'text-wave' : 'text-muted'}`}>{on ? (place?.zone ? `Ești la ${place.zone_name ?? zoneName(place.zone)}` : 'Pornită · alege zona pe hartă') : 'Oprită · nimeni nu te vede'}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} onClick={toggle} disabled={busy} aria-label="Împarte locația mea"
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-pop-cyan' : 'bg-line-strong'}`}>
          <span className={`absolute top-1 size-6 rounded-full bg-ink transition-[left] duration-200 ${on ? 'left-7' : 'left-1'}`} />
        </button>
      </div>
      {on && (status?.visible_to.length ?? 0) > 0 && (
        <p className="mt-3 text-sm text-muted">Te văd: {status!.visible_to.map((v) => v.first_name).join(', ')}</p>
      )}
      {!on && <p className="mt-3 text-[13px] text-faint">Fără GPS? Apasă o zonă pe hartă și „Sunt aici”.</p>}
      {/* #173: regulile, exact când omul pornește locația */}
      <Link to="/confidentialitate" className="mt-1 inline-flex min-h-11 items-center text-sm text-wave underline underline-offset-2">Ce se întâmplă cu locul meu</Link>
    </div>
  )
}

/** Sus, mereu la vedere: codul tău (copiat sau trimis), intră cu codul unui prieten, grup nou. */
function AddFriends({ groups, active, onActive, onGroups, startOpen, prefill }: {
  groups: FriendGroup[]
  active: FriendGroup | null
  onActive: (id: string) => void
  onGroups: (g: FriendGroup[]) => void
  startOpen: boolean
  prefill: string
}) {
  const [code, setCode] = useState(prefill.toUpperCase())
  const [name, setName] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLElement>(null)
  const codeInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!startOpen && !prefill) return
    box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    codeInput.current?.focus({ preventScroll: true })
  }, [startOpen, prefill])

  const join = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    const c = code.trim().toUpperCase()
    setBusy(true)
    try {
      const g = await joinGroup(c)
      onGroups(g)
      const joined = g.find((x) => x.code === c)
      if (joined) onActive(joined.id)
      toast({ title: `Ai intrat în „${joined?.name ?? 'grup'}”`, tone: 'success' })
      setCode('')
    } catch (x) {
      setErr(errText(x, 'Codul nu merge. Verifică-l și încearcă din nou.'))
    } finally {
      setBusy(false)
    }
  }
  const create = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      const before = new Set(groups.map((x) => x.id))
      const g = await createGroup(name.trim() || 'Gașca mea')
      onGroups(g)
      const made = g.find((x) => !before.has(x.id))
      if (made) onActive(made.id)
      toast({ title: `Grupul „${made?.name ?? name}” e gata`, body: made ? `Trimite-le prietenilor codul ${made.code}.` : undefined, tone: 'success' })
      setName('')
    } catch (x) {
      setErr(errText(x, 'Nu am putut face grupul.'))
    } finally {
      setBusy(false)
    }
  }

  const field = 'min-h-12 min-w-0 flex-1 rounded-full bg-subtle px-4 text-[15px] placeholder:text-faint focus:outline-2 focus:outline-focus'
  return (
    <section ref={box} id="adauga" aria-labelledby="adauga-t" className="mt-8 scroll-mt-24 rounded-[28px] bg-surface p-5 sm:p-6">
      <h2 id="adauga-t" className="font-display text-2xl font-bold tracking-tight">Adaugă prieteni</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {active ? (
          <div className="flex flex-col justify-between gap-3 rounded-[22px] bg-primary p-4 text-on-primary">
            <div>
              <p className="text-[13px] font-medium opacity-70">Codul tău · {active.name}</p>
              <p className="font-display text-4xl font-bold tracking-[0.12em]">{active.code}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => void shareCode(active.code, active.name)}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-canvas px-4 text-sm font-semibold text-ink transition-transform active:scale-95">
                <Share2 size={16} aria-hidden="true" /> Invită
              </button>
              <button type="button" onClick={() => { void navigator.clipboard?.writeText(active.code); toast({ title: 'Codul e copiat' }) }}
                className="grid size-11 place-items-center rounded-full bg-canvas/10 transition-[background-color,transform] hover:bg-canvas/20 active:scale-90">
                <Copy size={17} aria-hidden="true" /><span className="sr-only">Copiază codul</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col justify-center rounded-[22px] bg-primary p-4 text-on-primary">
            <p className="font-display text-xl font-bold leading-tight">Fă-ți grupul și primești un cod de dat prietenilor.</p>
          </div>
        )}
        <form onSubmit={join} className="flex flex-col justify-between gap-3 rounded-[22px] bg-canvas/40 p-4">
          <label htmlFor="cod-grup" className="font-semibold">Ai codul unui prieten?</label>
          <div className="flex gap-2">
            <input ref={codeInput} id="cod-grup" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(null) }} maxLength={6} placeholder="ABC123" required autoComplete="off"
              className={`${field} font-display text-lg tracking-[0.15em] placeholder:tracking-[0.15em]`} aria-invalid={!!err} aria-describedby={err ? 'cod-err' : undefined} />
            <button type="submit" disabled={busy || code.trim().length < 3}
              className="min-h-12 shrink-0 rounded-full bg-ink px-5 text-sm font-semibold text-canvas transition-transform hover:bg-primary active:scale-95 disabled:bg-subtle disabled:text-faint">Intră</button>
          </div>
        </form>
        <form onSubmit={create} className="flex flex-col justify-between gap-3 rounded-[22px] bg-canvas/40 p-4">
          <label htmlFor="nume-grup" className="font-semibold">{groups.length ? 'Încă un grup' : 'Grup nou'}</label>
          <div className="flex gap-2">
            <input id="nume-grup" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Gașca de pe plajă" className={field} />
            <button type="submit" disabled={busy} className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-canvas transition-transform hover:bg-primary active:scale-90 disabled:opacity-40">
              <Plus size={20} aria-hidden="true" /><span className="sr-only">Creează grupul</span>
            </button>
          </div>
        </form>
      </div>
      {err && <p id="cod-err" role="alert" className="mt-3 text-sm text-danger">{err}</p>}
    </section>
  )
}

function GroupPanel({ groups, active, onActive, meetingZone, meetingNote, meetingRoute, onGroups }: {
  groups: FriendGroup[]
  /** drumul pe /harta până la punctul de întâlnire (doar pe VALURI, unde harta are zonele) */
  meetingRoute: string | null
  active: FriendGroup | null
  onActive: (id: string) => void
  meetingZone: string | null
  meetingNote?: string | null
  onGroups: (g: FriendGroup[]) => void
}) {
  if (!active) return null
  return (
    <div className="rounded-[28px] bg-surface p-5">
      {groups.length > 1 && (
        <div role="tablist" aria-label="Grupul afișat" className="cm-scroll -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1">
          {groups.map((g) => (
            <button key={g.id} type="button" role="tab" aria-selected={g.id === active.id} onClick={() => onActive(g.id)}
              className={`min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-[background-color,color,transform] active:scale-95 ${g.id === active.id ? 'bg-ink text-canvas' : 'bg-subtle text-muted hover:text-ink'}`}>{g.name}</button>
          ))}
        </div>
      )}
      <p className="font-display text-lg font-bold tracking-tight">{active.name}</p>
      <ul className="mt-3 flex flex-wrap gap-3">
        {active.members.map((m) => (
          <li key={m.user_id} className="flex w-12 flex-col items-center gap-1 text-center">
            <PersonAvatar name={m.me ? 'Tu' : m.first_name} seed={String(m.user_id)} className={`size-11 text-base ${m.me ? 'ring-2 ring-pop-cyan ring-offset-2 ring-offset-surface' : ''}`} />
            <span className="w-full truncate text-[12px] text-muted">{m.me ? 'tu' : m.first_name}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-start gap-2 rounded-[18px] bg-subtle p-3 text-sm">
        <Star size={16} className="mt-0.5 shrink-0 fill-pop-sun text-pop-sun" aria-hidden="true" />
        {meetingZone ? <span>Ne întâlnim la <strong>{meetingZone}</strong>{meetingNote ? `, ${meetingNote}` : ''}</span> : <span className="text-muted">Alege o zonă pe hartă ca punct de întâlnire.</span>}
      </p>
      {meetingRoute && (
        <Link to={meetingRoute} className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-pop-sun px-4 text-sm font-semibold text-on-primary transition-transform active:scale-[0.97]">
          <Navigation size={15} aria-hidden="true" /> Du-mă la punctul de întâlnire
        </Link>
      )}
      <div className="mt-3 flex flex-wrap gap-1">
        {meetingZone && (
          <button type="button" onClick={async () => onGroups(await clearMeetingPoint(active.id))} className="min-h-10 rounded-full px-3 text-sm font-semibold text-muted hover:bg-subtle hover:text-ink">Șterge punctul</button>
        )}
        <button type="button" onClick={async () => { onGroups(await leaveGroup(active.id)); toast({ title: `Ai ieșit din „${active.name}”` }) }}
          className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted hover:bg-danger-soft hover:text-danger">
          <LogOut size={15} aria-hidden="true" /> Ieși din grup
        </button>
      </div>
    </div>
  )
}

const routeTo = (zone: string) => `/harta?spre=${encodeURIComponent(zone)}`

function PeopleList({ people, stale, focus, now, canRoute }: { people: Person[]; stale: boolean; focus: string | null; now: number; canRoute: (zone: string) => boolean }) {
  if (people.length === 0)
    return (
      <div className="rounded-[28px] bg-surface p-5">
        <p className="font-display text-lg font-bold tracking-tight">Oamenii mei</p>
        <p className="mt-1 text-sm text-muted">Încă nimeni. Trimite-le prietenilor codul tău.</p>
      </div>
    )
  const live = (p: Person) => !stale && !!p.place?.live
  const sorted = [...people].sort((a, b) => Number(live(b)) - Number(live(a)) || (b.place?.seen_at ?? '').localeCompare(a.place?.seen_at ?? ''))
  return (
    <div className="rounded-[28px] bg-surface p-5">
      <p className="font-display text-lg font-bold tracking-tight">Oamenii mei</p>
      <ul className="mt-3 space-y-1">
        {sorted.map((p) => {
          const pl = p.place
          // etichetele de test din date nu se arată
          const label = pl?.label && !/demo|simulat/i.test(pl.label) ? pl.label : null
          return (
            <li key={p.user_id} className={`flex items-center gap-3 rounded-[18px] p-2 ${focus === String(p.user_id) ? 'bg-pop-sun/10 ring-1 ring-pop-sun' : ''}`}>
              <span className="relative">
                <PersonAvatar name={p.first_name} seed={String(p.user_id)} className="size-11 text-base" />
                <span className={`absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-[3px] border-surface ${live(p) ? (p.relation === 'family' ? 'bg-pop-pink' : 'bg-pop-lime') : 'bg-line-strong'}`} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {p.first_name}
                  {p.relation === 'family' && <span className="rounded-full bg-pop-pink/15 px-2 py-0.5 text-[11px] font-semibold text-pop-pink">{p.family_role === 'child' ? 'copil' : 'familie'}</span>}
                  {live(p) && <span className="text-[11px] font-semibold text-wave">live</span>}
                </span>
                <span className="block truncate text-[13px] text-faint">
                  {pl ? <>{pl.zone_name ?? 'în afara zonelor'} · {seenAgo(pl.seen_at, now)} · {SOURCE_LABEL[pl.source]}{label ? ` · ${label}` : ''}</> : p.sharing ? 'Loc necunoscut' : 'Nu își împarte locația'}
                </span>
                {pl?.zone && canRoute(pl.zone) && (
                  <Link to={routeTo(pl.zone)} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[#67e8f9] hover:underline">
                    <Navigation size={14} aria-hidden="true" /> Du-mă la {p.first_name}
                  </Link>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
