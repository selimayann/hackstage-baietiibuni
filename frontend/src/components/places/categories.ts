import {
  CalendarDays, Coffee, DoorOpen, Droplets, FerrisWheel, Info, Moon, Plus, ShoppingBag, Toilet, Utensils, Volleyball,
  type LucideIcon,
} from 'lucide-react'
import type { Place, PlaceCategory } from '../../api/types'

/** Locul pe harta desenată, în procente [x, y] (places.json). Câmpul nu e încă în types.ts. */
export type MapPlace = Place & { map_xy?: [number, number] }

/**
 * Puține culori, pe familii: distracție roz, mâncare galben, activități lime, apă cyan, servicii neutru.
 * Prim ajutorul e pinul alb cu cruce roșie, ca să se vadă primul. `ink` e culoarea iconiței pe pin.
 */
export const CATEGORIES: Record<PlaceCategory, { label: string; color: string; ink: string; icon: LucideIcon }> = {
  evenimente: { label: 'Evenimente', color: '#ff6fae', ink: '#07080a', icon: CalendarDays },
  mancare: { label: 'Mâncare', color: '#ffd84a', ink: '#07080a', icon: Utensils },
  cafea: { label: 'Cafea', color: '#ffd84a', ink: '#07080a', icon: Coffee },
  nightlife: { label: 'Nightlife', color: '#ff6fae', ink: '#07080a', icon: Moon },
  entertainment: { label: 'Entertainment', color: '#ff6fae', ink: '#07080a', icon: FerrisWheel },
  activitati: { label: 'Activități', color: '#d6ff3d', ink: '#07080a', icon: Volleyball },
  shopping: { label: 'Shopping', color: '#d6ff3d', ink: '#07080a', icon: ShoppingBag },
  water: { label: 'Apă', color: '#5ad8f2', ink: '#07080a', icon: Droplets },
  toalete: { label: 'Toalete', color: '#5ad8f2', ink: '#07080a', icon: Toilet },
  medical: { label: 'Medical', color: '#f3f1ea', ink: '#e5484d', icon: Plus },
  intrari: { label: 'Intrări', color: '#a9aca8', ink: '#07080a', icon: DoorOpen },
  info: { label: 'Info și servicii', color: '#a9aca8', ink: '#07080a', icon: Info },
}

export const CATEGORY_IDS = Object.keys(CATEGORIES) as PlaceCategory[]

/** Culoarea iconiței pe fundal închis (filtre, listă): culoarea pinului, cu excepția pinului alb de prim ajutor. */
export const tint = (id: PlaceCategory) => (id === 'medical' ? '#ff6a7d' : CATEGORIES[id].color)
