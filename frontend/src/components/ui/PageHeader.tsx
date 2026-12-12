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
  /** Pe paginile HUD (Prietenii, Zirka, Planete) eticheta e cyan, ca restul interfeței lor. */
  tone?: 'default' | 'hud'
  className?: string
}

export default function PageHeader({ title, eyebrow, description, actions, tone = 'default', className }: Props) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        {eyebrow && (
          <p className={cn('text-sm font-semibold tracking-[0.12em] uppercase', tone === 'hud' ? 'text-cyan-300' : 'text-price')}>{eyebrow}</p>
        )}
        <h1 className={cn('text-4xl text-balance text-ink sm:text-5xl', !!eyebrow && 'mt-2')}>{title}</h1>
        {description && <div className="mt-2 max-w-xl text-muted">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
