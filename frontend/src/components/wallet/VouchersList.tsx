// Owner: Alex. Issue #243: „Voucherele mele”, luate pe puncte. Se aplică singure la plata la standul lor.
import { Ticket } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getMyVouchers } from '../../api/client'
import type { Voucher } from '../../api/types'
import { formatDateTime, formatRon } from '../checkout/format'
import { Badge, Card } from '../ui'

function Status({ v }: { v: Voucher }) {
  if (v.used_at) return <Badge tone="neutral">Folosit</Badge>
  if (v.expired || !v.usable) return <Badge tone="neutral">Expirat</Badge>
  return <Badge tone="success">Valabil</Badge>
}

/** `reloadKey` se schimbă după ce omul ia o recompensă, ca voucherul nou să apară imediat. */
export default function VouchersList({ reloadKey }: { reloadKey: number }) {
  const [vouchers, setVouchers] = useState<Voucher[] | null>(null)

  useEffect(() => {
    let live = true
    getMyVouchers()
      .then((v) => live && setVouchers(v))
      .catch(() => live && setVouchers([]))
    return () => {
      live = false
    }
  }, [reloadKey])

  // fără vouchere nu arătăm secțiunea: apare după prima recompensă de la un stand
  if (!vouchers || vouchers.length === 0) return null
  const sorted = [...vouchers].sort((a, b) => Number(b.usable) - Number(a.usable) || b.created_at.localeCompare(a.created_at))

  return (
    <Card as="section" aria-labelledby="vouchers-h" className="mt-6">
      <h2 id="vouchers-h" className="mb-1 flex items-center gap-2 text-2xl text-ink">
        <Ticket className="size-5 text-primary" aria-hidden /> Voucherele mele
      </h2>
      <p className="mb-4 text-sm text-muted">Nu trebuie să arăți nimic: se aplică singure când plătești cu portofelul sau brățara la standul lor.</p>
      <ul className="divide-y divide-line">
        {sorted.map((v) => (
          <li key={v.code} className="flex flex-wrap items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                {v.title} <Status v={v} />
              </p>
              <p className="text-sm text-muted">
                La {v.vendor} ·{' '}
                {v.used_at ? (
                  <>
                    folosit: ai economisit <strong className="tabular-nums text-price">{formatRon(v.saved)}</strong>
                  </>
                ) : v.expired || !v.usable ? (
                  <>a expirat pe {formatDateTime(v.expires_at)}</>
                ) : (
                  <>valabil până pe {formatDateTime(v.expires_at)}</>
                )}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
