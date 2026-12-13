// Owner: Ayan. Piesele „live” pentru Clipuri virale (backend: core/viral.py, contract: „Clipuri virale”):
// punctele în așteptare cu numărătoarea până intră în sold, curba views-urilor citite de server la 30 s,
// semnalele de views cumpărate și pornirea clipurilor demo. Pagina (pages/general/ViralClips.tsx, Denis) le pune
// în cardul fiecărui clip și lângă formular.
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Clock, Heart, PlayCircle, TrendingUp, Wallet } from 'lucide-react'
import { ApiError, startViralDemo } from '../../api/client'
import type { ViralClip } from '../../api/types'
import { Button, Card } from '../ui'
import { toast } from '../ui/Toast'

const fmt = (n: number) => n.toLocaleString('ro-RO')

/** Ora de acum, reîmprospătată la o secundă (pentru numărătoare). */
function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return now
}

function left(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h >= 1) return `${h} h ${String(m).padStart(2, '0')} min`
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

/** Curba views-urilor: linia pragului de 20.000 și punctele roșii unde serverul a văzut ceva suspect. */
export function ViralCurve({ clip, minViews = 20_000 }: { clip: ViralClip; minViews?: number }) {
  const h = clip.history
  if (h.length < 2) return null
  const W = 320
  const H = 90
  const t0 = Date.parse(h[0].at)
  const t1 = Math.max(t0 + 1, Date.parse(h[h.length - 1].at))
  const top = Math.max(minViews * 1.25, ...h.map((p) => p.views))
  const x = (at: string) => ((Date.parse(at) - t0) / (t1 - t0)) * W
  const y = (v: number) => H - (v / top) * (H - 6) - 3
  const line = h.map((p) => `${x(p.at).toFixed(1)},${y(p.views).toFixed(1)}`).join(' ')
  const flags = clip.flags.filter((f) => Date.parse(f.at) >= t0)
  const last = h[h.length - 1]
  return (
    <figure className="flex flex-col gap-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-24 w-full overflow-visible"
        role="img"
        aria-label={`Views citite de server: de la ${fmt(h[0].views)} la ${fmt(last.views)}${flags.length ? ', cu un salt suspect' : ''}.`}
      >
        <line x1="0" x2={W} y1={y(minViews)} y2={y(minViews)} className="stroke-line-strong" strokeDasharray="4 4" />
        <text x={W} y={y(minViews) - 4} textAnchor="end" className="fill-muted text-[10px]">
          {fmt(minViews)}: de aici vin puncte
        </text>
        <polyline points={`0,${H} ${line} ${x(last.at).toFixed(1)},${H}`} className="fill-accent/15 stroke-none" />
        <polyline points={line} fill="none" className={flags.length ? 'stroke-danger' : 'stroke-accent'} strokeWidth="2.5" strokeLinejoin="round" />
        {flags.map((f) => {
          const p = h.reduce((a, b) => (Math.abs(Date.parse(b.at) - Date.parse(f.at)) < Math.abs(Date.parse(a.at) - Date.parse(f.at)) ? b : a))
          return <circle key={f.kind + f.at} cx={x(p.at)} cy={y(p.views)} r="5" className="fill-danger stroke-surface" strokeWidth="2" />
        })}
      </svg>
      <figcaption className="text-xs text-muted">Views citite de server la fiecare 30 de secunde</figcaption>
    </figure>
  )
}

/**
 * Punctele clipului: în sold, în așteptare (cu numărătoarea până intră în sold), reacțiile și semnalele.
 * `onDue`: chemat o dată când trece momentul următoarei tranșe, ca pagina să ceară datele din nou.
 */
export function ViralPointsLive({ clip, onDue, minViews }: { clip: ViralClip; onDue?: () => void; minViews?: number }) {
  const now = useNow()
  const due = clip.next_release_at ? Date.parse(clip.next_release_at) : null
  const called = useRef<string | null>(null)
  useEffect(() => {
    if (due != null && now >= due + 1500 && called.current !== clip.next_release_at) {
      called.current = clip.next_release_at
      onDue?.()
    }
  }, [now, due, clip.next_release_at, onDue])
  const open = clip.flags.filter((f) => f.open)
  const hold = clip.hold_seconds >= 7200 ? `${Math.round(clip.hold_seconds / 3600)} de ore` : `${Math.round(clip.hold_seconds / 60)} minute`

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-3 tabular-nums">
        <div className="rounded-2xl bg-success-soft p-3">
          <dt className="flex items-center gap-1.5 text-sm text-muted">
            <Wallet aria-hidden="true" className="size-4" /> În sold
          </dt>
          <dd className="text-2xl text-ink">{fmt(clip.points_released)}</dd>
        </div>
        <div className="rounded-2xl bg-warning-soft p-3">
          <dt className="flex items-center gap-1.5 text-sm text-muted">
            <Clock aria-hidden="true" className="size-4" /> În așteptare
          </dt>
          <dd className="text-2xl text-ink">{fmt(clip.points_pending)}</dd>
          {clip.points_pending > 0 && due != null && (
            <p className="text-xs text-muted" aria-live="off">
              {clip.status === 'approved' ? `intră în sold peste ${left(due - now)}` : 'oprite până decide organizatorul'}
            </p>
          )}
        </div>
      </dl>
      {clip.engagement != null && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Heart aria-hidden="true" className="size-4" /> {fmt(clip.likes ?? 0)} like-uri · {fmt(clip.comments ?? 0)} comentarii · {fmt(clip.shares ?? 0)} share-uri
          </span>
          <span className={clip.engagement < 0.01 ? 'font-semibold text-danger' : ''}>
            {(clip.engagement * 100).toLocaleString('ro-RO', { maximumFractionDigits: 1 })}% reacții față de views
          </span>
        </p>
      )}
      <ViralCurve clip={clip} minViews={minViews} />
      {open.length > 0 && (
        <div role="status" className="flex gap-2 rounded-2xl bg-danger-soft p-3 text-sm text-ink">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
          <div>
            <p className="font-semibold">Views suspecte: un organizator verifică clipul</p>
            <ul className="mt-1 list-disc pl-4">
              {open.map((f) => (
                <li key={f.kind}>{f.text}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {clip.week_capped && <p className="text-sm text-muted">Ai atins plafonul de puncte pe săptămână: restul vine săptămâna viitoare.</p>}
      <p className="text-xs text-muted">
        Punctele stau {hold} în așteptare{clip.demo ? ' (în demo, 3 minute în loc de 72 de ore)' : ''}. Dacă views-urile scad între timp, scad și ele.
      </p>
    </div>
  )
}

/** Doar pe conturile demo (`ViralMe.demo_available`): două clipuri care cresc singure, fără TikTok. */
export function ViralDemoCard({ onStarted }: { onStarted: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const start = async (kind: 'organic' | 'bought') => {
    setBusy(kind)
    try {
      await startViralDemo(kind)
      toast({
        tone: 'success',
        title: kind === 'organic' ? 'Clipul demo crește' : 'Clipul cu views cumpărate a pornit',
        body: kind === 'organic' ? 'Views-urile urcă la fiecare 30 de secunde.' : 'Peste 2 minute primește dintr-odată 185.000 de views fără reacții.',
      })
      onStarted()
    } catch (e) {
      toast({ title: 'Nu a pornit', body: e instanceof ApiError || e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(null)
    }
  }
  return (
    <Card>
      <h2 className="text-2xl text-ink">Încearcă în demo</h2>
      <p className="mt-1 text-sm text-muted">
        Două clipuri fără TikTok, cu views care cresc singure: unul natural și unul cu views cumpărate, ca să vezi cum îl prinde aplicația.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" loading={busy === 'organic'} disabled={!!busy} onClick={() => start('organic')} icon={<TrendingUp className="size-4" />}>
          Clip care crește natural
        </Button>
        <Button type="button" variant="secondary" loading={busy === 'bought'} disabled={!!busy} onClick={() => start('bought')} icon={<PlayCircle className="size-4" />}>
          Clip cu views cumpărate
        </Button>
      </div>
    </Card>
  )
}
