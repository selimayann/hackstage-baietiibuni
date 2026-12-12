// Owner: Robert. Stări de încărcare / gol / eroare / demo, până apar Spinner, EmptyState și ErrorState la Denis.
import { AlertTriangle, FlaskConical, Loader2, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'

export function Loading({ label = 'Se încarcă…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-white/55" role="status">
      <Loader2 className="animate-spin" size={20} /> {label}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/25 py-14 text-center text-white/55">
      <SearchX size={28} />
      <p className="font-medium text-white/80">{title}</p>
      {children}
    </div>
  )
}

export function ErrorView({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-red-200" role="alert">
      <AlertTriangle size={20} /> {message}
    </div>
  )
}

export function DemoNotice({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <p className="mb-4 flex items-center gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
      <FlaskConical size={14} /> Backend-ul nu răspunde încă: afișăm date de test fictive.
    </p>
  )
}
