// Owner: Robert. Stări de încărcare / gol / eroare / demo, până apar Spinner, EmptyState și ErrorState la Denis.
import { AlertTriangle, FlaskConical, Loader2, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'

export function Loading({ label = 'Se încarcă…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-slate-500" role="status">
      <Loader2 className="animate-spin" size={20} /> {label}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 py-14 text-center text-slate-500">
      <SearchX size={28} />
      <p className="font-medium text-slate-700">{title}</p>
      {children}
    </div>
  )
}

export function ErrorView({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert">
      <AlertTriangle size={20} /> {message}
    </div>
  )
}

export function DemoNotice({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <p className="mb-4 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
      <FlaskConical size={14} /> Backend-ul nu răspunde încă: afișăm date de test fictive.
    </p>
  )
}
