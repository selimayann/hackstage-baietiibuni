// Owner: Denis. Mesaje scurte pe ecran („Adăugat în coș”, „Andrei a intrat în festival”).
// Oricine poate apela toast({...}) din orice componentă; <Toaster /> e montat o singură dată, în Layout.
import { useEffect, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CheckCircle2, X } from 'lucide-react'
import { cn } from './cn'

export type ToastTone = 'success' | 'info'

export interface ToastInput {
  title: string
  body?: string
  /** link opțional, de exemplu { to: '/cos', label: 'Vezi coșul' } */
  action?: { to: string; label: string }
  tone?: ToastTone
  /** milisecunde; implicit 5000 */
  duration?: number
}

interface ToastItem extends ToastInput {
  id: number
}

let items: ToastItem[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(t: ToastInput) {
  // Cel mult 3 deodată: cel mai vechi pleacă primul.
  items = [...items, { ...t, id: nextId++ }].slice(-3)
  emit()
}

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id)
  emit()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const snapshot = () => items

function ToastCard({ t }: { t: ToastItem }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismissToast(t.id), t.duration ?? 5000)
    return () => window.clearTimeout(timer)
  }, [t.id, t.duration])

  const Icon = t.tone === 'success' ? CheckCircle2 : Bell
  return (
    <li className="toast pointer-events-auto flex w-full items-start gap-3 rounded-card bg-raised p-4 shadow-card ring-1 ring-line-strong">
      <Icon aria-hidden="true" className={cn('mt-0.5 size-5 shrink-0', t.tone === 'success' ? 'text-success' : 'text-primary')} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">{t.title}</p>
        {t.body && <p className="mt-0.5 text-sm text-muted">{t.body}</p>}
        {t.action && (
          <Link to={t.action.to} onClick={() => dismissToast(t.id)} className="link mt-1 inline-block text-sm font-semibold">
            {t.action.label}
          </Link>
        )}
      </div>
      <button
        type="button"
        onClick={() => dismissToast(t.id)}
        aria-label="Închide mesajul"
        className="-m-2 flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  )
}

/** Locul în care apar mesajele. Cititoarele de ecran le anunță (role="status"), fără să mute focusul. */
export function Toaster({ className }: { className?: string }) {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot)
  return (
    <div role="status" aria-live="polite" className={cn('toaster pointer-events-none fixed inset-x-3 z-[60] sm:inset-x-auto sm:right-4 sm:w-96', className)}>
      <ul className="flex flex-col gap-2">
        {list.map((t) => (
          <ToastCard key={t.id} t={t} />
        ))}
      </ul>
    </div>
  )
}
