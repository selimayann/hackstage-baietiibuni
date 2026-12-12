// Owner: Robert. Stările paginilor de descoperire, construite pe componentele UI ale lui Denis.
import { FlaskConical } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState, ErrorState, PageSpinner } from '../ui'

export const Loading = ({ label }: { label?: string } = {}) => <PageSpinner label={label} />

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <EmptyState title={title} action={children} />
}

export function ErrorView({ message }: { message: string }) {
  return <ErrorState description={message} onRetry={() => window.location.reload()} />
}

export function DemoNotice({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <p className="mb-6 flex items-center gap-2 rounded-xl bg-warning-soft px-4 py-2 text-sm text-warning">
      <FlaskConical size={14} aria-hidden="true" /> Backend-ul nu răspunde încă: afișăm date de test fictive.
    </p>
  )
}
