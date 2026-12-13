import {
  CalendarDays, Coffee, DoorOpen, Droplets, FerrisWheel, Info, Moon, Plus, ShoppingBag, Toilet, Utensils, Volleyball,
  type LucideIcon,
} from 'lucide-react'
import type { Place, PlaceCategory } from '../../api/types'

/** Locul pe harta desenată, în procente [x, y] (places.json). Câmpul nu e încă în types.ts. */
export type MapPlace = Place & { map_xy?: [number, number] }

/** O culoare pe grupă, nu pe categorie. Iconița albă se vede pe fiecare (minimum 3:1), iar culoarea se vede pe fundalul închis. */
const COLORS = { stage: '#8b5cf6', food: '#ea580c', fun: '#db2777', service: '#0284c7', medical: '#dc2626', entrance: '#0d9488' }

export const CATEGORIES: Record<PlaceCategory, { label: string; color: string; icon: LucideIcon }> = {
  evenimente: { label: 'Evenimente', color: COLORS.stage, icon: CalendarDays },
  mancare: { label: 'Mâncare', color: COLORS.food, icon: Utensils },
  cafea: { label: 'Cafea', color: COLORS.food, icon: Coffee },
  nightlife: { label: 'Nightlife', color: COLORS.fun, icon: Moon },
  entertainment: { label: 'Entertainment', color: COLORS.fun, icon: FerrisWheel },
  activitati: { label: 'Activități', color: COLORS.fun, icon: Volleyball },
  shopping: { label: 'Shopping', color: COLORS.fun, icon: ShoppingBag },
  water: { label: 'Apă', color: COLORS.service, icon: Droplets },
  toalete: { label: 'Toalete', color: COLORS.service, icon: Toilet },
  medical: { label: 'Medical', color: COLORS.medical, icon: Plus },
  intrari: { label: 'Intrări', color: COLORS.entrance, icon: DoorOpen },
  info: { label: 'Info și servicii', color: COLORS.service, icon: Info },
}

/** Filtrele mari de deasupra hărții. Categoriile din fiecare apar ca subfiltre după ce o alegi. */
export const GROUPS: { id: string; label: string; categories: PlaceCategory[] }[] = [
  { id: 'scene', label: 'Scene', categories: ['evenimente'] },
  { id: 'mancare', label: 'Mâncare și băuturi', categories: ['mancare', 'cafea'] },
  { id: 'distractie', label: 'Distracție', categories: ['activitati', 'entertainment', 'nightlife', 'shopping'] },
  { id: 'servicii', label: 'Servicii', categories: ['water', 'toalete', 'medical', 'info'] },
  { id: 'intrari', label: 'Intrări', categories: ['intrari'] },
]

/** Se repetă peste tot pe hartă: pini mici, ca să nu acopere scenele și intrările. */
export const MINOR: PlaceCategory[] = ['water', 'toalete']

/** Reperele NIBIRU, cu nume mereu scris pe plan și pe harta reală. Restul locurilor își arată numele când apropii harta sau treci peste ele. */
export const NAMED = ['scena-dunelor', 'scena-plajei', 'faleza-valurilor', 'curtea-cu-nuci', 'camping-pescarusul', 'poarta-vest', 'poarta-sud', 'plaja', 'muzeul-planetelor', 'hype-play', 'parcare-1']
