// Owner: Onete. Pe fișa unui stand: cât e coada acum și, mai discret, unde găsești același lucru mai repede.
import { Badge } from '../ui'
import { busyAround, fasterText, QUEUE, queueText, saves, type StandOption, type StandProduct } from './stands'

interface Props {
  product: StandProduct
  /** standul deschis */
  chosen: StandOption
  options: StandOption[]
  onPick: (slug: string) => void
}

export default function StandNote({ product, chosen, options, onPick }: Props) {
  const { stand } = chosen
  const faster = stand.level === 'ok' ? [] : options.filter((o) => saves(chosen, o)).slice(0, 2)
  return (
    <div className="mt-3 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone={QUEUE[stand.level].tone}>{QUEUE[stand.level].label}</Badge>
        {stand.source !== 'none' && <span>{queueText(stand, true)} <span className="text-muted">(simulat)</span></span>}
      </p>
      {busyAround(stand) && <p className="mt-1 text-muted">E lume în jur, dar puțini stau la coadă aici.</p>}
      {faster.length > 0 && (
        <div className="mt-2 text-muted">
          <p>Te grăbești? {product.name} și la:</p>
          <ul>
            {faster.map((o) => (
              <li key={o.stand.slug} className="py-0.5">
                <button type="button" onClick={() => onPick(o.stand.slug)} className="link min-h-6 font-semibold">{o.stand.name}</button>, {o.walk} min pe jos, {fasterText(chosen, o)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
