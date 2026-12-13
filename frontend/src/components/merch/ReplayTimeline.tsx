// Owner: Onete. Bara de timp a concertului în reluare: colorat = momentele cu reacții, gri cu contur negru = ce sare AI-ul.
// Sub ea, momentul de acum mărit, câte o celulă pe secundă.
import { cn } from '../ui'
import { clock, CONCERT, type Mark, type ReplayMoment, span } from './replay'

const SKIPPED = 'border-2 border-black bg-line-strong'

interface Props {
  plan: ReplayMoment[]
  /** secunda din concert la care am ajuns */
  head: number
  skipping: { from: number; to: number } | null
  current: number | null
  marks: Mark[]
}

export default function ReplayTimeline({ plan, head, skipping, current, marks }: Props) {
  const pct = (s: number) => `${(s / CONCERT.duration) * 100}%`
  const now = current === null ? null : plan[current]
  const weaker = CONCERT.moments.filter((m) => !plan.includes(m))
  const kept = plan.reduce((n, m) => n + m.to - m.from, 0)
  const status = skipping ? `Sar ${span(skipping.to - skipping.from)} fără reacții mari (${clock(skipping.from)}–${clock(skipping.to)})`
    : now ? `${now.song ? `„${now.song}”, ` : ''}${clock(now.at)}: ${now.comments} ${now.comments === 1 ? 'comentariu' : 'comentarii'}, ${now.likes} like-uri`
      : `${plan.length} momente de urmărit, ${span(CONCERT.duration - kept)} sărite`

  return (
    <div className="space-y-3 border-t border-line p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p className="font-semibold">{status}</p>
        <p className="font-mono text-xs tabular-nums text-muted">{clock(head)} / {clock(CONCERT.duration)}</p>
      </div>

      <div className="relative pb-6">
        <div role="progressbar" aria-label="Unde am ajuns în concert" aria-valuemin={0} aria-valuemax={CONCERT.duration}
          aria-valuenow={Math.round(head)} aria-valuetext={`${clock(head)} din ${clock(CONCERT.duration)}`}
          className={cn('relative h-5 rounded-md', SKIPPED)}>
          {/* partea deja parcursă, mai închisă */}
          <span className="absolute inset-y-0 left-0 rounded-l-[5px] bg-ink/25 transition-[width] duration-100 ease-linear motion-reduce:transition-none" style={{ width: pct(head) }} aria-hidden />
          {weaker.map((m) => (
            <span key={m.at} aria-hidden className="absolute inset-y-1 w-0.5 -translate-x-1/2 bg-ink/40" style={{ left: pct(m.at) }} />
          ))}
          {plan.map((m, i) => (
            <span key={m.at} aria-hidden
              className={cn('absolute -inset-y-1 min-w-2.5 -translate-x-1/2 rounded-sm bg-primary', i === current && 'ring-2 ring-ink')}
              style={{ left: pct((m.from + m.to) / 2), width: pct(m.to - m.from) }} />
          ))}
          <span className="absolute -inset-y-2 w-0.5 -translate-x-1/2 rounded-full bg-ink transition-[left] duration-100 ease-linear motion-reduce:transition-none" style={{ left: pct(head) }} aria-hidden />
        </div>
        {plan.map((m) => (
          <span key={m.at} aria-hidden className="absolute bottom-0 -translate-x-1/2 font-mono text-[11px] tabular-nums text-muted" style={{ left: pct(m.at) }}>
            {clock(m.at)}
          </span>
        ))}
      </div>

      {now && (
        <div>
          <div className="flex gap-0.5" aria-hidden>
            {Array.from({ length: Math.round(now.to - now.from) }, (_, i) => {
              const here = marks.filter((x) => x.t >= now.from + i && x.t < now.from + i + 1)
              const kind = here.some((x) => x.kind === 'prins') ? 'prins' : here.some((x) => x.kind === 'bun') ? 'bun' : here.length ? 'sarit' : null
              return (
                <span key={i} className={cn('h-4 flex-1 rounded-sm', kind === 'prins' ? 'bg-primary ring-2 ring-ink' : kind === 'bun' ? 'bg-primary/55'
                  : kind === 'sarit' ? SKIPPED : 'border border-dashed border-line-strong')} />
              )
            })}
          </div>
        </div>
      )}

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li className="flex items-center gap-1.5"><span className="h-3 w-4 rounded-sm bg-primary" aria-hidden />moment cu reacții</li>
        <li className="flex items-center gap-1.5"><span className={cn('h-3 w-4 rounded-sm', SKIPPED)} aria-hidden />sărit automat</li>
        {now && <li className="flex items-center gap-1.5"><span className="h-3 w-4 rounded-sm bg-primary ring-2 ring-ink" aria-hidden />cadrul de pe tricou</li>}
      </ul>
    </div>
  )
}
