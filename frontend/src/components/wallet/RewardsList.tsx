// Owner: Alex. Task: docs/team/alex.md, „WAVEZ” P2: 7. Lista de recompense, cu „Ia recompensa” și motivul când nu se poate.
// Recompensele se iau DOAR cu puncte (Ayan, 13 dec): fără bani din portofel. Grupate: la standuri, merch, pentru abonați.
import { Crown, Gift, Lock, Shirt, Store, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getRewards, redeemReward } from '../../api/client'
import type { PointsSummary, Reward } from '../../api/types'
import { Badge, Button, Card, Dialog, Tabs } from '../ui'
import { messageOf } from './backend'

const fmt = (n: number) => n.toLocaleString('ro-RO')
/** „un punct”, „5 puncte”, „120 de puncte” */
const pts = (n: number) =>
  n === 1 ? 'un punct' : n === 0 || (n % 100 >= 1 && n % 100 <= 19) ? `${fmt(n)} puncte` : `${fmt(n)} de puncte`

type GroupId = 'stands' | 'merch' | 'subs'
const GROUPS: { id: GroupId; title: string; hint: string; icon: LucideIcon }[] = [
  { id: 'stands', title: 'La standuri', hint: 'Vouchere care se aplică singure când plătești cu portofelul sau brățara la standul lor.', icon: Store },
  { id: 'merch', title: 'Merch', hint: 'Le ridici de la Standul de merch, cu contul tău.', icon: Shirt },
  { id: 'subs', title: 'Pentru abonați', hint: 'Experiențe și obiecte semnate, doar pentru cei abonați la un artist.', icon: Crown },
]

const MERCH_STAND = 'Standul de merch'

function groupOf(r: Reward): GroupId {
  if (r.subscribers_only || r.kind === 'meet_greet' || r.kind === 'backstage') return 'subs'
  if (r.kind === 'merch' || r.vendor === MERCH_STAND) return 'merch'
  return 'stands'
}

/** Rândul mic de deasupra titlului: standul (brandul, ca text) sau de unde o ridici. */
function eyebrow(r: Reward): string {
  if (r.vendor) return r.vendor
  if (r.kind === 'meet_greet' || r.kind === 'backstage') return 'Experiență'
  return MERCH_STAND
}

type Props = {
  points: PointsSummary
  /** false = punctele vin din datele de probă, deci nu încercăm să cheltuim pe server */
  live: boolean
  onRedeemed: (p: PointsSummary) => void
  /** lista cerută deja de pagină, în paralel cu punctele; `undefined` = o cerem aici */
  initial?: Reward[] | null
}

function RewardState({ r, balance, live, onPick }: { r: Reward; balance: number; live: boolean; onPick: () => void }) {
  if (!live) return <p className="text-sm text-muted">Disponibile când serverul e gata.</p>
  if (r.stock_left === 0) return <Badge tone="neutral">Epuizat</Badge>

  const missing = r.cost - balance
  if (missing > 0) {
    const pct = Math.max(0, Math.min(100, Math.round((balance / r.cost) * 100)))
    return (
      <div className="space-y-2">
        <div
          className="h-2 overflow-hidden rounded-full bg-subtle"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={r.cost}
          aria-valuenow={Math.max(0, balance)}
          aria-label={`Puncte strânse pentru „${r.title}”`}
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-warning">Îți mai trebuie {pts(missing)}</span>
          <Button size="sm" variant="secondary" disabled>
            Ia cu {fmt(r.cost)} puncte
          </Button>
        </div>
      </div>
    )
  }

  if (!r.available) {
    return r.subscribers_only ? (
      <p className="text-sm text-muted">
        <Badge tone="primary">
          <Lock className="size-3" aria-hidden /> Doar pentru abonați
        </Badge>{' '}
        Abonează-te la un artist ca s-o poți lua.
      </p>
    ) : (
      <Badge tone="neutral">Indisponibilă acum</Badge>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-medium text-success">Ai destule puncte</span>
      <Button size="sm" onClick={onPick}>
        Ia cu {fmt(r.cost)} puncte
      </Button>
    </div>
  )
}

function RewardCard({ r, balance, live, onPick }: { r: Reward; balance: number; live: boolean; onPick: () => void }) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl bg-raised p-4 ring-1 ring-inset ring-line">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold tracking-wide text-primary uppercase">
            <span className="truncate">{eyebrow(r)}</span>
            {r.subscribers_only && (
              <span className="inline-flex items-center gap-1 text-muted normal-case">
                <Lock className="size-3" aria-hidden /> abonați
              </span>
            )}
          </p>
          <h4 className="mt-1 leading-snug font-semibold text-ink">{r.title}</h4>
          <p className="mt-0.5 text-sm text-muted">{r.description}</p>
        </div>
        <p className="shrink-0 text-right leading-none">
          <span className="block text-xl font-extrabold tabular-nums text-price">{fmt(r.cost)}</span>
          <span className="text-xs text-muted">puncte</span>
        </p>
      </div>
      {r.stock_left != null && r.stock_left > 0 && r.stock_left <= 25 && <p className="-mt-1 text-xs text-muted">Mai sunt {r.stock_left}</p>}
      <div className="mt-auto">
        <RewardState r={r} balance={balance} live={live} onPick={onPick} />
      </div>
    </li>
  )
}

export default function RewardsList({ points, live, onRedeemed, initial }: Props) {
  const [rewards, setRewards] = useState<Reward[] | null>(initial ?? null)
  const [failed, setFailed] = useState(initial === null)
  const [pick, setPick] = useState<Reward | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [tab, setTab] = useState<'all' | GroupId>('all')

  const load = useCallback(async () => {
    try {
      setRewards(await getRewards())
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    if (initial === undefined) void load()
    // `initial` vine o singură dată, la montare
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])

  const grouped = useMemo(() => {
    const out: Record<GroupId, Reward[]> = { stands: [], merch: [], subs: [] }
    for (const r of rewards ?? []) out[groupOf(r)].push(r)
    for (const list of Object.values(out)) list.sort((a, b) => a.cost - b.cost)
    return out
  }, [rewards])
  const hasPartner = (rewards ?? []).some((r) => r.partner)

  const open = (r: Reward) => {
    setError(null)
    setDone(null)
    setPick(r)
  }

  const redeem = async () => {
    if (!pick) return
    setBusy(true)
    setError(null)
    try {
      const next = await redeemReward(pick.id)
      onRedeemed(next)
      const paid = next.paid?.points ?? pick.cost
      setDone(
        pick.vendor
          ? `Ai luat „${pick.title}” cu ${pts(paid)}. Se aplică singur la ${pick.vendor}, la următoarea plată cu portofelul sau brățara.`
          : `Ai luat „${pick.title}” cu ${pts(paid)}. Îl ridici de la ${MERCH_STAND}, cu contul tău.`,
      )
      setPick(null)
      void load()
    } catch (e) {
      setError(messageOf(e, 'Recompensa nu a putut fi luată.'))
    } finally {
      setBusy(false)
    }
  }

  const visible = GROUPS.filter((g) => (tab === 'all' || tab === g.id) && grouped[g.id].length > 0)

  return (
    <Card as="section" aria-labelledby="rewards-h" className="mt-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="rewards-h" className="flex items-center gap-2 text-2xl text-ink">
            <Gift className="size-5 text-primary" aria-hidden /> Recompense
          </h2>
          <p className="mt-1 text-sm text-muted">Se iau doar cu puncte, niciodată cu bani.</p>
        </div>
        <p className="text-sm text-muted">
          Ai <strong className="tabular-nums text-ink">{fmt(points.balance)}</strong> puncte
        </p>
      </div>

      {done && (
        <p role="status" className="mb-4 rounded-2xl bg-success-soft px-4 py-2 text-sm font-medium text-success">
          {done}
        </p>
      )}

      {failed ? (
        <p className="text-sm text-muted">Recompensele nu se pot încărca acum. Încearcă din nou peste câteva minute.</p>
      ) : rewards === null ? (
        <p className="text-sm text-muted">Încărcăm recompensele…</p>
      ) : rewards.length === 0 ? (
        <p className="text-sm text-muted">Nu sunt recompense deocamdată.</p>
      ) : (
        <>
          <Tabs
            label="Felurile de recompense"
            value={tab}
            onChange={(id) => setTab(id as 'all' | GroupId)}
            tabs={[
              { id: 'all', label: `Toate (${rewards.length})` },
              ...GROUPS.filter((g) => grouped[g.id].length > 0).map((g) => ({ id: g.id, label: `${g.title} (${grouped[g.id].length})` })),
            ]}
          >
            <div className="mt-5 space-y-8">
              {visible.map((g) => (
                <section key={g.id} aria-labelledby={`rw-${g.id}`}>
                  <h3 id={`rw-${g.id}`} className="flex items-center gap-2 text-lg font-semibold text-ink">
                    <g.icon className="size-4 text-primary" aria-hidden /> {g.title}
                  </h3>
                  <p className="mb-3 text-sm text-muted">{g.hint}</p>
                  {g.id === 'stands' && hasPartner && (
                    <p className="mb-3 rounded-2xl bg-subtle px-3 py-2 text-xs text-muted">
                      Ofertele de la standurile brandurilor (Taco Bell, KFC, Domino's și celelalte) sunt de demo, nu oferte reale ale brandurilor.
                    </p>
                  )}
                  <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {grouped[g.id].map((r) => (
                      <RewardCard key={r.id} r={r} balance={points.balance} live={live} onPick={() => open(r)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </Tabs>
        </>
      )}

      <Dialog
        open={pick !== null}
        onClose={() => setPick(null)}
        title={pick ? `Iei „${pick.title}”?` : ''}
        description={pick ? `Costă ${pts(pick.cost)}. Îți rămân ${pts(points.balance - pick.cost)}.` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPick(null)}>
              Nu acum
            </Button>
            <Button loading={busy} onClick={redeem}>
              Da, o iau
            </Button>
          </>
        }
      >
        {pick?.vendor && (
          <p className="text-sm text-muted">
            Primești un voucher pentru {pick.vendor}. Nu trebuie să arăți nimic: se aplică singur la plata cu portofelul sau brățara
            {points.rules?.voucher_days ? ` și e valabil ${points.rules.voucher_days} zile` : ''}.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-2xl bg-danger-soft px-4 py-2 text-sm font-medium text-danger">
            {error}
          </p>
        )}
      </Dialog>
    </Card>
  )
}
