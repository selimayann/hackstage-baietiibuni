// Petru: punctele hărții reale de pe /prieteni (tu și prietenii cu coordonate). Separat de FriendsRealMap,
// ca Leaflet să se încarce doar când se deschide harta.
import type { LastPlace, Person } from '../../api/types'
import { seenAgo } from '../../components/hud/people'

export type MapPoint = { id: string; name: string; kind: 'me' | 'friend' | 'family'; lat: number; lng: number; accuracy: number | null; live: boolean; note: string }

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
