import {
  CalendarDays, Coffee, DoorOpen, FerrisWheel, Info, Moon, Plus, ShoppingBag, Toilet, Utensils, Volleyball,
  type LucideIcon,
} from 'lucide-react'
import type { PlaceCategory } from '../../api/types'

/** Culori deschise: se văd ca iconițe pe fundalul închis și, cu contur închis, ca pini pe hartă. */
export const CATEGORIES: Record<PlaceCategory, { label: string; color: string; icon: LucideIcon }> = {
  evenimente: { label: 'Evenimente', color: '#fb7185', icon: CalendarDays },
  mancare: { label: 'Mâncare', color: '#fb923c', icon: Utensils },
  cafea: { label: 'Cafea', color: '#d6a76c', icon: Coffee },
  nightlife: { label: 'Nightlife', color: '#a78bfa', icon: Moon },
  entertainment: { label: 'Entertainment', color: '#e879f9', icon: FerrisWheel },
  activitati: { label: 'Activități', color: '#4ade80', icon: Volleyball },
  shopping: { label: 'Shopping', color: '#f9a8d4', icon: ShoppingBag },
  toalete: { label: 'Toalete', color: '#38bdf8', icon: Toilet },
  medical: { label: 'Medical', color: '#ef4444', icon: Plus },
  intrari: { label: 'Intrări', color: '#cbd5e1', icon: DoorOpen },
  info: { label: 'Info și servicii', color: '#2dd4bf', icon: Info },
}

export const CATEGORY_IDS = Object.keys(CATEGORIES) as PlaceCategory[]
