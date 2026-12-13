// Owner: Denis. Tab-uri accesibile (WAI-ARIA): săgețile stânga/dreapta, Home și End mută focusul.
// Lista se derulează pe orizontală când nu încap tab-urile, fără bară vizibilă (linia tab-ului activ iese 1 px în jos
// și, fără overflow-y-hidden, browserul afișa o bară verticală în dreapta).
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from './cn'

export type TabItem = { id: string; label: ReactNode; disabled?: boolean }

type Props = {
  tabs: TabItem[]
  /** Tab-ul activ (controlat). */
  value: string
  onChange: (id: string) => void
  /** Eticheta listei, pentru cititoarele de ecran (ex. „Zilele festivalului”). */
  label: string
  /** Conținutul tab-ului activ. */
  children?: ReactNode
  className?: string
}

export default function Tabs({ tabs, value, onChange, label, children, className }: Props) {
  const base = useId()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const enabled = tabs.filter((t) => !t.disabled)

  function onKeyDown(e: KeyboardEvent) {
    const i = enabled.findIndex((t) => t.id === value)
    let next: TabItem | undefined
    if (e.key === 'ArrowRight') next = enabled[(i + 1) % enabled.length]
    else if (e.key === 'ArrowLeft') next = enabled[(i - 1 + enabled.length) % enabled.length]
    else if (e.key === 'Home') next = enabled[0]
    else if (e.key === 'End') next = enabled[enabled.length - 1]
    if (!next) return
    e.preventDefault()
    onChange(next.id)
    refs.current[next.id]?.focus()
  }

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => {
          const selected = t.id === value
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel`}
              tabIndex={selected ? 0 : -1}
              disabled={t.disabled}
              onClick={() => onChange(t.id)}
              className={cn(
                '-mb-px min-h-11 shrink-0 border-b-2 px-4 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-40',
                selected ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
              )}
            >
              {t.label}
            </button>
          )
        })}
      </div>
      {children !== undefined && (
        <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${value}`} tabIndex={0} className="pt-4">
          {children}
        </div>
      )}
    </div>
  )
}
