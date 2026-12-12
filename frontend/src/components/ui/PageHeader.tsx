// Owner: Denis. Antetul unei pagini: eticheta mică, titlul, descrierea și, opțional, acțiunile din dreapta.
// Aceeași mărime de titlu pe toate paginile (4xl pe telefon, 5xl de la sm), ca aplicația să arate ca un singur produs.
import type { ReactNode } from 'react'
import { cn } from './cn'

type Props = {
  title: ReactNode
  /** Eticheta de deasupra titlului, ex. „Familie”, „Bilete”. */
  eyebrow?: ReactNode
  description?: ReactNode
  /** De obicei un <Button>; pe telefon trece sub text. */
  actions?: ReactNode
  /** Păstrat pentru paginile HUD; în stilul nou eticheta e la fel peste tot. */
  tone?: 'default' | 'hud'
  className?: string
}

export default function PageHeader({ title, eyebrow, description, actions, className }: Props) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-x-10 gap-y-6 pt-4 pb-4 sm:pt-10', className)}>
      <div className="min-w-0 max-w-4xl">
        {eyebrow && (
          <p className="mb-5 inline-flex items-center gap-2.5 text-[15px] text-muted">
            <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
            {eyebrow}
          </p>
        )}
        <h1 className="text-[clamp(2.4rem,6.2vw,5.25rem)] leading-[0.98] text-balance text-ink">{title}</h1>
        {description && <div className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-muted">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
