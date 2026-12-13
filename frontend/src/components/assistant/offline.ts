// Helios fără semnal. La festival rețeaua cade des: când serverul nu răspunde, Helios răspunde din ce a salvat
// pe telefon cât era semnal: locurile de pe hartă (apă, toalete, punct medical, intrări, mâncare), întrebările
// frecvente și ultimele locuri știute ale prietenilor (getPeopleOffline, din src/api/location.ts).
// Nu inventează nimic: dacă nu găsește, spune ce poate face fără semnal.
// Tot fără semnal: urgențe (112, punctul medical, copil pierdut), programul concertelor, biletele tale,
// autobuzele și locul de întâlnire cu grupul.
import { getEvents, getFaq, getMyTickets, getPlaces, getRegulament, getTrips } from '../../api/client'
import { getPeopleOffline } from '../../api/location'
import type { AssistantAction, ChatResponse, FaqItem, Place, PlaceCategory } from '../../api/types'
import { seenAgo } from '../hud/people'

const PLACES_KEY = 'helios-offline-locuri'
const FAQ_KEY = 'helios-offline-faq'
const RULES_KEY = 'helios-offline-regulament'
const EVENTS_KEY = 'helios-offline-program'
const TICKETS_KEY = 'helios-offline-bilete'
const TRIPS_KEY = 'helios-offline-autobuze'

type SavedEvent = { slug: string; title: string; starts_at: string; ends_at?: string; location_name: string }
type SavedTicket = { event_title?: string; product_name: string; valid_on?: string; status: string; holder_name?: string | null }
type SavedTrip = { from: string; to: string; departs_at: string; seats_left: number }

/** Ce știe Helios și fără semnal: butoanele din chat (fiecare trimite întrebarea lui). */
export const OFFLINE_SUGGESTIONS: { label: string; prompt: string; icon: 'sos' | 'water' | 'toilet' | 'medical' | 'friends' | 'music' | 'ticket' | 'bus' | 'rules' | 'meet' }[] = [
  { label: 'Urgență', prompt: 'Am o urgență, ce fac?', icon: 'sos' },
  { label: 'Apă', prompt: 'Unde găsesc apă?', icon: 'water' },
  { label: 'Toalete', prompt: 'Unde sunt toaletele?', icon: 'toilet' },
  { label: 'Punct medical', prompt: 'Unde e punctul medical?', icon: 'medical' },
  { label: 'Prietenii mei', prompt: 'Unde sunt prietenii mei?', icon: 'friends' },
  { label: 'Cine cântă azi', prompt: 'Cine cântă azi?', icon: 'music' },
  { label: 'Biletele mele', prompt: 'Care sunt biletele mele?', icon: 'ticket' },
  { label: 'Autobuze', prompt: 'Când pleacă autobuzele?', icon: 'bus' },
  { label: 'M-am pierdut de grup', prompt: 'M-am pierdut de grup, ce fac?', icon: 'meet' },
  { label: 'Ce am voie să aduc', prompt: 'Ce am voie să aduc?', icon: 'rules' },
]

const read = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* fără loc de stocare: Helios fără semnal știe mai puțin, restul merge */
  }
}

/** Cât e semnal: salvează pe telefon ce îi trebuie lui Helios offline. Se cheamă când se deschide panoul. */
export async function warmOffline(loggedIn: boolean) {
  const [places, faq, rules, events, trips, tickets] = await Promise.allSettled([
    getPlaces(), getFaq(), getRegulament(), getEvents(), getTrips(), loggedIn ? getMyTickets() : Promise.resolve([]),
  ])
  if (events.status === 'fulfilled')
    write(EVENTS_KEY, events.value.map(({ slug, title, starts_at, ends_at, location_name }) => ({ slug, title, starts_at, ends_at, location_name })).slice(0, 300))
  if (trips.status === 'fulfilled')
    write(TRIPS_KEY, trips.value.map(({ from, to, departs_at, seats_left }) => ({ from, to, departs_at, seats_left })).slice(0, 60))
  // fără codul QR: în chat spunem doar ce bilete ai, iar QR-ul îl arată portofelul
  if (tickets.status === 'fulfilled')
    write(TICKETS_KEY, tickets.value.map(({ event_title, product_name, valid_on, status, holder_name }) => ({ event_title, product_name, valid_on, status, holder_name })))
  if (rules.status === 'fulfilled') write(RULES_KEY, rules.value.markdown)
  if (places.status === 'fulfilled')
    write(PLACES_KEY, places.value.map(({ slug, name, category, description }) => ({ slug, name, category, description: description?.slice(0, 140) })))
  if (faq.status === 'fulfilled') write(FAQ_KEY, faq.value)
  if (loggedIn) await getPeopleOffline().catch(() => null) // o salvează singură pentru mai târziu
}

/** Eroare de rețea (nu de la server): fetch a picat sau telefonul știe că e offline. */
export const isOffline = (e: unknown) => (typeof navigator !== 'undefined' && !navigator.onLine) || e instanceof TypeError

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')

const TOPICS: { words: RegExp; category: PlaceCategory; intro: string }[] = [
  { words: /\b(medic|doctor|ambulant|rau|ranit|lesin|sange|urgent|prim ajutor|medical)/, category: 'medical', intro: 'Punctele medicale' },
  { words: /\b(apa|sete|water|bea)\b/, category: 'water', intro: 'Apă rece găsești la' },
  { words: /\b(toalet|wc|baie|bai)\b/, category: 'toalete', intro: 'Toaletele' },
  { words: /\b(intrar|poart|iesir|acces)/, category: 'intrari', intro: 'Intrările' },
  { words: /\b(mananc|mancare|foame|burger|pizza)/, category: 'mancare', intro: 'De mâncare găsești la' },
  { words: /\b(cafea|coffee)/, category: 'cafea', intro: 'Cafea găsești la' },
  { words: /\b(informat|info|pierdut obiect|obiecte pierdute|am pierdut|lost)/, category: 'info', intro: 'Punctele de informații' },
]
const SOS = /\b(urgent|112|ajutor|ambulanta|politie|furat|agresat|ma simt rau|lesin|accident|incendiu|copilul|copil pierdut)/
const LOST = /\b(m am pierdut|ne am pierdut|pierdut de grup|pierdut de prieteni|ma pierd|punct de intalnire|ne intalnim)/
const SCHEDULE = /\b(cine canta|canta|program|concert|line ?up|scena|la ce ora|cand incepe|diseara|azi|maine)/
const TICKETS = /\b(bilet|bilete|qr|abonament|intrare cu)/
const BUS = /\b(autobuz|transport|navet|shuttle|cum ajung|plec|plecare|tren)/
const ABOUT = /\b(fara semnal|fara internet|offline|ce poti|ce stii|ce poti face|cu ce ma ajuti)/

const time = (iso: string) => new Date(iso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })
const day = (iso: string) => new Date(iso).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' })
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
const FRIENDS = /\b(prieten|unde e|unde este|unde sunt|gasesc pe|copil|mama|tata|fratele|sora)/
const STOP = new Set(['ce', 'de', 'la', 'si', 'cu', 'in', 'pe', 'e', 'este', 'sunt', 'un', 'o', 'pot', 'care', 'cum', 'unde', 'imi', 'mi', 'sa', 'nu', 'am', 'se', 'ai', 'ma', 'eu'])

const OFFLINE_NOTE = 'Fără semnal acum, așa că îți răspund din ce am salvat pe telefon.'

/** Răspunsul lui Helios fără rețea, în aceeași formă ca ChatResponse. */
export async function offlineAnswer(question: string): Promise<ChatResponse> {
  const q = plain(question)
  const places = read<Place[]>(PLACES_KEY) ?? []
  const actions: AssistantAction[] = []
  const say = (text: string) => ({ reply: `${OFFLINE_NOTE}\n\n${text}`, actions })
  const nearest = (category: PlaceCategory) => places.filter((p) => p.category === category).slice(0, 2)

  // 0. urgențe: întâi siguranța, mereu, cu sau fără locuri salvate
  if (SOS.test(q)) {
    const med = nearest('medical')
    for (const p of med) actions.push({ type: 'show_place', slug: p.slug, label: p.name })
    const child = /\bcopil/.test(q)
    if (child) actions.push({ type: 'navigate', path: '/familie', label: 'Unde e copilul (Familie)' })
    return say(
      [
        '**Sună la 112** dacă e în pericol cineva. Merge și fără internet, chiar și fără cartelă.',
        med.length ? `Cel mai apropiat punct medical: **${med.map((p) => p.name).join('** sau **')}**.` : 'Punctul medical îl găsești pe hartă, se deschide și fără semnal.',
        'Oricine din staff (cu vestă) te poate ajuta pe loc.',
        child ? 'Copil pierdut: spune-i primului om din staff și mergi la cea mai apropiată poartă. Copiii cu brățara WAVEZ apar la tine în **Familie**.' : '',
      ].filter(Boolean).join('\n\n'),
    )
  }

  // 0b. ce poate face Helios fără semnal
  if (ABOUT.test(q)) return say(capabilities())

  // 0c. pierdut de grup: locul de întâlnire și ultimele locuri ale prietenilor
  if (LOST.test(q)) {
    const info = nearest('intrari')[0] ?? nearest('info')[0] // o poartă e locul pe care îl găsește oricine
    if (info) actions.push({ type: 'show_place', slug: info.slug, label: info.name })
    actions.push({ type: 'navigate', path: '/prieteni', label: 'Prietenii pe hartă' })
    return say(
      `Stai pe loc câteva minute: e mai ușor să te găsească ei.${info ? ` Dacă ați stabilit un loc, mergeți acolo; altfel, cel mai bun punct de întâlnire e **${info.name}**.` : ''}\n\n` +
        'Ultimele locuri știute ale prietenilor tăi le vezi în **Prieteni**, chiar și fără semnal. Când revine rețeaua, se actualizează.',
    )
  }

  // 1. un prieten, după nume sau „unde e…”
  const { people } = await getPeopleOffline().catch(() => ({ people: [] as Awaited<ReturnType<typeof getPeopleOffline>>['people'] }))
  const named = people.filter((p) => q.includes(plain(p.first_name).trim()))
  // un nume scris cu majusculă („Unde e Andrei?”) care nu e printre oamenii salvați
  const asked = question.match(/(?<!^)\b\p{Lu}\p{Ll}+/u)?.[0]
  const isPlace = asked && places.some((pl) => plain(pl.name).includes(plain(asked).trim()))
  if (FRIENDS.test(q) && asked && !isPlace && !named.length && !TOPICS.some((t) => t.words.test(q))) {
    const others = people.filter((p) => p.sharing && p.place).map((p) => p.first_name)
    return say(`Nu-l am pe **${asked}** printre oamenii tăi salvați pe telefon.${others.length ? ` Știu unde erau ultima dată: ${others.join(', ')}.` : ''}`)
  }
  if (named.length || (FRIENDS.test(q) && people.length && !TOPICS.some((t) => t.words.test(q)))) {
    const list = (named.length ? named : people).slice(0, 5)
    const lines = list.map((p) =>
      !p.sharing ? `- **${p.first_name}** nu își împarte locația.`
        : p.place?.zone_name ? `- **${p.first_name}**: ${p.place.zone_name}, ${seenAgo(p.place.seen_at)}.`
          : `- **${p.first_name}**: nu știu încă unde e.`,
    )
    for (const p of list) if (p.sharing && p.place) actions.push({ type: 'locate', user_id: p.user_id, zone: p.place.zone, label: `${p.first_name} pe hartă` })
    return say(`Ultimele locuri știute:\n${lines.join('\n')}\n\nCând revine semnalul, le actualizez.`)
  }

  // 1b. biletele tale (salvate fără codul QR, care e în portofel)
  if (TICKETS.test(q) && !/\b(cumpar|pret|cost|mai sunt)/.test(q)) {
    const tickets = read<SavedTicket[]>(TICKETS_KEY) ?? []
    actions.push({ type: 'navigate', path: '/biletele-mele', label: 'Biletele mele (QR)' })
    if (!tickets.length) return say('Nu am bilete salvate pe telefon. Codurile QR ale biletelor tale se deschid din **Biletele mele**, și fără semnal, dacă le-ai deschis o dată.')
    const lines = tickets.slice(0, 6).map((t) => `- **${t.event_title ?? t.product_name}**${t.valid_on ? `, ${t.valid_on}` : ''}${t.holder_name ? ` (pe numele ${t.holder_name})` : ''}${t.status === 'checked_in' ? ': deja folosit' : ''}`)
    return say(`Biletele tale:\n${lines.join('\n')}\n\nLa poartă arăți codul QR din **Biletele mele**.`)
  }

  // 1c. programul: cine cântă azi, diseară, mâine, sau un artist după nume
  if (SCHEDULE.test(q) || (read<SavedEvent[]>(EVENTS_KEY) ?? []).some((e) => q.includes(plain(e.title).trim()) && plain(e.title).trim().length > 3)) {
    const events = (read<SavedEvent[]>(EVENTS_KEY) ?? []).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    if (events.length) {
      const now = new Date()
      const byName = events.filter((e) => plain(e.title).trim().length > 3 && q.includes(plain(e.title).trim()))
      const tomorrow = new Date(now.getTime() + 86_400_000)
      const want = byName.length ? byName
        : /\bmaine\b/.test(q) ? events.filter((e) => sameDay(new Date(e.starts_at), tomorrow))
          : events.filter((e) => sameDay(new Date(e.starts_at), now) && new Date(e.ends_at ?? e.starts_at) >= now)
      const list = (want.length ? want : events.filter((e) => new Date(e.starts_at) >= now)).slice(0, 6)
      if (list.length) {
        for (const e of list.slice(0, 2)) actions.push({ type: 'open_event', slug: e.slug, label: e.title })
        const head = want.length ? (byName.length ? 'Când cântă:' : /\bmaine\b/.test(q) ? 'Mâine:' : 'Azi:') : 'Azi nu mai e niciun concert. Urmează:'
        return say(`${head}\n${list.map((e) => `- **${e.title}**: ${sameDay(new Date(e.starts_at), now) ? '' : `${day(e.starts_at)}, `}ora ${time(e.starts_at)}, ${e.location_name}`).join('\n')}`)
      }
    }
  }

  // 1d. autobuzele
  if (BUS.test(q)) {
    const trips = (read<SavedTrip[]>(TRIPS_KEY) ?? []).filter((t) => new Date(t.departs_at) >= new Date()).sort((a, b) => a.departs_at.localeCompare(b.departs_at))
    actions.push({ type: 'navigate', path: '/transport', label: 'Autobuze' })
    if (trips.length)
      return say(`Următoarele autobuze:\n${trips.slice(0, 5).map((t) => `- **${t.from} → ${t.to}**: ${day(t.departs_at)}, ora ${time(t.departs_at)}${t.seats_left ? `, ${t.seats_left} locuri` : ', plin'}`).join('\n')}\n\nLocurile se cumpără când revine semnalul.`)
  }

  // 2. un loc de pe hartă: apă, toalete, punct medical, intrări, mâncare
  const topic = TOPICS.find((t) => t.words.test(q))
  if (topic) {
    const found = places.filter((p) => p.category === topic.category).slice(0, 4)
    const sos = topic.category === 'medical' ? '\n\nLa o urgență sună la **112** sau cere ajutor oricărui om din staff.' : ''
    if (!found.length) return say(`Nu am salvat pe telefon locurile de tipul ăsta.${sos || ' Uită-te pe harta din aplicație: se deschide și fără semnal.'}`)
    for (const p of found.slice(0, 2)) actions.push({ type: 'show_place', slug: p.slug, label: p.name })
    return say(`${topic.intro}:\n${found.map((p) => `- **${p.name}**${p.description ? `: ${p.description}` : ''}`).join('\n')}${sos}`)
  }

  // 3. întrebările frecvente, după cuvintele comune
  const words = q.split(' ').filter((w) => w.length > 2 && !STOP.has(w))
  const faq = read<FaqItem[]>(FAQ_KEY) ?? []
  const best = faq
    .map((f) => {
      const text = plain(`${f.question} ${f.answer}`)
      return { f, score: words.filter((w) => text.includes(w.slice(0, Math.max(4, w.length - 2)))).length }
    })
    .sort((a, b) => b.score - a.score)[0]
  if (best && best.score >= Math.min(2, words.length)) return say(`${best.f.answer}\n\n(Întrebări frecvente: ${best.f.question})`)

  // 4. regulamentul: rândurile care se potrivesc, cu titlul articolului
  const rules = read<string>(RULES_KEY) ?? ''
  const stem = (w: string) => w.slice(0, Math.max(4, w.length - 2))
  // un cuvânt rar („sticlă”) spune mai mult decât unul care apare peste tot („intra”)
  const lines = rules.split('\n').map(plain)
  const weight = Object.fromEntries(words.map((w) => [w, 1 / Math.max(1, lines.filter((l) => l.includes(stem(w))).length)]))
  let section = ''
  const hits: { section: string; line: string; score: number }[] = []
  for (const line of rules.split('\n')) {
    if (line.startsWith('## ')) section = line.slice(3).trim()
    else if (line.trim().length > 3 && section) {
      const text = plain(line)
      const score = words.reduce((sum, w) => sum + (text.includes(stem(w)) ? weight[w] : 0), 0)
      if (score) hits.push({ section, line: line.replace(/^[-*]\s*/, '').trim(), score })
    }
  }
  hits.sort((a, b) => b.score - a.score)
  if (hits.length) {
    const top = hits.filter((h) => h.section === hits[0].section).slice(0, 3)
    return say(`Din regulament, la **${top[0].section}**:\n${top.map((h) => `- ${h.line}`).join('\n')}\n\n(Regulament, ${top[0].section})`)
  }

  return say(`La asta nu pot răspunde fără internet.\n\n${capabilities()}`)
}

/** Ce poate face Helios fără semnal, spus omului. */
export function capabilities() {
  return (
    'Fără semnal te ajut cu: **urgențe** (112, punctul medical), **apă**, **toalete**, **mâncare**, **intrări**, ' +
    '**unde sunt prietenii tăi**, **cine cântă azi**, **biletele tale**, **autobuze**, **ce faci dacă te-ai pierdut de grup**, ' +
    '**ce ai voie să aduci** și **întrebările frecvente**.'
  )
}

/** Următorii pași după un răspuns: ce n-a întrebat încă omul. Fără semnal, doar ce merge offline. */
export function nextPrompts(asked: string[], pagePrompts: string[], online: boolean): string[] {
  const done = new Set(asked.map((a) => a.trim()))
  const offline = OFFLINE_SUGGESTIONS.map((o) => o.prompt).filter((p) => !done.has(p))
  if (!online) return offline.slice(0, 4)
  const page = pagePrompts.filter((p) => !done.has(p))
  return [...new Set([...page.slice(0, 2), ...offline.slice(1, 3)])].slice(0, 4)
}
