// Owner: Robert. Ajutor pentru presale (#93), separat de componentă pentru fast refresh.
import type { Presale } from '../../api/types'

/** Presale-ul încă limitează cine cumpără (înainte de vânzarea pentru toți). */
export const presaleActive = (p: Presale | null | undefined): p is Presale => !!p && p.state !== 'public'
