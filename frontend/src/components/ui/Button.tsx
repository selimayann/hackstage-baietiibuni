// Owner: Denis. Buton unic pentru toată aplicația. Cu `to` devine link de router, arătând identic.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from './cn'
import Spinner from './Spinner'

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[background-color,color,transform] duration-150 active:scale-[0.97] ' +
  'disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 select-none'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  /** Sinonim pentru primary (verdele brățării), păstrat pentru codul existent. */
  accent: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'bg-subtle text-ink hover:bg-line-strong',
  ghost: 'text-ink hover:bg-subtle',
  danger: 'bg-danger-soft text-danger hover:bg-danger hover:text-canvas',
}

// Toate mărimile au minim 44px înălțime sau 24px cu spațiu (WCAG 2.5.8 țintă minimă).
const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-4 text-[14px]',
  md: 'min-h-12 px-6 text-[15px]',
  lg: 'min-h-14 px-8 text-base',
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
