// Owner: Denis. Panou cu fundal și bordură discretă, fără umbră când stă pe loc (stil curat, minimalist).
import type { HTMLAttributes } from 'react'
import { cn } from './cn'

type Props = HTMLAttributes<HTMLElement> & {
  /** Card întreg clicabil (ex. card de eveniment): adaugă efect la hover. */
  interactive?: boolean
  padding?: 'none' | 'sm' | 'md' | 'lg'
  as?: 'div' | 'article' | 'section' | 'li'
}

const pad = { none: '', sm: 'p-3', md: 'p-5', lg: 'p-7' }

export default function Card({ interactive, padding = 'md', as: Tag = 'div', className, ...rest }: Props) {
  const El = Tag as 'div'
  return (
    <El
      className={cn(
        // Fundal ușor transparent cu blur (ca antetul), colț rounded-card, apare discret la derulare.
        'reveal rounded-card bg-surface text-ink ring-1 ring-line ring-inset backdrop-blur-md',
        interactive && 'transition-colors duration-200 ease-soft hover:bg-subtle hover:ring-line-strong',
        pad[padding],
        className,
      )}
      {...rest}
    />
  )
}
