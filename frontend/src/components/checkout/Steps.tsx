// Owner: Alex. Pașii cumpărării: Coș, Detalii și plată, Bilete.
import { Check } from 'lucide-react'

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
                className={`grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${done ? 'bg-emerald-600 text-white' : active ? 'bg-sky-700 text-white' : 'bg-slate-200 text-slate-600'}`}
              >
                {done ? <Check size={14} aria-hidden /> : i + 1}
              </span>
              <span className={active ? 'font-semibold text-slate-900' : 'text-slate-500'}>{s}</span>
              {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-slate-300 sm:w-10" aria-hidden />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
