// Owner: Alex. Task: docs/team/alex.md, „WAVEZ” P3: 11. Istoricul punctelor, cu filtre după tip și după sens (câștigate sau cheltuite).
import { DoorOpen, Film, Gift, Heart, History, MapPin, MessageCircle, Shirt, ShoppingBag, Star, Users, type LucideIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import type { PointsEntry, PointsReason } from '../../api/types'
import { formatDateTime } from '../checkout/format'
import { Card, cn } from '../ui'

/** `follow` și `comment` vin din #116 (Ayan), `merch` din #270 (punctele designerului pentru fiecare tricou vândut);
 * până intră în PointsReason (types.ts) le adăugăm aici. */
type Reason = PointsReason | 'follow' | 'comment' | 'merch'

const REASONS: Record<Reason, { label: string; icon: LucideIcon }> = {
  attendance: { label: 'Intrări', icon: DoorOpen },
  referral: { label: 'Prieteni', icon: Users },
  subscription: { label: 'Abonamente', icon: Heart },
  clip: { label: 'Clipuri', icon: Film },
  vote: { label: 'Voturi', icon: MapPin },
  purchase: { label: 'Cumpărături', icon: ShoppingBag },
  reward: { label: 'Recompense', icon: Gift },
  follow: { label: 'Urmăriri', icon: Star },
  comment: { label: 'Comentarii', icon: MessageCircle },
  merch: { label: 'Merch vândut', icon: Shirt },
}

type Direction = 'all' | 'earned' | 'spent'
const DIRECTIONS: { key: Direction; label: string }[] = [
  { key: 'all', label: 'Toate' },
  { key: 'earned', label: 'Câștigate' },
  { key: 'spent', label: 'Cheltuite' },
]

const fmt = (n: number) => n.toLocaleString('ro-RO')

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'min-h-9 rounded-full px-3 text-sm font-semibold ring-1 ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        active ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink ring-line hover:ring-line-strong',
      )}
    >
      {children}
    </button>
  )
}

export default function PointsHistory({ history }: { history: PointsEntry[] }) {
  const [dir, setDir] = useState<Direction>('all')
  const [reason, setReason] = useState<Reason | null>(null)

  /** Doar tipurile care apar în istoric, ca filtrele să nu ducă la liste goale. */
  const present = useMemo(() => (Object.keys(REASONS) as Reason[]).filter((r) => history.some((h) => h.reason === r)), [history])

  const shown = useMemo(
    () =>
      history
        .filter((h) => (dir === 'earned' ? h.amount > 0 : dir === 'spent' ? h.amount < 0 : true))
        .filter((h) => !reason || h.reason === reason)
        .sort((a, b) => b.at.localeCompare(a.at)),
    [history, dir, reason],
  )
  const sum = shown.reduce((s, h) => s + h.amount, 0)

  return (
    <Card as="section" aria-labelledby="hist-h" className="mt-6">
      <h2 id="hist-h" className="mb-4 flex items-center gap-2 text-2xl text-ink">
        <History className="size-5 text-primary" aria-hidden /> Istoricul punctelor
      </h2>

      {history.length === 0 ? (
        <p className="text-sm text-muted">Încă nimic. Primele puncte vin la prima intrare în festival.</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrează după sens">
            {DIRECTIONS.map((d) => (
              <Chip key={d.key} active={dir === d.key} onClick={() => setDir(d.key)}>
                {d.label}
              </Chip>
            ))}
          </div>
          {present.length > 1 && (
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrează după tip">
              <Chip active={reason === null} onClick={() => setReason(null)}>
                Orice tip
              </Chip>
              {present.map((r) => (
                <Chip key={r} active={reason === r} onClick={() => setReason(reason === r ? null : r)}>
                  {REASONS[r].label}
                </Chip>
              ))}
            </div>
          )}

          <p className="mb-2 text-sm text-muted" aria-live="polite">
            {shown.length} {shown.length === 1 ? 'mișcare' : 'mișcări'} · total{' '}
            <strong className={sum < 0 ? 'text-ink' : 'text-success'}>
              {sum > 0 ? '+' : sum < 0 ? '−' : ''}
              {fmt(Math.abs(sum))}
            </strong>{' '}
            puncte
          </p>

          {shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">Nimic pentru filtrele alese.</p>
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((h) => {
                const Icon = REASONS[h.reason as Reason]?.icon ?? Gift
                const plus = h.amount > 0
                return (
                  <li key={h.id} className="flex items-center gap-3 py-3">
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', plus ? 'bg-success-soft text-success' : 'bg-subtle text-muted')}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{h.description}</span>
                      <span className="block text-xs text-muted">
                        {REASONS[h.reason as Reason]?.label ?? h.reason} · {formatDateTime(h.at)}
                      </span>
                    </span>
                    <span className={cn('shrink-0 font-semibold tabular-nums', plus ? 'text-success' : 'text-ink')}>
                      {plus ? '+' : '−'}
                      {fmt(Math.abs(h.amount))}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </Card>
  )
}
