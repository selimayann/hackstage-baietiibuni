// Owner: Robert. WAVEZ 2: oamenii, grupurile și planetele pentru interfața HUD.
//
// SURSA DATELOR: serverul de locație (Ayan) nu e încă pe main, iar contractul „WAVEZ 2” nu e scris.
// Până atunci, funcțiile de mai jos au numele cerute în docs/team/robert.md (getPeople, getGroups, createGroup,
// joinGroup, leaveGroup, setMeetingPoint, sendLocation, getPlanets) și lucrează pe DATE DE PROBĂ ținute în
// localStorage. Paginile spun asta pe ecran. Când apar în src/api/client.ts, se înlocuiește doar acest fișier.

export type LocationSource = 'gps' | 'relay' | 'beacon' | 'gate' | 'manual'

export interface Person {
  id: string
  name: string
  /** prieten (din grup) sau familie */
  relation: 'friend' | 'family' | 'me'
  /** zona în care a fost văzut; null = loc necunoscut */
  zone: string | null
  source: LocationSource | null
  /** când a fost văzut ultima dată */
  seen_at: string | null
  /** dacă își împarte locația acum */
  sharing: boolean
}

export interface MeetingPoint {
  zone: string
  note?: string
}

export interface Group {
  id: string
  name: string
  code: string
  member_ids: string[]
  meeting_point: MeetingPoint | null
}

export interface Planet {
  slug: string
  name: string
  city: string
  kind: 'festival' | 'concert'
  starts_at: string
  ends_at: string
  /** culoarea planetei, în paleta WAVEZ */
  color: string
  /** are loc acum (sau e cea curentă în demo) */
  live: boolean
  tagline: string
}

export const DEMO_DATA = true

/** „live” = văzut în ultimele 3 minute; altfel e ultimul loc cunoscut. */
export const LIVE_MS = 3 * 60_000
export const isLive = (p: Person, now = Date.now()) =>
  p.sharing && !!p.seen_at && now - new Date(p.seen_at).getTime() < LIVE_MS

export const SOURCE_LABEL: Record<LocationSource, string> = {
  gps: 'GPS',
  relay: 'prin alt telefon',
  beacon: 'brățară',
  gate: 'poartă',
  manual: 'ales de el',
}

export function seenAgo(iso: string | null, now = Date.now()) {
  if (!iso) return 'loc necunoscut'
  const min = Math.round((now - new Date(iso).getTime()) / 60_000)
  if (min < 1) return 'văzut acum'
  if (min < 60) return `văzut acum ${min} min`
  const h = Math.floor(min / 60)
  return h < 24 ? `văzut acum ${h} h` : 'văzut de mult'
}

// ------------------------------------------------------------------ date de probă (localStorage)

const KEY = 'wavez-demo-people-v1'
const MEET_KEY = 'wavez-intalnire' // punctul de întâlnire: rămâne vizibil fără semnal (cerut în task)

interface Store {
  me: Person
  people: Person[]
  groups: Group[]
}

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()

function seed(myName: string): Store {
  return {
    me: { id: 'me', name: myName, relation: 'me', zone: null, source: null, seen_at: null, sharing: false },
    people: [
      { id: 'p-lena', name: 'Lena', relation: 'friend', zone: 'scena-plajei', source: 'gps', seen_at: ago(1), sharing: true },
      { id: 'p-mihai', name: 'Mihai', relation: 'friend', zone: 'fata-scenei', source: 'relay', seen_at: ago(2), sharing: true },
      { id: 'p-ana', name: 'Ana', relation: 'friend', zone: 'faleza', source: 'beacon', seen_at: ago(14), sharing: true },
      { id: 'p-radu', name: 'Radu', relation: 'friend', zone: null, source: null, seen_at: null, sharing: false },
      { id: 'p-andrei', name: 'Andrei', relation: 'family', zone: 'intrarea-nord', source: 'gate', seen_at: ago(6), sharing: true },
    ],
    groups: [
      { id: 'g-plaja', name: 'Gașca de pe plajă', code: 'VAL742', member_ids: ['me', 'p-lena', 'p-mihai', 'p-ana', 'p-radu'], meeting_point: { zone: 'curtea-cu-nuci', note: 'la fântână, după concert' } },
    ],
  }
}

function load(myName = 'Eu'): Store {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Store
  } catch {
    /* date stricate: le refacem */
  }
  const s = seed(myName)
  save(s)
  return s
}

function save(s: Store) {
  localStorage.setItem(KEY, JSON.stringify(s))
  const meet = s.groups.find((g) => g.meeting_point)?.meeting_point
  if (meet) localStorage.setItem(MEET_KEY, JSON.stringify(meet))
}

/** Prietenii se „mișcă” puțin la fiecare citire, ca harta să pară vie în demo. */
function drift(s: Store): Store {
  const zones = ['intrarea-nord', 'fata-scenei', 'faleza', 'camping', 'curtea-cu-nuci', 'scena-plajei']
  const t = Math.floor(Date.now() / 45_000)
  s.people = s.people.map((p, i) => {
    if (!p.sharing || p.relation === 'family' || p.source === 'beacon') return p
    const zone = (t + i) % 5 === 0 ? zones[(t + i * 2) % zones.length] : p.zone
    return { ...p, zone, seen_at: new Date(Date.now() - (i % 2) * 40_000).toISOString() }
  })
  return s
}

const wait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 120))

export async function getPeople(myName?: string): Promise<Person[]> {
  const s = drift(load(myName))
  save(s)
  return wait([s.me, ...s.people])
}

export async function getGroups(): Promise<Group[]> {
  return wait(load().groups)
}

export async function createGroup(name: string): Promise<Group> {
  const s = load()
  const g: Group = { id: `g-${Date.now()}`, name: name.trim() || 'Grupul meu', code: Math.random().toString(36).slice(2, 8).toUpperCase(), member_ids: ['me'], meeting_point: null }
  s.groups.push(g)
  save(s)
  return wait(g)
}

export async function joinGroup(code: string): Promise<Group> {
  const s = load()
  const c = code.trim().toUpperCase()
  const g = s.groups.find((x) => x.code === c)
  if (!g) throw new Error('Nu găsim un grup cu codul ăsta. Verifică literele.')
  if (!g.member_ids.includes('me')) g.member_ids.push('me')
  save(s)
  return wait(g)
}

export async function leaveGroup(id: string): Promise<void> {
  const s = load()
  s.groups = s.groups.filter((g) => g.id !== id)
  save(s)
  await wait(null)
}

export async function setMeetingPoint(groupId: string, point: MeetingPoint | null): Promise<Group> {
  const s = load()
  const g = s.groups.find((x) => x.id === groupId)
  if (!g) throw new Error('Grupul nu mai există.')
  g.meeting_point = point
  save(s)
  if (!point) localStorage.removeItem(MEET_KEY)
  return wait(g)
}

/** „Sunt aici”: locul ales de mână (fără GPS sau în demo). */
export async function sendLocation(body: { zone: string }): Promise<Person> {
  const s = load()
  s.me = { ...s.me, zone: body.zone, source: 'manual', seen_at: new Date().toISOString(), sharing: true }
  save(s)
  return wait(s.me)
}

/** Pornește sau oprește „Împarte locația mea”. Cu serverul lui Ayan: startLocationSharing() din src/api/location.ts. */
export async function setSharing(on: boolean): Promise<Person> {
  const s = load()
  s.me = { ...s.me, sharing: on, ...(on ? {} : { zone: null, source: null, seen_at: null }) }
  save(s)
  return wait(s.me)
}

/** Ultimul punct de întâlnire salvat pe telefon: se vede și fără semnal. */
export function cachedMeetingPoint(): MeetingPoint | null {
  try {
    const raw = localStorage.getItem(MEET_KEY)
    return raw ? (JSON.parse(raw) as MeetingPoint) : null
  } catch {
    return null
  }
}

// ------------------------------------------------------------------ planetele (galaxia Talaz)

const PLANETS: Planet[] = [
  { slug: 'valuri', name: 'VALURI', city: 'Constanța', kind: 'festival', starts_at: '2027-07-15', ends_at: '2027-07-18', color: '#fbbf24', live: true, tagline: 'Festivalul de pe litoral, patru zile pe plajă.' },
  { slug: 'zenit', name: 'ZENIT', city: 'București', kind: 'festival', starts_at: '2027-06-04', ends_at: '2027-06-06', color: '#22d3ee', live: false, tagline: 'Electronic, sub cerul orașului.' },
  { slug: 'brumar', name: 'BRUMAR', city: 'Cluj-Napoca', kind: 'festival', starts_at: '2027-08-26', ends_at: '2027-08-29', color: '#fb7185', live: false, tagline: 'Indie și rock, la sfârșit de vară.' },
  { slug: 'amurg', name: 'AMURG', city: 'Timișoara', kind: 'concert', starts_at: '2027-09-11', ends_at: '2027-09-11', color: '#a78bfa', live: false, tagline: 'Un concert mare, la apus.' },
  { slug: 'crivat', name: 'CRIVĂȚ', city: 'Iași', kind: 'concert', starts_at: '2027-10-02', ends_at: '2027-10-02', color: '#34d399', live: false, tagline: 'Toamna, pe stadion.' },
]

export async function getPlanets(): Promise<Planet[]> {
  return wait(PLANETS)
}

const PLANET_KEY = 'wavez-planeta'
export const PLANET_EVENT = 'wavez:planeta'

export function chosenPlanet(): string {
  return localStorage.getItem(PLANET_KEY) ?? 'valuri'
}

export function choosePlanet(slug: string) {
  localStorage.setItem(PLANET_KEY, slug)
  window.dispatchEvent(new CustomEvent(PLANET_EVENT, { detail: slug }))
}
