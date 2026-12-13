// Owner: Denis (pagina schimbată de Ayan, cu acordul echipei: #334). Clipuri virale pe TikTok: fanul își conectează
// contul de TikTok, iar serverul găsește singur clipurile cu #wavez și le urmărește views-urile (core/tiktok.py).
// Fără cod personal: dovada că e clipul fanului e contul conectat. Linkul rămâne doar ca rezervă, când clipul nu a
// apărut încă singur, și trece tot prin contul conectat.
// 100 de puncte la 100.000 de views, de la 20.000; punctele stau 72 de ore în așteptare.
// Organizatorul vede aici clipurile nesigure, cele cu views suspecte și cât a costat programul.
// Contract: docs/API_CONTRACT.md, „Clipuri virale”.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, ChevronDown, Copy, Film, Link2, LogOut, RefreshCw, Search, ShieldCheck, Sparkles, X } from 'lucide-react'
import {
  ApiError,
  connectTikTok,
  decideViralClip,
  disconnectTikTok,
  getMyViral,
  getViralQueue,
  refreshViralClip,
  submitViralClip,
  syncTikTok,
} from '../../api/client'
import type { ViralClip, ViralMe } from '../../api/types'
import { ViralCurve, ViralDemoCard, ViralPointsLive } from '../../components/account/ViralLive'
import { usePoll } from '../../components/family/usePoll'
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, PageSpinner } from '../../components/ui'
import type { BadgeTone } from '../../components/ui'
import { toast } from '../../components/ui/Toast'
import { useAuth } from '../../state/AuthContext'

const fmt = (n: number) => n.toLocaleString('ro-RO')
const message = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'Ceva n-a mers. Încearcă din nou.')

function ago(iso: string | null) {
  if (!iso) return 'încă nu'
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000)
  if (min < 1) return 'acum'
  if (min < 60) return `acum ${min} min`
  return `acum ${Math.round(min / 60)} h`
}

const STATUS: Record<ViralClip['status'], { label: string; tone: BadgeTone }> = {
  approved: { label: 'Aprobat', tone: 'success' },
  review: { label: 'Se verifică', tone: 'warning' },
  rejected: { label: 'Refuzat', tone: 'danger' },
}

const SOURCE: Record<string, string> = {
  tiktok_api: 'găsit în contul tău',
  link: 'trimis cu linkul',
}

function HashtagCard({ text, note }: { text: string; note: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-sm text-muted">Scrie asta în descrierea clipului de pe TikTok</p>
        <p className="mt-1 font-display text-3xl text-ink tabular-nums">{text}</p>
        <p className="mt-1 text-sm text-muted">{note}</p>
      </div>
      <Button
        type="button"
        variant="secondary"
        icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        onClick={async () => {
          try {
            if (!navigator.clipboard) throw new Error('fără clipboard')
            await navigator.clipboard.writeText(text)
            setCopied(true)
            window.setTimeout(() => setCopied(false), 2000)
          } catch {
            toast({ title: 'Nu am putut copia', body: `Scrie de mână: ${text}` })
          }
        }}
      >
        {copied ? 'Copiat' : 'Copiază'}
      </Button>
    </Card>
  )
}

/** Contul de TikTok: butonul de conectare, sau contul legat cu „Caută clipuri noi” și „Deconectează”. */
function TikTokCard({ tiktok, onChanged }: { tiktok: ViralMe['tiktok']; onChanged: () => void }) {
  const [busy, setBusy] = useState<'connect' | 'sync' | 'off' | null>(null)
  const acc = tiktok.account

  if (!tiktok.configured) {
    return (
      <Card>
        <h2 className="text-2xl text-ink">Contul de TikTok</h2>
        <p className="mt-2 text-sm text-muted">
          Conectarea cu TikTok nu e pornită încă pe server. Până atunci, trimite clipul cu linkul, mai jos.
        </p>
      </Card>
    )
  }

  if (!acc) {
    return (
      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="text-2xl text-ink">Conectează-ți contul de TikTok</h2>
          <p className="mt-2 text-sm text-muted">
            Îți dai acordul pe TikTok, iar noi găsim singuri clipurile tale cu #wavez și le urmărim views-urile. Fără link și fără captură.
            Nu vedem parola ta și nu postăm nimic în numele tău.
          </p>
        </div>
        <Button
          type="button"
          size="lg"
          className="self-start"
          loading={busy === 'connect'}
          icon={<Link2 className="size-5" />}
          onClick={async () => {
            setBusy('connect')
            try {
              const { url } = await connectTikTok()
              window.location.assign(url)
            } catch (e) {
              toast({ title: 'Nu am putut porni conectarea', body: message(e) })
              setBusy(null)
            }
          }}
        >
          Conectează TikTok
        </Button>
      </Card>
    )
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        {acc.avatar_url ? (
          <img src={acc.avatar_url} alt="" className="size-14 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-full bg-subtle text-xl text-ink">{(acc.display_name || '?')[0]}</span>
        )}
        <div className="min-w-0">
          <p className="text-sm text-muted">TikTok conectat</p>
          <p className="truncate text-xl text-ink">
            {acc.display_name || 'Contul tău'}
            {acc.username && <span className="text-muted"> @{acc.username}</span>}
          </p>
          <p className="text-sm text-muted">Clipurile cu #wavez apar singure. Ultima căutare: {ago(acc.last_sync_at)}.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="secondary"
          loading={busy === 'sync'}
          disabled={!!busy}
          icon={<Search className="size-4" />}
          onClick={async () => {
            setBusy('sync')
            try {
              const r = await syncTikTok()
              toast({
                tone: r.added.length ? 'success' : 'info',
                title: r.added.length ? `Am găsit ${r.added.length} ${r.added.length === 1 ? 'clip nou' : 'clipuri noi'}` : 'Niciun clip nou cu #wavez',
                body: r.added.length ? undefined : 'Pune #wavez în descrierea clipului de pe TikTok. Uneori TikTok îl arată după câteva minute.',
              })
              onChanged()
            } catch (e) {
              toast({ title: 'Nu am putut căuta', body: message(e) })
            } finally {
              setBusy(null)
            }
          }}
        >
          Caută clipuri noi
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!!busy}
          icon={<LogOut className="size-4" />}
          onClick={async () => {
            setBusy('off')
            try {
              await disconnectTikTok()
              toast({ title: 'TikTok deconectat', body: 'Clipurile trimise rămân și primesc puncte mai departe.' })
              onChanged()
            } catch (e) {
              toast({ title: 'Nu am putut deconecta', body: message(e) })
            } finally {
              setBusy(null)
            }
          }}
        >
          Deconectează
        </Button>
      </div>
    </Card>
  )
}

/** Rezerva: clipul trimis cu linkul, când nu a apărut singur. Cu contul conectat trece prin el (doar clipurile tale);
 *  fără TikTok pe server, fiecare clip îl confirmă un organizator. */
function LinkForm({ connected, onSent }: { connected: boolean; onSent: () => void }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(!connected)

  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await submitViralClip(url.trim())
      toast({
        tone: r.status === 'approved' ? 'success' : 'info',
        title:
          r.status === 'approved'
            ? r.points_awarded
              ? `Aprobat: +${r.points_awarded} puncte în așteptare`
              : 'Aprobat'
            : r.status === 'review'
              ? 'Un organizator se uită la clip'
              : 'Clipul nu a primit puncte',
        body: r.ai_reason ?? undefined,
      })
      setUrl('')
      onSent()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="block text-xl text-ink">{connected ? 'Nu-ți vedem clipul?' : 'Trimite clipul cu linkul'}</span>
          <span className="block text-sm text-muted">
            {connected ? 'Lipește linkul și îl luăm direct din contul tău de TikTok.' : 'Un organizator confirmă că e clipul tău.'}
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (url.trim()) void send()
          }}
        >
          <Input
            label="Linkul clipului de pe TikTok"
            type="url"
            inputMode="url"
            placeholder="https://www.tiktok.com/@…/video/…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {/* lățimea textului, nu tot rândul: pe telefon bula lui Helios din dreapta jos nu-l mai acoperă */}
          <Button type="submit" className="self-start" loading={busy} disabled={!url.trim()} icon={<Sparkles className="size-4" />}>
            Verifică și dă-mi punctele
          </Button>
        </form>
      )}
    </Card>
  )
}

function ClipRow({ clip, minViews, onRefreshed }: { clip: ViralClip; minViews: number; onRefreshed: () => void }) {
  const [busy, setBusy] = useState(false)
  const s = STATUS[clip.status]
  const title = clip.caption || clip.url || 'Clip'
  return (
    <Card as="li" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {clip.url ? (
          <a href={clip.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-semibold text-ink underline-offset-4 hover:underline">
            {title}
          </a>
        ) : (
          <p className="min-w-0 flex-1 truncate font-semibold text-ink">{title}</p>
        )}
        <span className="flex items-center gap-2">
          {clip.demo && <Badge tone="accent">Demo</Badge>}
          <Badge tone={s.tone}>{s.label}</Badge>
        </span>
      </div>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[15px] tabular-nums">
        <span>
          <strong className="text-2xl">{clip.views == null ? '—' : fmt(clip.views)}</strong> <span className="text-muted">views</span>
        </span>
        {clip.source && SOURCE[clip.source] && <span className="text-sm text-muted">· {SOURCE[clip.source]}</span>}
        {clip.views != null && clip.views < minViews && clip.status !== 'rejected' && (
          <span className="text-sm text-muted">· punctele încep de la {fmt(minViews)}</span>
        )}
      </p>
      {clip.status !== 'rejected' && <ViralPointsLive clip={clip} onDue={onRefreshed} minViews={minViews} />}
      {clip.ai_reason && !clip.flags.some((f) => f.open) && <p className="text-sm text-muted">{clip.ai_reason}</p>}
      {clip.status === 'approved' && !clip.demo && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          loading={busy}
          icon={<RefreshCw aria-hidden="true" className="size-4" />}
          onClick={async () => {
            setBusy(true)
            try {
              const r = await refreshViralClip(clip.id)
              toast({
                tone: r.points_awarded ? 'success' : 'info',
                title: r.points_awarded ? `+${r.points_awarded} puncte în așteptare` : 'Nimic nou încă',
                body: r.views != null ? `Clipul are ${fmt(r.views)} de views.` : undefined,
              })
              onRefreshed()
            } catch (e) {
              toast({ title: 'Nu am putut vedea views-urile', body: message(e) })
            } finally {
              setBusy(false)
            }
          }}
        >
          Verifică acum
        </Button>
      )}
    </Card>
  )
}

/** Răspunsul de la TikTok după acord: /clipuri-virale?tiktok=conectat | refuzat | eroare(&motiv=…). */
function useTikTokReturn(onConnected: () => void) {
  const [params, setParams] = useSearchParams()
  const status = params.get('tiktok')
  const reason = params.get('motiv')
  useEffect(() => {
    if (!status) return
    if (status === 'conectat') {
      toast({ tone: 'success', title: 'TikTok conectat', body: 'Clipurile tale cu #wavez apar aici singure.' })
      onConnected()
    } else if (status === 'refuzat') {
      toast({ title: 'Nu ai dat acordul pe TikTok', body: 'Poți încerca din nou oricând.' })
    } else {
      toast({ title: 'Nu am putut conecta TikTok', body: reason ?? 'Încearcă din nou peste un minut.' })
    }
    const next = new URLSearchParams(params)
    next.delete('tiktok')
    next.delete('motiv')
    setParams(next, { replace: true })
  }, [status, reason, params, setParams, onConnected])
}

function FanView() {
  const me = usePoll(getMyViral, 30000, ['points'])
  useTikTokReturn(me.reload)

  if (me.loading && !me.data) return <PageSpinner />
  if (!me.data) return <ErrorState description={me.error ?? 'Nu am putut încărca clipurile.'} onRetry={me.reload} />
  const d = me.data
  const connected = !!d.tiktok.account

  return (
    <>
      <PageHeader
        eyebrow="Puncte"
        title="Clipuri virale"
        description={`Postează pe TikTok un clip de la festival cu #wavez. Primești ${d.points_per_step} de puncte la ${fmt(d.views_per_step)} de views, de la ${fmt(d.min_views)} în sus, cel mult ${d.max_points_per_clip} pe clip. Punctele intră în sold după ${d.hold_hours} de ore.`}
      />
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-6">
          <TikTokCard tiktok={d.tiktok} onChanged={me.reload} />
          <HashtagCard
            text={d.hashtag}
            note={connected ? 'Clipurile cu #wavez din contul tău apar aici singure.' : 'Conectează-ți contul ca să le găsim singuri.'}
          />
          {(connected || !d.tiktok.configured) && <LinkForm connected={connected} onSent={me.reload} />}
          {d.demo_available && <ViralDemoCard onStarted={me.reload} />}
        </div>
        <section aria-labelledby="clipurile-mele">
          <h2 id="clipurile-mele" className="mb-4 text-2xl text-ink">
            Clipurile tale
          </h2>
          {d.clips.length ? (
            <ul className="flex flex-col gap-4">
              {d.clips.map((c) => (
                <ClipRow key={c.id} clip={c} minViews={d.min_views} onRefreshed={me.reload} />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<Film className="size-6" />}
              title="Încă niciun clip"
              description={
                connected
                  ? 'Postează pe TikTok un clip de la festival cu #wavez. Apare aici singur, în câteva minute.'
                  : 'Conectează-ți contul de TikTok sau trimite un clip cu linkul.'
              }
            />
          )}
          <p className="mt-6 flex gap-2 text-sm text-muted">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Views-urile, like-urile și descrierea le luăm direct de pe TikTok, la fiecare 30 de secunde, iar un AI se uită la coperta clipului ca să
            vadă dacă e de la festival. Punctele stau {d.hold_hours} de ore în așteptare. Dacă views-urile par cumpărate (multe views, puține
            reacții sau un salt brusc), clipul ajunge la un organizator.
          </p>
        </section>
      </div>
    </>
  )
}

function OrganizerView() {
  const q = usePoll(getViralQueue, 15000, ['points'])
  const [views, setViews] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  if (q.loading && !q.data) return <PageSpinner />
  if (!q.data) return <ErrorState description={q.error ?? 'Nu am putut încărca clipurile.'} onRetry={q.reload} />
  const d = q.data

  const decide = async (c: ViralClip, approve: boolean) => {
    setBusy(c.id)
    try {
      const v = views[c.id] ? Number(views[c.id].replace(/\D/g, '')) : undefined
      const r = await decideViralClip(c.id, approve, v)
      toast({ tone: 'success', title: approve ? `Aprobat${r.points_awarded ? `: +${r.points_awarded} puncte în așteptare pentru ${r.first_name}` : ''}` : 'Refuzat' })
      q.reload()
    } catch (e) {
      toast({ title: 'Nu s-a putut salva', body: message(e) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Organizator"
        title="Clipuri virale"
        description="Clipurile de pe TikTok ale fanilor. Cele sigure le aprobă AI-ul; aici le decizi pe cele nesigure și pe cele cu views suspecte."
      />
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Clipuri aprobate', fmt(d.approved)],
          ['Cu views suspecte', fmt(d.flagged)],
          ['Views aduse', fmt(d.views)],
          ['Puncte în sold', fmt(d.points_paid)],
          ['În așteptare', fmt(d.points_pending)],
          ['Cost în recompense', `${fmt(d.cost_lei)} lei`],
        ].map(([k, v]) => (
          <Card key={k}>
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="mt-1 text-3xl text-ink tabular-nums">{v}</dd>
          </Card>
        ))}
      </dl>
      <section aria-labelledby="de-verificat" className="mt-10">
        <h2 id="de-verificat" className="mb-4 text-2xl text-ink">
          De verificat
        </h2>
        {d.review.length ? (
          <ul className="flex flex-col gap-4">
            {d.review.map((c) => {
              const open = c.flags.filter((f) => f.open)
              return (
                <Card as="li" key={c.id} className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {c.url ? (
                      <a href={c.url} target="_blank" rel="noreferrer" className="min-w-0 truncate font-semibold text-ink underline-offset-4 hover:underline">
                        {c.first_name}: {c.caption || c.url}
                      </a>
                    ) : (
                      <p className="min-w-0 truncate font-semibold text-ink">
                        {c.first_name}: {c.caption}
                      </p>
                    )}
                    <span className="flex items-center gap-2 text-sm text-muted tabular-nums">
                      {c.demo && <Badge tone="accent">Demo</Badge>}
                      {c.views == null ? 'views necitite' : `${fmt(c.views)} views`}
                      {c.engagement != null && ` · ${(c.engagement * 100).toLocaleString('ro-RO', { maximumFractionDigits: 1 })}% reacții`}
                    </span>
                  </div>
                  {open.length > 0 ? (
                    <ul className="list-disc pl-5 text-sm text-danger">
                      {open.map((f) => (
                        <li key={f.kind}>{f.text}</li>
                      ))}
                    </ul>
                  ) : (
                    c.ai_reason && <p className="text-sm text-muted">{c.ai_reason}</p>
                  )}
                  <ViralCurve clip={c} />
                  {c.points_pending > 0 && <p className="text-sm text-muted">{fmt(c.points_pending)} puncte în așteptare, oprite până decizi.</p>}
                  <div className="flex flex-wrap items-end gap-3">
                    {c.views == null && (
                      <div className="w-44">
                        <Input label="Views (din TikTok)" inputMode="numeric" value={views[c.id] ?? ''} onChange={(e) => setViews({ ...views, [c.id]: e.target.value })} />
                      </div>
                    )}
                    <Button type="button" loading={busy === c.id} onClick={() => decide(c, true)} icon={<Check className="size-4" />}>
                      Aprobă
                    </Button>
                    <Button type="button" variant="danger" disabled={busy === c.id} onClick={() => decide(c, false)} icon={<X className="size-4" />}>
                      Refuză
                    </Button>
                  </div>
                </Card>
              )
            })}
          </ul>
        ) : (
          <EmptyState icon={<ShieldCheck className="size-6" />} title="Nimic de verificat" description="Clipurile nesigure și cele cu views suspecte apar aici, iar tu primești o notificare." />
        )}
      </section>
    </>
  )
}

export default function ViralClips() {
  const { user, loading } = useAuth()
  if (loading) return <PageSpinner />
  return (
    <div className="mx-auto max-w-[1200px] px-[var(--m)] pb-16">
      {!user ? (
        <div className="py-16">
          <EmptyState
            level={1}
            icon={<Film className="size-6" />}
            title="Clipuri virale"
            description="Conectează-ți contul de TikTok și primești puncte după views pentru clipurile de la festival. Intră în cont ca să începi."
            action={<Button to="/autentificare?next=/clipuri-virale">Intră în cont</Button>}
          />
        </div>
      ) : user.role === 'organizer' ? (
        <OrganizerView />
      ) : (
        <FanView />
      )}
    </div>
  )
}
