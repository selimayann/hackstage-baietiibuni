// Owner: Alex. Pașii cumpărării: Coș, Detalii și plată, Bilete.
import { Check } from 'lucide-react'
import { cn } from '../ui'

// `short`: eticheta pe telefon (360 px), ca pașii să încapă pe un rând fără să fie tăiați
const STEPS = [
  { label: 'Coș', short: 'Coș' },
  { label: 'Detalii și plată', short: 'Plată' },
  { label: 'Bilete', short: 'Bilete' },
]

export default function Steps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <nav aria-label="Pașii comenzii" className="mb-6">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {STEPS.map((s, i) => {
          const done = i < current
          const active = i === current
          return (
            <li key={s.label} className="flex items-center gap-2" aria-current={active ? 'step' : undefined}>
              <span
                className={cn(
                  'grid size-6 place-items-center rounded-full text-xs font-bold',
                  done ? 'bg-success text-canvas' : active ? 'bg-primary text-on-primary' : 'bg-subtle text-muted',
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
              </span>
              <span className={active ? 'font-semibold text-ink' : 'text-muted'}>
                <span className="sm:hidden">{s.short}</span>
                <span className="hidden sm:inline">{s.label}</span>
              </span>
              {i < STEPS.length - 1 && <span className="mx-0.5 h-px w-4 bg-line-strong sm:mx-1 sm:w-10" aria-hidden />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
