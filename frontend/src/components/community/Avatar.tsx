// Owner: Robert. Avatarele din Comunitate și din Prieteni: artistul cu fotografia lui (sau pe posterul lui desenat),
// omul pe o culoare de festival.
import PosterArt from '../discovery/PosterArt'
import { artistPhoto, creditText } from './artistPhotos'

const POPS = ['bg-pop-lime', 'bg-pop-cyan', 'bg-pop-coral', 'bg-pop-pink', 'bg-pop-sun']

export function popFor(seed: string) {
  let h = 7
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return POPS[h % POPS.length]
}

/** Artist: fotografia lui, dacă avem una cu drepturi clare (artistPhotos.ts); altfel posterul desenat, cu inițiala deasupra. */
export function ArtistAvatar({ slug, name, className = 'size-10 text-base' }: { slug: string; name: string; className?: string }) {
  const photo = artistPhoto(slug, name)
  if (photo)
    return (
      <span aria-hidden="true" title={creditText(photo)} className={`relative block shrink-0 overflow-hidden rounded-full bg-subtle ${className}`}>
        <img src={photo.avatar} alt="" width={320} height={320} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      </span>
    )
  return (
    <span aria-hidden="true" className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full font-display font-bold text-white ${className}`}>
      <PosterArt seed={slug} className="absolute inset-0 h-full w-full" />
      <span className="relative drop-shadow">{name[0]}</span>
    </span>
  )
}

/** Om: inițiala pe o culoare de festival, aceeași de fiecare dată pentru același nume. */
export function PersonAvatar({ name, seed, className = 'size-10 text-base' }: { name: string; seed?: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full font-display font-bold text-canvas ${popFor(seed ?? name)} ${className}`}>
      {name[0]?.toUpperCase()}
    </span>
  )
}
