// Owner: Denis. Clipuri virale pe TikTok: fanul postează un clip de la festival cu #wavez și codul lui, pune aici
// linkul și o captură a postării. Descrierea, contul și views-urile vin de pe TikTok, iar Claude spune din captură
// dacă e de la festival. 100 de puncte la 100.000 de views, de la 20.000; punctele stau 72 de ore în așteptare.
// Organizatorul vede aici clipurile nesigure și cât a costat programul. Contract: docs/API_CONTRACT.md, „Clipuri virale”.
import { useRef, useState } from 'react'
import { Check, Copy, Film, ImageUp, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react'
import { ApiError, decideViralClip, getMyViral, getViralQueue, refreshViralClip, submitViralClip } from '../../api/client'
import type { ViralClip } from '../../api/types'
import { usePoll } from '../../components/family/usePoll'
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, PageSpinner } from '../../components/ui'
import type { BadgeTone } from '../../components/ui'
import { toast } from '../../components/ui/Toast'
import { useAuth } from '../../state/AuthContext'
import { ViralCurve, ViralDemoCard, ViralPointsLive } from '../../components/account/ViralLive'

const fmt = (n: number) => n.toLocaleString('ro-RO')
const message = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'Ceva n-a mers. Încearcă din nou.')

const STATUS: Record<ViralClip['status'], { label: string; tone: BadgeTone }> = {
  approved: { label: 'Aprobat', tone: 'success' },
  review: { label: 'Se verifică', tone: 'warning' },
  rejected: { label: 'Refuzat', tone: 'danger' },
}

/** Captura, micșorată în telefon (cel mult 1600 px, JPEG), ca să urce repede și să încapă sub limita de 5 MB. */
async function screenshotData(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => fail(new Error('Fișierul nu e o imagine.'))
      i.src = url
    })
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Butonul care alege captura. Trimite imaginea gata pregătită. */
function ScreenshotPicker({ label, busy, onPick }: { label: string; busy: boolean; onPick: (data: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            onPick(await screenshotData(f))
          } catch (err) {
            toast({ title: 'Captura nu s-a putut citi', body: message(err) })
          }
        }}
      />
      <Button type="button" variant="secondary" icon={<ImageUp className="size-4" />} loading={busy} onClick={() => input.current?.click()}>
        {label}
      </Button>
    </>
  )
}

function CodeCard({ tag, hashtag }: { tag: string; hashtag: string }) {
  const [copied, setCopied] = useState(false)
  const text = `${hashtag} ${tag}`
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-sm text-muted">Scrie asta în descrierea clipului de pe TikTok</p>
        <p className="mt-1 font-display text-3xl text-ink tabular-nums">{text}</p>
        <p className="mt-1 text-sm text-muted">Codul e doar al tău: așa știm că e clipul tău.</p>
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
            toast({ title: 'Nu am putut copia', body: `Scrie codul de mână: ${text}` })
          }
        }}
      >
        {copied ? 'Copiat' : 'Copiază'}
      </Button>
    </Card>
  )
}

/** Titlul clipului: link spre TikTok, sau doar text la clipurile demo (fără `url`). */
function ClipTitle({ clip, prefix }: { clip: ViralClip; prefix?: string }) {
  const text = `${prefix ?? ''}${clip.caption || clip.url || 'Clip demo'}`
  if (!clip.url) return <span className="min-w-0 truncate font-semibold text-ink">{text}</span>
  return (
    <a href={clip.url} target="_blank" rel="noreferrer" className="min-w-0 truncate font-semibold text-ink underline-offset-4 hover:underline">
      {text}
    </a>
  )
}

function ClipRow({ clip, minViews, onRefreshed }: { clip: ViralClip; minViews: number; onRefreshed: () => void }) {
  const [busy, setBusy] = useState(false)
  const s = STATUS[clip.status]
  return (
    <Card as="li" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ClipTitle clip={clip} />
        <Badge tone={s.tone}>{s.label}</Badge>
      </div>
      <p className="flex flex-wrap gap-x-6 gap-y-1 text-[15px] tabular-nums">
        <span>
          <strong className="text-2xl">{clip.views == null ? '—' : fmt(clip.views)}</strong> <span className="text-muted">views</span>
        </span>
      </p>
      <ViralPointsLive clip={clip} onDue={onRefreshed} minViews={minViews} />
      {clip.ai_reason && <p className="text-sm text-muted">{clip.ai_reason}</p>}
      {clip.status === 'approved' && clip.next_points_at != null && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {(clip.views ?? 0) < minViews ? `Primul punct la ${fmt(minViews)} de views.` : `Următorul punct la ${fmt(clip.next_points_at)} de views.`}
          </p>
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            icon={<RefreshCw aria-hidden="true" className="size-4" />}
            onClick={async () => {
              setBusy(true)
              try {
                const r = await refreshViralClip(clip.id)
                toast({
                  tone: r.points_awarded ? 'success' : 'info',
                  title: r.points_awarded ? `+${r.points_awarded} puncte în așteptare` : 'Încă nu ai trecut de pragul următor',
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
            Verifică views-urile
          </Button>
        </div>
      )}
    </Card>
  )
}

function FanView() {
  const me = usePoll(getMyViral, 30000, ['points'])
  const [url, setUrl] = useState('')
  const [shot, setShot] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (me.loading && !me.data) return <PageSpinner />
  if (!me.data) return <ErrorState description={me.error ?? 'Nu am putut încărca clipurile.'} onRetry={me.reload} />
  const d = me.data

  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await submitViralClip(url.trim(), shot!)
      toast({
        tone: r.status === 'approved' ? 'success' : 'info',
        title: r.status === 'approved' ? (r.points_awarded ? `Aprobat: +${r.points_awarded} puncte în așteptare` : 'Aprobat') : r.status === 'review' ? 'Un organizator se uită la clip' : 'Clipul nu a primit puncte',
        body: r.ai_reason ?? undefined,
      })
      setUrl('')
      setShot(null)
      me.reload()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Puncte"
        title="Clipuri virale"
        description={`Postează pe TikTok un clip de la festival. ${d.points_per_step} de puncte la ${fmt(d.views_per_step)} de views, de la ${fmt(d.min_views)}, cel mult ${d.max_points_per_clip} pe clip. Punctele intră în sold după ${d.hold_hours} de ore.`}
      />
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-6">
          {d.demo_available && <ViralDemoCard onStarted={me.reload} />}
          <CodeCard tag={d.tag} hashtag={d.hashtag} />
          <Card>
            <h2 className="text-2xl text-ink">Trimite clipul</h2>
            <form
              className="mt-4 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault()
                if (url.trim() && shot) void send()
              }}
            >
              <Input label="Linkul clipului de pe TikTok" type="url" inputMode="url" placeholder="https://www.tiktok.com/@…/video/…" value={url} onChange={(e) => setUrl(e.target.value)} required />
              <div className="flex flex-wrap items-center gap-3">
                <ScreenshotPicker label={shot ? 'Altă captură' : 'Alege captura postării'} busy={false} onPick={setShot} />
                {shot && (
                  <span className="inline-flex items-center gap-2 text-sm text-ink">
                    <img src={shot} alt="Captura aleasă" className="h-14 w-auto rounded-lg" />
                    <button type="button" onClick={() => setShot(null)} aria-label="Scoate captura" className="flex size-10 items-center justify-center rounded-full hover:bg-subtle">
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </span>
                )}
              </div>
              <p className="text-sm text-muted" id="captura-ajutor">
                O captură a postării, cu clipul la vedere. PNG, JPEG sau WebP. Nu o păstrăm: AI-ul se uită doar dacă e de la festival.
              </p>
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              {/* lățimea textului, nu tot rândul: pe telefon bula lui Helios din dreapta jos nu-l mai acoperă */}
              <Button type="submit" className="self-start" loading={busy} disabled={!url.trim() || !shot} icon={<Sparkles className="size-4" />}>
                Verifică și dă-mi punctele
              </Button>
            </form>
          </Card>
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
            <EmptyState icon={<Film className="size-6" />} title="Încă niciun clip" description="Filmează un moment de la festival, pune codul în descriere și trimite-l aici." />
          )}
          <p className="mt-6 flex gap-2 text-sm text-muted">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Descrierea, contul și views-urile le luăm direct de pe TikTok, iar un AI verifică dacă clipul e de la festival. Primești puncte de la un singur cont TikTok, legat de tine la primul clip. Când AI-ul nu e sigur, sau după primul clip din zi, decide un organizator.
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
      toast({ tone: 'success', title: approve ? `Aprobat${r.points_awarded ? `: +${r.points_awarded} puncte pentru ${r.first_name}` : ''}` : 'Refuzat' })
      q.reload()
    } catch (e) {
      toast({ title: 'Nu s-a putut salva', body: message(e) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader eyebrow="Organizator" title="Clipuri virale" description="Clipurile de pe TikTok trimise de fani pentru puncte. Cele sigure le aprobă AI-ul; aici le decizi pe cele nesigure." />
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Clipuri aprobate', fmt(d.approved)],
          ['Views aduse', fmt(d.views)],
          ['Puncte date (în sold)', fmt(d.points_paid)],
          ['În așteptare', fmt(d.points_pending)],
          ['Cu views suspecte', fmt(d.flagged)],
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
            {d.review.map((c) => (
              <Card as="li" key={c.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <ClipTitle clip={c} prefix={`${c.first_name}: `} />
                  <span className="text-sm text-muted tabular-nums">{c.views == null ? 'views necitite' : `${fmt(c.views)} views`}</span>
                </div>
                {c.ai_reason && <p className="text-sm text-muted">{c.ai_reason}</p>}
                {c.flags.some((f) => f.open) && (
                  <ul className="flex flex-col gap-1 text-sm font-semibold text-warning">
                    {c.flags.filter((f) => f.open).map((f) => (
                      <li key={`${f.kind}-${f.at}`}>{f.text}</li>
                    ))}
                  </ul>
                )}
                <ViralCurve clip={c} />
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
            ))}
          </ul>
        ) : (
          <EmptyState icon={<ShieldCheck className="size-6" />} title="Nimic de verificat" description="Clipurile nesigure apar aici, iar tu primești o notificare." />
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
            description="Postează pe TikTok un clip de la festival și primești puncte după views. Intră în cont ca să-ți vezi codul."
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
