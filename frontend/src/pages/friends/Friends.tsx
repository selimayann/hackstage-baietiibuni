// Owner: Robert. Task: docs/team/robert.md, „WAVEZ 2” (1, 2). /prieteni: găsește-ți oamenii pe harta-radar.
// Date: serverul de locație al lui Ayan (getMyLocation, getPeopleOffline, getGroups, …) și zonele planetei alese
// (getZones, Onete). GPS-ul și rezerva fără semnal le face startLocationSharing() din src/api/location.ts.
import { Copy, LogIn, LogOut, MapPin, Navigation, Plus, Radio, Star, Users, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ApiError, clearMeetingPoint, createGroup, getGroups, getMyLocation, getZones, joinGroup, leaveGroup, sendLocation, setMeetingPoint,
} from '../../api/client'
import { getPeopleOffline, startLocationSharing, stopLocationSharing, type LocationProblem } from '../../api/location'
import type { FriendGroup, LocationStatus, Person, Zone } from '../../api/types'
import RadarMap, { type RadarDot } from '../../components/hud/RadarMap'
import '../../components/hud/hud.css'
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

  // omul căutat (?om=, de exemplu din „arată-mi-l pe hartă” de la Zirka): îi alegem zona pe radar
  const focusZone = people.find((x) => String(x.user_id) === focusId)?.place?.zone ?? null
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o singură dată, când apare omul căutat
    if (focusZone) setSelected(focusZone)
  }, [focusZone])

  const group = groups.find((g) => g.id === activeId) ?? groups[0] ?? null
  // fără semnal, punctul de întâlnire vine din telefon
  const meeting = group?.meeting_point ?? (group ? readMeetings()[group.id] ?? null : null)
  const zoneName = (slug: string | null | undefined) => zones.find((z) => z.slug === slug)?.name ?? slug ?? ''
  const zoneSlugs = new Set(zones.map((z) => z.slug))
  // #152: drumul pe /harta (Onete) merge doar pe zonele VALURI; în link punem zona, niciodată numele omului
  const routeZones = new Set(zones.filter((z) => z.planet === 'valuri').map((z) => z.slug))

  if (loading) return <div className="hud-bg min-h-[70vh]" />
  if (!user)
    return (
      <div className="hud-bg min-h-[70vh] px-4 py-16 text-ink">
        <div className="hud-panel mx-auto max-w-lg p-8 text-center">
          <Users className="mx-auto mb-3 text-[#67e8f9]" size={32} aria-hidden="true" />
          <h1 className="text-3xl font-extrabold">Găsește-ți oamenii</h1>
          <p className="mt-2 text-muted">Intră în cont ca să-ți vezi prietenii și familia pe harta festivalului.</p>
          <Link to="/autentificare?next=%2Fprieteni" className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-on-primary hover:bg-primary-hover">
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
    <div className="wz hud-bg min-h-full text-ink">
      <section className="mx-auto max-w-6xl px-4 py-10">
        <p className="hud-label">WAVEZ · găsește-ți oamenii</p>
        <h1 className="mt-1 text-5xl font-extrabold leading-none tracking-tight sm:text-6xl">Prietenii tăi</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          {online && !stale ? (
            <span className="flex items-center gap-1.5 text-[#67e8f9]"><Radio size={15} aria-hidden="true" /> Conectat · se actualizează la 10 secunde</span>
          ) : (
            <span role="status" className="flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 font-bold text-warning"><WifiOff size={15} aria-hidden="true" /> Fără semnal: vezi ultimele locuri cunoscute și punctul de întâlnire salvat pe telefon</span>
          )}
          {problem && problem !== 'offline' && <span className="text-sm text-warning">{PROBLEM[problem]}</span>}
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="hud-panel flex flex-col items-center p-4 sm:p-6">
            {zones.length ? (
              <RadarMap zones={zones} dots={dots} meetingZone={meeting?.zone ?? null} selected={selected} focus={focusId} onSelect={pick} />
            ) : (
              <p className="py-20 text-muted">{online ? 'Se încarcă harta zonelor…' : 'Harta zonelor apare după prima conectare.'}</p>
            )}
            <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-[#fbbf24]" aria-hidden="true" /> prieten, live</span>
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-full border-2 border-dashed border-[#fbbf24]" aria-hidden="true" /> ultimul loc cunoscut</span>
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-[#fb7185]" aria-hidden="true" /> familie</span>
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-[#22d3ee]" aria-hidden="true" /> tu</span>
              <span className="flex items-center gap-1.5"><Star size={13} className="fill-[#fde047] text-[#fde047]" aria-hidden="true" /> întâlnire</span>
            </div>
            {selected && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button type="button" onClick={imHere} className="flex items-center gap-2 rounded-full bg-[#22d3ee] px-5 py-2.5 text-sm font-semibold text-[#020617] hover:bg-[#67e8f9]">
                  <MapPin size={16} aria-hidden="true" /> Sunt aici: {zoneName(selected)}
                </button>
                {group && (
                  <button type="button" onClick={meetHere} className="flex items-center gap-2 rounded-full border border-[#fde047] px-5 py-2.5 text-sm font-bold text-[#fde047] hover:bg-[#fde047]/10">
                    <Star size={15} aria-hidden="true" /> Ne întâlnim aici
                  </button>
                )}
              </div>
            )}
          </div>

          <aside className="space-y-6">
            <ShareToggle status={status} zoneName={zoneName}
              onStart={startWatch}
              onStop={async () => { watch.current?.(); watch.current = null; setStatus(await stopLocationSharing()) }} />
            <GroupPanel groups={groups} active={group} onActive={setActiveId} meetingZone={meeting ? (meeting.zone_name ?? zoneName(meeting.zone)) : null} meetingNote={meeting?.note}
              meetingRoute={meeting?.zone && routeZones.has(meeting.zone) ? routeTo(meeting.zone) : null}
              onGroups={keepGroups} />
            <PeopleList people={people} stale={stale || !online} focus={focusId} now={now} canRoute={(z) => routeZones.has(z)} />
          </aside>
        </div>
        <p className="mt-6 text-xs text-muted">
          Locația e a ta: împărțirea e oprită până o pornești, păstrăm doar ultimul loc (fără istoric) și îl ascundem după 24 de ore. Organizatorul nu vede pe nimeni.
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
    <div className="hud-panel p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="hud-label">Locația mea</p>
          <p className="mt-1 font-bold">{on ? (place?.zone ? `Ești la ${place.zone_name ?? zoneName(place.zone)}` : 'Pornită · alege zona pe radar') : 'Oprită'}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} onClick={toggle} disabled={busy} aria-label="Împarte locația mea"
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-[#22d3ee]' : 'bg-line-strong'}`}>
          <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-[left] ${on ? 'left-7' : 'left-1'}`} />
        </button>
      </div>
      {on && (status?.visible_to.length ?? 0) > 0 && (
        <p className="mt-2 text-sm text-muted">Te văd: {status!.visible_to.map((v) => v.first_name).join(', ')}</p>
      )}
      <p className="mt-2 text-xs text-muted">Fără GPS: apasă o zonă pe radar și „Sunt aici”.</p>
      {/* #173: regulile, exact când omul pornește locația */}
      <Link to="/confidentialitate" className="mt-1 inline-flex min-h-11 items-center text-sm text-[#67e8f9] underline underline-offset-2">Ce se întâmplă cu locul meu</Link>
    </div>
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
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const join = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    const c = code.trim().toUpperCase()
    try {
      const g = await joinGroup(c)
      onGroups(g)
      const joined = g.find((x) => x.code === c)
      if (joined) onActive(joined.id)
      toast({ title: `Ai intrat în „${joined?.name ?? 'grup'}”`, tone: 'success' })
      setCode('')
      setAdding(false)
    } catch (x) {
      setErr(errText(x, 'Nu am putut intra în grup.'))
    }
  }
  const create = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    try {
      const before = new Set(groups.map((x) => x.id))
      const g = await createGroup(name.trim() || 'Grupul meu')
      onGroups(g)
      const made = g.find((x) => !before.has(x.id))
      if (made) onActive(made.id)
      toast({ title: `Grupul „${made?.name ?? name}” e gata`, body: made ? `Dă-le prietenilor codul ${made.code}.` : undefined, tone: 'success' })
      setName('')
      setAdding(false)
    } catch (x) {
      setErr(errText(x, 'Nu am putut face grupul.'))
    }
  }

  const field = 'min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-[#030712] px-3 text-sm'
  return (
    <div className="hud-panel p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="hud-label">{groups.length > 1 ? 'Grupurile mele' : 'Grupul meu'}</p>
        {active && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex min-h-11 items-center gap-1 text-xs font-bold text-[#67e8f9]"><Plus size={14} aria-hidden="true" /> Alt grup</button>
        )}
      </div>
      {groups.length > 1 && !adding && (
        <div role="tablist" aria-label="Grupul afișat" className="mt-2 flex flex-wrap gap-1.5">
          {groups.map((g) => (
            <button key={g.id} type="button" role="tab" aria-selected={g.id === active?.id} onClick={() => onActive(g.id)}
              className={`min-h-11 rounded-full px-3 text-xs font-bold ${g.id === active?.id ? 'bg-[#22d3ee] text-[#020617]' : 'border border-line-strong text-muted'}`}>{g.name}</button>
          ))}
        </div>
      )}
      {active && !adding ? (
        <>
          <p className="mt-2 text-lg font-black">{active.name}</p>
          <p className="mt-1 text-sm text-muted">{active.members.map((m) => (m.me ? 'tu' : m.first_name)).join(', ')}</p>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted">
            Cod: <code className="rounded bg-[#030712] px-2 py-0.5 font-bold tracking-widest text-[#67e8f9]">{active.code}</code>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(active.code); toast({ title: 'Codul e copiat' }) }} className="grid size-9 place-items-center rounded-full hover:bg-subtle">
              <Copy size={15} aria-hidden="true" /><span className="sr-only">Copiază codul</span>
            </button>
          </p>
          <p className="mt-3 flex items-start gap-2 text-sm">
            <Star size={16} className="mt-0.5 shrink-0 fill-[#fde047] text-[#fde047]" aria-hidden="true" />
            {meetingZone ? <span>Ne întâlnim la <strong>{meetingZone}</strong>{meetingNote ? `, ${meetingNote}` : ''}</span> : <span className="text-muted">Niciun punct de întâlnire. Alege o zonă pe radar.</span>}
          </p>
          {meetingRoute && (
            <Link to={meetingRoute} className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#fde047]/60 px-4 text-sm font-bold text-[#fde047] hover:bg-[#fde047]/10">
              <Navigation size={15} aria-hidden="true" /> Du-mă la punctul de întâlnire
            </Link>
          )}
          <div className="mt-4 flex flex-wrap gap-4">
            {meetingZone && (
              <button type="button" onClick={async () => onGroups(await clearMeetingPoint(active.id))} className="min-h-11 text-sm font-bold text-muted hover:text-ink">Șterge punctul</button>
            )}
            <button type="button" onClick={async () => { onGroups(await leaveGroup(active.id)); toast({ title: `Ai ieșit din „${active.name}”` }) }}
              className="flex min-h-11 items-center gap-1.5 text-sm font-bold text-muted hover:text-danger">
              <LogOut size={15} aria-hidden="true" /> Ieși din grup
            </button>
          </div>
        </>
      ) : (
        <div className="mt-3 space-y-4">
          <form onSubmit={join}>
            <label htmlFor="cod-grup" className="text-sm font-semibold">Intră cu un cod</label>
            <div className="mt-1 flex gap-2">
              <input id="cod-grup" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} placeholder="ABC123" required autoComplete="off"
                className={`${field} tracking-widest`} aria-invalid={!!err} aria-describedby={err ? 'cod-err' : undefined} />
              <button type="submit" className="rounded-full bg-[#22d3ee] px-4 text-sm font-semibold text-[#020617]">Intră</button>
            </div>
          </form>
          <form onSubmit={create}>
            <label htmlFor="nume-grup" className="text-sm font-semibold">Sau fă un grup nou</label>
            <div className="mt-1 flex gap-2">
              <input id="nume-grup" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Gașca de pe plajă" className={field} />
              <button type="submit" className="grid size-11 shrink-0 place-items-center rounded-full border border-line-strong hover:border-[#22d3ee]">
                <Plus size={18} aria-hidden="true" /><span className="sr-only">Creează grupul</span>
              </button>
            </div>
          </form>
          {err && <p id="cod-err" role="alert" className="text-sm text-danger">{err}</p>}
          {active && <button type="button" onClick={() => setAdding(false)} className="min-h-11 text-sm text-muted underline">Înapoi la „{active.name}”</button>}
        </div>
      )}
    </div>
  )
}

const routeTo = (zone: string) => `/harta?spre=${encodeURIComponent(zone)}`

function PeopleList({ people, stale, focus, now, canRoute }: { people: Person[]; stale: boolean; focus: string | null; now: number; canRoute: (zone: string) => boolean }) {
  if (people.length === 0)
    return (
      <div className="hud-panel p-5">
        <p className="hud-label">Oamenii mei</p>
        <p className="mt-2 text-sm text-muted">Încă nimeni. Fă un grup și dă-le prietenilor codul, sau leagă-ți familia din pagina Familie.</p>
      </div>
    )
  const live = (p: Person) => !stale && !!p.place?.live
  const sorted = [...people].sort((a, b) => Number(live(b)) - Number(live(a)) || (b.place?.seen_at ?? '').localeCompare(a.place?.seen_at ?? ''))
  return (
    <div className="hud-panel p-5">
      <p className="hud-label">Oamenii mei</p>
      <ul className="mt-3 space-y-3">
        {sorted.map((p) => {
          const pl = p.place
          return (
            <li key={p.user_id} className={`flex items-start gap-3 rounded-xl ${focus === String(p.user_id) ? 'bg-[#fde047]/10 p-2 ring-1 ring-[#fde047]' : ''}`}>
              <span className={`mt-1.5 size-3 shrink-0 rounded-full ${live(p) ? (p.relation === 'family' ? 'bg-[#fb7185]' : 'bg-[#fbbf24]') : 'border-2 border-dashed border-muted'}`} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-bold">
                  {p.first_name}
                  {p.relation === 'family' && <span className="rounded-full bg-[#fb7185]/15 px-2 py-0.5 text-[10px] font-black uppercase text-[#fda4af]">{p.family_role === 'child' ? 'copil' : 'familie'}</span>}
                  {live(p) && <span className="text-[10px] font-black uppercase text-[#67e8f9]">live</span>}
                </span>
                <span className="block text-sm text-muted">
                  {pl ? <>{pl.zone_name ?? 'în afara zonelor'} · {seenAgo(pl.seen_at, now)} · {SOURCE_LABEL[pl.source]}{pl.label ? ` · ${pl.label}` : ''}</> : p.sharing ? 'Loc necunoscut' : 'Nu își împarte locația'}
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
