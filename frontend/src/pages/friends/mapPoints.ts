// Petru și Robert: punctele hărții reale de pe /prieteni (tu și prietenii cu un loc precis). Separat de FriendsRealMap,
// ca Leaflet să se încarce doar când se deschide harta.
import type { LastPlace, Person } from '../../api/types'
import { seenAgo } from '../../components/hud/people'

export type MapPoint = { id: string; name: string; kind: 'me' | 'friend' | 'family'; lat: number; lng: number; accuracy: number | null; live: boolean; note: string }

/** Peste marja asta (în metri), coordonatele nu ajută pe nimeni să găsească un om: nu le arătăm (#339). */
export const MAX_ACCURACY = 100
const KEEP_MS = 24 * 3600_000
const LIVE_MS = 120_000

export const isImprecise = (pl: LastPlace | null | undefined) => !!pl?.exact && (pl.accuracy ?? 0) > MAX_ACCURACY

/**
 * Locul de arătat pentru un om. Un loc imprecis nu îl înlocuiește pe ultimul bun, care rămâne cu ora lui.
 * Fără unul bun, întoarce un loc gol: nici zona nu e sigură, pentru că e dedusă din aceleași coordonate.
 * `good` ține minte ultimul loc bun, doar cât e pagina deschisă; cine oprește împărțirea dispare și de acolo.
 */
export function settle(good: Map<string, LastPlace>, id: string, pl: LastPlace | null): LastPlace | null {
  if (!pl) {
    good.delete(id)
    return null
  }
  if (!isImprecise(pl)) {
    good.set(id, pl)
    return pl
  }
  const last = good.get(id)
  const age = last ? Date.now() - Date.parse(last.seen_at) : Infinity
  if (last && age < KEEP_MS) return { ...last, live: age < LIVE_MS }
  return { ...pl, zone: null, zone_name: null, where: null, planet: null, lat: null, lng: null, exact: false, live: false }
}

export function toPoints(me: LastPlace | null | undefined, people: Person[], now: number, live: (p: Person) => boolean): MapPoint[] {
  const out: MapPoint[] = []
  if (me?.exact && me.lat != null && me.lng != null)
    out.push({ id: 'me', name: 'Tu', kind: 'me', lat: me.lat, lng: me.lng, accuracy: me.accuracy, live: me.live, note: seenAgo(me.seen_at, now) })
  for (const p of people) {
    const pl = p.place
    if (!pl?.exact || pl.lat == null || pl.lng == null) continue
    const via = pl.source === 'relay' ? 'auzit prin Bluetooth' : ''
    out.push({ id: String(p.user_id), name: p.first_name, kind: p.relation === 'family' ? 'family' : 'friend', lat: pl.lat, lng: pl.lng, accuracy: pl.accuracy, live: live(p), note: [seenAgo(pl.seen_at, now).replace('văzut ', ''), via].filter(Boolean).join(' · ') })
  }
  return out
}
