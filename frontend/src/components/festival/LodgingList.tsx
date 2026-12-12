import { BadgeCheck, Check, Clock } from 'lucide-react'
import { getLodging } from '../../api/client'
import { useLoad } from '../places/useLoad'
import { Badge, Card, ErrorState, formatRON, PageSpinner } from '../ui'

/** Cazări din apropiere. Nu se rezervă prin aplicație: arătăm doar ce am verificat la fiecare. */
export default function LodgingList() {
  const { data, error, loading, reload } = useLoad('cazari', getLodging)
  return (
    <div>
      <p className="max-w-2xl text-muted">
        Insigna „Verificată” înseamnă că echipa noastră a controlat actele și a fost la fața locului. Gazdele sunt fictive, ca exemplu.
      </p>
      {error !== undefined && <ErrorState className="mt-4" error={error} onRetry={reload} />}
      {loading && <PageSpinner label="Se încarcă cazările…" />}
      <ul className="mt-5 grid gap-4 md:grid-cols-2">
        {data?.map((l) => (
          <Card as="li" key={l.slug} className="flex flex-col">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{l.name}</h2>
              {l.verified ? (
                <Badge tone="success"><BadgeCheck aria-hidden className="size-4" /> Verificată</Badge>
              ) : (
                <Badge><Clock aria-hidden className="size-4" /> În curs de verificare</Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted">{l.kind} · la {l.distance_km.toLocaleString('ro-RO')} km de festival</p>
            {l.description && <p className="mt-2">{l.description}</p>}
            <h3 className="mt-4 text-sm font-semibold">{l.verified ? 'Ce am verificat' : 'Ce am verificat până acum'}</h3>
            <ul className="mt-1 space-y-1 text-sm text-muted">
              {l.verified_checks.map((c) => (
                <li key={c} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" /> {c}</li>
              ))}
            </ul>
            <p className="mt-auto pt-4">de la <strong className="text-lg text-price">{formatRON(l.price_from)}</strong> pe noapte</p>
          </Card>
        ))}
      </ul>
    </div>
  )
}
