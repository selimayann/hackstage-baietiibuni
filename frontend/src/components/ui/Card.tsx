// Owner: Denis. Panou: un pas de luminozitate peste negru, fără chenar și fără umbră (stilul nou).
import type { HTMLAttributes } from 'react'
import { cn } from './cn'

type Props = HTMLAttributes<HTMLElement> & {
  /** Card întreg clicabil (ex. card de eveniment): adaugă efect la hover. */
  interactive?: boolean
  padding?: 'none' | 'sm' | 'md' | 'lg'
  as?: 'div' | 'article' | 'section' | 'li'
}

const pad = { none: '', sm: 'p-3.5', md: 'p-[22px]', lg: 'p-7' }

export default function Card({ interactive, padding = 'md', as: Tag = 'div', className, ...rest }: Props) {
  const El = Tag as 'div'
  return (
    <El
      className={cn(
        'rounded-[28px] bg-surface text-ink',
        interactive && 'transition-colors duration-150 hover:bg-subtle focus-within:bg-subtle',
        pad[padding],
        className,
      )}
      {...rest}
    />
  )
}
