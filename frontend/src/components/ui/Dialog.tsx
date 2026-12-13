// Owner: Denis. Dialog modal pe <dialog> nativ: focus prins înăuntru, Esc închide, fundal inert.
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from './cn'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children?: ReactNode
  /** Butoanele de jos (ex. Anulează / Confirmă). */
  footer?: ReactNode
  /** `sheet`: pe telefon ocupă tot ecranul, pe desktop stă sus, centrat (ex. căutare). */
  size?: 'sm' | 'md' | 'lg' | 'sheet'
}

const widths = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  sheet:
    'max-w-2xl max-sm:m-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:rounded-none sm:mt-[12vh] sm:mb-auto',
}

export default function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  // focusul se întoarce la butonul care a deschis dialogul, și când dialogul dispare din pagină deschis
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      d.showModal()
    } else if (!open && d.open) d.close()
    if (!open) return
    return () => {
      // după ce React termină: dacă dialogul s-a închis sau a dispărut din pagină, focusul se întoarce.
      // (În StrictMode efectul rulează de două ori: atunci dialogul e tot deschis și nu facem nimic.)
      queueMicrotask(() => {
        if (d.isConnected && d.open) return
        const back = opener.current
        opener.current = null
        if (back?.isConnected) back.focus({ preventScroll: true })
      })
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Click pe fundal (în afara cutiei) închide dialogul.
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      className={cn(
        'm-auto w-[calc(100%-2rem)] rounded-3xl bg-raised p-0 text-ink shadow-2xl ring-1 ring-line-strong backdrop:bg-black/70 ',
        widths[size],
      )}
    >
      {open && (
        <div className={cn('flex max-h-[85dvh] flex-col', size === 'sheet' && 'max-sm:h-full max-sm:max-h-none')}>
          <div className="flex items-start justify-between gap-4 border-b border-line p-5">
            <div>
              <h2 id={titleId} className="text-lg font-semibold">
                {title}
              </h2>
              {description && (
                <div id={descId} className="mt-1 text-sm text-muted">
                  {description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Închide"
              className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          {children && <div className="overflow-y-auto p-5">{children}</div>}
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line p-4">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}
