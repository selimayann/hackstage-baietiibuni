// Owner: Ayan. Singurul loc din frontend care face fetch către backend.
// Toți ceilalți importă de aici, nu scriu fetch-uri proprii.
import type {
  Artist,
  AuthResult,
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
  RegisterRequest,
  Selection,
  Ticket,
  User,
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
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers as Record<string, string> | undefined) },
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
// Tokenurile comenzilor (Ayan). Numerele de comandă sunt la rând, deci nu țin loc de secret: comanda se deschide
// doar cu tokenul primit la checkout sau din contul care a cumpărat. Clientul ține minte tokenurile comenzilor
// făcute din acest browser și le trimite singur (antetul X-Order-Token). Paginile nu au nimic de făcut.
const TOKENS_KEY = 'valuri_order_tokens'
interface TokenStore {
  orders: Record<string, string>
  tickets: Record<string, string>
  /** comenzile deja legate de cont, ca să nu repetăm cererea la fiecare încărcare */
  claimed: Record<string, number>
}

function readTokens(): TokenStore {
  try {
    const v = JSON.parse(localStorage.getItem(TOKENS_KEY) ?? '{}') as Partial<TokenStore>
    return { orders: v.orders ?? {}, tickets: v.tickets ?? {}, claimed: v.claimed ?? {} }
  } catch {
    return { orders: {}, tickets: {}, claimed: {} }
  }
}

function writeTokens(s: TokenStore): void {
  try {
    localStorage.setItem(TOKENS_KEY, JSON.stringify(s))
  } catch {
    // fără localStorage (mod privat strict): comanda rămâne vizibilă doar din cont
  }
}

function rememberOrder(o: Order): Order {
  if (o.access_token) {
    const s = readTokens()
    s.orders[o.number] = o.access_token
    for (const t of o.tickets) s.tickets[t.code] = o.access_token
    writeTokens(s)
  }
  return o
}

const withToken = (token: string | undefined, init: RequestInit = {}): RequestInit =>
  token ? { ...init, headers: { ...(init.headers as Record<string, string> | undefined), 'X-Order-Token': token } } : init

export const checkout = (cartId: string, req: CheckoutRequest) => api<Order>(`/checkout/${cartId}`, post(req)).then(rememberOrder)
/** `token` e necesar doar pentru o comandă deschisă dintr-un link primit; pentru comenzile din acest browser se pune singur. */
export const getOrder = (number: string, token?: string) =>
  api<Order>(`/orders/${number}`, withToken(token ?? readTokens().orders[number])).then(rememberOrder)
/** Biletul se vede cu codul lui. `can_manage` spune dacă îl poți și schimba (ești cumpărătorul). */
export const getTicket = (code: string) => api<Ticket>(`/tickets/${code}`, withToken(readTokens().tickets[code.toUpperCase()]))
export const personalizeTicket = (code: string, holder_name: string) =>
  api<Ticket>(`/tickets/${code}/personalize`, withToken(readTokens().tickets[code.toUpperCase()], post({ holder_name })))
/** Check-in online, făcut de cumpărător. */
export const checkinTicket = (code: string) =>
  api<Ticket>(`/tickets/${code}/checkin`, withToken(readTokens().tickets[code.toUpperCase()], post()))
/** Check-in la poartă, făcut de personal: QR-ul scanat și cheia personalului. */
export const staffCheckin = (code: string, qr_payload: string, staffKey: string) =>
  api<Ticket>(`/tickets/${code}/checkin`, { ...post({ qr_payload }), headers: { 'X-Staff-Key': staffKey } })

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

// Conturi (Ayan). Sesiunea e într-un cookie HttpOnly pus de backend; frontend-ul nu vede și nu ține niciun token.
export const register = (body: RegisterRequest) => api<AuthResult>('/auth/register', post(body))
export const verifyCode = (email: string, code: string) => api<AuthResult>('/auth/verify', post({ email, code }))
export const resendCode = (email: string) => api<AuthResult>('/auth/resend', post({ email }))
export const login = (email: string, password: string) => api<AuthResult>('/auth/login', post({ email, password }))
export const logout = () => api<{ ok: boolean }>('/auth/logout', post())
export const getMe = () => api<{ user: User | null }>('/auth/me')
export const updateProfile = (body: { first_name: string; last_name: string; phone?: string }) =>
  api<User>('/auth/me', { method: 'PATCH', body: JSON.stringify(body) })
export const changePassword = (current_password: string, new_password: string) =>
  api<{ ok: boolean }>('/auth/password', post({ current_password, new_password }))
/** Comenzile contului, cele mai noi primele, cu tot cu bilete. 401 dacă nu ești logat. */
export const getMyOrders = () => api<Order[]>('/me/orders').then((list) => list.map(rememberOrder))
/** Leagă de contul logat o comandă făcută ca vizitator; dovada e tokenul ei. */
export const claimOrder = (number: string, token: string) => api<Order>('/me/orders/claim', post({ number, token }))
/** După login: leagă de cont comenzile făcute ca vizitator din acest browser. Întoarce câte a legat. */
export async function claimKnownOrders(userId: number): Promise<number> {
  const s = readTokens()
  let n = 0
  for (const [number, token] of Object.entries(s.orders)) {
    if (s.claimed[number] !== undefined) continue
    try {
      await claimOrder(number, token)
      s.claimed[number] = userId
      n += 1
    } catch (e) {
      // 409 = e deja a altui cont, 404 = nu mai există: nu mai încercăm. Alte erori (rețea): reîncercăm data viitoare.
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) s.claimed[number] = -1
    }
  }
  if (n || Object.keys(s.claimed).length) writeTokens(s)
  return n
}
