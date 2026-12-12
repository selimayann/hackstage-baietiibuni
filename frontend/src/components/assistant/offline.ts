// Helios fără semnal. La festival rețeaua cade des: când serverul nu răspunde, Helios răspunde din ce a salvat
// pe telefon cât era semnal: locurile de pe hartă (apă, toalete, punct medical, intrări, mâncare), întrebările
// frecvente și ultimele locuri știute ale prietenilor (getPeopleOffline, din src/api/location.ts).
// Nu inventează nimic: dacă nu găsește, spune ce poate face fără semnal.
import { getFaq, getPlaces, getRegulament } from '../../api/client'
import { getPeopleOffline } from '../../api/location'
import type { AssistantAction, ChatResponse, FaqItem, Place, PlaceCategory } from '../../api/types'
import { seenAgo } from '../hud/people'

const PLACES_KEY = 'helios-offline-locuri'
const FAQ_KEY = 'helios-offline-faq'
const RULES_KEY = 'helios-offline-regulament'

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
  const [places, faq, rules] = await Promise.allSettled([getPlaces(), getFaq(), getRegulament()])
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
]
const FRIENDS = /\b(prieten|unde e|unde este|unde sunt|gasesc pe|copil|mama|tata|fratele|sora)/
const STOP = new Set(['ce', 'de', 'la', 'si', 'cu', 'in', 'pe', 'e', 'este', 'sunt', 'un', 'o', 'pot', 'care', 'cum', 'unde', 'imi', 'mi', 'sa', 'nu', 'am', 'se', 'ai', 'ma', 'eu'])

const OFFLINE_NOTE = 'Fără semnal acum, așa că îți răspund din ce am salvat pe telefon.'

/** Răspunsul lui Helios fără rețea, în aceeași formă ca ChatResponse. */
export async function offlineAnswer(question: string): Promise<ChatResponse> {
  const q = plain(question)
  const places = read<Place[]>(PLACES_KEY) ?? []
  const actions: AssistantAction[] = []
  const say = (text: string) => ({ reply: `${OFFLINE_NOTE}\n\n${text}`, actions })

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

  return say(
    'La asta nu pot răspunde fără internet. Fără semnal te ajut cu: **apă**, **toalete**, **punctul medical**, **intrări**, ' +
      '**mâncare**, **unde sunt prietenii tăi** și **întrebările frecvente**. La o urgență sună la **112**.',
  )
}
