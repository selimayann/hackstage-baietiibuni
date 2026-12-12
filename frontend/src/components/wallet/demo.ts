// Owner: Alex. Date de probă pentru portofel și puncte, folosite DOAR cât timp backend-ul lui Ayan
// nu are încă rutele (`/wallet`, `/me/points` răspund 404 sau 501). Banii sunt simulați oricum.
// Starea stă în sessionStorage, ca demo-ul să supraviețuiască unei reîncărcări de pagină.
import { ApiError } from '../../api/client'
import type { PointsSummary, Wallet, WalletMenuItem, WalletTx } from '../../api/types'

export const DEMO_MENU: WalletMenuItem[] = [
  { sku: 'demo-limonada', name: 'Limonadă cu mentă', price: 18, category: 'drink', adults_only: false, vendor: 'Standul Briza' },
  { sku: 'demo-apa', name: 'Apă plată 0,5 l', price: 8, category: 'drink', adults_only: false, vendor: 'Standul Briza' },
  { sku: 'demo-cafea', name: 'Cafea rece', price: 15, category: 'drink', adults_only: false, vendor: 'Cafeneaua Dunelor' },
  { sku: 'demo-burger', name: 'Burger de vită', price: 42, category: 'food', adults_only: false, vendor: 'Grătarul Falezei' },
  { sku: 'demo-langos', name: 'Langoș cu brânză', price: 24, category: 'food', adults_only: false, vendor: 'Grătarul Falezei' },
  { sku: 'demo-bere', name: 'Bere 0,5 l', price: 16, category: 'alcohol', adults_only: true, vendor: 'Barul Valurilor' },
  { sku: 'demo-cocktail', name: 'Cocktail de vară', price: 32, category: 'alcohol', adults_only: true, vendor: 'Barul Valurilor' },
  { sku: 'demo-tricou', name: 'Tricou WAVEZ 2027', price: 79, category: 'merch', adults_only: false, vendor: 'Magazinul WAVEZ' },
]

const KEY = 'wavez_demo_wallet'
const uid = () => Math.random().toString(36).slice(2, 10)
const now = () => new Date().toISOString()

function read(canBuyAlcohol: boolean): Wallet {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Wallet | null
    if (v) return { ...v, can_buy_alcohol: canBuyAlcohol }
  } catch {
    /* stare coruptă: pornim de la zero */
  }
  return { balance: 0, currency: 'RON', can_buy_alcohol: canBuyAlcohol, transactions: [] }
}

function write(w: Wallet): Wallet {
  sessionStorage.setItem(KEY, JSON.stringify(w))
  return w
}

const push = (w: Wallet, tx: Omit<WalletTx, 'id' | 'at'>): Wallet =>
  write({ ...w, balance: Math.round((w.balance + tx.amount) * 100) / 100, transactions: [{ ...tx, id: uid(), at: now() }, ...w.transactions] })

/** Aceleași reguli ca în contract: 10–1000 lei la alimentare, 409 fără bani, 403 pentru minori la alcool. */
export const demoWallet = {
  get: (canBuyAlcohol: boolean) => read(canBuyAlcohol),
  topUp(canBuyAlcohol: boolean, amount: number): Wallet {
    if (amount < 10 || amount > 1000) throw new ApiError(400, 'Poți alimenta între 10 și 1000 de lei odată.')
    return push(read(canBuyAlcohol), { type: 'topup', amount, description: 'Alimentare (plată simulată)' })
  },
  pay(canBuyAlcohol: boolean, sku: string, qty = 1): Wallet {
    const item = DEMO_MENU.find((m) => m.sku === sku)
    if (!item) throw new ApiError(404, 'Produsul nu există.')
    const w = read(canBuyAlcohol)
    if (item.adults_only && !canBuyAlcohol) throw new ApiError(403, 'Produsul e doar pentru adulți. Contul tău e de minor, deci plata a fost refuzată.')
    const total = item.price * qty
    if (w.balance < total) throw new ApiError(409, `Nu ai destui bani în portofel: îți trebuie ${total} lei. Alimentează și încearcă din nou.`)
    return push(w, { type: 'purchase', amount: -total, description: qty > 1 ? `${qty} × ${item.name}` : item.name, vendor: item.vendor })
  },
  refund(canBuyAlcohol: boolean): Wallet {
    const w = read(canBuyAlcohol)
    if (w.balance <= 0) return w
    return push(w, { type: 'refund', amount: -w.balance, description: 'Returnare pe card (simulată)' })
  },
}

const PKEY = 'wavez_demo_points'
export function demoPoints(): PointsSummary {
  try {
    const v = JSON.parse(sessionStorage.getItem(PKEY) ?? 'null') as PointsSummary | null
    if (v) return v
  } catch {
    /* ignorăm */
  }
  return {
    balance: 420,
    lifetime: 420,
    level: 'Val',
    next_level_at: 500,
    referral_code: 'IOANA-7K2',
    history: [
      { id: 'd1', reason: 'subscription', amount: 200, description: 'Abonare la un artist', at: now() },
      { id: 'd2', reason: 'purchase', amount: 210, description: 'Comandă de 2.100 lei', at: now() },
      { id: 'd3', reason: 'vote', amount: 10, description: '„Vreau concert aici” pentru Cluj', at: now() },
    ],
  }
}

export function demoClaimReferral(code: string): PointsSummary {
  const p = demoPoints()
  if (p.history.some((h) => h.reason === 'referral')) throw new ApiError(409, 'Ai folosit deja un cod de recomandare pe acest cont.')
  if (code.toUpperCase() === p.referral_code) throw new ApiError(400, 'Nu poți folosi propriul cod.')
  const lifetime = p.lifetime + 150
  const next: PointsSummary = {
    ...p,
    balance: p.balance + 150,
    lifetime,
    level: lifetime >= 1500 ? 'Furtună' : lifetime >= 500 ? 'Maree' : 'Val',
    next_level_at: lifetime >= 1500 ? null : lifetime >= 500 ? 1500 : 500,
    history: [{ id: uid(), reason: 'referral', amount: 150, description: `Codul prietenului tău (${code.toUpperCase()})`, at: now() }, ...p.history],
  }
  sessionStorage.setItem(PKEY, JSON.stringify(next))
  return next
}
