// Owner: Robert. Fotografiile reale ale artiștilor din Comunitate: doar fișiere de pe Wikimedia Commons, cu licență
// liberă, autorul și sursa notate (vezi artists/CREDITS.md). Un artist fără poză liberă rămâne pe posterul desenat.
// Unde apare o poză de aici, apare și creditul ei (PhotoCredit.tsx): licențele CC BY și CC BY-SA cer asta.
import alexVelea from './artists/alex-velea.webp'
import alexVeleaAvatar from './artists/alex-velea-avatar.webp'
import irinaRimes from './artists/irina-rimes.webp'
import irinaRimesAvatar from './artists/irina-rimes-avatar.webp'
import smiley from './artists/smiley.webp'
import smileyAvatar from './artists/smiley-avatar.webp'
import theoRose from './artists/theo-rose.webp'
import theoRoseAvatar from './artists/theo-rose-avatar.webp'

export interface PhotoCredit {
  author: string
  /** numele scurt al licenței, cu versiune */
  license: string
  licenseUrl: string
  /** pagina fișierului pe Wikimedia Commons */
  sourceUrl: string
  /** ce am schimbat față de original (licențele cer să spunem) */
  changes: string
}

export interface ArtistPhoto {
  /** artistul din fotografie, cum apare în catalog */
  name: string
  /** copertă, cel mult 640 px lățime */
  src: string
  width: number
  height: number
  /** decupaj pătrat, 320 px, pentru cercuri */
  avatar: string
  credit: PhotoCredit
}

const BY_SA_2 = 'https://creativecommons.org/licenses/by-sa/2.0/'
const BY_SA_4 = 'https://creativecommons.org/licenses/by-sa/4.0/'
const BY_3 = 'https://creativecommons.org/licenses/by/3.0/'

// Cheia e slug-ul din catalog (identificator intern, rămas de la numele vechi).
const PHOTOS: Record<string, ArtistPhoto> = {
  'luna-valcu': {
    name: 'Irina Rimes', src: irinaRimes, width: 640, height: 427, avatar: irinaRimesAvatar,
    credit: {
      author: 'Lucian Nuță', license: 'CC BY-SA 2.0', licenseUrl: BY_SA_2,
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Irina_Rimes_-_Untold_2023_(53114015166).jpg',
      changes: 'redimensionată; decupată pentru avatar',
    },
  },
  'echo-delta': {
    name: 'Smiley', src: smiley, width: 640, height: 400, avatar: smileyAvatar,
    credit: {
      author: 'CristinaHaHaHa', license: 'CC BY-SA 4.0', licenseUrl: BY_SA_4,
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Smiley_la_Hard_Rock.jpg',
      changes: 'decupată și redimensionată',
    },
  },
  corali: {
    name: 'Theo Rose', src: theoRose, width: 640, height: 400, avatar: theoRoseAvatar,
    credit: {
      author: 'Gil Zetbase', license: 'CC BY-SA 4.0', licenseUrl: BY_SA_4,
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Theo_Rose_Wiba_Awards_2026.jpg',
      changes: 'decupată și redimensionată',
    },
  },
  'tudor-ancora': {
    name: 'Alex Velea', src: alexVelea, width: 559, height: 349, avatar: alexVeleaAvatar,
    credit: {
      author: 'Touch Magazine (cadru video, decupat de Ionutzmovie)', license: 'CC BY 3.0', licenseUrl: BY_3,
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Alex_Velea.jpg',
      changes: 'decupată și redimensionată',
    },
  },
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Fotografia reală a artistului, dacă avem una cu drepturi clare.
 * Cerem și numele: slug-urile sunt vechi și pot ajunge la alt artist (datele de test folosesc aceleași slug-uri
 * cu nume inventate), iar poza unui om nu are voie să apară sub alt nume.
 */
export function artistPhoto(slug: string, name: string): ArtistPhoto | undefined {
  const p = PHOTOS[slug]
  return p && same(p.name, name) ? p : undefined
}

/** „Foto: autor, licență, Wikimedia Commons”, ca text simplu (pentru `title`). */
export const creditText = (p: ArtistPhoto) => `Foto: ${p.credit.author}, ${p.credit.license}, Wikimedia Commons`
