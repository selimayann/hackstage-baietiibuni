// Owner: Robert. Fotografii de atmosferă (Wikimedia Commons, licențe libere; vezi media/CREDITS.md).
// Nu arată artiști sau locații reale VALURI: alegem una după genul evenimentului, ca imagine de ambianță.
// Fotografiile reale ale artiștilor de pe cardurile de eveniment sunt în eventPhotos.ts; cele de aici rămân rezerva.
// Fiecare poză are o variantă mică (640 px, pentru carduri) și una mare (pentru bannere).
import beachNight from './media/beach-night.webp'
import beachNightSm from './media/beach-night-sm.webp'
import beachParty from './media/beach-party.webp'
import beachPartySm from './media/beach-party-sm.webp'
import beachStage from './media/beach-stage.webp'
import beachStageSm from './media/beach-stage-sm.webp'
import crowdLights from './media/crowd-lights.webp'
import crowdLights1280 from './media/crowd-lights-1280.webp'
import crowdLights800 from './media/crowd-lights-800.webp'
import crowdLightsSm from './media/crowd-lights-sm.webp'
import danceBeach from './media/dance-beach.webp'
import danceBeachSm from './media/dance-beach-sm.webp'
import heroSunset from './media/hero-sunset.webp'
import heroSunsetSm from './media/hero-sunset-sm.webp'
import seaSunset from './media/sea-sunset.webp'
import seaSunsetSm from './media/sea-sunset-sm.webp'
import umbrellas from './media/umbrellas.webp'
import umbrellasSm from './media/umbrellas-sm.webp'

export interface Photo {
  /** 640 px lățime, pentru carduri */
  sm: string
  /** 1200–1920 px lățime */
  lg: string
  /** pentru `srcSet`, cu `sizes` potrivit locului */
  srcSet: string
}

const photo = (sm: string, lg: string, lgWidth: number, extra = ''): Photo => ({ sm, lg, srcSet: `${sm} 640w, ${extra}${lg} ${lgWidth}w` })

export const PHOTOS = {
  beachNight: photo(beachNightSm, beachNight, 1200),
  beachParty: photo(beachPartySm, beachParty, 1200),
  beachStage: photo(beachStageSm, beachStage, 1400),
  crowdLights: photo(crowdLightsSm, crowdLights, 1920, `${crowdLights800} 800w, ${crowdLights1280} 1280w, `),
  danceBeach: photo(danceBeachSm, danceBeach, 1200),
  heroSunset: photo(heroSunsetSm, heroSunset, 1400),
  seaSunset: photo(seaSunsetSm, seaSunset, 1400),
  umbrellas: photo(umbrellasSm, umbrellas, 1200),
}
const P = PHOTOS

const POOLS: [string[], Photo[]][] = [
  [['festival'], [P.crowdLights, P.beachStage]],
  [['sunset', 'deep house'], [P.beachParty, P.heroSunset]],
  [['techno', 'house', 'drum & bass', 'electronica', 'hip-hop'], [P.beachStage, P.crowdLights, P.beachNight]],
  [['rock', 'punk', 'folk-rock'], [P.beachStage, P.crowdLights]],
  [['jazz', 'soul', 'r&b', 'balkan', 'brass', 'synth-pop'], [P.danceBeach, P.beachNight]],
  [['acustic', 'pop', 'stand-up', 'comedie'], [P.seaSunset, P.heroSunset]],
]

const LOCATIONS: Record<string, Photo> = {
  'faleza-valurilor': P.seaSunset,
  'curtea-cu-nuci': P.danceBeach,
  'scena-plajei': P.beachStage,
  'scena-dunelor': P.crowdLights,
}

function hash(s: string) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

/** Fotografia unui eveniment: după primul gen recunoscut, apoi variată după slug. */
export function eventPhoto(slug: string, tags: string[] = []): Photo {
  const t = tags.map((x) => x.toLowerCase())
  const pool = POOLS.find(([keys]) => keys.some((k) => t.includes(k)))?.[1] ?? [P.heroSunset, P.seaSunset, P.umbrellas]
  return pool[hash(slug) % pool.length]
}

export function locationPhoto(slug: string): Photo {
  return LOCATIONS[slug] ?? [P.umbrellas, P.heroSunset, P.beachNight][hash(slug) % 3]
}

/** O poză stabilă pentru un id oarecare (postare, clip), din fotografiile noastre libere de drepturi. */
export function photoFor(seed: string): Photo {
  const all = Object.values(PHOTOS)
  return all[[...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 3) % all.length]
}
