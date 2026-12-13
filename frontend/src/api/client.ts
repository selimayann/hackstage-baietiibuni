// Owner: Ayan. Singurul loc din frontend care face fetch către backend.
// Toți ceilalți importă de aici, nu scriu fetch-uri proprii.
import type {
  AppNotification,
  Artist,
  ArtistAnswers,
  ArtistHub,
  AuthResult,
  BandPayResult,
  BookableSlot,
  Broadcast,
  CampingOption,
  Cart,
  ChatMessage,
  ChatResponse,
  CheckoutRequest,
  ChildDay,
  CityDemand,
  Clip,
  Comment,
  CrowdCampaign,
  CrowdCampaignInput,
  CrowdOverview,
  DemoAccounts,
  Discount,
  DiscountGrant,
  DiscountSettings,
  EventDetail,
  EventSummary,
  FamilyCall,
  FamilyInvite,
  FamilyMember,
  FaqItem,
  FriendGroup,
  Galaxy,
  GateEvent,
  GateEventKind,
  GateOverview,
  HelpRequest,
  LiveStatus,
  Location,
  LocationStatus,
  Lodging,
  ModerationResult,
  MyPlanet,
  MyPlanets,
  MySafety,
  Order,
  Person,
  Place,
  PlaceCategory,
  PlanetDetail,
  PlanetInput,
  PointsEconomy,
  PointsSummary,
  Post,
  PostKind,
  Presale,
  RegisterRequest,
  ResaleListing,
  Reward,
  Role,
  Selection,
  StandsNow,
  StudioInsight,
  StudioOverview,
  StudioSummary,
  Subscription,
  SubscriptionTier,
  Ticket,
  TikTokSync,
  TourDate,
  TransportTrip,
  User,
  ViralClip,
  ViralMe,
  ViralQueue,
  Voucher,
  Wallet,
  WalletMenuItem,
  Wristband,
  Zone,
} from './types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers as Record<string, string> | undefined) },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new ApiError(res.status, body.detail ?? 'Ceva n-a mers. Încearcă din nou.')
  }
  if (res.status === 204) return undefined as T // răspuns fără corp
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
export const getEvents = (f: { q?: string; from?: string; to?: string; location?: string; tag?: string; planet?: string } = {}) =>
  api<EventSummary[]>(`/events${qs(f)}`)
export const getEvent = (slug: string) => api<EventDetail>(`/events/${slug}`)
export const getArtist = (slug: string) => api<Artist & { events: EventSummary[] }>(`/artists/${slug}`)
export const search = (q: string) =>
  api<{ events: EventSummary[]; artists: Artist[]; places: Place[] }>(`/search${qs({ q })}`)

// Coș (Ayan)
export const createCart = () => api<Cart>('/cart', post())
export const getCart = (id: string) => api<Cart>(`/cart/${id}`)
/** `forUserId`: copilul legat de cont pentru care e linia (403 altfel); la plată, biletele ei trec la el. */
export const addCartItem = (id: string, sku: string, qty: number, selection?: Selection, forUserId?: number) =>
  api<Cart>(`/cart/${id}/items`, post({ sku, qty, selection, for_user_id: forUserId }))
export const updateCartItem = (id: string, uid: string, qty: number) =>
  api<Cart>(`/cart/${id}/items/${uid}`, { method: 'PATCH', body: JSON.stringify({ qty }) })
export const removeCartItem = (id: string, uid: string) => api<Cart>(`/cart/${id}/items/${uid}`, { method: 'DELETE' })
export const applyCoupon = (id: string, code: string) => api<Cart>(`/cart/${id}/coupon`, post({ code }))
export const removeCoupon = (id: string) => api<Cart>(`/cart/${id}/coupon`, { method: 'DELETE' })
/** asigurarea biletelor din coș: linia apare în `totals.fees` */
export const setCartInsurance = (id: string, selected: boolean) =>
  api<Cart>(`/cart/${id}/insurance`, { method: 'PUT', body: JSON.stringify({ selected }) })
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
/** Trece biletul la categoria superioară (`Ticket.upgrade`); diferența e plătită simulat. */
export const upgradeTicket = (code: string, to_sku: string) =>
  api<Ticket>(`/tickets/${code}/upgrade`, withToken(readTokens().tickets[code.toUpperCase()], post({ to_sku })))
/** Banii înapoi pe asigurare, în portofel; biletul se anulează. */
export const refundTicket = (code: string) =>
  api<Ticket>(`/tickets/${code}/refund`, withToken(readTokens().tickets[code.toUpperCase()], post()))
/** Check-in online, făcut de cumpărător. */
export const checkinTicket = (code: string) =>
  api<Ticket>(`/tickets/${code}/checkin`, withToken(readTokens().tickets[code.toUpperCase()], post()))
/** Check-in la poartă, făcut de personal: QR-ul scanat și cheia personalului. */
/** Check-in la poartă (personal). `gate`: numele porții, ajunge în alerta organizatorului la o tentativă cu o copie. */
export const staffCheckin = (code: string, qr_payload: string, staffKey: string, gate?: string) =>
  api<Ticket>(`/tickets/${code}/checkin`, {
    ...post({ qr_payload }),
    headers: { 'X-Staff-Key': staffKey, ...(gate ? { 'X-Gate': gate } : {}) },
  })
/** Activează biletul pe telefonul ăsta: trimite doar cheia publică (P-256 raw, base64url). Cheia privată rămâne în telefon. */
export const bindDeviceKey = (code: string, public_key: string) =>
  api<Ticket>(`/tickets/${code}/device-key`, withToken(readTokens().tickets[code.toUpperCase()], post({ public_key })))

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

/** Ce îi spune Helios fără să fie întrebat: concertul care începe în 45 de minute (null = nimic curând). */
export const getHeliosNudge = () =>
  api<{ show: HeliosShowNudge | null; bus?: { id: string; text: string; prompt: string; to: string; minutes: number } | null }>('/assistant/nudge')
export interface HeliosShowNudge {
  id: string
  text: string
  prompt: string
  to: string
  has_ticket: boolean
  starts_in: number
  walk_minutes: number | null
}

/** Vocea naturală a lui Helios (pe server): adresa de unde vine MP3-ul; `url: null` = citește browserul. */
export const prepareVoice = (text: string, voice: 'm' | 'f' | 'c', lang: string) =>
  api<{ url: string | null }>('/assistant/tts', post({ text: text.slice(0, 1500), voice, lang }))

/** Unde e omul în aplicație, trimis lui Helios (pagina deschisă). */
export interface ChatContext {
  path?: string
  /** omul a întrebat cu vocea: Helios răspunde scurt, cum se vorbește, pentru că răspunsul se aude */
  voice?: boolean
}

/**
 * Helios cu streaming (POST /assistant/chat/stream, Server-Sent Events): `onStatus` spune ce caută acum,
 * `onText` primește tot textul de până acum (după un „reset”, textul pe care îl trimite serverul). Întoarce ChatResponse la final.
 * O eroare de la server vine ca ApiError, cu status și mesaj, la fel ca la `chat`; fără rețea, TypeError.
 */
export async function chatStream(
  messages: ChatMessage[],
  opts: { cart_id?: string; context?: ChatContext; onStatus?: (s: string) => void; onText?: (t: string) => void; signal?: AbortSignal } = {},
): Promise<ChatResponse> {
  const res = await fetch('/api/assistant/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ messages, cart_id: opts.cart_id, context: opts.context }),
    signal: opts.signal,
  })
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({}))
    throw new ApiError(res.status, body.detail ?? 'Ceva n-a mers. Încearcă din nou.')
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  let text = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += value
    let cut: number
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, cut)
      buf = buf.slice(cut + 2)
      const kind = /^event: (.+)$/m.exec(block)?.[1]
      const raw = /^data: (.*)$/m.exec(block)?.[1]
      const data = raw ? JSON.parse(raw) : null
      if (kind === 'status') opts.onStatus?.(data)
      else if (kind === 'delta') opts.onText?.((text += data))
      else if (kind === 'reset') opts.onText?.((text = data ?? ''))
      else if (kind === 'error') throw new ApiError(data?.status ?? 502, data?.detail ?? 'Ceva n-a mers. Încearcă din nou.')
      else if (kind === 'done') return data as ChatResponse
    }
  }
  throw new ApiError(502, 'Răspunsul s-a întrerupt. Încearcă din nou.')
}

// Conturi (Ayan). Sesiunea e într-un cookie HttpOnly pus de backend; frontend-ul nu vede și nu ține niciun token.
export const register = (body: RegisterRequest) => api<AuthResult>('/auth/register', post(body))
export const verifyCode = (email: string, code: string) => api<AuthResult>('/auth/verify', post({ email, code }))
export const resendCode = (email: string) => api<AuthResult>('/auth/resend', post({ email }))
export const login = (email: string, password: string) => api<AuthResult>('/auth/login', post({ email, password }))
/** Conturile de demo de pe pagina de intrare; `enabled: false` în afara demo-ului */
export const getDemoAccounts = () => api<DemoAccounts>('/demo/accounts')
/** Intră dintr-un click într-un cont de demo (404 în afara demo-ului) */
export const demoLogin = (email: string) => api<AuthResult>('/demo/login', post({ email }))
/** Șoferul intră cu linkul de la organizator (o singură folosire, fără parolă). */
export const driverLinkLogin = (token: string) => api<AuthResult>('/auth/driver-link', post({ token }))
export const logout = () => api<{ ok: boolean }>('/auth/logout', post())
export const getMe = () => api<{ user: User | null }>('/auth/me')
/** Contul e de șofer de autobuz (rolul `driver`, #276)? Vezi nota de la `User.role` din types.ts. */
export const isDriver = (user: User | null | undefined): boolean => (user?.role as Role | undefined) === 'driver'
/** `birth_date`, `language` și `country` se schimbă doar dacă le trimiți. Data nașterii se pune o singură dată. */
export const updateProfile = (body: { first_name: string; last_name: string; phone?: string; birth_date?: string; language?: string; country?: string }) =>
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

// =====================================================================================================
// WAVEZ. Contract: docs/API_CONTRACT.md, partea „WAVEZ”. Toate funcțiile de mai jos cer cont (401 fără),
// în afară de cele marcate „public”. Până e gata backend-ul unei zone, apelul întoarce 404 sau 501.
// =====================================================================================================
const del = (): RequestInit => ({ method: 'DELETE' })

// Notificări (Ayan)
export const getNotifications = () => api<AppNotification[]>('/me/notifications')
/** fără `ids`: le marchează pe toate ca citite */
export const markNotificationsRead = (ids?: string[]) => api<{ ok: boolean }>('/me/notifications/read', post({ ids }))
/**
 * Notificările noi, pe loc (SSE). `onNew` e chemat la fiecare notificare apărută după conectare.
 * Întoarce funcția de oprire. Browserul se reconectează singur; `onDown` e chemat doar dacă fluxul
 * nu mai poate fi deschis (fără cont, prea multe file), caz în care rămâi pe cererea periodică.
 */
export function watchNotifications(onNew: (n: AppNotification, unread: number) => void, onDown?: () => void): () => void {
  if (typeof EventSource === 'undefined') {
    onDown?.()
    return () => {}
  }
  const es = new EventSource('/api/me/notifications/stream')
  es.addEventListener('notification', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent<string>).data) as { unread: number; notification: AppNotification }
      onNew(data.notification, data.unread)
    } catch {
      // un eveniment stricat nu oprește fluxul
    }
  })
  es.onerror = () => {
    if (es.readyState === EventSource.CLOSED) onDown?.()
  }
  return () => es.close()
}

// Familie și poartă (Ayan)
export const getFamily = () => api<FamilyMember[]>('/family')
/** trecerile mele prin poartă, cele mai noi primele */
export const getMyGateEvents = () => api<GateEvent[]>('/me/gate_events')
/** părintele cere un cod și i-l dă copilului */
export const createFamilyInvite = () => api<FamilyInvite>('/family/invite', post())
/** copilul introduce codul primit de la părinte */
export const joinFamily = (code: string) => api<FamilyMember[]>('/family/join', post({ code }))
export const removeFamilyMember = (userId: number) => api<FamilyMember[]>(`/family/${userId}`, del())
export const getChildGateEvents = (childId: number) => api<GateEvent[]>(`/family/${childId}/events`)
/** Ziua copilului: poarta, banii și plățile refuzate din ultimele 24 de ore. */
export const getChildDay = (childId: number) => api<ChildDay>(`/family/${childId}/day`)
/** Limita de cheltuit pe zi a copilului; `null` o scoate. Întoarce familia. */
export const setChildDailyLimit = (childId: number, dailyLimit: number | null) =>
  api<FamilyMember[]>(`/family/${childId}/limit`, put({ daily_limit: dailyLimit }))
/** „Vino la mine”: fără zonă, serverul pune zona în care e părintele (dacă își împarte locația). */
export const callChild = (childId: number, zone?: string | null, note?: string) =>
  api<FamilyCall>(`/family/${childId}/call`, post({ zone: zone ?? null, note: note ?? null }))
/** Copilul răspunde „vin acum”. */
export const answerFamilyCall = (parentId: number) => api<{ ok: true }>(`/family/${parentId}/call/answer`, post())
/** Copilul cere ajutor: părinții primesc o alertă, cu locul lui dacă își împarte locația. */
export const askForHelp = (note?: string) => api<HelpRequest>('/family/sos', post({ note: note ?? null }))
/** Părintele: „vin la tine”. */
export const acknowledgeHelp = (childId: number) => api<HelpRequest>(`/family/${childId}/sos/ack`, post())
/** Închide cererea de ajutor (copilul: „sunt bine”, sau părintele). */
export const closeHelp = (childId: number) => api<{ ok: true }>(`/family/${childId}/sos`, del())
/** Pentru copil: limita pusă de părinte, cât a cheltuit azi, cererea de ajutor. */
export const getMySafety = () => api<MySafety>('/family/me/safety')
/** dă un bilet (de exemplu locul în autobuz) unui copil legat de contul tău; cu `null` îl iei înapoi */
export const assignTicket = (code: string, userId: number | null) =>
  api<Ticket>(`/tickets/${code}/assign`, withToken(readTokens().tickets[code.toUpperCase()], post({ user_id: userId })))
/** biletele primite de la un părinte (cele cumpărate de cont vin din getMyOrders) */
export const getMyTickets = () => api<Ticket[]>('/me/tickets')
/** brățara contului logat; `null` dacă nu are încă una */
export const getWristband = () => api<Wristband | null>('/me/wristband')
/** numele de pe brățară trebuie să fie cel din firmware; `ble_id` îl alege serverul */
/** `rfidUid`: cipul brățării în hexa (4–10 octeți), pentru plata la stand. Lipsă = rămâne cum e, '' = se șterge. 409 dacă e pe altă brățară. */
export const setWristband = (displayName: string, rfidUid?: string) =>
  api<Wristband>('/me/wristband', post({ display_name: displayName, rfid_uid: rfidUid }))
/** ce s-a întâmplat la porți (rol `organizer`) */
export const getGateOverview = () => api<GateOverview>('/organizer/gate')
/**
 * Simulatorul de poartă: trimite exact cererea pe care o trimite ESP32 (hardware/README.md, 7.1).
 * Ruta NU e sub /api, ca firmware-ul să rămână neschimbat. `apiKey` e cheia porții (GATE_API_KEY).
 */
export async function sendGateEvent(apiKey: string, body: { fan_name: string; event: GateEventKind; gate: string }): Promise<void> {
  const res = await fetch('/rest/v1/gate_events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: apiKey, Prefer: 'return=minimal' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new ApiError(res.status, res.status === 401 ? 'Cheia porții nu e bună.' : 'Evenimentul nu a putut fi trimis.')
}

// Portofelul de festival (Ayan). Bani simulați.
export const getWallet = () => api<Wallet>('/wallet')
/** `forUserId`: părintele alimentează portofelul copilului */
export const topUpWallet = (amount: number, forUserId?: number) => api<Wallet>('/wallet/topup', post({ amount, for_user_id: forUserId }))
export const getWalletMenu = () => api<WalletMenuItem[]>('/wallet/menu') // public
/** 403 dacă produsul e doar pentru adulți și contul e de minor */
export const payFromWallet = (sku: string, qty = 1) => api<Wallet>('/wallet/pay', post({ sku, qty }))
/** returnează în „card” ce a rămas necheltuit */
export const refundWallet = () => api<Wallet>('/wallet/refund', post())
/**
 * Plata cu brățara, pornită de stand (simulatorul de stand). Cere cheia porții, ca `sendGateEvent`.
 * Omul e găsit după cipul brățării (`rfid_uid`). Numele (`fan_name`) merge doar în modul demo și doar fără cip.
 */
export async function bandPay(
  apiKey: string,
  body: { rfid_uid?: string; fan_name?: string; sku: string; qty?: number; stand?: string },
): Promise<BandPayResult> {
  const res = await fetch('/api/wallet/band-pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: apiKey },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new ApiError(res.status, res.status === 401 ? 'Cheia standului nu e bună.' : 'Plata nu a putut fi trimisă.')
  return res.json() as Promise<BandPayResult>
}

// Puncte și recompense (Ayan)
export const getPoints = () => api<PointsSummary>('/me/points')
export const getRewards = () => api<Reward[]>('/rewards') // public; `available` ține cont de contul logat
/** Doar cu puncte: 409 dacă nu ajung. `paid.points` = câte s-au scăzut. */
export const redeemReward = (id: string) => api<PointsSummary & { paid?: { points: number } }>(`/rewards/${id}/redeem`, post())
/** voucherele luate pe puncte; se aplică singure la plata la stand */
export const getMyVouchers = () => api<Voucher[]>('/me/vouchers')
/** organizator: cât costă programul de puncte */
export const getPointsEconomy = () => api<PointsEconomy>('/organizer/points')

// Clipuri virale pe TikTok. Vezi core/viral.py și core/tiktok.py.
export const getMyViral = () => api<ViralMe>('/viral/me')
/** Clipul trimis cu linkul. Captura e opțională (base64): fără ea, AI-ul se uită la coperta clipului. */
export const submitViralClip = (url: string, screenshot?: string) => api<ViralClip>('/viral/clips', post({ url, screenshot }))
/** Adresa de pe TikTok unde fanul își dă acordul: `window.location.assign(url)`. TikTok îl trimite înapoi la
 *  /clipuri-virale?tiktok=conectat | refuzat | eroare(&motiv=…). */
export const connectTikTok = () => api<{ url: string }>('/social/tiktok/connect')
/** Caută acum clipurile noi cu #wavez din contul conectat (serverul o face oricum singur, la 2 minute). */
export const syncTikTok = () => api<TikTokSync>('/social/tiktok/sync', post({}))
export const disconnectTikTok = () => api<{ ok: boolean }>('/social/tiktok', del())
/** Views noi, citite de server de pe TikTok. */
export const refreshViralClip = (id: string) => api<ViralClip>(`/viral/clips/${id}/refresh`, post({}))
/** Doar conturile @wavez.demo (`demo_available`): un clip care crește singur, fără TikTok. */
export const startViralDemo = (kind: 'organic' | 'bought') => api<ViralClip>('/viral/demo', post({ kind }))
export const getViralQueue = () => api<ViralQueue>('/organizer/viral')
export const decideViralClip = (id: string, approve: boolean, views?: number) =>
  api<ViralClip>(`/organizer/viral/${id}`, post({ approve, views }))
/** codul unui prieten: amândoi primiți puncte */
export const claimReferral = (code: string) => api<PointsSummary>('/referral/claim', post({ code }))

// Abonarea la artiști (Ayan). Gratuită: un singur nivel, fără plată.
export const getTiers = (artistSlug: string) => api<SubscriptionTier[]>(`/artists/${artistSlug}/tiers`) // public
export const subscribe = (artistSlug: string) => api<Subscription>(`/artists/${artistSlug}/subscribe`, post({}))
export const unsubscribe = (artistSlug: string) => api<{ ok: boolean }>(`/artists/${artistSlug}/subscribe`, del())
export const getMySubscriptions = () => api<Subscription[]>('/me/subscriptions')

// Presale și revânzare (Ayan)
export const getPresales = () => api<Presale[]>('/presales') // public; `eligible` ține cont de contul logat
export const getPresale = (eventSlug: string) => api<Presale>(`/events/${eventSlug}/presale`) // public
export const getResale = (eventSlug?: string) => api<ResaleListing[]>(`/resale${qs({ event: eventSlug })}`) // public, doar anunțurile active
/** anunțurile contului logat, cu tot cu cele vândute sau retrase */
export const getMyResale = () => api<ResaleListing[]>('/me/resale')
/** prețul nu poate depăși cât ai plătit pe bilet (422); plafonul vine înapoi în `max_price` */
export const listForResale = (ticketCode: string, price: number) =>
  api<ResaleListing>('/resale', withToken(readTokens().tickets[ticketCode.toUpperCase()], post({ ticket_code: ticketCode, price })))
export const cancelResale = (id: string) => api<{ ok: boolean }>(`/resale/${id}`, del())
/** plată simulată; cumpărătorul primește un bilet nou, iar cel vechi nu mai e valabil */
export const buyResale = (id: string) => api<Order>(`/resale/${id}/buy`, post()).then(rememberOrder)

// Comunitate (Robert)
export const getArtistHub = (slug: string) => api<ArtistHub>(`/artists/${slug}/hub`) // public
export const followArtist = (slug: string) => api<{ following: boolean; followers: number }>(`/artists/${slug}/follow`, post())
export const unfollowArtist = (slug: string) => api<{ following: boolean; followers: number }>(`/artists/${slug}/follow`, del())
/** postările artiștilor pe care îi urmărești */
export const getFeed = () => api<Post[]>('/feed')
export const getPost = (id: string) => api<Post>(`/posts/${id}`) // public
export const likePost = (id: string) => api<Post>(`/posts/${id}/like`, post())
export const getComments = (postId: string) => api<Comment[]>(`/posts/${postId}/comments`) // public
/** 422 cu `detail` dacă moderarea AI oprește mesajul */
export const addComment = (postId: string, body: string) => api<Comment>(`/posts/${postId}/comments`, post({ body }))
/** doar contul artistului */
export const createPost = (artistSlug: string, body: { kind: PostKind; title: string; body: string; media_url?: string; early_access_hours?: number; starts_at?: string; options?: string[]; winners?: number; answer?: number; emoji?: string; event_slug?: string; place_slug?: string; hashtag?: string }) =>
  api<Post>(`/artists/${artistSlug}/posts`, post(body))
// Interacțiunile artist–fani: întrebarea anonimă, sondajul, concursul. Fiecare întoarce postarea actualizată.
export const answerQuestion = (postId: string, body: string) => api<Post>(`/posts/${postId}/answers`, post({ body }))
/** doar artistul: răspunsurile fără nume */
export const getAnswers = (postId: string) => api<ArtistAnswers>(`/posts/${postId}/answers`)
export const shareAnswer = (postId: string, answerId: string, body: { shared: boolean; reply?: string }) =>
  api<ArtistAnswers>(`/posts/${postId}/answers/${answerId}/share`, post(body))
export const votePoll = (postId: string, option: number) => api<Post>(`/posts/${postId}/vote`, post({ option }))
export const enterGiveaway = (postId: string) => api<Post>(`/posts/${postId}/enter`, post())
export const drawGiveaway = (postId: string) => api<Post>(`/posts/${postId}/draw`, post())
/** quiz-ul folosește `votePoll` */
export const slidePost = (postId: string, value: number) => api<Post>(`/posts/${postId}/slide`, post({ value }))
/** „Amintește-mi” (numărătoare) și „Vin și eu” (întâlnire); a doua oară anulează */
export const rsvpPost = (postId: string) => api<Post>(`/posts/${postId}/rsvp`, post())
export const reactPost = (postId: string, emoji: string) => api<Post>(`/posts/${postId}/react`, post({ emoji }))
export const enterChallenge = (postId: string, url: string) => api<Post>(`/posts/${postId}/challenge`, post({ url }))
export const getClips = (artistSlug: string) => api<Clip[]>(`/clips${qs({ artist: artistSlug })}`) // public
export const addClip = (body: { artist_slug: string; event_slug?: string; title: string; url: string }) => api<Clip>('/clips', post(body))
/** calendarul unic: concertele de pe WAVEZ și cele din alte orașe */
export const getTour = (f: { artist?: string; from?: string; to?: string } = {}) => api<TourDate[]>(`/tour${qs(f)}`) // public
export const getDemand = (artistSlug: string) => api<CityDemand[]>(`/artists/${artistSlug}/demand`) // public
/** „Vreau concert aici” */
export const voteCity = (artistSlug: string, city: string) => api<CityDemand[]>(`/artists/${artistSlug}/demand`, post({ city }))

// Ziua festivalului (Onete)
export const getTrips = (f: { date?: string; from?: string } = {}) => api<TransportTrip[]>(`/transport/trips${qs(f)}`) // public
export const getLodging = () => api<Lodging[]>('/lodging') // public
/** harta live pentru vizitatori: aglomerație pe zone și avertizări */
export const getLive = () => api<LiveStatus>('/live') // public
/** ce se vinde la standuri și cât se stă la coadă acum (simulat) */
export const getStands = () => api<StandsNow>('/stands') // public
/** tabloul organizatorului, cu estimarea pe 30 de minute (rol `organizer`) */
export const getOrganizerLive = () => api<LiveStatus>('/organizer/live')
/** demo: pornește un scenariu simulat (rol `organizer`) */
export const simulateScenario = (scenario: 'normal' | 'surge' | 'heat') => api<LiveStatus>('/organizer/simulate', post({ scenario }))

// AI (Petru)
export const checkModeration = (text: string) => api<ModerationResult>('/moderation/check', post({ text }))
/** studioul artistului (rol `artist`) */
export const getStudioOverview = () => api<StudioOverview>('/studio/overview')
/** rezumatul zilei; se generează o dată pe zi pe artist */
export const getStudioSummary = () => api<StudioSummary>('/studio/summary')
export const getStudioInsights = () => api<StudioInsight[]>('/studio/insights')
/** mesajul ajunge la fiecare fan tradus în limba lui */
export const sendBroadcast = (text: string) => api<Broadcast>('/studio/broadcast', post({ text }))
export const getBroadcasts = () => api<Broadcast[]>('/studio/broadcasts')

// =====================================================================================================
// WAVEZ 2 (Ayan). Contract: docs/API_CONTRACT.md, partea „WAVEZ 2”. Toate cer cont, în afară de planete.
// Pentru pornirea locației din pagină folosește `startLocationSharing()` din `./location`.
// =====================================================================================================
const put = (body?: unknown): RequestInit => ({ method: 'PUT', body: JSON.stringify(body ?? {}) })

// Locul meu
export const getMyLocation = () => api<LocationStatus>('/me/location')
/** pornește sau oprește „Împarte locația mea”; la oprire, ultimul loc e șters */
export const setLocationSharing = (on: boolean) => api<LocationStatus>('/me/location/sharing', put({ on }))
/** din GPS (`lat`, `lng`) sau „Sunt aici” (`zone`). `at` = când a fost măsurat, pentru locurile ținute minte fără semnal. 409 dacă împărțirea e oprită */
export const sendLocation = (p: { lat?: number; lng?: number; accuracy?: number; zone?: string; at?: string }) =>
  api<LocationStatus>('/me/location', post(p))
/** familia și prietenii din grupuri, fiecare cu ultimul loc */
export const getPeople = () => api<Person[]>('/people')
/** coduri Bluetooth auzite de acest telefon; răspunsul e mereu gol */
export const sendSightings = (codes: string[], p: { lat?: number; lng?: number; accuracy?: number; zone?: string } = {}) =>
  api<void>('/location/sightings', post({ codes, ...p }))

// Grupuri de prieteni. Toate întorc lista mea de grupuri.
export const getGroups = () => api<FriendGroup[]>('/groups')
export const createGroup = (name: string) => api<FriendGroup[]>('/groups', post({ name }))
export const joinGroup = (code: string) => api<FriendGroup[]>('/groups/join', post({ code }))
export const leaveGroup = (id: string) => api<FriendGroup[]>(`/groups/${id}/members/me`, del())
export const setMeetingPoint = (id: string, p: { zone?: string; lat?: number; lng?: number; note?: string }) =>
  api<FriendGroup[]>(`/groups/${id}/meeting-point`, put(p))
export const clearMeetingPoint = (id: string) => api<FriendGroup[]>(`/groups/${id}/meeting-point`, del())

// Reducerile de la Helios. Codul se pune în coș cu `applyCoupon(cartId, code)`.
export const getMyDiscounts = () => api<Discount[]>('/me/discounts')
/** același lucru pe care îl face Helios; un refuz vine cu `granted: false`, nu ca eroare */
export const askDiscount = (reason = '') => api<DiscountGrant>('/me/discounts/ask', post({ reason }))
/** rol `organizer` */
export const getDiscountSettings = () => api<DiscountSettings>('/organizer/discounts')
export const setDiscountSettings = (
  p: Partial<Pick<DiscountSettings, 'enabled' | 'max_percent' | 'total' | 'valid_hours' | 'crowd_enabled'>> & { new_round?: boolean },
) => api<DiscountSettings>('/organizer/discounts', put(p))

// #210: ofertele anti-aglomerație trimise de organizator, acum sau programate (backend/app/core/crowdflow.py)
export const getCrowdOverview = () => api<CrowdOverview>('/organizer/crowd')
export const previewCrowdAudience = (audience: CrowdCampaignInput['audience'], from_zone?: string) =>
  api<{ count: number }>(`/organizer/crowd/preview?${new URLSearchParams({ audience, ...(from_zone ? { from_zone } : {}) })}`)
export const createCrowdCampaign = (c: CrowdCampaignInput) => api<CrowdCampaign>('/organizer/crowd/campaigns', post(c))
export const cancelCrowdCampaign = (id: string) => api<CrowdCampaign>(`/organizer/crowd/campaigns/${id}`, del())

// Planete și zone (public)
/** zonele unei planete, cu aglomerația de acum; fără planetă: VALURI (Onete) */
export const getZones = (planet?: string) => api<Zone[]>(`/zones${qs({ planet })}`)
export const getPlanets = () => api<Galaxy>('/planets')
export const getPlanet = (slug: string) => api<PlanetDetail>(`/planets/${slug}`)
// Editorul de planete (rol `organizer`; un `artist` le poate schimba pe cele primite)
export const getMyPlanets = () => api<MyPlanets>('/organizer/planets')
/** 409 dacă numele există deja sau ai atins limita; 400 cu mesaj în `message` pentru câmpuri greșite */
export const createPlanet = (body: PlanetInput) => api<MyPlanet>('/organizer/planets', post(body))
export const updatePlanet = (slug: string, body: Partial<PlanetInput>) =>
  api<MyPlanet>(`/organizer/planets/${slug}`, { method: 'PATCH', body: JSON.stringify(body) })
export const deletePlanet = (slug: string) => api<void>(`/organizer/planets/${slug}`, { method: 'DELETE' })
