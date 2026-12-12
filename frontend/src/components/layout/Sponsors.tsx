// Owner: Denis. Task: docs/team/denis.md, „WAVEZ” P2.7. Reclame FICTIVE, filtrate pe vârstă.
// Regula: un cont de minor și un vizitator nelogat văd doar categoria `general`.
// Mărcile sunt inventate (Art. 9.1): nicio marcă reală.
import { useLocation } from 'react-router-dom'
import { Droplets, Sun, TrainFront, Beer, Dices, Wind, type LucideIcon } from 'lucide-react'
import type { User } from '../../api/types'
import { useAuth } from '../../state/AuthContext'

export type AdCategory = 'general' | 'alcohol' | 'betting' | 'tobacco'

export interface Ad {
  id: string
  category: AdCategory
  brand: string
  text: string
  icon: LucideIcon
}

export const ADS: Ad[] = [
  { id: 'scoica', category: 'general', brand: 'Apa Scoica', text: 'Apă plată la fiecare punct de apă din festival. Adu sticla ta, o umplem gratuit.', icon: Droplets },
  { id: 'umbrela', category: 'general', brand: 'Cremă Umbrela SPF 50', text: 'Mostre gratuite la cortul de prim ajutor, între 12:00 și 18:00.', icon: Sun },
  { id: 'litoral', category: 'general', brand: 'Trenul de Mare', text: 'Din București până la mare, cu loc rezervat și bicicleta inclusă.', icon: TrainFront },
  { id: 'pescarus', category: 'alcohol', brand: 'Bere Pescăruș', text: 'Halba de seară la terasa din spatele scenei. Consumă cu moderație.', icon: Beer },
  { id: 'norocel', category: 'betting', brand: 'Norocel Pariuri', text: 'Cote la meciul de padel al artiștilor. Joacă responsabil, doar 18+.', icon: Dices },
  { id: 'fumalbastru', category: 'tobacco', brand: 'Fum Albastru', text: 'Zona pentru fumători e lângă poarta 2. Fumatul dăunează grav sănătății.', icon: Wind },
]

/** Ce categorii poate vedea omul. Vizitatorul nelogat e tratat ca minor: nu știm câți ani are. */
export function allowedCategories(user: User | null): AdCategory[] {
  if (!user || user.is_minor) return ['general']
  return ['general', 'alcohol', 'betting', 'tobacco']
}

export function adsFor(user: User | null): Ad[] {
  const allowed = allowedCategories(user)
  return ADS.filter((a) => allowed.includes(a.category))
}

/** Două reclame, alese după pagină (stabil la re-randare, diferit de la o pagină la alta). */
function pick(list: Ad[], seed: string, n = 2) {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const out: Ad[] = []
  for (let i = 0; i < Math.min(n, list.length); i++) out.push(list[(h + i) % list.length])
  return out
}

export default function Sponsors() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const ads = pick(adsFor(user), pathname)
  if (ads.length === 0) return null
  return (
    <aside aria-label="Sponsori" className="mx-auto mt-16 max-w-7xl px-4">
      <p className="text-xs font-bold tracking-[0.2em] text-muted uppercase">Sponsori · reclame fictive</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {ads.map((a) => (
          <li key={a.id} className="flex items-start gap-4 rounded-3xl bg-surface p-5 ring-1 ring-line" data-category={a.category}>
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-subtle text-link">
              <a.icon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-ink">{a.brand}</span>
              <span className="mt-0.5 block text-sm text-muted">{a.text}</span>
            </span>
          </li>
        ))}
      </ul>
      {(!user || user.is_minor) && (
        <p className="mt-2 text-xs text-muted">
          {user ? 'Contul tău e de sub 18 ani: nu vezi reclame la alcool, pariuri sau tutun.' : 'Fără cont vezi doar reclame potrivite pentru orice vârstă.'}
        </p>
      )}
    </aside>
  )
}
