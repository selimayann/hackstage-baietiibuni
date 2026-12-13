// Vocea lui Helios, aleasă de om (#206): cea naturală (el sau ea) ori cea clasică, românească. Se ține pe telefon
// (localStorage) și se aude imediat, cu o propoziție scurtă, ca omul să știe ce a ales.
import { Volume2 } from 'lucide-react'
import { setHeliosVoice, speakable, useHeliosVoice, type HeliosVoice } from './useZirkaVoice'

const ORDER: HeliosVoice[] = ['m', 'f', 'c']
const SHORT: Record<HeliosVoice, string> = { m: 'El', f: 'Ea', c: 'Clasic' }
const LONG: Record<HeliosVoice, string> = { m: 'naturală, el', f: 'naturală, ea', c: 'clasică' }

export default function VoicePicker({ onSample, wide = false }: { onSample?: (text: string) => void; wide?: boolean }) {
  const v = useHeliosVoice()
  const choose = (next: HeliosVoice) => {
    setHeliosVoice(next)
    onSample?.(speakable('Bună ziua. Așa sună vocea mea.'))
  }

  if (wide)
    return (
      <div role="radiogroup" aria-label="Vocea lui Helios" className="inline-flex items-center gap-1 rounded-full bg-surface p-1 text-sm">
        <Volume2 size={15} className="mx-2 text-muted" aria-hidden="true" />
        {ORDER.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={v === k}
            aria-label={`Voce ${LONG[k]}`}
            onClick={() => choose(k)}
            className={`min-h-9 rounded-full px-3.5 font-semibold transition-colors ${v === k ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'}`}
          >
            {SHORT[k]}
          </button>
        ))}
      </div>
    )

  const next = ORDER[(ORDER.indexOf(v) + 1) % ORDER.length]
  return (
    <button
      type="button"
      onClick={() => choose(next)}
      aria-label={`Vocea lui Helios: ${LONG[v]}. Schimbă pe ${LONG[next]}.`}
      title={`Voce ${LONG[v]} (apasă pentru ${LONG[next]})`}
      className="flex h-10 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-muted hover:bg-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
    >
      <Volume2 className="size-4" aria-hidden />
      {SHORT[v]}
    </button>
  )
}
