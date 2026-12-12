// Owner: Denis. Buton unic pentru toată aplicația. Cu `to` devine link de router, arătând identic.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from './cn'
import Spinner from './Spinner'

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors active:scale-[0.98] ' +
  'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 select-none'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  /** Sinonim pentru primary (auriu), păstrat pentru codul existent. */
  accent: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'bg-transparent text-ink ring-1 ring-line-strong ring-inset hover:bg-subtle',
  ghost: 'text-ink hover:bg-subtle',
  danger: 'bg-danger text-canvas hover:opacity-90',
}

// Toate mărimile au minim 44px înălțime sau 24px cu spațiu (WCAG 2.5.8 țintă minimă).
const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3.5 text-sm',
  md: 'min-h-11 px-5 text-[0.9375rem]',
  lg: 'min-h-12 px-6 text-base',
}

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra?: string) {
  return cn(base, variants[variant], sizes[size], extra)
}

type Common = {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Arată un spinner și blochează butonul. */
  loading?: boolean
  icon?: ReactNode
  fullWidth?: boolean
}

type AsButton = Common & ButtonHTMLAttributes<HTMLButtonElement> & { to?: undefined }
type AsLink = Common & { to: string; className?: string; children?: ReactNode; 'aria-label'?: string; onClick?: () => void }

export default function Button(props: AsButton | AsLink) {
  const { variant = 'primary', size = 'md', loading, icon, fullWidth, className, children } = props
  const cls = buttonClasses(variant, size, cn(fullWidth && 'w-full', className))
  const content = (
    <>
      {loading ? <Spinner size="sm" label="Se încarcă" /> : icon}
      {children}
    </>
  )

  if (props.to !== undefined) {
    return (
      <Link to={props.to} className={cls} aria-label={props['aria-label']} onClick={props.onClick}>
        {content}
      </Link>
    )
  }

  const { variant: _v, size: _s, loading: _l, icon: _i, fullWidth: _f, className: _c, children: _ch, type, disabled, ...rest } =
    props as AsButton
  return (
    <button type={type ?? 'button'} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  )
}
