// Owner: Robert. Fotografii reale ale artiștilor, pe cardurile și pe paginile de eveniment: doar fișiere de pe
// Wikimedia Commons, cu licență liberă, cu autorul și sursa notate (media/CREDITS.md, care apare și în pagina „Despre”).
// Sunt fotografii de arhivă, de la alte concerte: evenimentele din aplicație sunt de demo, deci nicio poză nu e „de la” ele.
// Un eveniment fără fotografie liberă a unui artist din line-up rămâne pe poza de atmosferă din photos.ts.
import twoUnlimited from './media/artists/2-unlimited-mannheim-2023.webp'
import twoUnlimitedSm from './media/artists/2-unlimited-mannheim-2023-sm.webp'
import alternosfera from './media/artists/alternosfera-2013.webp'
import alternosferaSm from './media/artists/alternosfera-2013-sm.webp'
import antonia from './media/artists/antonia-2012.webp'
import antoniaSm from './media/artists/antonia-2012-sm.webp'
import duaLipa from './media/artists/dua-lipa-londra-2022.webp'
import duaLipaSm from './media/artists/dua-lipa-londra-2022-sm.webp'
import haddaway from './media/artists/haddaway-koln-2019.webp'
import haddawaySm from './media/artists/haddaway-koln-2019-sm.webp'
import inna from './media/artists/inna-2021.webp'
import innaSm from './media/artists/inna-2021-sm.webp'
import irina2023 from './media/artists/irina-rimes-untold-2023.webp'
import irina2023Sm from './media/artists/irina-rimes-untold-2023-sm.webp'
import irina2024a from './media/artists/irina-rimes-untold-2024-a.webp'
import irina2024aSm from './media/artists/irina-rimes-untold-2024-a-sm.webp'
import irina2024b from './media/artists/irina-rimes-untold-2024-b.webp'
import irina2024bSm from './media/artists/irina-rimes-untold-2024-b-sm.webp'
import iris from './media/artists/iris-bruxelles-2023.webp'
import irisSm from './media/artists/iris-bruxelles-2023-sm.webp'
import martinGarrix from './media/artists/martin-garrix-untold-2024.webp'
import martinGarrixSm from './media/artists/martin-garrix-untold-2024-sm.webp'
import nana from './media/artists/nana-mannheim-2015.webp'
import nanaSm from './media/artists/nana-mannheim-2015-sm.webp'
import phoenix from './media/artists/phoenix-sala-palatului-2011.webp'
import phoenixSm from './media/artists/phoenix-sala-palatului-2011-sm.webp'
import playboiCarti from './media/artists/playboi-carti-clout-2024.webp'
import playboiCartiSm from './media/artists/playboi-carti-clout-2024-sm.webp'
import robinThicke from './media/artists/robin-thicke-2013.webp'
import robinThickeSm from './media/artists/robin-thicke-2013-sm.webp'
import smiley from './media/artists/smiley-hard-rock-2022.webp'
import smileySm from './media/artists/smiley-hard-rock-2022-sm.webp'
import { eventPhoto, type Photo } from './photos'

export interface EventPhoto extends Photo {
  /** cine e în fotografie, cu numele din catalog */
  artist: string
  /** unde stă artistul în cadru (`object-position`), ca decupajul cardului sau al bannerului să nu-l taie */
  focus: string
  author: string
  /** numele scurt al licenței, cu versiune */
  license: string
  licenseUrl: string
  /** pagina fișierului pe Wikimedia Commons */
  sourceUrl: string
}

const CC = 'https://creativecommons.org/licenses/'
const COMMONS = 'https://commons.wikimedia.org/wiki/File:'
const LICENSES = {
  'CC BY 2.0': `${CC}by/2.0/`,
  'CC BY 4.0': `${CC}by/4.0/`,
  'CC BY-SA 2.0': `${CC}by-sa/2.0/`,
  'CC BY-SA 3.0': `${CC}by-sa/3.0/`,
  'CC BY-SA 4.0': `${CC}by-sa/4.0/`,
}

/** `sm` are 640 px lățime (carduri), `lg` are 1280 px (bannerul paginii de eveniment). */
const photo = (artist: string, sm: string, lg: string, focus: string, author: string, license: keyof typeof LICENSES, file: string): EventPhoto => ({
  artist, sm, lg, srcSet: `${sm} 640w, ${lg} 1280w`, focus, author, license, licenseUrl: LICENSES[license], sourceUrl: COMMONS + file,
})

const P = {
  irina2023: photo('Irina Rimes', irina2023Sm, irina2023, '60% 30%', 'Lucian Nuță', 'CC BY-SA 2.0', 'Irina_Rimes_-_Untold_2023_(53114015166).jpg'),
  irina2024a: photo('Irina Rimes', irina2024aSm, irina2024a, '30% 40%', 'Lucian Nuță', 'CC BY-SA 2.0', 'Untold_2024_-_Irina_Rimes_2.jpg'),
  irina2024b: photo('Irina Rimes', irina2024bSm, irina2024b, '80% 35%', 'Lucian Nuță', 'CC BY-SA 2.0', 'Untold_2024_-_Irina_Rimes_8.jpg'),
  iris: photo('IRIS', irisSm, iris, '47% 60%', 'Nenea hartia', 'CC BY-SA 4.0', 'Iris_(W_halll_Auditorium_-_June_11,_2023).jpg'),
  nana: photo('Nana', nanaSm, nana, '72% 40%', 'Sven Mandel', 'CC BY-SA 3.0', '2015073220926_2015-03-14_RPR1_90er_Festival_-_Sven_-_1D_X_-_0308_-_DV3P1356_mod.jpg'),
  twoUnlimited: photo('2 Unlimited', twoUnlimitedSm, twoUnlimited, '43% 45%', 'Sven Mandel', 'CC BY-SA 4.0', '2_Unlimited_-_2023330002911_2023-11-25_Sunshine_Live_-_Die_90er_Live_on_Stage_-_Sven_-_1D_X_MK_II_-_1669_-_AK8I9644.jpg'),
  inna: photo('INNA', innaSm, inna, '40% 35%', 'Global Records', 'CC BY-SA 4.0', 'Inna_at_Masked_Singer_Romania_2021.jpg'),
  smiley: photo('Smiley', smileySm, smiley, '65% 30%', 'CristinaHaHaHa', 'CC BY-SA 4.0', 'Smiley_la_Hard_Rock.jpg'),
  phoenix: photo('PHOENIX', phoenixSm, phoenix, '22% 30%', 'Cristianradunema', 'CC BY-SA 3.0', 'Phoenix,_concert_la_Sala_Palatului,_2011.jpg'),
  alternosfera: photo('Alternosfera', alternosferaSm, alternosfera, '75% 35%', 'Cebanu Ghenadie', 'CC BY 2.0', 'Alternosfera_13.05.2013_(8748559844).jpg'),
  robinThicke: photo('Robin Thicke', robinThickeSm, robinThicke, '40% 35%', 'Melissa Rose', 'CC BY 2.0', 'Robin_Thicke_performing.jpg'),
  haddaway: photo('Haddaway', haddawaySm, haddaway, '40% 40%', 'Raimond Spekking', 'CC BY-SA 4.0', 'ColognePride_2019-Sonntag-Hauptb%C3%BChne-2038-Haddaway_und_Dinah_Nah--9183.jpg'),
  duaLipa: photo('Dua Lipa', duaLipaSm, duaLipa, '75% 45%', 'Raph_PH', 'CC BY 2.0', 'DuaLipaO2020522_(37_of_110)_(52052474791).jpg'),
  martinGarrix: photo('Martin Garrix', martinGarrixSm, martinGarrix, '50% 50%', 'Lucian Nuță', 'CC BY-SA 2.0', 'Untold_2024_-_Martin_Garrix_(53927483389).jpg'),
  playboiCarti: photo('Playboi Carti', playboiCartiSm, playboiCarti, '45% 35%', 'Wojciech Pędzich', 'CC BY 4.0', 'Playboi_Carti,_Clout_Festival_2024_06.jpg'),
  antonia: photo('Antonia', antoniaSm, antonia, '25% 35%', 'Ovi Gherman', 'CC BY-SA 2.0', 'Antonia_Iacobescu.jpg'),
}

/**
 * Fotografia fiecărui eveniment: primul artist din line-up (în ordinea din catalog) care are o fotografie liberă,
 * clar identificată și bună pe lat. `title` e o bucată din titlul evenimentului, care trebuie să se regăsească:
 * lista de evenimente nu vine cu line-up-ul, iar slug-urile sunt vechi și pot ajunge la alt eveniment.
 */
const EVENTS: Record<string, { photo: EventPhoto; title: string }> = {
  'valuri-festival-2027': { photo: P.irina2024a, title: 'NIBIRU Festival' },
  'luna-valcu-faleza-10-iul': { photo: P.irina2023, title: 'Irina Rimes' },
  'seara-de-jazz-curte-12-iul': { photo: P.iris, title: 'IRIS' },
  'sunset-briza-plaja-13-iul': { photo: P.nana, title: 'Nana' },
  'stand-up-marin-stelian-20-iul': { photo: P.twoUnlimited, title: '2 Unlimited' },
  'meduza-drum-and-bass-21-iul': { photo: P.inna, title: 'INNA' },
  'echo-delta-noaptea-lunga-24-iul': { photo: P.smiley, title: 'Smiley' },
  'faruri-si-orizont-31-iul': { photo: P.phoenix, title: 'PHOENIX' },
  'rock-pe-nisip-1-aug': { photo: P.alternosfera, title: 'Rock pe Nisip' },
  'ana-mares-soul-7-aug': { photo: P.robinThicke, title: 'Robin Thicke' },
  'inchiderea-sezonului-28-aug': { photo: P.haddaway, title: 'Închiderea sezonului' },
  'luna-valcu-lansare-14-aug': { photo: P.irina2024b, title: 'Irina Rimes' },
  'echo-delta-zenit-18-sep': { photo: P.duaLipa, title: 'Dua Lipa' },
  'brumar-festival-2027': { photo: P.martinGarrix, title: 'SATURN Festival' },
  'beach-please-2027-demo': { photo: P.playboiCarti, title: 'BEACH, PLEASE' },
  'global-records-night-2027-demo': { photo: P.antonia, title: 'Global Records' },
}

const norm = (s: string) => s.trim().toLocaleLowerCase('ro')

interface EventLike {
  slug: string
  title: string
  tags?: string[]
  /** line-up-ul, când îl avem (pagina evenimentului): atunci artistul din fotografie trebuie să fie în el */
  artists?: { name: string }[]
}

/** Fotografia reală a unui artist din line-up, dacă evenimentul are una; altfel `undefined`. */
export function eventArtistPhoto(event: EventLike): EventPhoto | undefined {
  const e = EVENTS[event.slug]
  if (!e || !norm(event.title).includes(norm(e.title))) return undefined
  if (event.artists && !event.artists.some((a) => norm(a.name) === norm(e.photo.artist))) return undefined
  return e.photo
}

/** Poza unui eveniment: fotografia artistului (`real`), altfel cea de atmosferă, aleasă după gen. */
export function eventImage(event: EventLike): { photo: Photo; real?: EventPhoto } {
  const real = eventArtistPhoto(event)
  return { photo: real ?? eventPhoto(event.slug, event.tags), real }
}
