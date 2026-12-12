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
  /** 1 când starea goală e singurul conținut al paginii (ex. „Intră în cont”), ca pagina să aibă un titlu principal. */
  level?: 1 | 2 | 3
}

export default function EmptyState({ title, description, icon, action, className, level = 2 }: Props) {
  const H = `h${level}` as 'h2'
  return (
    <div className={cn('flex flex-col items-center gap-3 rounded-card border border-dashed border-line-strong px-6 py-12 text-center', className)}>
      <div aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-subtle text-primary">
        {icon ?? <Waves className="size-7" />}
      </div>
      <H className="text-lg font-semibold text-ink">{title}</H>
      {description && <div className="max-w-md text-sm text-muted">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
