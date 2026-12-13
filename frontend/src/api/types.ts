// Owner: Ayan. Oglinda pentru docs/API_CONTRACT.md. Orice schimbare trece prin Ayan.
// Câmpurile sunt în snake_case, identic cu JSON-ul din FastAPI.

export type ISODate = string

export type FeeType = 'issuing' | 'booking' | 'platform' | 'insurance'
export interface Fee {
  type: FeeType
  label: string
  amount: number
}

export type ProductKind = 'ticket' | 'pass' | 'camping' | 'table' | 'padel' | 'package' | 'transport'

export interface Product {
  sku: string
  name: string
  kind: ProductKind
  description?: string
  perks: string[]
  zones?: string[]
  badge?: string
  highlight_color?: string
  base_price: number
  fees: Fee[]
  /** base_price + suma comisioanelor: exact ce plătește omul pe bucată */
  price_total: number
  old_price?: number
  stock: number
  sold_out: boolean
  wave?: { current: string; next_price?: number; next_starts_at?: ISODate }
  installments?: { max_count: number; fee_percent: number }
  /**
   * ce trebuie ales înainte de adăugarea în coș. `bus` (autobuze, #276): `selection` are `date`, `stop` și
   * `kind` (`seat` | `free` | `standing`), plus `run` și `time` pe o cursă anume și `seat` la locul numerotat.
   */
  needs_selection?: 'day' | 'range' | 'slot' | 'bus' | null
}

export interface Artist {
  slug: string
  name: string
  image_url?: string
  bio?: string
  genres?: string[]
}

export interface EventSummary {
  slug: string
  title: string
  short_description: string
  starts_at: ISODate
  ends_at: ISODate
  location_slug: string
  location_name: string
  poster_url?: string
  tags: string[]
  min_price: number
  is_featured: boolean
  /** WAVEZ 2: planeta de care ține evenimentul (`valuri` dacă lipsește) */
  planet?: string
}

export interface Happening {
  title: string
  starts_at: ISODate
  ends_at: ISODate
  stage?: string
}

export interface EventDetail extends EventSummary {
  description: string
  rules: string[]
  age_policy?: string
  artists: Artist[]
  happenings: Happening[]
  products: Product[]
  faq_category?: string
}

export type Selection = Record<string, string>

export interface CartItem {
  uid: string
  sku: string
  name: string
  kind: ProductKind
  qty: number
  selection?: Selection
  unit_base: number
  unit_fees: Fee[]
  line_total: number
  event_slug?: string
  event_title?: string
  /** WAVEZ: linia cumpărată de părinte pentru un copil legat; la plată, biletele ei trec la copil */
  for_user_id?: number | null
  /** prenumele copilului, ca să scrie „pentru Andrei” în coș */
  for_name?: string | null
}

export interface CartTotals {
  subtotal_base: number
  /** comisioanele adunate pe tip */
  fees: Fee[]
  discount: number
  installment_fee: number
  grand_total: number
}

export interface InstallmentOption {
  count: number
  /** taxa de rate pentru acest număr de rate */
  installment_fee: number
  /** totalul final dacă alegi ratele */
  grand_total: number
  per_installment: number
}

export interface Cart {
  id: string
  items: CartItem[]
  coupon?: string | null
  totals: CartTotals
  hold_expires_at?: ISODate | null
  can_extend: boolean
  warnings: string[]
  /** gol dacă vreun produs din coș nu permite rate */
  installment_options: InstallmentOption[]
  /** asigurarea biletelor la evenimente: opțională, oprită din start; `amount` = cât costă pentru coșul de acum */
  insurance: { available: boolean; percent: number; amount: number; selected: boolean }
}

export interface Contact {
  email: string
  first_name: string
  last_name: string
  phone: string
}

export type PaymentMethod = 'mock_card' | 'mock_installments'

export interface CheckoutRequest {
  contact: Contact
  accept_terms: boolean
  payment_method: PaymentMethod
  installments_count?: number
}

export type TicketStatus = 'valid' | 'checked_in' | 'cancelled'

export interface Ticket {
  code: string
  sku: string
  product_name: string
  event_slug?: string
  event_title?: string
  valid_on?: string
  holder_name?: string | null
  status: TicketStatus
  qr_payload: string
  can_personalize: boolean
  checked_in_at?: ISODate | null
  /** true dacă cel care se uită e cumpărătorul: poate personaliza biletul și face check-in online */
  can_manage?: boolean
  /** WAVEZ: id-ul copilului căruia cumpărătorul i-a dat biletul (numele lui e în `holder_name`) */
  assigned_to?: number | null
  /** activat pe un telefon: la poartă intră doar QR-ul viu, semnat de telefon (VALURI2) */
  device_bound?: boolean
  /** autobuze (#276): cursa pe care e valabil biletul. Lipsește la biletul fără loc rezervat (orice cursă din zi). */
  run_id?: string | null
  /** autobuze: locul numerotat. Cu `run_id` și fără `seat`, biletul e „în picioare”. */
  seat?: string | null
  /** cumpărat cu asigurare */
  insured?: boolean
  /** banii se mai pot cere înapoi pe asigurare (doar pentru cumpărător) */
  refundable?: boolean
  /** categoria superioară la care poate trece biletul, cu diferența de plată; null dacă nu se poate */
  upgrade?: { to_sku: string; to_name: string; price_diff: number } | null
}

export interface Order {
  number: string
  status: 'paid'
  created_at: ISODate
  contact: Contact
  items: CartItem[]
  totals: CartTotals
  payment_method: PaymentMethod
  installments?: { count: number; schedule: { due_date: string; amount: number }[] }
  tickets: Ticket[]
  insured?: boolean
  /** Tokenul comenzii. Îl ține minte clientul (src/api/client.ts); paginile nu au nevoie de el. */
  access_token?: string | null
}

export type PlaceCategory =
  | 'toalete'
  | 'intrari'
  | 'medical'
  /** puncte de apă potabilă (WAVEZ, ziua festivalului) */
  | 'water'
  | 'mancare'
  | 'cafea'
  | 'shopping'
  | 'nightlife'
  | 'entertainment'
  | 'activitati'
  | 'evenimente'
  | 'info'

export interface Place {
  slug: string
  name: string
  category: PlaceCategory
  lat: number
  lng: number
  description?: string
  location_slug?: string
  open_hours?: string
}

export interface Location {
  slug: string
  name: string
  type: string
  description: string
  lat: number
  lng: number
  image_url?: string
  children: string[]
}

export interface FaqItem {
  id: string
  category: string
  question: string
  answer: string
}

export interface CampingOption {
  product: Product
  capacity: number
  availability: { date: string; qty_left: number; price: number }[]
}

export interface BookableSlot {
  sku: string
  date: string
  time: string
  qty_left: number
  price: number
  /** Produsul întreg (nume, preț de bază, comisioane), ca pagina să arate defalcarea prețului. Îl completează Onete. */
  product?: Product
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export type AssistantAction =
  | { type: 'add_to_cart'; sku: string; qty: number; selection?: Selection; label: string }
  | { type: 'open_event'; slug: string; label: string }
  | { type: 'show_place'; slug: string; label: string }
  // WAVEZ 2 (Helios): du-mă la o pagină, arată-mi un om pe hartă, reducerea primită
  | { type: 'navigate'; path: string; label: string }
  | { type: 'locate'; user_id: number; zone?: string | null; label: string }
  | { type: 'discount'; code: string; percent: number; expires_at: ISODate; label: string }

export interface ChatResponse {
  reply: string
  actions: AssistantAction[]
  cart?: Cart
}

// Conturi (Ayan)
export interface User {
  id: number
  email: string
  first_name: string
  last_name: string
  phone?: string | null
  created_at: string
  /** WAVEZ: rolul contului. Implicit `fan`. `driver` e șoferul de autobuz, cu contul făcut de organizator. */
  role: Role
  /** doar pentru `role: 'artist'`: artistul pe care îl administrează */
  artist_slug?: string | null
  /** true sub 18 ani: fără alcool în portofel, fără reclame la pariuri, alcool sau tutun */
  is_minor: boolean
  /** limba preferată (cod ISO: `ro`, `en`, `de`...). În ea răspunde asistentul și ajung mesajele artiștilor. */
  language: string
  /** țara (cod ISO: `RO`, `DE`...) */
  country?: string | null
  /** `AAAA-LL-ZZ`. Se pune o singură dată: după aceea nu se mai poate schimba. */
  birth_date?: string | null
}

/** Răspunsul la register, login și verify. `demo_code` există doar pentru că emailul de confirmare e simulat. */
export interface AuthResult {
  user: User | null
  needs_verification: boolean
  email: string
  demo_code?: string | null
}

export interface RegisterRequest {
  email: string
  password: string
  first_name: string
  last_name: string
  phone?: string
  /** WAVEZ: data nașterii (`AAAA-LL-ZZ`). Din ea rezultă `is_minor`. */
  birth_date?: string
  language?: string
  country?: string
}

// =====================================================================================================
// WAVEZ (docs/WAVEZ.md și docs/API_CONTRACT.md, partea „WAVEZ”). Ownerul fiecărei zone e trecut în titlu.
// =====================================================================================================

/** `driver` e șoferul de autobuz („Modul șofer” al lui Robert). Nu e șoferul verificat din carpooling: acela rămâne `fan`. */
export type Role = 'fan' | 'artist' | 'organizer' | 'driver'

// ---------- Notificări (Ayan)
export type NotificationKind = 'gate' | 'family' | 'community' | 'wallet' | 'presale' | 'resale' | 'points' | 'safety' | 'system'

export interface AppNotification {
  id: string
  kind: NotificationKind
  title: string
  body: string
  /** cale din aplicație, de exemplu `/familie` */
  link?: string | null
  created_at: ISODate
  read: boolean
}

// ---------- Familie și poartă (Ayan)
/** Exact valorile trimise de ESP32 (hardware/README.md, secțiunea 7.1). */
export type GateEventKind = 'intrat' | 'iesit' | 'trecere_fara_scanare'

export interface GateEvent {
  id: string
  event: GateEventKind
  /** numele porții, de exemplu „Poarta 1” */
  gate: string
  at: ISODate
  /** numele de pe brățară; `necunoscut` la `trecere_fara_scanare` */
  fan_name: string
}

/** Brățara: leagă numele din firmware de contul din aplicație. */
export interface Wristband {
  /** identic cu numele din `FANS` din firmware (fără diferență de majuscule) */
  display_name: string
  /** 0–255: octetul pe care telefonul îl emite prin Bluetooth, pentru ieșire */
  ble_id: number
  /** cipul brățării (hexa, majuscule), pentru plata la stand; null dacă nu e legat */
  rfid_uid?: string | null
}

/** Ce vede organizatorul de la porți. */
export interface GateOverview {
  /** intrări minus ieșiri, pe fani unici */
  inside: number
  /** ultimele evenimente, cele mai noi primele */
  events: GateEvent[]
  /** treceri fără scanare */
  alerts: GateEvent[]
}

export interface FamilyMember {
  user_id: number
  first_name: string
  last_name: string
  relation: 'child' | 'parent'
  is_minor: boolean
  /** true = e în festival acum; null = nu a trecut încă pe la poartă */
  inside?: boolean | null
  last_event?: GateEvent | null
  /** doar la copii: soldul portofelului de festival (părintele vede soldul, nu și ce a cumpărat) */
  wallet_balance?: number
  /** doar la copii: cât a plătit azi din portofel */
  spent_today?: number
  /** doar la copii: limita de cheltuit pe zi pusă de părinte; null = fără limită */
  daily_limit?: number | null
  /** doar la copii: cererea de ajutor deschisă, dacă există */
  sos?: HelpRequest | null
  /** doar la părinți (văzuți de copil): „vino la mine”, dacă părintele l-a chemat în ultimele 30 de minute */
  call?: FamilyCall | null
}

/** Copilul a cerut ajutor. `zone` e locul lui din acel moment, doar dacă își împarte locația. */
export interface HelpRequest {
  child_id: number
  at: ISODate
  note: string | null
  zone: string | null
  zone_name: string | null
  /** prenumele părintelui care a răspuns „vin la tine” */
  ack_by: string | null
}

/** „Vino la mine”: părintele își cheamă copilul într-o zonă. */
export interface FamilyCall {
  parent_id: number
  child_id: number
  /** prenumele părintelui */
  from: string
  zone: string | null
  zone_name: string | null
  note: string | null
  at: ISODate
}

/** Un rând din ziua copilului. La plăți se vede suma și standul, nu și produsul. */
export interface DayEvent {
  id: string
  kind: 'gate_in' | 'gate_out' | 'topup' | 'purchase' | 'refund' | 'refused'
  title: string
  detail: string | null
  /** pozitiv la alimentare, negativ la plată; null la poartă și la refuzuri */
  amount: number | null
  at: ISODate
}

/** Ziua copilului, pentru părinte: ultimele 24 de ore. */
export interface ChildDay {
  events: DayEvent[]
  spent_today: number
  daily_limit: number | null
  balance: number
}

/** Ce vede copilul despre el. */
export interface MySafety {
  daily_limit: number | null
  spent_today: number
  sos: HelpRequest | null
}

export interface FamilyInvite {
  /** codul pe care părintele i-l dă copilului (6 caractere) */
  code: string
  expires_at: ISODate
}

// ---------- Portofelul de festival (Ayan). Banii sunt SIMULAȚI.
export interface WalletTx {
  id: string
  type: 'topup' | 'purchase' | 'refund'
  /** pozitiv la alimentare, negativ la plată și la returnare */
  amount: number
  description: string
  vendor?: string | null
  at: ISODate
}

export interface Wallet {
  balance: number
  currency: 'RON'
  /** false pentru minori */
  can_buy_alcohol: boolean
  transactions: WalletTx[]
  /** doar la răspunsul plății: reducerea anti-aglomerație aplicată singură la stand (0 = fără) */
  discount_percent?: number
  /** doar la răspunsul plății: cât s-a plătit după reducere */
  charged?: number
  /** doar la răspunsul plății: voucherul folosit (titlul) și cât ai economisit */
  voucher?: string | null
  saved?: number
  /** doar la răspunsul plății: punctele primite (1 la 1 leu, ×1,5 în zonele libere) */
  points_earned?: number
  /** true dacă punctele au fost înmulțite (×quiet_multiplier) pentru că standul e într-o zonă liberă */
  points_quiet?: boolean
}

/** Răspunsul scurt pentru ecranul standului, la plata cu brățara. Un refuz vine tot cu 200. */
export interface BandPayResult {
  ok: boolean
  /** prenumele omului; null la orice refuz */
  name: string | null
  /** soldul rămas; null la orice refuz */
  balance: number | null
  /** cât s-a plătit; null la refuz */
  total: number | null
  /** la refuz: „Doar 18+”, „Sold insuficient”, „Brățară necunoscută” sau mesajul produsului */
  reason: string | null
}

export interface WalletMenuItem {
  sku: string
  name: string
  price: number
  category: 'drink' | 'food' | 'alcohol' | 'merch'
  adults_only: boolean
  vendor: string
}

// ---------- Puncte și recompense (Ayan ține punctele; Robert le arată)
export type PointsReason = 'attendance' | 'referral' | 'clip' | 'purchase' | 'subscription' | 'vote' | 'reward' | 'follow' | 'comment'

export interface PointsEntry {
  id: string
  reason: PointsReason
  /** pozitiv când câștigi, negativ când cheltui pe o recompensă */
  amount: number
  description: string
  at: ISODate
}

export interface PointsSummary {
  balance: number
  lifetime: number
  level: string
  /** punctele (lifetime) de la care începe nivelul următor; lipsă la ultimul nivel */
  next_level_at?: number | null
  /** codul pe care îl dai prietenilor */
  referral_code: string
  history: PointsEntry[]
  /** regulile publice ale punctelor (aceleași ca în PointsEconomy.rules) */
  rules?: { lei_per_point: number; quiet_multiplier: number; voucher_days: number; points_per_leu_of_reward: number }
  /** de câte ori a intrat în festival (scanările „intrat” de la poartă) și în câte zile; punctele vin o dată pe zi */
  gate_entries?: number
  gate_days?: number
}

export interface Reward {
  id: string
  title: string
  description: string
  /** costul în puncte */
  cost: number
  kind: 'merch' | 'meet_greet' | 'backstage' | 'discount'
  /** cu stand: e un voucher care se aplică singur la plata cu portofelul sau brățara acolo (vezi Voucher) */
  vendor?: string | null
  artist_slug?: string | null
  stock_left?: number | null
  subscribers_only: boolean
  /** false dacă nu ai destule puncte, nu ești abonat sau s-a epuizat. Recompensele se iau DOAR cu puncte (`cost`). */
  available: boolean
  /** ofertă de demo la standul unui brand de pe hartă (Taco Bell, KFC etc.); numele e doar text, fără logo */
  partner?: boolean
}

/** Voucher luat pe puncte. Se aplică singur la următoarea plată la `vendor`, până la `expires_at`. */
export interface Voucher {
  code: string
  reward_id: string
  title: string
  vendor: string
  /** produs gratuit (o bucată) */
  free_sku: string | null
  /** sau reducere în procente, cu plafon în lei */
  percent: number | null
  max_lei: number | null
  created_at: ISODate
  expires_at: ISODate
  used_at: ISODate | null
  /** cât a economisit omul când l-a folosit */
  saved: number
  usable: boolean
  expired: boolean
}

/** Pentru organizator: cât costă programul de puncte (GET /organizer/points). */
export interface PointsEconomy {
  points_issued: number
  points_spent: number
  points_outstanding: number
  points_from_stands: number
  vouchers_issued: number
  vouchers_used: number
  vouchers_expired: number
  /** încasările standurilor, lei (simulat) */
  stand_revenue: number
  /** cât s-a dat înapoi prin vouchere, lei */
  given_back: number
  given_back_percent: number
  rules: { lei_per_point: number; quiet_multiplier: number; voucher_days: number; points_per_leu_of_reward: number }
}

// ---------- Abonarea la artiști (Ayan). E GRATUITĂ: un singur nivel, `price_month` e mereu 0.
export interface SubscriptionTier {
  id: string
  artist_slug: string
  name: string
  price_month: number
  perks: string[]
}

export interface Subscription {
  artist_slug: string
  tier_id: string
  since: ISODate
  active: boolean
}

// ---------- Presale și revânzare (Ayan face regulile; Alex paginile)
export interface Presale {
  event_slug: string
  event_title: string
  starts_at: ISODate
  /** de când poate cumpăra oricine */
  public_sale_at: ISODate
  state: 'upcoming' | 'presale' | 'public'
  eligible: boolean
  /** de ce ai sau nu ai acces, pe înțelesul omului */
  reason: string
  max_per_account: number
  /** câte bilete are deja contul la eveniment (0 fără cont); serverul îl trimite mereu */
  bought?: number
}

export interface ResaleListing {
  id: string
  event_slug?: string | null
  event_title?: string | null
  product_name: string
  valid_on?: string | null
  price: number
  /** cât a costat biletul la casă */
  face_value: number
  /** plafonul: nu se poate cere mai mult */
  max_price: number
  seller_first_name: string
  status: 'active' | 'sold' | 'cancelled'
  created_at: ISODate
  /** true dacă e anunțul tău */
  mine: boolean
  /** taxa de transfer și schimbare de nume (75 de lei fix, cel mult cât prețul), reținută din preț; o plătește vânzătorul */
  transfer_fee?: number
  /** cât ajunge la vânzător după taxă */
  seller_gets?: number
  /** codul biletului, doar la anunțurile tale */
  ticket_code?: string | null
}

// ---------- Comunitate (Robert)
export type PostKind = 'news' | 'sneak_peek' | 'listening_party' | 'behind_scenes' | 'merch_drop' | 'question' | 'poll' | 'giveaway'
  | 'quiz' | 'slider' | 'countdown' | 'event' | 'meetup' | 'reactions' | 'challenge'

export interface Post {
  id: string
  artist_slug: string
  artist_name: string
  kind: PostKind
  title: string
  /** gol când `locked` e true */
  body: string
  media_url?: string | null
  published_at: ISODate
  /** până atunci îl văd doar abonații */
  early_access_until?: ISODate | null
  /** true = e în premieră pentru abonați și tu nu ești abonat */
  locked: boolean
  /** pentru listening party: când începe */
  starts_at?: ISODate | null
  /** doar la listening_party: piesele, în ordine; camera le cântă sincron din `starts_at` */
  tracks?: { title: string; duration_s: number }[] | null
  likes: number
  liked: boolean
  comments_count: number
  /** întrebarea cu răspuns anonim (stil story): câte răspunsuri, câte ai trimis tu, ce a ales artistul să arate */
  question?: {
    answers: number
    mine: number
    max_mine: number
    shared: { id: string; body: string; reply: string | null }[]
    /** doar pentru artist: cele mai cerute răspunsuri; null pentru fani */
    top: { text: string; count: number }[] | null
  }
  /** sondajul: voturile vin doar după ce ai votat (sau dacă ești artistul); altfel `null` */
  poll?: { options: { text: string; votes: number | null }[]; total: number | null; my_vote: number | null }
  /** concursul: participă doar abonații; `winners` după tragerea la sorți */
  giveaway?: { entries: number; entered: boolean; can_enter: boolean; winners_count: number; winners: string[] | null; won: boolean }
  /** quiz: varianta corectă și voturile vin doar după răspuns (sau pentru artist) */
  quiz?: { options: string[]; my_answer: number | null; correct: number | null; votes: number[] | null; right_pct: number | null }
  /** slider cu emoji (0–100): media vine după răspuns */
  slider?: { emoji: string; my_value: number | null; average: number | null; votes: number }
  /** numărătoare inversă: `mine` = „Amintește-mi” bifat */
  countdown?: { at: ISODate; count: number; mine: boolean }
  /** biletele: evenimentul de pe WAVEZ, cu prețul de pornire tot inclus */
  event?: { slug: string; title: string; starts_at: ISODate; location_name: string; min_price: number; poster_url?: string | null } | null
  /** întâlnire pe hartă: `mine` = „Vin și eu” bifat */
  meetup?: { at: ISODate; count: number; mine: boolean; place: { slug: string; name: string } | null }
  /** reacții rapide: o reacție de om */
  reactions?: { counts: Record<string, number>; mine: string | null }
  /** provocare: fanii trimit linkul clipului lor */
  challenge?: { hashtag: string | null; entries: number; entered: boolean }
}

/** Răspunsurile la o întrebare, doar pentru artist: fără nume, cele mai cerute primele. */
export interface ArtistAnswers {
  post_id: string
  total: number
  top: { text: string; count: number }[]
  answers: { id: string; body: string; created_at: ISODate; shared: boolean; reply?: string | null }[]
}

export interface Comment {
  id: string
  post_id: string
  author_first_name: string
  body: string
  created_at: ISODate
}

export interface Clip {
  id: string
  artist_slug: string
  event_slug?: string | null
  author_first_name: string
  title: string
  url: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: ISODate
}

/** Un concert din calendarul unic: pe WAVEZ (`event_slug`) sau în alt oraș (`ticket_url`, link fictiv). */
export interface TourDate {
  id: string
  artist_slug: string
  artist_name: string
  city: string
  country: string
  venue: string
  date: ISODate
  lat: number
  lng: number
  event_slug?: string | null
  ticket_url?: string | null
}

/** „Vreau concert aici”: câte voturi are un oraș pentru un artist. */
export interface CityDemand {
  city: string
  country: string
  lat: number
  lng: number
  votes: number
  /** true dacă ai votat tu */
  voted: boolean
}

export interface ArtistHub {
  artist: Artist
  followers: number
  following: boolean
  subscribed: boolean
  tiers: SubscriptionTier[]
  posts: Post[]
  tour: TourDate[]
  demand: CityDemand[]
}

// ---------- Ziua festivalului (Onete)
export interface TransportTrip {
  id: string
  from: string
  to: string
  departs_at: ISODate
  arrives_at: ISODate
  seats_left: number
  /** locul se cumpără prin coș, ca orice produs: `addItem(product.sku, qty, selection)` */
  product: Product
  selection: Selection
}

export interface Lodging {
  slug: string
  name: string
  kind: string
  distance_km: number
  price_from: number
  verified: boolean
  /** ce am verificat, de exemplu „Act de proprietate”, „Vizită la fața locului” */
  verified_checks: string[]
  description?: string
  image_url?: string
}

export type CrowdLevel = 'ok' | 'busy' | 'crowded' | 'danger'

export interface CrowdZone {
  slug: string
  name: string
  lat: number
  lng: number
  capacity: number
  people: number
  /** 0..1 */
  density: number
  level: CrowdLevel
  trend: 'up' | 'down' | 'steady'
  /** estimarea peste 30 de minute */
  forecast_density?: number
  forecast_level?: CrowdLevel
}

export interface SafetyAlert {
  id: string
  kind: 'crowd' | 'heat' | 'medical'
  severity: 'info' | 'warning' | 'critical'
  zone_slug?: string | null
  title: string
  body: string
  /** pentru ce moment e estimarea */
  predicted_for: ISODate
  created_at: ISODate
}

/** un produs căutat la standuri (GET /stands) */
export interface StandProduct { slug: string; name: string; adults_only: boolean }

/** Un stand și coada de acum (simulată). `slug` e și locul de pe hartă. */
export interface Stand {
  slug: string
  name: string
  map_xy: [number, number]
  /** slug-urile produselor; primul e cel principal */
  products: string[]
  /** de unde știm coada; `none`: standul n-are cum s-o spună sau nu vrea s-o arate */
  source: 'orders' | 'payments' | 'none'
  level: 'ok' | 'busy' | 'crowded' | 'unknown'
  /** doar din comenzi */
  wait_minutes: number | null
  pending: number | null
  /** cu câte minute crește coada pe minut */
  growth: number
  /** minutele cu care o comparăm cu celelalte, cu tot cu nesiguranța */
  expected: number
  /** cât de plin e în jur, indiferent de coadă */
  area: CrowdLevel
}
export interface StandsNow { products: StandProduct[]; stands: Stand[] }

/** Datele sunt SIMULATE (nu avem senzori reali). */
export interface LiveStatus {
  updated_at: ISODate
  temperature_c: number
  zones: CrowdZone[]
  alerts: SafetyAlert[]
}

// ---------- AI (Petru)
export interface ModerationResult {
  allowed: boolean
  category: 'ok' | 'toxic' | 'harassment' | 'spam' | 'adult'
  /** explicația pentru om, când mesajul e oprit */
  reason?: string | null
}

export interface StudioOverview {
  artist_slug: string
  followers: number
  subscribers: number
  fans_by_country: { country: string; fans: number }[]
  fans_by_language: { language: string; fans: number }[]
  /** 0..1: câți fani au revenit la încă un concert sau o lansare */
  returning_rate: number
  /** ce îi aduce înapoi */
  return_reasons: { label: string; share: number }[]
  demand: CityDemand[]
}

export interface StudioInsight {
  id: string
  kind: 'churn' | 'tour' | 'release'
  title: string
  summary: string
  /** cifrele pe care se bazează */
  evidence: string[]
  /** ce poate face artistul */
  action: string
  confidence: 'low' | 'medium' | 'high'
}

export interface Broadcast {
  id: string
  artist_slug: string
  text: string
  sent_at: ISODate
  recipients: number
  /** textul tradus, pe limbă: `{ en: '…', de: '…' }` */
  translations: Record<string, string>
}

/** Rezumatul zilei pentru artist (Petru). Se generează o dată pe zi. */
export interface StudioSummary {
  title: string
  text: string
  /** AAAA-LL-ZZ, ziua din România */
  date: string
  /** false = text din reguli, fără Claude */
  ai: boolean
  /** cifrele din care pornește textul */
  facts: Record<string, unknown>
}

// =====================================================================================================
// WAVEZ 2 (Ayan): „găsește-ți oamenii”, reducerile de la Helios și planetele. Contract: docs/API_CONTRACT.md.
// =====================================================================================================

/** O zonă a unei planete (Onete). `x`, `y` și `size` (raza) sunt în procente din desen. */
export interface Zone {
  slug: string
  planet: string
  name: string
  lat: number
  lng: number
  radius_m: number
  x: number
  y: number
  size: number
  /** aglomerația de acum */
  level: CrowdLevel
}

/** de unde știm locul: GPS-ul omului, ales cu mâna, auzit de alt telefon, văzut de o placă, scanat la poartă */
export type PlaceSource = 'gps' | 'manual' | 'relay' | 'beacon' | 'gate'

/** Ultimul loc cunoscut al cuiva. Nu există istoric; după 24 de ore nu mai e trimis. */
export interface LastPlace {
  /** slug-ul zonei (`GET /zones`), sau null dacă punctul e în afara zonelor */
  zone: string | null
  zone_name: string | null
  /** gata de pus într-o propoziție: „din fața scenei Central Stage” */
  where: string | null
  /** planeta zonei */
  planet: string | null
  /** fără coordonate exacte, sunt cele ale centrului zonei */
  lat: number | null
  lng: number | null
  /** true = coordonate din GPS; false = știm doar zona */
  exact: boolean
  /** metri */
  accuracy: number | null
  source: PlaceSource
  /** de exemplu „Poarta 1: a intrat” sau „văzut de un telefon din apropiere” */
  label: string | null
  seen_at: ISODate
  /** văzut în ultimele 2 minute */
  live: boolean
}

export interface Person {
  user_id: number
  first_name: string
  relation: 'family' | 'friend'
  family_role: 'child' | 'parent' | null
  /** grupurile pe care le aveți în comun */
  groups: { id: string; name: string }[]
  /** false = nu își împarte locația: `place` e mereu null */
  sharing: boolean
  place: LastPlace | null
  /** codurile Bluetooth de azi și de mâine, ca telefonul să-l recunoască și fără internet */
  beacons: string[]
}

export interface LocationStatus {
  sharing: boolean
  place: LastPlace | null
  /** codul meu Bluetooth de azi și cel de mâine; gol dacă nu împart locația */
  beacons: string[]
  /** cine îmi vede locul când e pornită împărțirea */
  visible_to: { user_id: number; first_name: string; relation: 'family' | 'friend' }[]
}

export interface MeetingPoint {
  zone: string | null
  zone_name: string | null
  lat: number | null
  lng: number | null
  note: string | null
  /** prenumele celui care l-a pus */
  set_by: string | null
  at: ISODate
}

export interface FriendGroup {
  id: string
  name: string
  /** 6 caractere; îl dai prietenilor ca să intre */
  code: string
  is_owner: boolean
  members: { user_id: number; first_name: string; sharing: boolean; me: boolean }[]
  meeting_point: MeetingPoint | null
}

/** Reducere personală primită de la Helios. Codul se pune în coș cu `applyCoupon`. */
export interface Discount {
  code: string
  percent: number
  created_at: ISODate
  expires_at: ISODate
  /** ce a spus omul când a cerut-o */
  reason: string | null
  used: boolean
  used_at: ISODate | null
  used_order: string | null
  expired: boolean
  /** nefolosită și neexpirată */
  usable: boolean
}

export interface DiscountGrant {
  granted: boolean
  /** gata de afișat, și la refuz */
  message: string
  /** la refuz: reducerea pe care o are deja, dacă are una */
  discount: Discount | null
}

/** #210: cine primește oferta: cei dintr-o zonă, toți cei din festival sau cei cu bilet care n-au intrat încă */
export type CrowdAudience = 'zone' | 'inside' | 'outside'

export interface CrowdCampaignInput {
  audience: CrowdAudience
  /** doar la `zone` */
  from_zone?: string
  /** zona cu stand în care trimiți oamenii (vezi CrowdOverview.zones[].stand) */
  to_zone: string
  /** 5–50, plafonat la max_percent */
  percent: number
  /** cât e valabilă, 5–240; implicit 30 */
  minutes?: number
  /** fără = acum; ora fără fus e ora României */
  send_at?: string
  /** pus în fața textului notificării, max 140 */
  message?: string
  /** #316: reducerea doar la un produs al standului (sku din /wallet/menu, cu `vendor` = standul); fără = la tot standul */
  sku?: string
}

export interface CrowdCampaign extends Required<Omit<CrowdCampaignInput, 'from_zone' | 'send_at' | 'message' | 'sku'>> {
  id: string
  /** produsul cu reducere (#316); null = tot standul */
  sku: string | null
  item_name: string | null
  from_zone: string | null
  send_at: string | null
  message: string | null
  stand: string
  status: 'scheduled' | 'sent' | 'cancelled' | 'sending'
  /** câți au primit-o */
  sent: number
  /** câți au folosit-o la stand */
  used: number
  created_at: ISODate
  sent_at: ISODate | null
}

export interface CrowdOverview {
  zones: { slug: string; name: string; level: CrowdLevel; forecast_level: CrowdLevel; density: number; audience: number; stand: string | null }[]
  /** ce ar trimite prognoza acum */
  suggestions: { from_zone: string; to_zone: string; stand: string; percent: number }[]
  campaigns: CrowdCampaign[]
  revenue: { total: number; sales: number }
  /** cu bilet, încă neintrați */
  outside: number
  /** în festival, cu locul partajat */
  inside: number
  /** ofertele automate pornite */
  auto: boolean
  max_percent: number
}

export interface DiscountSettings {
  enabled: boolean
  /** din 5 în 5, între 5 și 50 */
  max_percent: number
  /** câte se dau în runda curentă */
  total: number
  valid_hours: number
  round: number
  given: number
  used: number
  left: number
  /** #210: ofertele anti-aglomerație, pornite sau oprite de organizator */
  crowd_enabled: boolean
  /** câte oferte anti-aglomerație s-au trimis în runda curentă */
  crowd_sent: number
  /** câte au fost folosite (în coș sau la standul din zona liberă) */
  crowd_used: number
  /** cât s-a încasat la standuri prin ofertele anti-aglomerație (lei, simulat) */
  crowd_revenue?: number
  /** câte plăți la standuri au folosit o ofertă */
  crowd_sales?: number
}

export interface Planet {
  slug: string
  name: string
  kind: 'festival' | 'concert'
  city: string
  venue: string
  /** coordonatele orașului, pentru harta țării */
  lat: number
  lng: number
  /** AAAA-LL-ZZ */
  starts_at: string
  ends_at: string
  /** culoarea planetei, hexa */
  color: string
  tagline: string
  artists: { slug: string; name: string }[]
  /** live = are evenimente și bilete; soon = anunțată */
  status: 'live' | 'soon'
  events_count: number
  /** are zone desenate (harta pe zone) */
  has_map: boolean
  /** suprafața planetei, pentru desen */
  look: PlanetLook
  /** are inel */
  ring: boolean
  /** câți sateliți are, 0–3 */
  moons: number
  /** logo-ul festivalului (adresa imaginii), desenat în fața planetei; null = fără */
  logo?: string | null
  /** făcută de un organizator în editor (nu e una dintre planetele de bază) */
  custom: boolean
  /** al cui e planeta („Radu S.”), doar la cele din editor */
  owner_name: string | null
}

export type PlanetLook = 'swirl' | 'bands' | 'rock' | 'ice' | 'lava'

/** Editorul de planete: ce trimite organizatorul. La schimbare, doar câmpurile de schimbat. */
export interface PlanetInput {
  /** 2–24 de caractere; serverul îl scrie cu majuscule; trebuie să fie unic în galaxie */
  name: string
  kind: 'festival' | 'concert'
  /** orașul; serverul pune coordonatele pentru harta țării */
  city: string
  /** AAAA-LL-ZZ */
  starts_at: string
  ends_at: string
  /** #RRGGBB */
  color: string
  venue?: string
  tagline?: string
  look?: PlanetLook
  ring?: boolean
  moons?: number
  /** slug-urile artiștilor de pe afiș, cel mult 12 */
  artists?: string[]
  /** e-mailul contului care primește planeta (organizator sau artist); gol = rămâne a ta */
  owner_email?: string
}

/** O planetă pe care o poți edita: făcută de tine sau primită. */
export interface MyPlanet extends Planet {
  owner_email: string | null
  artist_slugs: string[]
  /** doar cel care a făcut-o o poate șterge sau da altcuiva */
  can_delete: boolean
  created_at: string | null
}

export interface MyPlanets {
  planets: MyPlanet[]
  /** doar organizatorii fac planete noi; un artist le poate schimba pe cele primite */
  can_create: boolean
  /** câte planete mai poți face */
  left: number
  looks: PlanetLook[]
}

export interface Galaxy {
  name: string
  tagline: string
  planets: Planet[]
}

export interface PlanetDetail extends Planet {
  events: EventSummary[]
}

/** Un cont de demo de pe pagina de intrare (doar cu DEMO_SEED=1 pe server). Fără parolă: ea rămâne pe server. */
export interface DemoAccount {
  email: string
  first_name: string
  last_name: string
  kind: 'parent' | 'child' | 'adult' | 'artist' | 'organizer' | 'driver'
  /** „Părinte”, „Copil”, „Adult”, „Turist”, „Artist”, „Organizator (admin)”, „Șofer” */
  label: string
  about: string
}

export interface DemoAccounts {
  enabled: boolean
  accounts: DemoAccount[]
}

/** Un clip de pe TikTok trimis pentru puncte (core/viral.py). Views-urile le citește Claude din captura postării. */
export interface ViralClipFlag {
  /** engagement: reacții puține față de views; jump: salt brusc de views fără reacții */
  kind: 'engagement' | 'jump'
  text: string
  at: ISODate
  /** false după ce organizatorul a aprobat clipul */
  open: boolean
}

export interface ViralClip {
  id: string
  /** gol la clipurile demo */
  url: string
  caption: string | null
  /** approved: dă puncte; review: decide organizatorul (punctele în așteptare stau pe loc); rejected: fără puncte */
  status: 'approved' | 'review' | 'rejected'
  ai_reason: string | null
  ai_confidence: number | null
  /** views-urile de acum, de pe TikTok (pot și scădea) */
  views: number | null
  /** câștigate: în sold + în așteptare */
  points_paid: number
  /** intrate deja în sold (nu se mai iau înapoi) */
  points_released: number
  /** în așteptare `hold_seconds` (72 de ore; 3 minute la clipurile demo); se taie dacă views-urile scad */
  points_pending: number
  /** când intră în sold următoarea tranșă în așteptare */
  next_release_at: ISODate | null
  hold_seconds: number
  /** pragul de views de la care vine următorul punct (20.000 la început); null când clipul a atins plafonul */
  next_points_at: number | null
  created_at: ISODate
  views_checked_at: ISODate | null
  /** true dacă serverul a găsit clipul pe TikTok (descrierea, contul și views-urile vin de acolo) */
  verified?: boolean
  /** contul TikTok al clipului, fără @ */
  author?: string | null
  likes: number | null
  comments: number | null
  shares: number | null
  /** (like-uri + comentarii + share-uri) / views; null dacă TikTok nu le-a dat */
  engagement: number | null
  /** semnalele de views cumpărate */
  flags: ViralClipFlag[]
  /** citirile serverului (la 30 s), cel mult ultimele 120: pentru curbă */
  history: { at: ISODate; views: number; reactions: number }[]
  /** plafonul pe săptămână al contului a oprit o parte din puncte */
  week_capped: boolean
  /** clipurile demo: views după o curbă scrisă de noi, fără TikTok */
  demo: 'organic' | 'bought' | null
  /** tiktok_api: găsit singur în contul conectat; link: trimis cu linkul */
  source?: 'tiktok_api' | 'link' | null
  /** doar la trimitere, recitire, pornirea demo-ului și decizie: punctele noi intrate în așteptare */
  points_awarded?: number
  /** doar pentru organizator */
  first_name?: string
}

export interface ViralMe {
  hashtag: string
  /** 100 de puncte la 100.000 de views */
  points_per_step: number
  views_per_step: number
  /** sub 20.000 de views, niciun punct */
  min_views: number
  max_points_per_clip: number
  max_points_per_week: number
  /** cât stau punctele în așteptare (72) */
  hold_hours: number
  /** la câte secunde recitește serverul views-urile (30); 0 = doar la cerere */
  poll_seconds: number
  /** sub atât (0,01 = 1%) reacții față de views, clipul merge la organizator */
  min_engagement: number
  /** contul poate porni clipurile demo (conturile @wavez.demo) */
  demo_available: boolean
  /** configured: serverul are cheile aplicației TikTok (altfel nu arăta butonul); account: contul conectat */
  tiktok: { configured: boolean; account: TikTokAccount | null }
  clips: ViralClip[]
}

export interface TikTokAccount {
  display_name: string
  /** doar cu scope-ul user.info.profile */
  username: string | null
  avatar_url: string | null
  connected_at: ISODate
  last_sync_at: ISODate | null
}

export interface TikTokSync {
  /** câte clipuri cu #wavez are contul (din ultimele 30 de zile) */
  found: number
  /** clipurile noi, trimise acum */
  added: ViralClip[]
}

export interface ViralQueue {
  review: ViralClip[]
  recent: ViralClip[]
  approved: number
  rejected: number
  /** clipuri cu semnale de views cumpărate încă deschise */
  flagged: number
  views: number
  /** intrate în sold */
  points_paid: number
  /** încă în așteptare */
  points_pending: number
  cost_lei: number
}
