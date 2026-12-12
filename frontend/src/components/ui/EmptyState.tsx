// Owner: Denis. Stare goală: „Coșul e gol”, „Niciun eveniment găsit” etc.
import type { ReactNode } from 'react'
import { Waves } from 'lucide-react'
import { cn } from './cn'

type Props = {
  title: string
  description?: ReactNode
  icon?: ReactNode
  /** De obicei un <Button>. */
  action?: ReactNode
  className?: string
}

export default function EmptyState({ title, description, icon, action, className }: Props) {
  return (
    <div className={cn('flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-dashed border-line px-6 py-12 text-center', className)}>
      <div aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-subtle text-primary">
        {icon ?? <Waves className="size-7" />}
      </div>
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {description && <div className="max-w-md text-sm text-muted">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
