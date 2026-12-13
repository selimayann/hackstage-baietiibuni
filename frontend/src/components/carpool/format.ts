// Owner: Ayan. Texte și formate comune pentru drumul cu mașina.
import type { BookingStatus, Ride } from '../../api/carpool'
import type { BadgeTone } from '../ui'

const WHEN = new Intl.DateTimeFormat('ro-RO', { weekday: 'short', day: 'numeric', month: 'short' })
const HOUR = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' })

export const dayOf = (iso: string) => WHEN.format(new Date(iso))
export const hourOf = (iso: string) => HOUR.format(new Date(iso))
export const dateOf = (iso: string) => new Date(iso).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })

export const lei = (n: number) => `${n.toLocaleString('ro-RO', { maximumFractionDigits: 2 })} lei`

export function routeOf(ride: Pick<Ride, 'direction' | 'place_name'>): [string, string] {
  return ride.direction === 'to' ? [ride.place_name, 'Festival'] : ['Festival', ride.place_name]
}

export const seatsText = (n: number) => (n === 1 ? 'un loc' : `${n} locuri`)

export const STATUS: Record<BookingStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Așteaptă acordul șoferului', tone: 'warning' },
  confirmed: { label: 'Loc confirmat', tone: 'success' },
  boarded: { label: 'Drum făcut', tone: 'neutral' },
  cancelled: { label: 'Anulată', tone: 'neutral' },
  rejected: { label: 'Refuzată de șofer', tone: 'danger' },
}

export const TAB: Record<'carpool' | 'certified', string> = { carpool: 'carpooling', certified: 'ridesharing' }

/** Unde verifică oricine, gratuit, dacă o mașină are RCA valabil (baza AIDA, ținută de BAAR). */
export const AIDA_URL = 'https://www.aida.info.ro/polite-rca'
/** De unde își scoate șoferul, gratuit, istoricul sancțiunilor și starea permisului. */
export const HUB_MAI_URL = 'https://hub.mai.gov.ro/'

/** Fișier → data URL. Pozele se micșorează la cel mult 1600 px, ca să încapă în limita serverului. */
export async function imageToDataUrl(file: File, max = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * k)
  canvas.height = Math.round(bitmap.height * k)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.86)
}

/** Un document al dosarului: PDF-ul rămâne cum e, poza se micșorează. */
export const docToDataUrl = (file: File) => (file.type === 'application/pdf' ? pdfToDataUrl(file) : imageToDataUrl(file))

export async function pdfToDataUrl(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:application/pdf;base64,${btoa(binary)}`
}

/** Ora locală pentru <input type="datetime-local">. */
export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
