// Owner: Ayan. Singurul loc din frontend care face fetch către backend.
// Toți ceilalți importă de aici, nu scriu fetch-uri proprii.
import type {
  Artist,
  BookableSlot,
  CampingOption,
  Cart,
  ChatMessage,
  ChatResponse,
  CheckoutRequest,
  EventDetail,
  EventSummary,
  FaqItem,
  Location,
  Order,
  Place,
  PlaceCategory,
  Selection,
  Ticket,
} from './types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new ApiError(res.status, body.detail ?? 'Ceva n-a mers. Încearcă din nou.')
  }
  return res.json() as Promise<T>
}

const qs = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

const post = (body?: unknown): RequestInit => ({ method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })

// Catalog (Ayan)
export const getEvents = (f: { q?: string; from?: string; to?: string; location?: string; tag?: string } = {}) =>
  api<EventSummary[]>(`/events${qs(f)}`)
export const getEvent = (slug: string) => api<EventDetail>(`/events/${slug}`)
export const getArtist = (slug: string) => api<Artist & { events: EventSummary[] }>(`/artists/${slug}`)
export const search = (q: string) =>
  api<{ events: EventSummary[]; artists: Artist[]; places: Place[] }>(`/search${qs({ q })}`)

// Coș (Ayan)
export const createCart = () => api<Cart>('/cart', post())
export const getCart = (id: string) => api<Cart>(`/cart/${id}`)
export const addCartItem = (id: string, sku: string, qty: number, selection?: Selection) =>
  api<Cart>(`/cart/${id}/items`, post({ sku, qty, selection }))
export const updateCartItem = (id: string, uid: string, qty: number) =>
  api<Cart>(`/cart/${id}/items/${uid}`, { method: 'PATCH', body: JSON.stringify({ qty }) })
export const removeCartItem = (id: string, uid: string) => api<Cart>(`/cart/${id}/items/${uid}`, { method: 'DELETE' })
export const applyCoupon = (id: string, code: string) => api<Cart>(`/cart/${id}/coupon`, post({ code }))
export const removeCoupon = (id: string) => api<Cart>(`/cart/${id}/coupon`, { method: 'DELETE' })
export const extendHold = (id: string) => api<Cart>(`/cart/${id}/extend`, post())

// Checkout mock și bilete (Ayan)
export const checkout = (cartId: string, req: CheckoutRequest) => api<Order>(`/checkout/${cartId}`, post(req))
export const getOrder = (number: string) => api<Order>(`/orders/${number}`)
export const getTicket = (code: string) => api<Ticket>(`/tickets/${code}`)
export const personalizeTicket = (code: string, holder_name: string) =>
  api<Ticket>(`/tickets/${code}/personalize`, post({ holder_name }))
export const checkinTicket = (code: string) => api<Ticket>(`/tickets/${code}/checkin`, post())

// Locuri, hartă, FAQ, rezervări (Onete)
export const getPlaces = (category?: PlaceCategory) => api<Place[]>(`/places${qs({ category })}`)
export const getLocations = () => api<Location[]>('/locations')
export const getLocation = (slug: string) => api<Location & { events: EventSummary[] }>(`/locations/${slug}`)
export const getFaq = () => api<FaqItem[]>('/faq')
export const getRegulament = () => api<{ markdown: string }>('/regulament')
export const getCampingAvailability = (from: string, to: string, guests: number) =>
  api<CampingOption[]>(`/camping/availability${qs({ from, to, guests })}`)
export const getTableSlots = (date: string) => api<BookableSlot[]>(`/tables/availability${qs({ date })}`)
export const getPadelSlots = (date: string) => api<BookableSlot[]>(`/padel/availability${qs({ date })}`)

// Asistent AI (Petru)
export const chat = (messages: ChatMessage[], cart_id?: string) =>
  api<ChatResponse>('/assistant/chat', post({ messages, cart_id }))
