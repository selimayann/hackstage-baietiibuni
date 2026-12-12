import {
  CalendarDays, Coffee, DoorOpen, FerrisWheel, Info, Moon, Plus, ShoppingBag, Toilet, Utensils, Volleyball,
  type LucideIcon,
} from 'lucide-react'
import type { PlaceCategory } from '../../api/types'

/** Culorile au contrast de cel puțin 4,5:1 cu textul alb, pentru filtrele active. */
export const CATEGORIES: Record<PlaceCategory, { label: string; color: string; icon: LucideIcon }> = {
  evenimente: { label: 'Evenimente', color: '#be123c', icon: CalendarDays },
  mancare: { label: 'Mâncare', color: '#c2410c', icon: Utensils },
  cafea: { label: 'Cafea', color: '#854d0e', icon: Coffee },
  nightlife: { label: 'Nightlife', color: '#6d28d9', icon: Moon },
  entertainment: { label: 'Entertainment', color: '#a21caf', icon: FerrisWheel },
  activitati: { label: 'Activități', color: '#15803d', icon: Volleyball },
  shopping: { label: 'Shopping', color: '#be185d', icon: ShoppingBag },
  toalete: { label: 'Toalete', color: '#0369a1', icon: Toilet },
  medical: { label: 'Medical', color: '#dc2626', icon: Plus },
  intrari: { label: 'Intrări', color: '#334155', icon: DoorOpen },
  info: { label: 'Info și servicii', color: '#0f766e', icon: Info },
}

export const CATEGORY_IDS = Object.keys(CATEGORIES) as PlaceCategory[]
