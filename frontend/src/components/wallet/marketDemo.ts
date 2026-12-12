// Owner: Alex. Date de probă pentru presale și revânzare, cât timp rutele lui Ayan răspund 404 (docs/team/alex.md, „Încă nu”).
// Evenimentele sunt cele reale din catalog; anunțurile și ferestrele de presale sunt inventate și stau doar în sessionStorage.
import { ApiError, getMySubscriptions, getPoints } from '../../api/client'
import type { Presale, ResaleListing, User } from '../../api/types'

const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString()

/** Regula din contract: abonat la un artist din lineup sau cel puțin nivelul Maree, cu email confirmat. */
export async function demoPresales(user: User | null): Promise<Presale[]> {
  const now = Date.now()
  let level: string | null = null
  let subs: string[] = []
  if (user) {
    level = await getPoints().then((p) => p.level).catch(() => null)
    subs = await getMySubscriptions().then((s) => s.map((x) => x.artist_slug)).catch(() => [])
  }
  const access = (lineup: string[]): Pick<Presale, 'eligible' | 'reason'> => {
    if (!user) return { eligible: false, reason: 'Intră în cont: presale-ul e doar pentru conturile cu email confirmat.' }
    const sub = lineup.find((a) => subs.includes(a))
    if (sub) return { eligible: true, reason: 'Ești abonat la un artist din lineup, deci ai acces înaintea tuturor.' }
    if (level && level !== 'Val') return { eligible: true, reason: `Ai nivelul ${level}, deci ai acces înaintea tuturor.` }
    return { eligible: false, reason: 'Ai acces dacă te abonezi la un artist din lineup sau ajungi la nivelul Maree (500 de puncte).' }
  }
  return [
    {
      event_slug: 'luna-valcu-faleza-10-iul',
      event_title: 'Luna Vâlcu: concert pe Faleză',
      starts_at: iso(now - DAY),
      public_sale_at: iso(now + 2 * DAY),
      state: 'presale',
      max_per_account: 2,
      ...access(['luna-valcu']),
    },
    {
      event_slug: 'valuri-festival-2027',
      event_title: 'VALURI Festival 2027',
      starts_at: iso(now + 3 * DAY),
      public_sale_at: iso(now + 6 * DAY),
      state: 'upcoming',
      max_per_account: 2,
      ...access(['luna-valcu', 'briza-collective']),
    },
    {
      event_slug: 'seara-de-jazz-curte-12-iul',
      event_title: 'Seară de jazz în Curtea cu Nuci',
      starts_at: iso(now - 5 * DAY),
      public_sale_at: iso(now - 2 * DAY),
      state: 'public',
      max_per_account: 2,
      eligible: true,
      reason: 'Vânzarea e liberă: poate cumpăra oricine.',
    },
  ]
}

const KEY = 'wavez_demo_resale'

const SEED: ResaleListing[] = [
  {
    id: 'demo-r1',
    event_slug: 'valuri-festival-2027',
    event_title: 'VALURI Festival 2027',
    product_name: 'Abonament 3 zile',
    valid_on: '2027-07-15 – 2027-07-17',
    price: 150,
    face_value: 161,
    max_price: 161,
    seller_first_name: 'Mihai',
    status: 'active',
    created_at: iso(Date.now() - 3 * 3_600_000),
    mine: false,
  },
  {
    id: 'demo-r2',
    event_slug: 'luna-valcu-faleza-10-iul',
    event_title: 'Luna Vâlcu: concert pe Faleză',
    product_name: 'Acces general',
    valid_on: '2027-07-10',
    price: 66,
    face_value: 66,
    max_price: 66,
    seller_first_name: 'Ana',
    status: 'active',
    created_at: iso(Date.now() - 26 * 3_600_000),
    mine: false,
  },
]

const read = (): ResaleListing[] => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? SEED
  } catch {
    return SEED
  }
}
const write = (l: ResaleListing[]) => sessionStorage.setItem(KEY, JSON.stringify(l))

export const demoResale = {
  list: (eventSlug?: string) => read().filter((l) => l.status === 'active' && (!eventSlug || l.event_slug === eventSlug)),
  add(t: { code: string; product_name: string; event_slug?: string; event_title?: string; valid_on?: string }, price: number, faceValue: number, seller: string) {
    if (price > faceValue) throw new ApiError(422, `Prețul nu poate trece de ${faceValue} lei, cât a costat biletul.`)
    if (price < 1) throw new ApiError(422, 'Pune un preț de cel puțin 1 leu.')
    const all = read()
    if (all.some((l) => l.id === `demo-${t.code}` && l.status === 'active')) throw new ApiError(409, 'Biletul e deja la revânzare.')
    const listing: ResaleListing = {
      id: `demo-${t.code}`,
      event_slug: t.event_slug ?? null,
      event_title: t.event_title ?? null,
      product_name: t.product_name,
      valid_on: t.valid_on ?? null,
      price,
      face_value: faceValue,
      max_price: faceValue,
      seller_first_name: seller,
      status: 'active',
      created_at: new Date().toISOString(),
      mine: true,
    }
    write([listing, ...all.filter((l) => l.id !== listing.id)])
    return listing
  },
  cancel(id: string) {
    write(read().map((l) => (l.id === id ? { ...l, status: 'cancelled' as const } : l)))
  },
  buy(id: string) {
    const l = read().find((x) => x.id === id)
    if (!l || l.status !== 'active') throw new ApiError(409, 'Biletul tocmai a fost cumpărat de altcineva.')
    if (l.mine) throw new ApiError(400, 'Nu-ți poți cumpăra propriul bilet.')
    write(read().map((x) => (x.id === id ? { ...x, status: 'sold' as const } : x)))
    return l
  },
  /** Anunțul activ al acestui bilet, dacă e pus la revânzare în datele de probă. */
  forTicket: (code: string) => read().find((l) => l.id === `demo-${code}` && l.status === 'active') ?? null,
}
