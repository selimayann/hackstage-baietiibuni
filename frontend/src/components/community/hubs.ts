// Owner: Robert. Artiștii cu hub (#106), pentru banda din Comunitate și Acasă și pentru „Abonamentele mele”.
import { getArtistHub, getTour } from '../../api/client'
import type { ArtistHub } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { useLoad } from './useCommunity'

/** Artiștii cu hub: cei care au și concerte în alte orașe (din calendarul unic). */
async function loadHubs(): Promise<ArtistHub[]> {
  const tour = await getTour()
  const slugs = [...new Set(tour.filter((t) => !t.event_slug).map((t) => t.artist_slug))]
  const hubs = await Promise.all(slugs.map((s) => getArtistHub(s).catch(() => null)))
  return hubs.filter((h): h is ArtistHub => !!h && h.tiers.length > 0).sort((a, b) => b.followers - a.followers)
}

export function useHubs(enabled = true) {
  const { user } = useAuth()
  return useLoad<ArtistHub[]>(enabled ? loadHubs : null, [user?.id, enabled])
}

