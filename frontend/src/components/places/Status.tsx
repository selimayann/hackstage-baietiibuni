import { errorMessage } from './useLoad'

export function Loading({ label }: { label: string }) {
  return <p role="status" className="py-8 text-slate-600">{label}</p>
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert" className="my-4 rounded-lg border border-red-300 bg-red-50 p-4 text-red-900">
      <p>{errorMessage(error)}</p>
      <button type="button" onClick={onRetry} className="mt-2 font-semibold underline">Încearcă din nou</button>
    </div>
  )
}
