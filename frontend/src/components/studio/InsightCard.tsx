// Owner: Petru. O recomandare AI: ce s-a văzut, cifrele pe care se bazează și un pas concret.
import { MapPinned, Sparkles, UserMinus } from 'lucide-react'
import type { StudioInsight } from '../../api/types'
import { Badge, Card } from '../ui'

const ICONS = { churn: UserMinus, tour: MapPinned, release: Sparkles }
const CONFIDENCE = { low: 'încredere mică', medium: 'încredere medie', high: 'încredere mare' }

export default function InsightCard({ insight }: { insight: StudioInsight }) {
  const Icon = ICONS[insight.kind] ?? Sparkles
  return (
    <Card as="article" className="flex h-full flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <Icon aria-hidden="true" className="size-6 shrink-0 text-primary" />
        <Badge tone={insight.confidence === 'high' ? 'success' : 'neutral'}>{CONFIDENCE[insight.confidence]}</Badge>
      </div>
      <h3 className="text-lg font-bold text-ink">{insight.title}</h3>
      <p className="text-sm text-muted">{insight.summary}</p>
      <ul className="flex flex-col gap-1 border-l-2 border-line-strong pl-3 text-sm text-ink">
        {insight.evidence.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
      <p className="mt-auto rounded-2xl bg-subtle p-3 text-sm text-ink">
        <span className="font-semibold">Pasul următor: </span>
        {insight.action}
      </p>
    </Card>
  )
}
