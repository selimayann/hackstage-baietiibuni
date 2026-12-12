// Owner: Robert. Task: docs/team/robert.md, „WAVEZ 2” (1, 2). /prieteni: găsește-ți oamenii pe harta-radar.
// Zonele vin din getLive() (Onete). Oamenii și grupurile vin, deocamdată, din date de probă (components/hud/people.ts),
// până ajunge serverul de locație al lui Ayan; pagina o spune pe ecran.
import { Copy, LogIn, LogOut, MapPin, Plus, Radio, Star, Users, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { getLive } from '../../api/client'
import type { CrowdZone } from '../../api/types'
import RadarMap from '../../components/hud/RadarMap'
import '../../components/hud/hud.css'
import {
  DEMO_DATA, SOURCE_LABEL, cachedMeetingPoint, createGroup, getGroups, getPeople, isLive, joinGroup, leaveGroup,
  seenAgo, sendLocation, setMeetingPoint, setSharing, type Group, type Person,
} from '../../components/hud/people'
import { toast } from '../../components/ui/Toast'
import { useAuth } from '../../state/AuthContext'

const ZONES_KEY = 'wavez-zone' // ultimele zone, ca radarul să se vadă și fără semnal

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

export default function Friends() {
  const { user, loading } = useAuth()
  const online = useOnline()
  const [zones, setZones] = useState<CrowdZone[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(ZONES_KEY) ?? '[]') as CrowdZone[]
    } catch {
      return []
    }
  })
  const [people, setPeople] = useState<Person[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const refresh = useCallback(async () => {
    setNow(Date.now())
    const [p, g] = await Promise.all([getPeople(user?.first_name), getGroups()])
    setPeople(p)
    setGroups(g)
    if (navigator.onLine) {
      getLive().then((l) => {
        setZones(l.zones)
        localStorage.setItem(ZONES_KEY, JSON.stringify(l.zones))
      }).catch(() => {})
    }
  }, [user?.first_name])

  useEffect(() => {
    if (!user) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prima încărcare, apoi la 10 secunde
    void refresh()
    const t = window.setInterval(() => document.visibilityState === 'visible' && void refresh(), 10_000)
    return () => window.clearInterval(t)
  }, [user, refresh])

  const me = people.find((p) => p.relation === 'me')
  const group = groups[0] ?? null
  // fără semnal, punctul de întâlnire vine din telefon (localStorage)
  const meeting = group?.meeting_point ?? (online ? null : cachedMeetingPoint())
  const zoneName = (slug: string | null) => zones.find((z) => z.slug === slug)?.name ?? slug ?? ''

  if (loading) return <div className="hud-bg min-h-[70vh]" />
  if (!user)
    return (
      <div className="hud-bg min-h-[70vh] px-4 py-16 text-ink">
        <div className="hud-panel mx-auto max-w-lg p-8 text-center">
          <Users className="mx-auto mb-3 text-[#67e8f9]" size={32} aria-hidden="true" />
          <h1 className="text-3xl font-black uppercase">Găsește-ți oamenii</h1>
          <p className="mt-2 text-muted">Intră în cont ca să-ți vezi prietenii și familia pe harta festivalului.</p>
          <Link to="/autentificare?next=%2Fprieteni" className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-black uppercase text-on-primary hover:bg-primary-hover">
            <LogIn size={18} aria-hidden="true" /> Intră în cont
          </Link>
        </div>
      </div>
    )

  const pick = (slug: string) => setSelected((s) => (s === slug ? null : slug))
  const imHere = async () => {
    if (!selected) return
    const p = await sendLocation({ zone: selected })
    setPeople((l) => l.map((x) => (x.relation === 'me' ? p : x)))
    toast({ title: `Ești la ${zoneName(selected)}`, body: 'Grupul tău te vede acolo.', tone: 'success' })
  }

  return (
    <div className="hud-bg min-h-full text-ink">
      <section className="mx-auto max-w-6xl px-4 py-10">
        <p className="hud-label">WAVEZ · găsește-ți oamenii</p>
        <h1 className="mt-1 text-5xl font-black uppercase leading-none tracking-tighter sm:text-6xl">Prietenii tăi</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          {online ? (
            <span className="flex items-center gap-1.5 text-[#67e8f9]"><Radio size={15} aria-hidden="true" /> Conectat · se actualizează la 10 secunde</span>
          ) : (
            <span role="status" className="flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 font-bold text-warning"><WifiOff size={15} aria-hidden="true" /> Fără semnal: vezi ultimele locuri cunoscute și punctul de întâlnire salvat pe telefon</span>
          )}
          {DEMO_DATA && <span className="rounded-full border border-line-strong px-3 py-1 text-xs text-muted">Date de probă: prietenii și grupul sunt simulați</span>}
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="hud-panel flex flex-col items-center p-4 sm:p-6">
            {zones.length ? (
              <RadarMap zones={zones} people={people} meeting={meeting} selected={selected} onSelect={pick} now={now} />
            ) : (
              <p className="py-20 text-muted">Se încarcă harta zonelor…</p>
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
                <button type="button" onClick={imHere} className="flex items-center gap-2 rounded-full bg-[#22d3ee] px-5 py-2.5 text-sm font-black uppercase text-[#020617] hover:bg-[#67e8f9]">
                  <MapPin size={16} aria-hidden="true" /> Sunt aici: {zoneName(selected)}
                </button>
                {group && (
                  <button type="button" onClick={async () => { setGroups([await setMeetingPoint(group.id, { zone: selected }), ...groups.slice(1)]); toast({ title: 'Punct de întâlnire nou', body: zoneName(selected), tone: 'success' }) }}
                    className="flex items-center gap-2 rounded-full border border-[#fde047] px-5 py-2.5 text-sm font-bold text-[#fde047] hover:bg-[#fde047]/10">
                    <Star size={15} aria-hidden="true" /> Ne întâlnim aici
                  </button>
                )}
              </div>
            )}
          </div>

          <aside className="space-y-6">
            <ShareToggle me={me} onChange={(p) => setPeople((l) => l.map((x) => (x.relation === 'me' ? p : x)))} zoneName={zoneName} />
            <GroupPanel group={group} meetingZone={meeting ? zoneName(meeting.zone) : null} meetingNote={meeting?.note}
              onChanged={refresh} />
            <PeopleList people={people.filter((p) => p.relation !== 'me')} zoneName={zoneName} now={now} />
          </aside>
        </div>
        <p className="mt-6 text-xs text-muted">
          Locația e a ta: împărțirea e oprită până o pornești, păstrăm doar ultimul loc (fără istoric) și îl ascundem după 24 de ore. Organizatorul nu vede pe nimeni.
        </p>
      </section>
    </div>
  )
}

function ShareToggle({ me, onChange, zoneName }: { me?: Person; onChange: (p: Person) => void; zoneName: (s: string | null) => string }) {
  const on = !!me?.sharing
  const toggle = async () => {
    const p = await setSharing(!on)
    onChange(p)
    toast({ title: p.sharing ? 'Îți împarți locația' : 'Nu-ți mai împarți locația', body: p.sharing ? 'Doar grupul tău și familia te văd.' : 'Grupul nu te mai vede pe hartă.' })
  }
  return (
    <div className="hud-panel p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="hud-label">Locația mea</p>
          <p className="mt-1 font-bold">{on ? (me?.zone ? `Ești la ${zoneName(me.zone)}` : 'Pornită · alege zona pe hartă') : 'Oprită'}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} onClick={toggle} aria-label="Împarte locația mea"
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? 'bg-[#22d3ee]' : 'bg-line-strong'}`}>
          <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-[left] ${on ? 'left-7' : 'left-1'}`} />
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">Fără GPS: apasă o zonă pe radar și „Sunt aici”.</p>
    </div>
  )
}

function GroupPanel({ group, meetingZone, meetingNote, onChanged }: { group: Group | null; meetingZone: string | null; meetingNote?: string; onChanged: () => void }) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const join = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    try {
      const g = await joinGroup(code)
      toast({ title: `Ai intrat în „${g.name}”`, tone: 'success' })
      setCode('')
      onChanged()
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Nu am putut intra în grup.')
    }
  }
  const create = async (e: FormEvent) => {
    e.preventDefault()
    const g = await createGroup(name)
    toast({ title: `Grupul „${g.name}” e gata`, body: `Dă-le prietenilor codul ${g.code}.`, tone: 'success' })
    setName('')
    onChanged()
  }

  const field = 'min-h-11 flex-1 rounded-xl border border-line-strong bg-[#030712] px-3 text-sm uppercase tracking-widest'
  return (
    <div className="hud-panel p-5">
      <p className="hud-label">Grupul meu</p>
      {group ? (
        <>
          <p className="mt-1 text-lg font-black">{group.name}</p>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted">
            Cod: <code className="rounded bg-[#030712] px-2 py-0.5 font-bold tracking-widest text-[#67e8f9]">{group.code}</code>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(group.code); toast({ title: 'Codul e copiat' }) }} className="grid size-9 place-items-center rounded-full hover:bg-subtle">
              <Copy size={15} aria-hidden="true" /><span className="sr-only">Copiază codul</span>
            </button>
          </p>
          <p className="mt-3 flex items-start gap-2 text-sm">
            <Star size={16} className="mt-0.5 shrink-0 fill-[#fde047] text-[#fde047]" aria-hidden="true" />
            {meetingZone ? <span>Ne întâlnim la <strong>{meetingZone}</strong>{meetingNote ? `, ${meetingNote}` : ''}</span> : <span className="text-muted">Niciun punct de întâlnire. Alege o zonă pe radar.</span>}
          </p>
          <button type="button" onClick={async () => { await leaveGroup(group.id); toast({ title: `Ai ieșit din „${group.name}”` }); onChanged() }}
            className="mt-4 flex items-center gap-1.5 text-sm font-bold text-muted hover:text-danger">
            <LogOut size={15} aria-hidden="true" /> Ieși din grup
          </button>
        </>
      ) : (
        <div className="mt-3 space-y-4">
          <form onSubmit={join}>
            <label htmlFor="cod-grup" className="text-sm font-semibold">Intră cu un cod</label>
            <div className="mt-1 flex gap-2">
              <input id="cod-grup" value={code} onChange={(e) => setCode(e.target.value)} maxLength={8} placeholder="VAL742" required className={field} aria-invalid={!!err} aria-describedby={err ? 'cod-err' : undefined} />
              <button type="submit" className="rounded-full bg-[#22d3ee] px-4 text-sm font-black uppercase text-[#020617]">Intră</button>
            </div>
            {err && <p id="cod-err" role="alert" className="mt-1.5 text-sm text-danger">{err}</p>}
          </form>
          <form onSubmit={create}>
            <label htmlFor="nume-grup" className="text-sm font-semibold">Sau fă un grup nou</label>
            <div className="mt-1 flex gap-2">
              <input id="nume-grup" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Gașca de pe plajă" className={`${field} normal-case tracking-normal`} />
              <button type="submit" className="grid size-11 shrink-0 place-items-center rounded-full border border-line-strong hover:border-[#22d3ee]">
                <Plus size={18} aria-hidden="true" /><span className="sr-only">Creează grupul</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function PeopleList({ people, zoneName, now }: { people: Person[]; zoneName: (s: string | null) => string; now: number }) {
  const sorted = [...people].sort((a, b) => Number(isLive(b, now)) - Number(isLive(a, now)) || (b.seen_at ?? '').localeCompare(a.seen_at ?? ''))
  return (
    <div className="hud-panel p-5">
      <p className="hud-label">Oamenii mei</p>
      <ul className="mt-3 space-y-3">
        {sorted.map((p) => {
          const live = isLive(p, now)
          return (
            <li key={p.id} className="flex items-start gap-3">
              <span className={`mt-1.5 size-3 shrink-0 rounded-full ${live ? (p.relation === 'family' ? 'bg-[#fb7185]' : 'bg-[#fbbf24]') : 'border-2 border-dashed border-muted'}`} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-bold">
                  {p.name}
                  {p.relation === 'family' && <span className="rounded-full bg-[#fb7185]/15 px-2 py-0.5 text-[10px] font-black uppercase text-[#fda4af]">familie</span>}
                  {live && <span className="text-[10px] font-black uppercase text-[#67e8f9]">live</span>}
                </span>
                <span className="block text-sm text-muted">
                  {p.zone ? <>{zoneName(p.zone)} · {seenAgo(p.seen_at, now)}{p.source ? ` · ${SOURCE_LABEL[p.source]}` : ''}</> : p.sharing ? 'Loc necunoscut' : 'Nu își împarte locația'}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
