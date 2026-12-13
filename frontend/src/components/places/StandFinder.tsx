// Owner: Onete. „Cumpăr ceva”: alegi produsul și lângă ce ești, iar noi spunem unde ajungi și ești servit cel mai repede.
import { X } from 'lucide-react'
import type { Place } from '../../api/types'
import { Badge, Button, cn, Select } from '../ui'
import CrowdNote from './CrowdNote'
import type { Route } from './route'
import { busyAround, fasterText, QUEUE, queueText, saves, type StandOption, type StandProduct } from './stands'
import { plural } from './utils'

interface Props {
  products: StandProduct[]
  product?: StandProduct
  places: Place[]
  /** slug-ul locului de plecare, gol dacă nu e ales */
  from: string
  /** zona pe care omul o împarte deja, dacă pornim de acolo */
  fromMe?: string
  options: StandOption[]
  best?: StandOption
  chosen?: StandOption
  route?: Route
  short: boolean
  onShort: (short: boolean) => void
  onProduct: (slug: string) => void
  onFrom: (slug: string) => void
  onPick: (slug: string) => void
  onClose: () => void
}

export default function StandFinder({ products, product, places, from, fromMe, options, best, chosen, route, short, onShort, onProduct, onFrom, onPick, onClose }: Props) {
  const spots = places.map((p) => ({ value: p.slug, label: p.name })).sort((a, b) => a.label.localeCompare(b.label, 'ro'))
  return (
    <section aria-labelledby="h-cumpar" className="mt-4 rounded-3xl bg-surface p-4 ring-1 ring-line ring-inset">
      <div className="flex items-center justify-between gap-3">
        <h2 id="h-cumpar" className="text-lg font-bold">Ce vrei să cumperi?</h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Închide căutarea de standuri"><X aria-hidden className="size-5" /></Button>
      </div>
      <div role="group" aria-label="Produse" className="mt-2 flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none] sm:flex-wrap">
        {products.map((p) => (
          <button
            key={p.slug}
            type="button"
            aria-pressed={p === product}
            onClick={() => onProduct(p.slug)}
            className={cn(
              'min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ring-1 ring-inset',
              p === product ? 'bg-primary text-on-primary ring-primary' : 'ring-line-strong hover:bg-subtle',
            )}
          >
            {p.name}{p.adults_only && ' (18+)'}
          </button>
        ))}
      </div>

      {product && best && chosen && (
        <div className="mt-4 grid items-start gap-x-6 gap-y-4 lg:grid-cols-[18rem_1fr_1fr]">
          <Select label="Lângă ce loc ești?" placeholder={fromMe ? `${fromMe} (ultimul tău loc)` : 'Alege un loc'} options={spots} value={from} onChange={(e) => onFrom(e.target.value)} />
          <div>
            <p aria-live="polite">
              {chosen === best ? 'Cel mai repede acum: ' : ''}<strong>{chosen.stand.name}</strong>, {chosen.walk ? `${plural(chosen.walk, 'minut', 'minute')} pe jos, ` : ''}{queueText(chosen.stand, true)}.
            </p>
            {busyAround(chosen.stand) && <p className="mt-1 text-sm text-muted">E lume în jur, dar puțini stau la coadă aici.</p>}
            {chosen !== best && saves(chosen, best) > 0 && (
              <p className="mt-1 text-sm text-muted">
                Te grăbești? La <button type="button" className="link font-semibold" onClick={() => onPick(best.stand.slug)}>{best.stand.name}</button> termini {fasterText(chosen, best)}.
              </p>
            )}
            {chosen.walk === undefined && <p className="mt-1 text-sm text-muted">Deocamdată am comparat doar cozile. Spune-ne lângă ce ești, ca să punem la socoteală și drumul.</p>}
            {route && <CrowdNote trip={route} short={short} onShort={onShort} />}
            <p className="mt-1 text-xs text-muted">Contează doar drumul și coada, la fel pentru toate standurile. Comenzile și plățile sunt simulate, iar produsele sunt pentru demo.</p>
          </div>
          <ul aria-label={`Unde găsești: ${product.name}`} className="max-h-64 divide-y divide-line overflow-y-auto rounded-2xl ring-1 ring-line ring-inset">
            {options.map((o) => (
              <li key={o.stand.slug}>
                <button type="button" aria-pressed={o === chosen} onClick={() => onPick(o.stand.slug)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-subtle focus-visible:-outline-offset-3 aria-pressed:bg-subtle">
                  <span>
                    <span className="block font-medium">{o.stand.name}{o === best && <span className="text-sm font-semibold text-primary"> · cel mai repede</span>}</span>
                    <span className="block text-sm text-muted">{o.walk === 0 ? 'ești aici · ' : o.walk !== undefined && `${o.walk} min pe jos · `}{queueText(o.stand)}</span>
                  </span>
                  <Badge tone={QUEUE[o.stand.level].tone} className="shrink-0">{QUEUE[o.stand.level].label}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
