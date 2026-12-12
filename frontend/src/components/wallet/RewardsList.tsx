// Owner: Alex. Task: docs/team/alex.md, „WAVEZ” P2: 7. Lista de recompense, cu „Ia recompensa” și motivul când nu se poate.
import { Crown, Gift, Percent, Shirt, Sparkles, Store, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getRewards, getWallet, redeemReward } from '../../api/client'
import type { PointsSummary, Reward } from '../../api/types'
import { formatRon } from '../checkout/format'
import { Badge, Button, Card, Dialog, type BadgeTone } from '../ui'
import { messageOf } from './backend'

const KIND_ICON: Record<Reward['kind'], LucideIcon> = { merch: Shirt, meet_greet: Sparkles, backstage: Crown, discount: Percent }
const fmt = (n: number) => n.toLocaleString('ro-RO')

/** #263: punctele se folosesc doar în pași de 6 (6 puncte = 1 leu). */
const STEP = 6
const isMixed = (r: Reward) => r.price_lei != null && r.max_points != null
/** Câte puncte poate folosi omul cel mult: maximul produsului, dar nu mai mult decât are, în pași de 6. */
const maxUsable = (r: Reward, balance: number) => {
  const m = Math.min(r.max_points ?? r.cost, balance)
  return m - (m % STEP)
}
/** Cât rămâne de plătit din portofel pentru `p` puncte. */
const cashFor = (r: Reward, p: number) => Math.round(((r.price_lei ?? 0) - p / STEP) * 100) / 100

/** De ce nu poți lua recompensa: serverul spune doar `available: false`, iar noi explicăm pe înțelesul omului. */
function whyNot(r: Reward, balance: number): { text: string; tone: BadgeTone } | null {
  if (r.available) return null
  if (r.stock_left === 0) return { text: 'Epuizat', tone: 'neutral' }
  if (balance < r.cost) return { text: `Îți mai trebuie ${fmt(r.cost - balance)} puncte`, tone: 'warning' }
  if (r.subscribers_only) return { text: 'Doar pentru abonați', tone: 'primary' }
  return { text: 'Indisponibilă acum', tone: 'neutral' }
}

type Props = {
  points: PointsSummary
  /** false = punctele vin din datele de probă, deci nu încercăm să cheltuim pe server */
  live: boolean
  onRedeemed: (p: PointsSummary) => void
  /** lista cerută deja de pagină, în paralel cu punctele; `undefined` = o cerem aici */
  initial?: Reward[] | null
}

export default function RewardsList({ points, live, onRedeemed, initial }: Props) {
  const [rewards, setRewards] = useState<Reward[] | null>(initial ?? null)
  const [failed, setFailed] = useState(initial === null)
  const [pick, setPick] = useState<Reward | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  /** #263: la merch, câte puncte folosește omul (restul din portofel) */
  const [usePoints, setUsePoints] = useState(0)
  /** soldul din portofel, ca să știm dacă ajunge restul; null = nu l-am putut citi */
  const [walletBalance, setWalletBalance] = useState<number | null>(null)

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

  const open = (r: Reward) => {
    setError(null)
    setDone(null)
    setPick(r)
    if (isMixed(r)) {
      setUsePoints(maxUsable(r, points.balance))
      setWalletBalance(null)
      getWallet()
        .then((w) => setWalletBalance(w.balance))
        .catch(() => setWalletBalance(null))
    }
  }

  const redeem = async () => {
    if (!pick) return
    setBusy(true)
    setError(null)
    try {
      const mixed = isMixed(pick)
      const next = await redeemReward(pick.id, mixed ? usePoints : undefined)
      onRedeemed(next)
      setDone(
        mixed
          ? `Ai luat „${pick.title}”: ${fmt(next.paid?.points ?? usePoints)} puncte + ${formatRon(next.paid?.lei ?? cashFor(pick, usePoints))} din portofel. Îl ridici de la standul indicat, cu contul tău.`
          : pick.vendor
          ? `Ai luat „${pick.title}”. Se aplică singur la ${pick.vendor}, la următoarea plată cu portofelul sau brățara.`
          : `Ai luat „${pick.title}”. O găsești la standul indicat, cu contul tău.`,
      )
      setPick(null)
      void load()
    } catch (e) {
      setError(messageOf(e, 'Recompensa nu a putut fi luată.'))
    } finally {
      setBusy(false)
    }
  }

  // #263: starea dialogului pentru merch-ul plătit cu puncte plus bani
  const mixed = pick !== null && isMixed(pick)
  const maxP = pick && mixed ? maxUsable(pick, points.balance) : 0
  const cash = pick && mixed ? cashFor(pick, usePoints) : 0
  const short = mixed && walletBalance !== null && walletBalance < cash

  return (
    <Card as="section" aria-labelledby="rewards-h" className="mt-6">
      <h2 id="rewards-h" className="mb-1 flex items-center gap-2 text-2xl text-ink">
        <Gift className="size-5 text-primary" aria-hidden /> Recompense
      </h2>
      <p className="mb-4 text-sm text-muted">Schimbi punctele pe lucruri pe care nu le găsești la casă.</p>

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
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {rewards.map((r) => {
            const Icon = KIND_ICON[r.kind] ?? Gift
            const why = live ? whyNot(r, points.balance) : { text: 'Disponibile când serverul e gata', tone: 'neutral' as BadgeTone }
            return (
              <li key={r.id} className="flex flex-col gap-3 rounded-2xl bg-raised p-4 ring-1 ring-inset ring-line">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-subtle text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{r.title}</span>
                    <span className="block text-sm text-muted">{r.description}</span>
                    {r.vendor && (
                      <span className="mt-1 flex items-center gap-1 text-xs font-medium text-primary">
                        <Store className="size-3.5" aria-hidden /> Se aplică singur la {r.vendor}
                      </span>
                    )}
                  </span>
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  {isMixed(r) ? (
                    <span className="text-sm text-ink">
                      <strong className="tabular-nums text-price">{formatRon(r.price_lei!)}</strong> sau până la{' '}
                      <strong className="tabular-nums text-price">{fmt(r.max_points!)} puncte</strong> + {formatRon(r.min_cash_lei ?? 0)}
                    </span>
                  ) : (
                    <span className="font-bold tabular-nums text-price">{fmt(r.cost)} puncte</span>
                  )}
                  {r.stock_left != null && r.stock_left > 0 && <span className="text-xs text-muted">· mai sunt {r.stock_left}</span>}
                  <span className="flex-1" />
                  {why ? (
                    <Badge tone={why.tone}>{why.text}</Badge>
                  ) : (
                    <Button size="sm" onClick={() => open(r)}>
                      Ia recompensa
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Dialog
        open={pick !== null}
        onClose={() => setPick(null)}
        title={pick ? `Iei „${pick.title}”?` : ''}
        description={
          pick
            ? mixed
              ? `Costă ${formatRon(pick.price_lei!)}. Alegi câte puncte folosești; restul se ia din portofel.`
              : `Costă ${fmt(pick.cost)} puncte. Îți rămân ${fmt(points.balance - pick.cost)}.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPick(null)}>
              Nu acum
            </Button>
            <Button loading={busy} disabled={short} onClick={redeem}>
              Da, o iau
            </Button>
          </>
        }
      >
        {pick && mixed && (
          <div className="space-y-3">
            <label htmlFor="reward-points" className="block text-sm font-medium text-ink">
              Puncte folosite
            </label>
            <input
              id="reward-points"
              type="range"
              min={0}
              max={maxP}
              step={STEP}
              value={usePoints}
              disabled={maxP === 0}
              onChange={(e) => setUsePoints(Number(e.target.value))}
              aria-valuetext={`${fmt(usePoints)} puncte și ${formatRon(cash)} din portofel`}
              className="w-full accent-[var(--color-primary)]"
            />
            <p className="text-lg text-ink" aria-live="polite">
              <strong className="tabular-nums text-price">{fmt(usePoints)} puncte</strong> + <strong className="tabular-nums text-price">{formatRon(cash)}</strong> din portofel
            </p>
            <p className="text-xs text-muted">
              Ai {fmt(points.balance)} puncte. Poți folosi cel mult {fmt(pick.max_points!)}, din 6 în 6 (6 puncte = 1 leu). Cel puțin {formatRon(pick.min_cash_lei ?? 0)} se plătesc în
              bani, ca festivalul să nu iasă în pierdere.
            </p>
            {walletBalance !== null && (
              <p className={short ? 'text-sm font-medium text-danger' : 'text-sm text-muted'}>
                În portofel ai {formatRon(walletBalance)}.
                {short && (
                  <>
                    {' '}
                    Nu ajung pentru restul de {formatRon(cash)}.{' '}
                    <Link to="/portofel" className="font-semibold underline">
                      Încarcă portofelul
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-2xl bg-danger-soft px-4 py-2 text-sm font-medium text-danger">
            {error}
            {/* 409: banii din portofel nu ajung; serverul o spune în mesaj */}
            {mixed && /portofel/i.test(error) && (
              <>
                {' '}
                <Link to="/portofel" className="underline">
                  Încarcă portofelul
                </Link>
              </>
            )}
          </p>
        )}
      </Dialog>
    </Card>
  )
}
