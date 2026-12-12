// Owner: Robert. Fotografii de atmosferă (Wikimedia Commons, licențe libere; vezi media/CREDITS.md).
// Nu arată artiști sau locații reale VALURI: alegem una după genul evenimentului, ca imagine de ambianță.
import beachNight from './media/beach-night.webp'
import beachParty from './media/beach-party.webp'
import beachStage from './media/beach-stage.webp'
import crowdLights from './media/crowd-lights.webp'
import danceBeach from './media/dance-beach.webp'
import heroSunset from './media/hero-sunset.webp'
import seaSunset from './media/sea-sunset.webp'
import umbrellas from './media/umbrellas.webp'

export const PHOTOS = { beachNight, beachParty, beachStage, crowdLights, danceBeach, heroSunset, seaSunset, umbrellas }

const POOLS: [string[], string[]][] = [
  [['festival'], [crowdLights, beachStage]],
  [['sunset', 'deep house'], [beachParty, heroSunset]],
  [['techno', 'house', 'drum & bass', 'electronica', 'hip-hop'], [beachStage, crowdLights, beachNight]],
  [['rock', 'punk', 'folk-rock'], [beachStage, crowdLights]],
  [['jazz', 'soul', 'r&b', 'balkan', 'brass', 'synth-pop'], [danceBeach, beachNight]],
  [['acustic', 'pop', 'stand-up', 'comedie'], [seaSunset, heroSunset]],
]

const LOCATIONS: Record<string, string> = {
  'faleza-valurilor': seaSunset,
  'curtea-cu-nuci': danceBeach,
  'scena-plajei': beachStage,
  'scena-dunelor': crowdLights,
}

function hash(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/** Fotografia unui eveniment: după primul gen recunoscut, apoi variată după slug. */
export function eventPhoto(slug: string, tags: string[] = []) {
  const t = tags.map((x) => x.toLowerCase())
  const pool = POOLS.find(([keys]) => keys.some((k) => t.includes(k)))?.[1] ?? [heroSunset, seaSunset, umbrellas]
  return pool[hash(slug) % pool.length]
}

export function locationPhoto(slug: string) {
  return LOCATIONS[slug] ?? [umbrellas, heroSunset, beachNight][hash(slug) % 3]
}
