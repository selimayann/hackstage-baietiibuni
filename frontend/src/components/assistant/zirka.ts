// Owner: Petru. Zirka (WAVEZ 2): numele și acțiunile noi ale asistentului.
// Acțiunile `navigate`, `locate` și `discount` vin de la backend (app/assistant/tools.py). Până le adaugă Ayan în
// AssistantAction din api/types.ts, le ținem aici, peste tipul comun.
import type { AssistantAction } from '../../api/types'

export const ASSISTANT_NAME = 'Zirka'

export type ZirkaAction =
  | AssistantAction
  | { type: 'navigate'; path: string; label: string }
  | { type: 'locate'; user_id?: number | null; name?: string; zone?: string; label: string }
  | { type: 'discount'; code?: string; percent?: number; label: string }

/** Unde duce butonul unei acțiuni (în afară de add_to_cart, care pune în coș). */
export function actionTarget(a: ZirkaAction): string | null {
  switch (a.type) {
    case 'open_event':
      return `/eveniment/${a.slug}`
    case 'show_place':
      // MapPage (Onete) citește `?loc=<slug>` și selectează pinul.
      return `/harta?loc=${encodeURIComponent(a.slug)}`
    case 'navigate':
      // doar rute din aplicație, niciodată un link extern
      return a.path.startsWith('/') && !a.path.startsWith('//') ? a.path : null
    case 'locate':
      return a.user_id ? `/prieteni?user=${a.user_id}` : '/prieteni'
    case 'discount':
      return '/reduceri'
    default:
      return null
  }
}
