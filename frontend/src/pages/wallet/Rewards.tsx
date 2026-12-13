// Owner: Alex. Task: docs/team/alex.md, secțiunea „WAVEZ” (P1: 6, P2: 7, P3: 11). Contract: docs/API_CONTRACT.md, „Puncte, recompense și abonamente”.
// Puncte și recompense: soldul de puncte, cum câștigi puncte, codul de recomandare. Fără niveluri afișate (cerut de Alex, 12 dec.).
import FanOnly from '../../components/wallet/FanOnly'
import { Check, Copy, DoorOpen, Flame, Gift, Heart, MapPin, ShoppingBag, Sparkles, Store, Users, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { claimReferral, getPoints, getRewards } from '../../api/client'
import type { PointsSummary, Reward } from '../../api/types'
import { Button, Card, ErrorState, Input, PageSpinner } from '../../components/ui'
import DemoNotice from '../../components/wallet/DemoNotice'
import LoginPrompt from '../../components/wallet/LoginPrompt'
import PointsHistory from '../../components/wallet/PointsHistory'
import RewardsList from '../../components/wallet/RewardsList'
import VouchersList from '../../components/wallet/VouchersList'
import { isNotReady, isUnauthorized, messageOf } from '../../components/wallet/backend'
import { demoClaimReferral, demoPoints } from '../../components/wallet/demo'
import { useAuth } from '../../state/AuthContext'

// Regulile punctelor (Ayan, 13 dec); valorile sunt aceleași ca în backend/app/core/points.py
const EARN: { icon: LucideIcon; label: string; points: string }[] = [
  { icon: Users, label: 'Aduci un prieten cu codul tău', points: '+100' },
  { icon: Heart, label: 'Te abonezi la un artist', points: '+2' },
  { icon: Flame, label: 'Un clip postat cu #wavez ajunge viral', points: 'până la +500' },
  { icon: MapPin, label: 'Votezi „Vreau concert aici”', points: '+5' },
  { icon: ShoppingBag, label: 'Plătești o comandă', points: '1 / 1 leu' },
  { icon: Store, label: 'Plătești la un stand (portofel sau brățară)', points: '1 / 1 leu' },
]

const fmt = (n: number) => n.toLocaleString('ro-RO')

function RewardsContent() {
  const { user, loading: authLoading } = useAuth()
  const [status, setStatus] = useState<'loading' | 'ready' | 'guest' | 'error'>('loading')
  const [points, setPoints] = useState<PointsSummary | null>(null)
  /** cerute în paralel cu punctele; null = n-au putut fi încărcate */
  const [rewards, setRewards] = useState<Reward[] | null>(null)
  const [demo, setDemo] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [copied, setCopied] = useState(false)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | undefined>()
  const [codeOk, setCodeOk] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** crește după o recompensă luată, ca „Voucherele mele” să se reîncarce */
  const [redeemed, setRedeemed] = useState(0)
  const userId = user?.id ?? null

  const load = useCallback(async () => {
    if (userId === null) return // vizitator: starea se deduce la randare
    try {
      const [p, r] = await Promise.all([getPoints(), getRewards().catch(() => null)])
      setPoints(p)
      setRewards(r)
      setDemo(false)
      setStatus('ready')
    } catch (e) {
      if (isNotReady(e)) {
        setPoints(demoPoints())
        setDemo(true)
        setStatus('ready')
      } else if (isUnauthorized(e)) setStatus('guest')
      else {
        setError(e)
        setStatus('error')
      }
    }
  }, [userId])

  useEffect(() => {
    if (!authLoading) void load()
  }, [authLoading, load])

  const view = !authLoading && userId === null ? 'guest' : status
  if (view === 'loading') return <PageSpinner label="Încărcăm punctele…" />

  const shell = (children: ReactNode) => (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="mb-6 text-4xl text-ink sm:text-5xl">Puncte și recompense</h1>
      {children}
    </section>
  )
  if (view === 'guest')
    return shell(
      <div className="space-y-6">
        <LoginPrompt what="punctele" next="/puncte" />
        <GuestReferral />
      </div>,
    )
  if (view === 'error' || !points) return shell(<ErrorState error={error} onRetry={() => void load()} />)


  const copy = async () => {
    try {
      await navigator.clipboard.writeText(points.referral_code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      /* fără clipboard: codul rămâne vizibil pe ecran */
    }
  }

  const onClaim = async (e: FormEvent) => {
    e.preventDefault()
    const c = code.trim()
    setCodeError(undefined)
    setCodeOk(null)
    if (!c) return setCodeError('Scrie codul primit de la prieten.')
    setBusy(true)
    try {
      const before = points.balance
      const next = demo ? demoClaimReferral(c) : await claimReferral(c)
      setPoints(next)
      setCode('')
      setCodeOk(`Gata! Ai primit ${fmt(next.balance - before)} puncte, iar prietenul tău la fel.`)
    } catch (err) {
      setCodeError(messageOf(err, 'Codul nu a putut fi folosit.'))
    } finally {
      setBusy(false)
    }
  }

  return shell(
    <>
      {demo && <DemoNotice />}

      <div className="bg-waves mb-6 rounded-3xl p-6 ring-1 ring-inset ring-line-strong sm:p-8">
        <p className="text-sm font-semibold text-primary">Punctele tale</p>
        <p className="mt-1 flex items-baseline gap-2 text-ink">
          <span className="text-5xl font-extrabold tabular-nums sm:text-6xl">{fmt(points.balance)}</span>
          <span className="text-muted">puncte</span>
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card as="section" aria-labelledby="earn-h">
          <h2 id="earn-h" className="mb-4 flex items-center gap-2 text-2xl text-ink">
            <Sparkles className="size-5 text-primary" aria-hidden /> Cum câștigi puncte
          </h2>
          <ul className="space-y-3">
            {/* intrarea în festival: o dată pe zi, numărată din scanările brățării la poarta din hardware/ */}
            <li className="flex items-center gap-3 text-sm">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-primary">
                <DoorOpen className="size-4" aria-hidden />
              </span>
              <span className="flex-1 text-ink">
                Intri la festival (scanare la poartă), o dată pe zi
                {points.gate_entries != null && (
                  <span className="block text-[13px] text-muted">
                    {points.gate_entries
                      ? `Ai intrat de ${points.gate_entries} ${points.gate_entries === 1 ? 'dată' : 'ori'}, în ${points.gate_days ?? 1} ${(points.gate_days ?? 1) === 1 ? 'zi' : 'zile'}`
                      : 'Încă nu ai intrat la festival'}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-bold tabular-nums text-price">+100 / zi</span>
            </li>
            {EARN.map(({ icon: Icon, label, points: pts }) => (
              <li key={label} className="flex items-center gap-3 text-sm">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-primary">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="flex-1 text-ink">{label}</span>
                <span className="shrink-0 font-bold tabular-nums text-price">{pts}</span>
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-6">
          <Card as="section" aria-labelledby="ref-h">
            <h2 id="ref-h" className="mb-1 flex items-center gap-2 text-2xl text-ink">
              <Gift className="size-5 text-primary" aria-hidden /> Adu un prieten
            </h2>
            <p className="mb-4 text-sm text-muted">Dă-i codul tău. Când îl folosește, primiți amândoi câte 100 de puncte.</p>
            <div className="flex items-center gap-2 rounded-2xl bg-raised p-2 pl-4 ring-1 ring-inset ring-line-strong">
              <span className="flex-1 text-xl font-bold text-ink">{points.referral_code}</span>
              <Button variant="secondary" size="sm" onClick={copy} icon={copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}>
                {copied ? 'Copiat' : 'Copiază'}
              </Button>
            </div>
            <span className="sr-only" aria-live="polite">
              {copied ? 'Codul a fost copiat' : ''}
            </span>
          </Card>

          <Card as="section" aria-labelledby="claim-h">
            <h2 id="claim-h" className="mb-1 text-2xl text-ink">
              Ai un cod de la un prieten?
            </h2>
            <p className="mb-4 text-sm text-muted">Merge o singură dată pe cont.</p>
            <form onSubmit={onClaim} noValidate className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Input label="Codul prietenului" hideLabel value={code} onChange={(e) => setCode(e.target.value)} placeholder="ex. ANA-4F9" autoComplete="off" error={codeError} className=" placeholder:normal-case" />
              </div>
              <Button type="submit" loading={busy} disabled={!code.trim()}>
                Folosește
              </Button>
            </form>
            {codeOk && (
              <p role="status" className="mt-3 rounded-2xl bg-success-soft px-4 py-2 text-sm font-medium text-success">
                {codeOk}
              </p>
            )}
          </Card>

          {/* clipurile virale: singurele clipuri care dau puncte (core/viral.py) */}
          <Card as="section" aria-labelledby="viral-h">
            <h2 id="viral-h" className="mb-1 flex items-center gap-2 text-2xl text-ink">
              <Flame className="size-5 text-primary" aria-hidden /> Ajungi viral cu #wavez
            </h2>
            <p className="mb-4 text-sm text-muted">
              Postează pe TikTok un clip de la concert cu #wavez. Primești 100 de puncte la fiecare 100.000 de vizualizări, până la 500 pe clip.
            </p>
            <Button to="/clipuri-virale" variant="secondary" size="sm" icon={<Flame className="size-4" aria-hidden />}>
              Trimite clipul tău
            </Button>
          </Card>
        </div>
      </div>

      <RewardsList
        points={points}
        live={!demo}
        onRedeemed={(p) => {
          setPoints(p)
          setRedeemed((n) => n + 1)
        }}
        initial={demo ? undefined : rewards}
      />
      {!demo && <VouchersList reloadKey={redeemed} />}
      <PointsHistory history={points.history} />
    </>,
  )
}

/** Organizatorul și artistul nu cumpără și nu au portofel: văd în loc drumul spre uneltele lor. */
export default function Rewards() {
  return (
    <FanOnly>
      <RewardsContent />
    </FanOnly>
  )
}

/** Fără cont: codul primit de la un prieten se păstrează și se folosește singur după crearea contului. */
function GuestReferral() {
  const [code, setCode] = useState('')
  const go = (e: FormEvent) => {
    e.preventDefault()
    if (code.trim()) window.location.assign(`/inregistrare?next=${encodeURIComponent('/puncte')}&cod=${encodeURIComponent(code.trim())}`)
  }
  return (
    <Card as="section" aria-labelledby="guest-ref-h">
      <h2 id="guest-ref-h" className="mb-1 flex items-center gap-2 text-2xl text-ink">
        <Gift className="size-5 text-primary" aria-hidden /> Ai un cod de la un prieten?
      </h2>
      <p className="mb-4 text-sm text-muted">Scrie-l și fă-ți cont: primiți amândoi câte 100 de puncte.</p>
      <form onSubmit={go} className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Input label="Codul prietenului" hideLabel value={code} onChange={(e) => setCode(e.target.value)} placeholder="ex. ANA-4F9" autoComplete="off" />
        </div>
        <Button type="submit" disabled={!code.trim()}>Fă-ți cont</Button>
      </form>
    </Card>
  )
}
