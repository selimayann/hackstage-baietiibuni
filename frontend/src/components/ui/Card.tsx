// Owner: Denis. Panou cu fundal, bordură și umbră discretă.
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
        'rounded-3xl bg-surface text-ink ring-1 ring-line ring-inset shadow-[var(--shadow-card)]',
        interactive && 'transition hover:-translate-y-0.5 hover:ring-line-strong focus-within:-translate-y-0.5',
        pad[padding],
        className,
      )}
      {...rest}
    />
  )
}
