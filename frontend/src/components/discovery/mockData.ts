// Owner: Robert. Date de test FICTIVE, folosite doar cât timp API-ul de catalog nu răspunde.
// Toate numele (artiști, locații, evenimente) sunt inventate. Nimic NIBIRU (Art. 9.1).
import type { Artist, EventDetail, EventSummary, Fee, Product } from '../../api/types'

const fees = (base: number): Fee[] => [
  { type: 'issuing', label: 'Comision emitere', amount: Math.round(base * 0.05 * 100) / 100 },
  { type: 'platform', label: 'Taxă platformă', amount: 3 },
]

function product(p: Omit<Product, 'fees' | 'price_total' | 'perks' | 'sold_out'> & { perks?: string[]; sold_out?: boolean }): Product {
  const f = fees(p.base_price)
  return {
    perks: [],
    sold_out: p.stock === 0,
    ...p,
    fees: f,
    price_total: Math.round((p.base_price + f.reduce((s, x) => s + x.amount, 0)) * 100) / 100,
  }
}

export const MOCK_ARTISTS: Artist[] = [
  { slug: 'luna-de-sare', name: 'Luna de Sare', genres: ['indie', 'pop'], bio: 'Trupă fictivă de indie-pop, cu refrene de vară și chitare luminoase.' },
  { slug: 'dj-farul', name: 'DJ Farul', genres: ['house', 'electronic'], bio: 'Producător fictiv de house melodic, cunoscut pentru seturile la răsărit.' },
  { slug: 'corali', name: 'Corali', genres: ['rap'], bio: 'Rapper fictiv, versuri despre mare, prietenie și drumuri lungi.' },
  { slug: 'nisip-electric', name: 'Nisip Electric', genres: ['rock'], bio: 'Formație fictivă de rock alternativ.' },
  { slug: 'mara-vant', name: 'Mara Vânt', genres: ['jazz', 'soul'], bio: 'Voce fictivă de soul, acompaniată de un trio de jazz.' },
]

const a = (slug: string) => MOCK_ARTISTS.find((x) => x.slug === slug)!

// datele sunt relative la „azi”, ca să existe mereu evenimente în viitor la demo
const base = new Date()
base.setHours(0, 0, 0, 0)
const at = (dayOffset: number, hour: number, minute = 0) => {
  const d = new Date(base)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hour, minute)
  return d.toISOString()
}

const TICKET_PERKS = {
  ga: ['Acces în zona generală', 'Acces la toate scenele'],
  gap: ['Intrare prioritară, fără coadă', 'Zonă de relaxare cu umbră', 'Toate beneficiile General'],
  front: ['Zona din fața scenei', 'Bar dedicat', 'Toate beneficiile General Plus'],
}

export const MOCK_EVENTS: EventDetail[] = [
  {
    slug: 'festivalul-valurilor',
    title: 'Festivalul Valurilor',
    short_description: 'Trei zile de muzică pe plajă, de la apus până la răsărit.',
    description:
      'Festivalul de vară al stațiunii: trei scene, artiști din toate genurile și seturi lungi la răsărit. Biletul de o zi îți dă acces la toate scenele în ziua aleasă.',
    starts_at: at(9, 18),
    ends_at: at(11, 23, 59),
    location_slug: 'scena-dunelor',
    location_name: 'Scena Dunelor',
    tags: ['festival', 'muzică', 'electronic'],
    min_price: 129,
    is_featured: true,
    rules: ['Fără sticlă sau obiecte ascuțite', 'Accesul se face doar cu brățara sau biletul QR', 'Ieșirea și reintrarea sunt permise'],
    age_policy: 'Minorii sub 16 ani au acces doar însoțiți de un adult, cu acord parental semnat.',
    artists: [a('dj-farul'), a('luna-de-sare'), a('corali')],
    happenings: [
      { title: 'Luna de Sare', starts_at: at(9, 20), ends_at: at(9, 21, 30), stage: 'Scena Dunelor' },
      { title: 'DJ Farul (set la răsărit)', starts_at: at(10, 1), ends_at: at(10, 5), stage: 'Scena Dunelor' },
      { title: 'Corali', starts_at: at(10, 21), ends_at: at(10, 22, 30), stage: 'Scena Dunelor' },
    ],
    products: [
      product({
        sku: 'fv-ga-zi',
        name: 'General – bilet de o zi',
        kind: 'ticket',
        zones: ['Zona generală'],
        perks: TICKET_PERKS.ga,
        base_price: 120,
        old_price: 150,
        stock: 340,
        wave: { current: 'Valul 2', next_price: 149, next_starts_at: at(3, 0) },
        needs_selection: 'day',
      }),
      product({
        sku: 'fv-gap-zi',
        name: 'General Plus – bilet de o zi',
        kind: 'ticket',
        zones: ['Zona generală', 'Lounge umbrit'],
        perks: TICKET_PERKS.gap,
        badge: 'Popular',
        highlight_color: '#0ea5e9',
        base_price: 190,
        stock: 12,
        wave: { current: 'Valul 2', next_price: 229, next_starts_at: at(3, 0) },
        needs_selection: 'day',
      }),
      product({
        sku: 'fv-front-abonament',
        name: 'Front Stage – abonament 3 zile',
        kind: 'pass',
        zones: ['Front Stage', 'Bar dedicat'],
        perks: TICKET_PERKS.front,
        badge: 'Abonament',
        highlight_color: '#f59e0b',
        base_price: 520,
        stock: 0,
        installments: { max_count: 3, fee_percent: 4 },
      }),
    ],
    faq_category: 'festival',
  },
  {
    slug: 'jazz-la-apus',
    title: 'Jazz la apus',
    short_description: 'Seară de jazz și soul pe terasă, cu vedere spre mare.',
    description: 'Un concert intim pe Terasa Farului. Locurile sunt la mese, iar biletul include o băutură de bun venit.',
    starts_at: at(2, 19, 30),
    ends_at: at(2, 23),
    location_slug: 'terasa-farului',
    location_name: 'Terasa Farului',
    tags: ['jazz', 'concert', 'relaxare'],
    min_price: 84,
    is_featured: true,
    rules: ['Locurile se ocupă în ordinea sosirii', 'Accesul se închide la 21:00'],
    age_policy: 'Acces liber pentru toate vârstele.',
    artists: [a('mara-vant')],
    happenings: [{ title: 'Mara Vânt & trio', starts_at: at(2, 20), ends_at: at(2, 22), stage: 'Terasa Farului' }],
    products: [
      product({ sku: 'jaz-std', name: 'Loc standard', kind: 'ticket', perks: ['Loc la masă', 'Băutură de bun venit'], base_price: 77, stock: 60 }),
      product({ sku: 'jaz-vip', name: 'Masă în față', kind: 'ticket', perks: ['Masă în primul rând', 'Platou de gustări', 'Băutură de bun venit'], badge: 'Limitat', highlight_color: '#a855f7', base_price: 160, stock: 4 }),
    ],
  },
  {
    slug: 'rock-pe-nisip',
    title: 'Rock pe nisip',
    short_description: 'Concert de rock alternativ direct pe plajă.',
    description: 'Nisip Electric cântă integral albumul de debut, plus piese noi. Deschide Luna de Sare.',
    starts_at: at(5, 20),
    ends_at: at(5, 23, 30),
    location_slug: 'plaja-de-nord',
    location_name: 'Plaja de Nord',
    tags: ['rock', 'concert'],
    min_price: 94,
    is_featured: false,
    rules: ['Fără sticlă', 'Se recomandă încălțăminte închisă'],
    age_policy: 'Minorii sub 14 ani doar însoțiți.',
    artists: [a('nisip-electric'), a('luna-de-sare')],
    happenings: [
      { title: 'Luna de Sare', starts_at: at(5, 20), ends_at: at(5, 21), stage: 'Plaja de Nord' },
      { title: 'Nisip Electric', starts_at: at(5, 21, 30), ends_at: at(5, 23, 30), stage: 'Plaja de Nord' },
    ],
    products: [
      product({ sku: 'rpn-ga', name: 'General', kind: 'ticket', perks: TICKET_PERKS.ga, base_price: 87, stock: 500, wave: { current: 'Early bird', next_price: 109, next_starts_at: at(1, 12) } }),
    ],
  },
  {
    slug: 'petrecere-la-rasarit',
    title: 'Petrecere la răsărit',
    short_description: 'Set house melodic de la 3 dimineața până după răsărit.',
    description: 'DJ Farul închide săptămâna cu un set lung care se termină odată cu răsăritul soarelui.',
    starts_at: at(6, 23),
    ends_at: at(7, 7),
    location_slug: 'scena-dunelor',
    location_name: 'Scena Dunelor',
    tags: ['electronic', 'party'],
    min_price: 66,
    is_featured: true,
    rules: ['Acces doar 18+', 'Fără reintrare după ora 03:00'],
    age_policy: 'Doar 18+. Se verifică actul de identitate la intrare.',
    artists: [a('dj-farul')],
    happenings: [{ title: 'DJ Farul (extended set)', starts_at: at(7, 3), ends_at: at(7, 7), stage: 'Scena Dunelor' }],
    products: [
      product({ sku: 'plr-ga', name: 'General', kind: 'ticket', perks: TICKET_PERKS.ga, base_price: 60, stock: 200 }),
    ],
  },
  {
    slug: 'seara-de-rap',
    title: 'Seara de rap',
    short_description: 'Corali și invitați, live pe Scena Dunelor.',
    description: 'O seară dedicată rap-ului: Corali lansează live piese noi, alături de invitați surpriză.',
    starts_at: at(13, 21),
    ends_at: at(13, 23, 59),
    location_slug: 'scena-dunelor',
    location_name: 'Scena Dunelor',
    tags: ['rap', 'concert'],
    min_price: 73,
    is_featured: false,
    rules: ['Fără sticlă'],
    age_policy: 'Minorii sub 16 ani doar însoțiți.',
    artists: [a('corali')],
    happenings: [{ title: 'Corali', starts_at: at(13, 21, 30), ends_at: at(13, 23), stage: 'Scena Dunelor' }],
    products: [
      product({ sku: 'sdr-ga', name: 'General', kind: 'ticket', perks: TICKET_PERKS.ga, base_price: 67, stock: 300 }),
    ],
  },
]

export const toSummary = (e: EventDetail): EventSummary => ({
  slug: e.slug,
  title: e.title,
  short_description: e.short_description,
  starts_at: e.starts_at,
  ends_at: e.ends_at,
  location_slug: e.location_slug,
  location_name: e.location_name,
  poster_url: e.poster_url,
  tags: e.tags,
  min_price: Math.min(...e.products.map((p) => p.price_total)),
  is_featured: e.is_featured,
})

export const MOCK_SUMMARIES = MOCK_EVENTS.map(toSummary)
