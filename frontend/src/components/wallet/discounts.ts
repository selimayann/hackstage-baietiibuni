// Owner: Alex. Task: docs/team/alex.md, „WAVEZ 2” (issue #125). Reducerile date de Zirka și setările organizatorului.
//
// Contractul nu e încă în client.ts. Până îl scrie Ayan (issue deschis pe numele lui), modulul:
// - folosește singur funcțiile `getMyDiscounts`, `getDiscountSettings`, `setDiscountSettings` din client.ts
//   din clipa în care apar acolo, fără altă schimbare aici;
// - altfel, sau cât timp ruta răspunde 404 sau 501, cade pe date de probă ținute în sessionStorage.
// Tipurile de mai jos sunt propunerea noastră pentru contract; când intră în types.ts, le importăm de acolo.
import * as client from '../../api/client'
import { ApiError } from '../../api/client'
import { isNotReady } from './backend'

export interface MyDiscount {
  /** codul personal, de forma ZIRKA-XXXX; merge doar pe contul care l-a primit */
  code: string
  percent: number
  /** de ce l-a dat Zirka, în cuvintele lui (opțional) */
  reason?: string | null
  granted_at: string
  expires_at: string
  used: boolean
  used_at?: string | null
  order_number?: string | null
}

export interface DiscountSettings {
  enabled: boolean
  /** procentul maxim pe care îl poate da Zirka, 1–50 */
  max_percent: number
  /** câte reduceri se dau în total, în runda curentă */
  total_limit: number
  /** câte ore e valabilă o reducere după ce e dată */
  valid_hours: number
  /** câte s-au dat deja în runda curentă (doar citire) */
  granted: number
  /** câte au fost folosite la plată (doar citire, opțional) */
  used?: number
}

export type DiscountSettingsInput = Pick<DiscountSettings, 'enabled' | 'max_percent' | 'total_limit' | 'valid_hours'> & {
  /** pornește o rundă nouă: `granted` revine la 0, reducerile deja date rămân valabile */
  new_round?: boolean
}

export interface Loaded<T> {
  data: T
  demo: boolean
}

type Fn<A extends unknown[], R> = (...args: A) => Promise<R>
const real = <A extends unknown[], R>(name: string) => (client as unknown as Record<string, Fn<A, R> | undefined>)[name]

async function viaApi<A extends unknown[], R>(name: string, args: A, fallback: () => R): Promise<Loaded<R>> {
  const fn = real<A, R>(name)
  if (fn) {
    try {
      return { data: await fn(...args), demo: false }
    } catch (e) {
      if (!isNotReady(e)) throw e
    }
  }
  return { data: fallback(), demo: true }
}

// --- Date de probă ---------------------------------------------------------------------------------

const KEY = 'wavez_demo_discounts'
const DEFAULTS: DiscountSettings = {
  enabled: true,
  max_percent: 15,
  total_limit: 200,
  valid_hours: 48,
  granted: 37,
  used: 12,
}

interface DemoState {
  settings: DiscountSettings
  mine: MyDiscount[]
}

function demoRead(): DemoState {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as DemoState | null
    if (v?.settings) return v
  } catch {
    /* stare coruptă: pornim de la zero */
  }
  const now = Date.now()
  return {
    settings: DEFAULTS,
    mine: [
      {
        code: 'ZIRKA-K7Q2',
        percent: 10,
        reason: 'Ai cerut frumos și e prima ta vară cu noi.',
        granted_at: new Date(now - 2 * 3600_000).toISOString(),
        expires_at: new Date(now + 46 * 3600_000).toISOString(),
        used: false,
      },
    ],
  }
}

const demoWrite = (s: DemoState) => (sessionStorage.setItem(KEY, JSON.stringify(s)), s)

// --- Ce folosesc paginile ---------------------------------------------------------------------------

export const loadMyDiscounts = () => viaApi<[], MyDiscount[]>('getMyDiscounts', [], () => demoRead().mine)

export const loadDiscountSettings = () => viaApi<[], DiscountSettings>('getDiscountSettings', [], () => demoRead().settings)

export function saveDiscountSettings(input: DiscountSettingsInput) {
  return viaApi<[DiscountSettingsInput], DiscountSettings>('setDiscountSettings', [input], () => {
    // aceleași limite pe care le așteptăm de la server, ca demo-ul să nu promită ce serverul refuză
    if (input.max_percent < 1 || input.max_percent > 50) throw new ApiError(422, 'Procentul maxim trebuie să fie între 1 și 50.')
    if (input.total_limit < 0 || input.total_limit > 100_000) throw new ApiError(422, 'Numărul de reduceri trebuie să fie între 0 și 100.000.')
    if (input.valid_hours < 1 || input.valid_hours > 720) throw new ApiError(422, 'Valabilitatea trebuie să fie între 1 și 720 de ore.')
    const s = demoRead()
    const { new_round, ...rest } = input
    const settings: DiscountSettings = {
      ...s.settings,
      ...rest,
      granted: new_round ? 0 : s.settings.granted,
      used: new_round ? 0 : s.settings.used,
    }
    return demoWrite({ ...s, settings }).settings
  })
}

/** Valabilă acum: nefolosită și neexpirată. */
export const isUsable = (d: MyDiscount, now = Date.now()) => !d.used && new Date(d.expires_at).getTime() > now

/** Prima reducere bună de pus în coș: cel mai mare procent, apoi cea care expiră mai repede. */
export function bestUsable(list: MyDiscount[]): MyDiscount | undefined {
  return list.filter((d) => isUsable(d)).sort((a, b) => b.percent - a.percent || a.expires_at.localeCompare(b.expires_at))[0]
}
