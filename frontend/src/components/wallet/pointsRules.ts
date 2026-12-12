// Owner: Alex. Issue #243: regulile punctelor de la standuri, pentru paginile de fan.
// Serverul le dă doar organizatorului (`PointsEconomy.rules`, GET /organizer/points). Pentru fan folosim valorile
// de mai jos, aceleași ca în backend/app/core/perks.py, până când serverul le dă și public (cerut în #243).
import type { PointsEconomy } from '../../api/types'

export type PointsRules = Pick<PointsEconomy['rules'], 'lei_per_point' | 'quiet_multiplier' | 'voucher_days'>

export const FALLBACK_RULES: PointsRules = { lei_per_point: 10, quiet_multiplier: 1.5, voucher_days: 7 }

/** „1,5” sau „2”: multiplicatorul spus ca de om. */
export const times = (m: number) => m.toLocaleString('ro-RO', { maximumFractionDigits: 1 })

/** Rândul cu regulile, același pe pagina de puncte și la organizator. */
export const rulesLine = (r: PointsRules) =>
  `1 punct la ${r.lei_per_point} lei la standuri, de ${times(r.quiet_multiplier)} ori mai multe în zonele libere. Voucherele expiră în ${r.voucher_days} zile.`

