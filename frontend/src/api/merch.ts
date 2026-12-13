// Owner: Ayan. Merch făcut de fani (/merch): designul din poza fanului, acordul artistului, galeria, comanda.
// Plățile sunt SIMULATE, din portofelul de festival. Contract: backend/app/core/merch.py.
import { api } from './client'

export type MerchStyle = 'neon' | 'halftone' | 'duotone' | 'chrome' | 'grunge' | 'poster' | 'bootleg'
export type MerchProduct = 'tricou' | 'hanorac'
/** `organizer`: publicat, așteaptă organizatorul să-l trimită la artist cu prețurile artistului */
export type MerchStatus = 'private' | 'organizer' | 'pending' | 'public' | 'rejected'
export type MerchPrices = Record<MerchProduct, number>
/** produs → culoare → mărime → câte haine goale mai sunt la Standul de merch */
export type MerchStock = Record<MerchProduct, Record<string, Record<string, number>>>

export interface MerchOptions {
  /** `price`: prețul de pornire; organizatorul îl schimbă pe artist, între `min` și `max` */
  products: { id: MerchProduct; name: string; price: number; min: number; max: number }[]
  stock: MerchStock
  /** sub atâtea bucăți arătăm „ultimele” */
  low_stock: number
  colors: { id: string; name: string; hex: string }[]
  sizes: string[]
  styles: MerchStyle[]
  artists: { slug: string; name: string }[]
  /** partea artistului din preț, pentru designurile aprobate de el (0.15 = 15%) */
  artist_share: number
  /** punctele autorului pentru fiecare bucată cumpărată de altcineva */
  designer_points: number
  /** true dacă serverul are pornit „Stilul AI” (modelul de imagini OpenAI) */
  stylize: boolean
  simulated: true
}

/** Zonă din poză, cu valori între 0 și 1. */
export interface CropBox { x: number; y: number; w: number; h: number }

export interface MerchAnalysis {
  /** false: fără AI pe server, pagina decupează singură */
  ai: boolean
  suitable: boolean
  /** false: omul din cadru e altcineva (public, staff), deci nu se face merch cu el nici la cerere */
  is_artist: boolean
  crop: CropBox | null
  style: MerchStyle | null
  palette: string[]
  headline: string | null
  /** cum arată literele la „Bootleg rap”, după atmosfera cadrului (doar la cadrele din live) */
  lettering: 'ecran' | 'lumina' | 'fum' | null
  subject: string | null
  note: string | null
}

export interface MerchDesign {
  id: string
  title: string
  artist_slug: string
  artist_name: string
  /** prenumele și inițiala autorului */
  designer: string
  style: MerchStyle
  product: MerchProduct
  color: string
  text: string | null
  status: MerchStatus
  sales: number
  image_url: string
  created_at: string
  updated_at: string
  reject_reason: string | null
  mine: boolean
  /** contul e artistul de pe design, iar designul așteaptă acordul lui */
  can_review: boolean
  /** contul e organizator, iar modelul așteaptă la el */
  can_price: boolean
  /** prețurile designului: înghețate când pleacă la artist, altfel ale artistului de acum */
  prices: MerchPrices
  price_from: number
}

export interface MerchOrder {
  id: string
  /** codul cu care se ridică de la Standul de merch */
  code: string
  design_id: string
  title: string
  artist_name: string
  product: MerchProduct
  product_name: string
  color: string
  size: string
  qty: number
  total: number
  total_label: string
  artist_share: number
  pickup: string
  image_url: string
  created_at: string
  simulated: true
}

const post = (body?: unknown): RequestInit => ({ method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })

export const getMerchOptions = () => api<MerchOptions>('/merch') // public
/** cere cont. Poza nu se păstrează. */
export const analyzeMerchPhoto = (body: { image: string; width: number; height: number; artist_slug?: string; live?: boolean; look?: string }) =>
  api<MerchAnalysis>('/merch/analyze', post(body))
/** Care cadre de rezervă din live îl arată clar pe artist. Un apel Claude pe moment; fără AI, `artist` e null. */
export const checkMerchFrames = (body: { images: string[]; artist_slug?: string; look?: string }) =>
  api<{ ai: boolean; artist: (boolean | null)[] }>('/merch/check-frames', post(body))
/** cere cont și `MerchOptions.stylize`. Întoarce un PNG/WebP transparent (data URL), nepăstrat pe server. */
export const stylizeMerch = (body: { image: string; style: MerchStyle; palette: string[] }) =>
  api<{ image: string; style: MerchStyle; left_today: number }>('/merch/stylize', post(body))

export const getMerchGallery = (f: { artist?: string; sort?: 'new' | 'top' } = {}) => {
  const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString()
  return api<MerchDesign[]>(`/merch/designs${q ? `?${q}` : ''}`)
}
export const getMyMerchDesigns = () => api<MerchDesign[]>('/me/merch/designs')
export const createMerchDesign = (body: {
  image: string; artist_slug: string; title?: string; text?: string; style?: MerchStyle
  product?: MerchProduct; color?: string; publish?: boolean
}) => api<MerchDesign>('/merch/designs', post(body))
export const publishMerchDesign = (id: string) => api<MerchDesign>(`/merch/designs/${id}/publish`, post())
export const deleteMerchDesign = (id: string) => api<{ ok: true }>(`/merch/designs/${id}`, { method: 'DELETE' })

/** doar contul artistului de pe design */
export const getPendingMerch = () => api<MerchDesign[]>('/artist/merch/pending')
export const reviewMerchDesign = (id: string, approve: boolean, reason?: string) =>
  api<MerchDesign>(`/merch/designs/${id}/review`, post({ approve, reason }))

export interface MerchArtistPrices extends MerchPrices { artist_slug: string; artist_name: string; custom: boolean }
export interface MerchOrganizer {
  queue: MerchDesign[]
  prices: MerchArtistPrices[]
  ranges: Record<MerchProduct, { min: number; max: number; start: number }>
  stock: MerchStock
  low_stock: number
}
/** doar organizatorul */
export const getOrganizerMerch = () => api<MerchOrganizer>('/organizer/merch')
export const setMerchArtistPrices = (slug: string, prices: MerchPrices) =>
  api<MerchArtistPrices>(`/organizer/merch/prices/${encodeURIComponent(slug)}`, { method: 'PUT', body: JSON.stringify(prices) })
export const setMerchStock = (items: { product: MerchProduct; color: string; size: string; qty: number }[]) =>
  api<{ stock: MerchStock; low_stock: number }>('/organizer/merch/stock', { method: 'PUT', body: JSON.stringify({ items }) })
export const sendMerchToArtist = (id: string) => api<MerchDesign>(`/organizer/merch/designs/${id}/send`, post())
export const rejectMerchAsOrganizer = (id: string, reason?: string) =>
  api<MerchDesign>(`/organizer/merch/designs/${id}/reject`, post({ reason }))

/** Plată SIMULATĂ din portofel. 409 dacă nu ajung banii. */
export const orderMerch = (body: { design_id: string; product: MerchProduct; color: string; size: string; qty: number }) =>
  api<{ order: MerchOrder; balance: number; designer_points: number }>('/merch/orders', post(body))
export const getMyMerchOrders = () => api<MerchOrder[]>('/me/merch/orders')
