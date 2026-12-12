// Owner: Ayan. Oglinda pentru docs/API_CONTRACT.md. Orice schimbare trece prin Ayan.
// Câmpurile sunt în snake_case, identic cu JSON-ul din FastAPI.

export type ISODate = string

export type FeeType = 'issuing' | 'booking' | 'platform'
export interface Fee {
  type: FeeType
  label: string
  amount: number
}

export type ProductKind = 'ticket' | 'pass' | 'camping' | 'table' | 'padel' | 'package'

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
  /** ce trebuie ales înainte de adăugarea în coș */
  needs_selection?: 'day' | 'range' | 'slot' | null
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
  /** Tokenul comenzii. Îl ține minte clientul (src/api/client.ts); paginile nu au nevoie de el. */
  access_token?: string | null
}

export type PlaceCategory =
  | 'toalete'
  | 'intrari'
  | 'medical'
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
}
