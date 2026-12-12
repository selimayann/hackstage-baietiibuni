// Owner: Petru. Asistentul cu voce (WAVEZ 2): numele afișat și acțiunile noi. Numele e Aphelios (#195);
// fișierele, tipurile și ruta /zirka își păstrează numele vechi, ca să nu se strice nimic între noi.
// Acțiunile `navigate`, `locate` și `discount` vin de la backend (app/assistant/tools.py); tipul e în api/types.ts.
import type { AssistantAction } from '../../api/types'

export const ASSISTANT_NAME = 'Aphelios'

export type ZirkaAction = AssistantAction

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
      return `/prieteni?user=${a.user_id}`
    case 'discount':
      return '/reduceri'
    default:
      return null
  }
}
