// Owner: Alex. Issue #243: pentru organizator, cât costă programul de puncte (GET /organizer/points).
// Argumentul că festivalul nu pierde: cât s-a dat înapoi prin vouchere din încasările standurilor.
import { Star } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { getPointsEconomy } from '../../api/client'
import type { PointsEconomy } from '../../api/types'
import { formatRon } from '../checkout/format'
import { Card } from '../ui'
import { messageOf } from './backend'
import { rulesLine } from './pointsRules'

const fmt = (n: number) => n.toLocaleString('ro-RO')

function Stat({ label, value, tone = 'text-ink' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-raised p-3 ring-1 ring-inset ring-line">
      <p className="text-sm text-muted">{label}</p>
      <p className={`text-xl font-extrabold tabular-nums ${tone}`}>{value}</p>
    </div>
  )
}

export default function PointsEconomyCard() {
  const [data, setData] = useState<PointsEconomy | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setData(await getPointsEconomy())
      setError(null)
    } catch (e) {
      setError(messageOf(e, 'Nu am putut încărca programul de puncte.'))
    }
  }, [])

  // cifrele se mișcă la fiecare plată la stand: reîncărcăm la 20 de secunde, ca restul paginii
  useEffect(() => {
    void load()
    const id = window.setInterval(() => void load(), 20000)
    return () => window.clearInterval(id)
  }, [load])

  return (
    <Card as="section" aria-labelledby="points-eco-h" className="mb-6 space-y-4">
      <h2 id="points-eco-h" className="flex items-center gap-2 text-2xl text-ink">
        <Star className="size-5 text-primary" aria-hidden /> Programul de puncte
      </h2>
      {error && !data && (
        <p className="text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="text-sm text-muted">Încărcăm cifrele…</p>}
      {data && (
        <>
          <div className="rounded-2xl bg-raised p-4 ring-1 ring-inset ring-line">
            <p className="text-sm text-muted">Dat înapoi prin vouchere</p>
            <p className="text-3xl font-extrabold tabular-nums text-price">
              {formatRon(data.given_back)}{' '}
              <span className="text-base font-semibold text-muted">
                din {formatRon(data.stand_revenue)} încasați la standuri ({data.given_back_percent.toLocaleString('ro-RO', { maximumFractionDigits: 1 })}%)
              </span>
            </p>
            <p className="mt-1 text-sm text-muted">Recompensele sunt pe produse cu adaos mare, cu plafon în lei, iar voucherele nefolosite expiră: festivalul nu pierde.</p>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">Puncte</h3>
            <div className="grid gap-3 sm:grid-cols-4">
              <Stat label="Date" value={fmt(data.points_issued)} />
              <Stat label="Din care la standuri" value={fmt(data.points_from_stands)} />
              <Stat label="Cheltuite" value={fmt(data.points_spent)} tone="text-success" />
              <Stat label="Rămase la fani" value={fmt(data.points_outstanding)} />
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">Vouchere</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Date" value={fmt(data.vouchers_issued)} />
              <Stat label="Folosite" value={fmt(data.vouchers_used)} tone="text-success" />
              <Stat label="Expirate" value={fmt(data.vouchers_expired)} />
            </div>
          </div>
          <p className="text-sm text-muted">{rulesLine(data.rules)}</p>
        </>
      )}
    </Card>
  )
}
