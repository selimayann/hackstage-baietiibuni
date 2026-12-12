// Owner: Alex. Pașii cumpărării: Coș, Detalii și plată, Bilete.
import { Check } from 'lucide-react'
import { cn } from '../ui'

const STEPS = ['Coș', 'Detalii și plată', 'Bilete']

export default function Steps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <nav aria-label="Pașii comenzii" className="mb-6">
      <ol className="flex items-center gap-2 text-sm">
        {STEPS.map((s, i) => {
          const done = i < current
          const active = i === current
          return (
            <li key={s} className="flex items-center gap-2" aria-current={active ? 'step' : undefined}>
              <span
                className={cn(
                  'grid size-6 place-items-center rounded-full text-xs font-bold',
                  done ? 'bg-success text-canvas' : active ? 'bg-primary text-on-primary' : 'bg-subtle text-muted',
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
              </span>
              <span className={active ? 'font-semibold text-ink' : 'text-muted'}>{s}</span>
              {i < STEPS.length - 1 && <span className="mx-1 h-px w-5 bg-line-strong sm:w-10" aria-hidden />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
