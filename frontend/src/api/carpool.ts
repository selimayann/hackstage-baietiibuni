// Owner: Ayan. Drumul cu mașina (/drum?tab=carpooling): carpooling între fani și curse „NIBIRU Certified”.
// Plățile sunt SIMULATE, din portofelul de festival. Contract: backend/app/core/carpool.py.
import { api } from './client'

export type RideKind = 'carpool' | 'certified'
export type RideDirection = 'to' | 'from'

export interface CarpoolPlace {
  slug: string
  name: string
  /** kilometri pe șosea până la festival, aproximativ */
  km: number
  /** true: în zonă (gară, stațiunile vecine); false: alt oraș */
  local: boolean
  carpool_suggested: number
  carpool_max: number
  /** tariful fix pe loc la cursele certificate */
  certified_price: number
  /** ESTIMARE pentru o cursă întreagă de ride-hailing pe aceeași distanță, fără tarif dinamic */
  hail_estimate: number
  /** cel mult atât plătește un grup la o cursă certificată */
  group_max: number
}

export interface CarpoolOptions {
  places: CarpoolPlace[]
  rules: {
    min_experience_years: number
    history_max_age_days: number
    serious_lookback_years: number
    valid_days: number
    carpool_max_seats: number
    certified_max_seats: number
    carpool_max_per_day: number
    group_cap_percent: number
    late_cancel_hours: Record<RideKind, number>
    parking_spots: number
    pro_min_age: number
    car_max_age_years: number
    certified_car_max_seats: number
    /** ride sharing: cel mult atâția oameni într-un grup */
    max_group: number
  }
  /** carpooling: preferințele pe care le poate bifa șoferul (ca la BlaBlaCar) */
  prefs: { id: string; label: string }[]
  /** false: serverul nu poate citi documente acum (fără cheie de AI) */
  ai: boolean
  /** doar în demo: documente de test, fără acte reale */
  demo_cases: { id: string; label: string }[]
  /** doar în demo: dosare de test pentru eticheta de șofer certificat */
  pro_demo_cases: { id: string; label: string }[]
  simulated: true
}

export interface Vehicle {
  plate: string
  make: string
  color: string
  /** cu tot cu șofer */
  seats: number
  rca_until: string
  itp_until: string
}

export interface DriverCheck { key: string; ok: boolean; label: string }

/** Eticheta din aplicație: șofer verificat (`driver`) sau șofer certificat NIBIRU (`certified`). */
export type DriverTag = 'driver' | 'certified'

/** Dosarul de șofer certificat: `pending` = trecut, așteaptă întâlnirea cu organizatorul. */
export interface ProDossier {
  status: 'pending' | 'approved' | 'refused'
  applied_at: string
  demo: boolean
  checks: DriverCheck[]
}

export interface DriverStatus {
  state: 'verified' | 'refused' | 'expired' | 'suspended'
  checked_at: string
  valid_until: string | null
  checks: DriverCheck[]
  experience_years: number
  certified: boolean
  demo: boolean
  tag: DriverTag | null
  rating: number | null
  ratings: number
  rides_done: number
  vehicle?: Vehicle
  pro?: ProDossier | null
}

/** Ce vede oricine despre șofer: prenumele, verificările trecute, nota. */
export interface PublicDriver {
  name: string
  tag: DriverTag | null
  badges: string[]
  /** la șoferii certificați: ce a trecut din dosarul profesional */
  pro_badges: string[]
  experience_years: number
  certified: boolean
  checked_at: string | null
  demo: boolean
  car: string | null
  rating: number | null
  ratings: number
  rides_done: number
}

export interface Ride {
  id: string
  kind: RideKind
  direction: RideDirection
  place: string
  place_name: string
  km: number
  departs_at: string
  seats: number
  seats_left: number
  /** pe loc */
  price: number
  /** true: locul e al tău pe loc; false: șoferul acceptă cererea */
  instant: boolean
  pickup: string | null
  notes: string | null
  status: 'open' | 'cancelled'
  /** locul rezervat din parcarea NIBIRU (doar la cursele certificate) */
  spot: string | null
  own: boolean
  driver: PublicDriver
  hail_estimate: number
  group_max: number | null
  /** numărul mașinii: doar pentru șofer și pasagerii cu loc confirmat */
  plate: string | null
  /** carpooling: preferințele șoferului (id-uri din `CarpoolOptions.prefs`) */
  prefs: string[]
  /** ora aproximativă de sosire */
  arrives_at: string
}

export type BookingStatus = 'pending' | 'confirmed' | 'boarded' | 'cancelled' | 'rejected'

export interface RidePassenger {
  id: string
  seats: number
  total: number
  status: BookingStatus
  name: string
  phone: string | null
  rating: number | null
}

export interface MyRide extends Ride { past: boolean; bookings: RidePassenger[] }

export interface MyBooking {
  id: string
  seats: number
  total: number
  status: BookingStatus
  /** codul de urcare: i-l spui șoferului când urci */
  pin: string | null
  refunded: number | null
  rating: number | null
  driver_phone: string | null
  ride: Ride
  /** ride sharing: rezervările aceluiași grup împărțit în mai multe mașini au același `group` */
  group: string | null
  group_cars: number
}

/** Un grup care așteaptă o mașină cu loc pentru toți. `notified`: a apărut una (`ride_id`). */
export interface RideWait {
  id: string
  direction: RideDirection
  place: string
  place_name: string
  passengers: number
  after: string
  until: string
  status: 'waiting' | 'notified'
  ride_id: string | null
}

export interface MatchLeg { ride: Ride; seats: number; total: number }

/** Ride sharing pentru un grup: o mașină pentru toți, mai multe mașini acum sau așteptare. */
export interface RideMatch {
  passengers: number
  direction: RideDirection
  place: string
  place_name: string
  from: string
  until: string
  together: MatchLeg | null
  split: { legs: MatchLeg[]; cars: number; total: number; last_departs: string } | null
  estimate: { per_seat: number; group_max: number; cars: number }
  waiting: RideWait | null
}

export interface Peak { id: string; kind: 'exit' | 'arrival'; at: string; title: string; source: 'program' | 'simulat' }

export interface MyCarpool {
  driver: DriverStatus | null
  rides: MyRide[]
  bookings: MyBooking[]
  balance: number
  /** doar pentru șoferii certificați */
  peaks: Peak[]
  waits: RideWait[]
}

export interface AdminDriver {
  user_id: number
  name: string
  state: DriverStatus['state']
  certified: boolean
  checked_at: string
  valid_until: string | null
  car: string
  plate: string
  passed: number
  checks: number
  demo: boolean
  tag: DriverTag | null
  pro_status: ProDossier['status'] | null
  pro_passed: number
  pro_checks: number
  rating: number | null
  ratings: number
  rides_done: number
}

export interface CarpoolAdmin {
  drivers: AdminDriver[]
  reports: { id: string; reason: string; created_at: string; by_driver: boolean; driver_name: string }[]
  peaks: Peak[]
  parking: { spots: string[]; busy: string[] }
}

export interface VerifyResult { driver: DriverStatus; reasons: string[] }

const post = <T>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) })

export const getCarpoolOptions = () => api<CarpoolOptions>('/carpool')

export function searchRides(filters: { kind?: RideKind | ''; direction?: RideDirection | ''; place?: string; day?: string; seats?: number }) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(filters)) if (v) q.set(k, String(v))
  const qs = q.toString()
  return api<Ride[]>(`/carpool/rides${qs ? `?${qs}` : ''}`)
}

export const getMyCarpool = () => api<MyCarpool>('/me/carpool')

export const verifyDriver = (body: { licence?: string; history?: string; vehicle: Vehicle; declared: boolean; demo_case?: string }) =>
  post<VerifyResult>('/carpool/driver/verify', body)

/** Dosarul de șofer certificat: patru documente (imagine sau PDF, ca data URL) sau un caz de test. */
export const applyCertified = (body: {
  atestat?: string; cazier?: string; aviz?: string; copie?: string; car_year: number; itp_on: string; demo_case?: string
}) => post<VerifyResult>('/carpool/driver/certified', body)

export const publishRide = (body: {
  kind: RideKind; direction: RideDirection; place: string; departs_at: string; seats: number
  price?: number; instant?: boolean; pickup?: string; notes?: string; prefs?: string[]
}) => post<Ride>('/carpool/rides', body)

export function matchRides(q: { direction: RideDirection; place: string; passengers: number; after?: string }) {
  const p = new URLSearchParams({ direction: q.direction, place: q.place, passengers: String(q.passengers) })
  if (q.after) p.set('after', q.after)
  return api<RideMatch>(`/carpool/match?${p}`)
}
/** Locurile grupului, în una sau mai multe mașini: ori toate, ori niciunul. */
export const bookGroup = (legs: { ride_id: string; seats: number }[]) => post<MyCarpool>('/carpool/book-group', { legs })
export const waitForRide = (body: { direction: RideDirection; place: string; passengers: number; after?: string }) =>
  post<MyCarpool>('/carpool/waits', body)
export const cancelWait = (id: string) => api<MyCarpool>(`/carpool/waits/${id}`, { method: 'DELETE' })

export const cancelRide = (id: string) => api<MyCarpool>(`/carpool/rides/${id}`, { method: 'DELETE' })
export const bookRide = (id: string, seats: number) => post<MyCarpool>(`/carpool/rides/${id}/book`, { seats })
export const boardPassenger = (rideId: string, pin: string) => post<MyCarpool>(`/carpool/rides/${rideId}/board`, { pin })
/** #311: pasagerul confirmă că a urcat (fără cod); banii ajung la șofer. */
export const confirmBoarded = (bookingId: string) => post<MyCarpool>(`/carpool/bookings/${bookingId}/board`, {})
export const decideBooking = (id: string, accept: boolean) => post<MyCarpool>(`/carpool/bookings/${id}/decide`, { accept })
export const cancelBooking = (id: string) => api<MyCarpool>(`/carpool/bookings/${id}`, { method: 'DELETE' })
export const rateRide = (id: string, stars: number, comment?: string) => post<MyCarpool>(`/carpool/bookings/${id}/rate`, { stars, comment })
export const reportRide = (id: string, reason: string) => post<{ ok: true }>(`/carpool/bookings/${id}/report`, { reason })

export const getCarpoolAdmin = () => api<CarpoolAdmin>('/carpool/admin')
export const certifyDriver = (userId: number, body: { approve: boolean; identity?: boolean; car?: boolean; contract?: boolean }) =>
  post<CarpoolAdmin>(`/carpool/admin/drivers/${userId}/certify`, body)
export const simulatePeak = (kind: Peak['kind'], minutes: number) => post<CarpoolAdmin>('/carpool/admin/peaks', { kind, minutes })

/** Cât plătește un grup: la cursele certificate, cel mult `group_max`. */
export function quoteRide(ride: Pick<Ride, 'price' | 'group_max'>, seats: number): number {
  const total = Math.round(ride.price * seats * 100) / 100
  return ride.group_max != null ? Math.min(total, ride.group_max) : total
}
