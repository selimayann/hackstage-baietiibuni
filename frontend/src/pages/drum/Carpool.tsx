// Owner: Ayan. Tab-ul „Carpooling” din /drum: mașini împărțite spre festival și înapoi, în stil Uber.
import { Car } from 'lucide-react'

export default function Carpool() {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl bg-surface p-6">
      <Car className="size-8 text-muted" aria-hidden="true" />
      <h2 className="font-display text-2xl text-ink">Carpooling</h2>
      <p className="max-w-prose text-muted">În curând: împarte mașina cu alți fani care merg în aceeași direcție.</p>
    </div>
  )
}
