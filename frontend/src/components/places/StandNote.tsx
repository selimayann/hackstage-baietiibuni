// Owner: Onete. Pe fișa unui stand: cât de aglomerat e acum și unde găsești același lucru mai repede.
import { LEVELS } from '../festival/levels'
import { Badge } from '../ui'
import { queueText, saves, type StandOption, type StandProduct } from './stands'

interface Props {
  product: StandProduct
  /** standul deschis */
  chosen: StandOption
  options: StandOption[]
  onPick: (slug: string) => void
}

export default function StandNote({ product, chosen, options, onPick }: Props) {
  const { level, wait_minutes } = chosen.stand
  const better = level === 'ok' ? [] : options.filter((o) => saves(chosen, o)).slice(0, 2)
  return (
    <div className="mt-3">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={LEVELS[level].tone}>{LEVELS[level].label}</Badge> {queueText(wait_minutes)} <span className="text-muted">(simulat)</span>
      </p>
      {better.length > 0 && (
        <>
          <p className="mt-2 text-sm font-semibold">{product.name}, mai repede:</p>
          <ul className="mt-1 space-y-1">
            {better.map((o) => (
              <li key={o.stand.slug}>
                <button type="button" onClick={() => onPick(o.stand.slug)} className="w-full rounded-xl px-3 py-2 text-left text-sm ring-1 ring-line-strong ring-inset hover:bg-subtle">
                  <span className="font-semibold">{o.stand.name}</span>
                  <span className="block text-muted">{o.walk} min pe jos, {queueText(o.stand.wait_minutes)}. Câștigi {saves(chosen, o)} min</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {level !== 'ok' && better.length === 0 && <p className="mt-1 text-sm text-muted">Nu găsești mai repede în altă parte acum.</p>}
    </div>
  )
}
