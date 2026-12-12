// Owner: Onete. Locurile Beach, Please! 2027. Planul oficial nu dă nume tarabelor, așa că ele sunt de probă: fără parteneri și fără mărci.
// Pozițiile sunt în pixelii planului NIBIRU (vezi lanes.ts), fiindcă festivalul se ține pe același teren.
import type { CrowdZone, Place } from '../../../../api/types'
import { borrowed } from '../../crowdRoute'
import { onPlan } from '../../plan'
import stands from '../nibiru/stands.json'
import { front, OX, OY, PARKS } from '../nibiru/places'
import type { Spot3D } from '../planets'
import type { CrowdSpot } from '../scene'

const at = (x: number, y: number) => ({ x: x - OX, y: y - OY })
const PI = Math.PI
export const MAIN = { x: 392, y: 1032, ry: PI + 0.12 }
export const VIP = { x: 196, y: 774, ry: 0.2 }
/** Anunțați pentru 2027 pe beach-please.ro. */
export const ACTS = ['LIL UZI VERT', 'YEAT', 'SWAE LEE', 'TRIPPIE REDD', 'KEN CARSON']
const soon = [{ when: 'În curând', what: 'Restul artiștilor și programul pe zile' }]

const LANDMARKS: Spot3D[] = [
  { slug: 'bp-main', name: 'Main Stage', category: 'evenimente', ...at(MAIN.x, MAIN.y), model: 'bpMain', ry: MAIN.ry, scale: 0.9, major: true, program: [{ when: '7–11 iulie', what: 'Lil Uzi Vert, Yeat, Swae Lee, Trippie Redd, Ken Carson' }, ...soon], description: 'Scena mare, cu pasarelă până în public și Golden Circle în față.' },
  { slug: 'bp-arena', name: 'NIBIRU Arena', category: 'evenimente', ...at(743, 1052), model: 'arena', ry: PI, scale: 0.64, major: true, program: soon, description: 'A doua scenă a festivalului, în piața cu palmieri.' },
  { slug: 'bp-central', name: 'NIBIRU Central Stage', category: 'evenimente', ...at(1150, 380), model: 'centralStage', ry: -0.62, scale: 0.84, major: true, program: soon, description: 'Scena de la capătul promenadei, spre mare.' },
  { slug: 'bp-space', name: 'Space Theater', category: 'evenimente', ...at(901, 680), model: 'spaceTheater', major: true, view: PI / 2 - 0.5, description: 'Scena mică din grădină, cu gradene rotunde.' },
  { slug: 'bp-vip', name: 'Platforma VIP', category: 'evenimente', ...at(VIP.x, VIP.y), model: 'bpVip', ry: VIP.ry, major: true, view: 1.1, description: 'Patru terase cu vedere spre Main Stage, baruri și toalete separate. Zona Ultra VIP e sus.' },
  { slug: 'bp-golden', name: 'Golden Circle', category: 'evenimente', ...at(385, 880), model: 'marker', description: 'Zona din fața pasarelei, pentru biletele Golden Circle.' },
  { slug: 'bp-promenada', name: 'Promenada', category: 'activitati', ...at(702, 396), model: 'starShade', major: true, description: 'Mâncare, baruri și magazine, de la intrarea principală până la Central Stage.' },
  { slug: 'bp-chill', name: 'Chill Zone', category: 'activitati', ...at(246, 440), model: 'chillZone', major: true, view: 0.3, description: 'Nisip, fotolii moi și palmieri de neon. Bun ca punct de întâlnire.' },
  { slug: 'bp-fool', name: 'The Fool', category: 'entertainment', ...at(945, 778), model: 'foolHall', scale: 0.9 },
  { slug: 'bp-hype', name: 'Hype Play', category: 'activitati', ...at(990, 962), model: 'hypePlay', scale: 0.92, major: true, description: 'Tobogane, trasee gonflabile și jocuri.' },
  { slug: 'bp-parc', name: 'Parcul de distracții', category: 'entertainment', ...at(405, 318), model: 'rides', scale: 0.86, view: 1.1, major: true },
  { slug: 'bp-roata', name: 'Roata panoramică', category: 'entertainment', ...at(425, 497), model: 'bigWheel', scale: 0.78, major: true },
  { slug: 'bp-merch', name: 'Merch oficial', category: 'shopping', ...at(1245, 519), model: 'merchHall', view: -0.5, major: true, description: 'Tricouri, hanorace și șepci Beach, Please!' },
  { slug: 'bp-tiroliana', name: 'Tiroliana', category: 'activitati', ...at(1010, 360), model: 'bpZipNorth', major: true },
  { slug: 'bp-tiroliana-parc', name: 'Tiroliana din parc', category: 'activitati', ...at(497, 585), model: 'bpZipSouth' },
  { slug: 'bp-role', name: 'Pista de role', category: 'activitati', ...at(243, 598), model: 'umbrellaRink', scale: 0.85 },
  { slug: 'bp-padel', name: 'Terenurile de padel', category: 'activitati', ...at(642, 499), model: 'padel', scale: 0.46 },
  { slug: 'bp-baschet', name: 'Terenul de baschet', category: 'activitati', ...at(580, 497), model: 'basket', scale: 0.92 },
  { slug: 'bp-domuri', name: 'Domurile din grădină', category: 'activitati', ...at(722, 682), model: 'domes' },
  { slug: 'bp-camping', name: 'Camping', category: 'info', ...at(430, 118), model: 'bpCamping', scale: 0.92, view: 0.35, major: true, open_hours: 'non-stop', description: 'La vreo 200 m de intrarea principală: loc pentru cortul tău, corturi gata montate, glamping, case container și rulote.' },
  { slug: 'bp-parcare-1', name: 'Parcarea 1', category: 'info', ...at(...PARKS[0]), model: 'parkingSouth', major: true },
  { slug: 'bp-parcare-2', name: 'Parcarea 2', category: 'info', ...at(...PARKS[1]), model: 'parkingNorth', major: true },
  { slug: 'bp-heliport', name: 'Heliport', category: 'info', ...at(-190, 738), model: 'helipad', description: 'Doar pentru artiști și echipa medicală. Pe planul oficial e între parcări.' },
  { slug: 'bp-autogara', name: 'Autogara Beach, Please!', category: 'info', ...at(-18, 455), model: 'busStation', ry: -PI / 2, scale: 0.78, major: true, description: 'Capătul de linie al autobuzelor festivalului. Pe hartă e adusă lângă porți; pe teren e la vreo 4 km, spre DN39.' },
  { slug: 'bp-plaja', name: 'Plaja Costinești', category: 'activitati', ...at(1364, 760), model: 'beachBar', ry: PI / 2, scale: 0.8, major: true, view: 1.2 },
  { slug: 'bp-epava', name: 'Epava Evanghelia', category: 'activitati', ...at(1488, 1010), model: 'wreck', ry: -0.95, major: true, view: 0.9 },
  { slug: 'bp-poarta-1', name: 'Intrarea principală', category: 'intrari', ...at(128, 318), model: 'bpGate', ry: -PI / 2, scale: 0.85, view: -0.9, major: true, description: 'Intrarea dinspre parcări, autogară și camping, cu Fast Lane.' },
  { slug: 'bp-poarta-2', name: 'Intrarea dinspre plajă', category: 'intrari', ...at(1215, 1095), model: 'bpGate', scale: 0.85, view: 0.4, major: true, description: 'Intrarea dinspre plajă și Strada Henri Coandă, cu Fast Lane.' },
  { slug: 'bp-medical', name: 'Punctul medical principal', category: 'medical', ...at(160, 577), model: 'hospital', scale: 0.85, major: true, open_hours: 'non-stop' },
  { slug: 'bp-medical-est', name: 'Prim ajutor Central Stage', category: 'medical', ...at(1140, 945), model: 'medical', scale: 0.7, open_hours: 'non-stop' },
  { slug: 'bp-wc-vest', name: 'Toalete Intrare', category: 'toalete', ...at(160, 432), model: 'toiletBlock', ry: PI / 2, scale: 0.9 },
  { slug: 'bp-wc-vip', name: 'Toalete VIP', category: 'toalete', ...at(138, 930), model: 'toiletBlock', ry: PI / 2, scale: 0.8 },
  { slug: 'bp-wc-promenada', name: 'Toalete Promenadă', category: 'toalete', ...at(946, 360), model: 'toiletBlock', scale: 0.9 },
  { slug: 'bp-wc-arena', name: 'Toalete Arenă', category: 'toalete', ...at(868, 862), model: 'toiletBlock', scale: 0.6 },
  { slug: 'bp-credit-1', name: 'Credit Point Intrare', category: 'info', ...at(236, 282), model: 'info', scale: 0.8, description: 'Aici îți încarci brățara cu bani.' },
  { slug: 'bp-credit-2', name: 'Credit Point Promenadă', category: 'info', ...at(1150, 592), model: 'info', scale: 0.9, description: 'Aici îți încarci brățara cu bani.' },
  { slug: 'bp-credit-3', name: 'Credit Point Hype', category: 'info', ...at(1128, 915), model: 'info', scale: 0.6, description: 'Aici îți încarci brățara cu bani.' },
]

const NAMES: Record<string, string[]> = {
  mancare: ['Vată de zahăr', 'Popcorn', 'Smash burger', 'Pizza la tavă', 'Gyros', 'Tacos', 'Pui crocant', 'Cartofi belgieni', 'Mici', 'Bao', 'Ramen', 'Noodles la wok', 'Burgeri la plită', 'Cartofi încărcați', 'Pljeskavica', 'Înghețată', 'Gogoși', 'Gofre', 'Pizza napoletană', 'Hot dog', 'Limonadă', 'Pizza la felie', 'Shaorma', 'Burritos', 'Nachos', 'Coaste la grătar', 'Aripioare', 'Quesadilla', 'Sushi', 'Poke bowl', 'Falafel', 'Souvlaki', 'Kebab', 'Langoși', 'Clătite', 'Churros', 'Cannoli', 'Macaroane cu brânză', 'Paste', 'Döner', 'BBQ', 'Burger vegan', 'Panini', 'Smoothie', 'Kürtős', 'Covrigi', 'Porumb fiert', 'Focaccia', 'Frozen yogurt', 'Bubble tea', 'Fish & chips', 'Calamari', 'Salate', 'Shaorma vegană', 'Plăcinte', 'Fructe proaspete', 'Acai bowl'],
  shopping: ['Ochelari de soare', 'Șepci', 'Tricouri personalizate', 'Bandane', 'Brățări', 'Huse impermeabile', 'Costume de baie', 'Vinyluri', 'Streetwear', 'Sneakers', 'Lanțuri și inele', 'Postere', 'Haine vintage', 'Genți', 'Împletituri', 'Glitter și machiaj', 'Tatuaje temporare', 'Nail bar', 'Frizerie', 'Prosoape de plajă', 'Pelerine de ploaie', 'Pălării', 'Evantaie', 'Șosete', 'Papuci', 'Portchei', 'Stickere', 'Dopuri de urechi', 'Baterii externe', 'Cremă de soare', 'Tricouri pictate', 'Suveniruri'],
  cafea: ['Cafea de specialitate', 'Espresso bar', 'Cold brew', 'Matcha', 'Cafea la ibric', 'Iced latte', 'Cafea și croissant', 'Ceai rece'],
  activitati: ['Cabina foto', 'Aruncă la coș', 'Ținta norocoasă', 'Fotbal de masă', 'Ping-pong', 'Colțul de gaming', 'Perete de graffiti'],
  entertainment: ['Freestyle corner', 'Karaoke', 'Silent disco', 'Skate zone', 'Beat lab', 'Dance battle'],
  info: ['Info și obiecte pierdute'],
}

/** Aceleași locuri de tarabă ca pe teren, cu nume de probă. Taraba din calea platformei VIP lipsește. */
function beachStands(): Spot3D[] {
  const count: Record<string, number> = {}
  return stands.filter((s) => s.slug !== 'kozel').map((s): Spot3D => {
    const n = (count[s.category] = (count[s.category] ?? 0) + 1)
    const name = s.category === 'nightlife' ? `Bar ${n}` : NAMES[s.category][n - 1]
    return { slug: `bp-${s.category}-${n}`, name, category: s.category as Spot3D['category'], ...at(s.x, s.y), ry: ((('turn' in s && s.turn) || 0) * PI) / 2, model: 'namedStand', scale: s.category === 'shopping' ? 0.51 : 0.62 }
  })
}
export const beachSpots = (): Spot3D[] => [...LANDMARKS, ...beachStands()]

/** Locuri aduse aproape pe hartă, dar care pe teren sunt mai departe: autogara (beach-please.ro/buses), campingul, plaja și epava. */
const REAL: Record<string, [number, number]> = { 'bp-autogara': [43.943937, 28.601967], 'bp-camping': [43.9679, 28.6449], 'bp-plaja': [43.96228, 28.64826], 'bp-epava': [43.96063, 28.65074] }
/** Pixelii planului → coordonate reale. Potrivit pe reperele NIBIRU din places.json. */
const gps = (x: number, y: number): [number, number] => [GEO.lat[0] + GEO.lat[1] * x + GEO.lat[2] * y, GEO.lng[0] + GEO.lng[1] * x + GEO.lng[2] * y].map((n) => Math.round(n * 1e6) / 1e6) as [number, number]
const GEO = { lat: [43.9680435, -1.35409e-06, -3.74530e-06], lng: [28.6409495, 5.20230e-06, -1.68752e-06] }

/** Aceleași locuri pentru planul 2D și harta reală, în forma din GET /places. Barurile dau și apă rece, ca la NIBIRU. */
export const beachPlaces = (): (Place & { map_xy: [number, number] })[] => beachSpots().map((s) => {
  const [x, y] = [s.x + OX, s.y + OY]
  const [lat, lng] = REAL[s.slug] ?? gps(x, y)
  const [px, py] = onPlan([x, y])
  const bar = s.category === 'nightlife'
  return { slug: s.slug, name: s.name, category: bar ? 'water' : s.category, lat, lng, map_xy: [px / 10, py / 6.4], description: bar ? 'Bar cu apă rece și răcoritoare.' : (s.description ?? undefined), open_hours: s.open_hours ?? undefined }
})

/** Reperele cu nume scris pe planul 2D și ce se mai vede pe el fără filtre. */
export const BEACH_NAMED = LANDMARKS.filter((s) => s.major && !['bp-parcare-2', 'bp-space', 'bp-tiroliana', 'bp-roata', 'bp-parc', 'bp-epava', 'bp-medical', 'bp-merch', 'bp-autogara'].includes(s.slug)).map((s) => s.slug)
export const BEACH_OVERVIEW = LANDMARKS.map((s) => s.slug)

const zone = (slug: string, name: string, x: number, y: number, r: number, level: CrowdSpot['level'], area?: [number, number][]): CrowdSpot & { name: string } => {
  return { slug, name, x: (x - OX) / 10, y: (y - OY) / 6.4, size: r / 10, level, area: area?.map(([a, b]) => [a - OX, b - OY]) }
}
/** Zonele de aglomerație. Nivelul de aici spune câți oameni desenăm la început. */
export const BEACH_ZONES = [
  zone('bp-main', 'Main Stage', 372, 880, 95, 'danger', front(MAIN.x, MAIN.y, MAIN.ry, 178, 46, 318)),
  zone('bp-arena', 'NIBIRU Arena', 743, 920, 62, 'crowded', front(743, 1052, PI, 64, 40, 196)),
  zone('bp-central', 'NIBIRU Central Stage', 1094, 488, 60, 'crowded', front(1150, 380, -0.62, 78, 36, 150)),
  zone('bp-promenada', 'Promenada', 560, 408, 60, 'busy'), zone('bp-poarta-1', 'Intrarea principală', 160, 320, 34, 'ok'), zone('bp-chill', 'Chill Zone', 246, 440, 50, 'ok'),
  zone('bp-hype', 'Hype Play', 985, 905, 60, 'ok'), zone('bp-poarta-2', 'Intrarea dinspre plajă', 1215, 1150, 34, 'ok'),
]
/** Festivalul e pe același teren, deci împrumută nivelurile simulate din /live: scena mare o are pe a Arenei. */
export const BEACH_LIVE: Record<string, string> = { 'bp-main': 'fata-scenei', 'bp-central': 'scena-plajei', 'bp-arena': 'curtea-cu-nuci', 'bp-promenada': 'faleza', 'bp-poarta-1': 'intrarea-nord' }
/** Zonele pe planul 2D, în procente, ca în GET /zones. */
export const beachPlanZones = () => BEACH_ZONES.map(({ slug, name, x, y, size }) => {
  const [px, py] = onPlan([x * 10 + OX, y * 6.4 + OY])
  return { slug, name, x: px / 10, y: py / 6.4, size: size * 0.53 }
})
/** Zonele lor cu nivelul de acum, în forma din GET /live. */
export const beachLive = (live: CrowdZone[]): CrowdZone[] => borrowed(live, BEACH_LIVE).map((z) => ({ ...z, name: BEACH_ZONES.find((b) => b.slug === z.slug)!.name }))
