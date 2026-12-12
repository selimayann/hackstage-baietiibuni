import { Link } from 'react-router-dom'

export type BookingResult = { ok: true; warnings: string[] } | { ok: false; message: string }

/** Rezultatul adăugării în coș, cu avertismentele de program venite de la backend. */
export default function AddedNotice({ result }: { result: BookingResult | null }) {
  return (
    <div aria-live="polite">
      {result?.ok && (
        <div className="mt-3 rounded-lg bg-emerald-100 p-3 text-emerald-950">
          <p>
            Am adăugat în coș. <Link to="/cos" className="font-semibold underline">Vezi coșul</Link>
          </p>
          {result.warnings.map((w) => <p key={w} className="mt-1 font-medium">{w}</p>)}
        </div>
      )}
      {result && !result.ok && <p className="mt-3 rounded-lg bg-red-100 p-3 text-red-950">{result.message}</p>}
    </div>
  )
}
