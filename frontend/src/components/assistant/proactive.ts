// Helios vorbește primul: ce îi spune omului fără să fie întrebat. Folosit de bula din colț și de /zirka.
// 1. o avertizare din /live (aglomerație, căldură), cu zona liberă cea mai apropiată;
// 2. concertul care începe în 45 de minute, cu cât ai de mers (GET /assistant/nudge);
// 3. altfel, o întrebare potrivită paginii (pe un eveniment: „Te ajut să alegi biletul?”).
// Fiecare vine cu întrebarea pe care o trimite când omul o apasă.
import type { HeliosShowNudge } from '../../api/client'
import type { LiveStatus } from '../../api/types'

export interface Nudge {
  /** cheia: o avertizare apăsată o dată nu mai apare */
  id: string
  text: string
  /** ce îl întreabă omul pe Helios când apasă */
  prompt: string
  /** link direct (de exemplu harta cu zona liberă) */
  to?: string
  urgent: boolean
}

/** Avertizarea cea mai importantă, spusă ca Helios: „E plin la X. Eu aș merge la Y, e liber acum.” */
export function crowdNudge(live: LiveStatus | null | undefined): Nudge | null {
  const alerts = live?.alerts ?? []
  const a = alerts.find((x) => x.severity === 'critical') ?? alerts.find((x) => x.kind === 'crowd') ?? alerts[0]
  if (!a || !live) return null
  if (a.kind === 'heat') return { id: a.id, text: `${a.title}. ${a.body}`, prompt: 'Unde găsesc apă și umbră?', to: '/harta?spre=water', urgent: true }
  const zone = live.zones.find((z) => z.slug === a.zone_slug)
  const free = live.zones.filter((z) => z.slug !== a.zone_slug && z.level === 'ok').sort((x, y) => x.density - y.density)[0]
  const where = zone?.name ?? a.title.replace(/^Aglomerat:\s*/, '')
  return free
    ? { id: a.id, text: `E plin la ${where}. Eu aș merge la ${free.name}, e liber acum.`, prompt: 'Unde e liber acum?', to: `/harta?place=${free.slug}`, urgent: true }
    : { id: a.id, text: `E plin la ${where}. ${a.body}`, prompt: 'Unde e liber acum?', to: `/harta?place=${a.zone_slug}`, urgent: true }
}

/** Concertul care începe curând („Smiley începe în 20 de minute, ești la 8 minute de mers”). */
export function showNudge(show: HeliosShowNudge | null | undefined): Nudge | null {
  if (!show) return null
  return { id: show.id, text: show.text, prompt: show.prompt, to: show.to, urgent: show.has_ticket || show.starts_in <= 15 }
}

/** O întrebare potrivită paginii deschise, ca Helios să se ofere el. */
export function pageNudge(pathname: string): Nudge | null {
  const page = pathname.split('/')[1] ?? ''
  const N = (text: string, prompt: string): Nudge => ({ id: `pagina:${page}`, text, prompt, urgent: false })
  if (page === 'eveniment') return N('Te ajut să alegi biletul?', 'Ce bilet mi se potrivește la evenimentul ăsta și cât costă cu tot cu comisioane?')
  if (page === 'artist') return N('Vrei să știi când cântă?', 'Când și unde cântă artistul ăsta și cât costă biletele?')
  if (page === 'harta') return N('Caut ceva pe hartă?', 'Unde e cel mai apropiat punct de apă și cea mai apropiată toaletă?')
  if (page === 'prieteni') return N('Îți caut prietenii?', 'Unde sunt prietenii mei acum?')
  if (page === 'cazare' || page === 'transport' || page === 'drum') return N('Te ajut cu autobuzul?', 'Când pleacă următorul autobuz spre festival din stația mea și cât costă?')
  return null
}
