import { Link } from 'react-router-dom'

export type BookingResult = { ok: true; warnings: string[] } | { ok: false; message: string }

/** Rezultatul adăugării în coș, cu avertismentele de program venite de la backend. */
export default function AddedNotice({ result }: { result: BookingResult | null }) {
  return (
    <div aria-live="polite">
      {result?.ok && (
        <div className="mt-3 rounded-2xl bg-success-soft p-4">
          <p>
            Am adăugat în coș. <Link to="/cos" className="link">Vezi coșul</Link>
          </p>
          {result.warnings.map((w) => <p key={w} className="mt-1 font-medium text-warning">{w}</p>)}
        </div>
      )}
      {result && !result.ok && <p className="mt-3 rounded-2xl bg-danger-soft p-4 text-danger">{result.message}</p>}
    </div>
  )
}
