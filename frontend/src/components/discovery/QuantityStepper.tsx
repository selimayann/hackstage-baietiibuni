// Owner: Robert. Variantă locală până apare QuantityStepper în components/ui (Denis).
import { Minus, Plus } from 'lucide-react'

export default function QuantityStepper({ value, onChange, min = 0, max = 10, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  const btn = 'grid h-9 w-9 place-items-center rounded-full border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600'
  return (
    <div className="flex items-center gap-3" role="group" aria-label={`Cantitate: ${label}`}>
      <button type="button" className={btn} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Scade ${label}`}>
        <Minus size={16} />
      </button>
      <output className="w-6 text-center text-lg font-semibold tabular-nums" aria-live="polite">{value}</output>
      <button type="button" className={btn} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Crește ${label}`}>
        <Plus size={16} />
      </button>
    </div>
  )
}
