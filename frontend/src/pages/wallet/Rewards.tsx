// Owner: Alex. Task: docs/team/alex.md, secțiunea „WAVEZ” (P1: 6, P2: 7, P3: 11). Contract: docs/API_CONTRACT.md, „Puncte, recompense și abonamente”.
// Puncte și recompense: soldul, nivelul cu bara până la următorul, cum câștigi puncte, codul de recomandare.
import { Check, Copy, DoorOpen, Film, Gift, Heart, MapPin, ShoppingBag, Sparkles, Users, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { claimReferral, getPoints, getRewards } from '../../api/client'
import type { PointsSummary, Reward } from '../../api/types'
import { Button, Card, ErrorState, Input, PageSpinner } from '../../components/ui'
import DemoNotice from '../../components/wallet/DemoNotice'
import LoginPrompt from '../../components/wallet/LoginPrompt'
import PointsHistory from '../../components/wallet/PointsHistory'
import RewardsList from '../../components/wallet/RewardsList'
import { isNotReady, isUnauthorized, messageOf } from '../../components/wallet/backend'
import { demoClaimReferral, demoPoints } from '../../components/wallet/demo'
import { useAuth } from '../../state/AuthContext'

/** Nivelurile din contract: Val (0), Maree (500), Furtună (1500). */
const LEVELS = [
  { name: 'Val', from: 0 },
  { name: 'Maree', from: 500 },
  { name: 'Furtună', from: 1500 },
]

const EARN: { icon: LucideIcon; label: string; points: string }[] = [
  { icon: DoorOpen, label: 'Intri la festival (scanare la poartă)', points: '+100' },
  { icon: Users, label: 'Aduci un prieten cu codul tău', points: '+150' },
  { icon: Heart, label: 'Te abonezi la un artist', points: '+200' },
  { icon: Film, label: 'Îți e aprobat un clip de la concert', points: '+50' },
  { icon: MapPin, label: 'Votezi „Vreau concert aici”', points: '+10' },
  { icon: ShoppingBag, label: 'Plătești o comandă', points: '1 la 10 lei' },
]

const fmt = (n: number) => n.toLocaleString('ro-RO')

function LevelBar({ p }: { p: PointsSummary }) {
  const current = [...LEVELS].reverse().find((l) => p.lifetime >= l.from) ?? LEVELS[0]
  const next = LEVELS.find((l) => l.from > p.lifetime)
  const target = p.next_level_at ?? next?.from ?? null
  const pct = target ? Math.min(100, Math.round(((p.lifetime - current.from) / (target - current.from)) * 100)) : 100
  const nextName = next?.name
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="text-sm text-muted">
          Nivel <strong className="text-lg text-primary">{p.level}</strong>
        </p>
        <p className="text-xs text-muted">{target && nextName ? `${fmt(target - p.lifetime)} puncte până la ${nextName}` : 'Ai atins nivelul maxim'}</p>
      </div>
      <div
        className="h-3 overflow-hidden rounded-full bg-subtle"
        role="progressbar"
        aria-label={nextName ? `Progres până la nivelul ${nextName}` : 'Nivel maxim'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-2 flex justify-between text-xs text-muted">
        {LEVELS.map((l) => (
          <li key={l.name} className={l.name === p.level ? 'font-bold text-ink' : ''}>
            {l.name} · {fmt(l.from)}
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function Rewards() {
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
  if (view === 'guest') return shell(<LoginPrompt what="punctele" next="/puncte" />)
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
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">Punctele tale</p>
        <p className="mb-6 mt-1 flex items-baseline gap-2 text-ink">
          <span className="text-5xl font-extrabold tabular-nums sm:text-6xl">{fmt(points.balance)}</span>
          <span className="text-muted">puncte</span>
        </p>
        <LevelBar p={points} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card as="section" aria-labelledby="earn-h">
          <h2 id="earn-h" className="mb-4 flex items-center gap-2 text-2xl text-ink">
            <Sparkles className="size-5 text-primary" aria-hidden /> Cum câștigi puncte
          </h2>
          <ul className="space-y-3">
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
            <p className="mb-4 text-sm text-muted">Dă-i codul tău. Când îl folosește, primiți amândoi câte 150 de puncte.</p>
            <div className="flex items-center gap-2 rounded-2xl bg-raised p-2 pl-4 ring-1 ring-inset ring-line-strong">
              <span className="flex-1 font-mono text-xl font-bold tracking-widest text-ink">{points.referral_code}</span>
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
                <Input label="Codul prietenului" hideLabel value={code} onChange={(e) => setCode(e.target.value)} placeholder="ex. ANA-4F9" autoComplete="off" error={codeError} className="uppercase placeholder:normal-case" />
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
        </div>
      </div>

      <RewardsList points={points} live={!demo} onRedeemed={setPoints} initial={demo ? undefined : rewards} />
      <PointsHistory history={points.history} />
    </>,
  )
}
