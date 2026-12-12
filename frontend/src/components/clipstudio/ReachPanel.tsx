// Owner: Ayan. Studioul de clipuri, pasul 4: puncte după reach.
// Fanul vine cu linkul de TikTok și cu numărul de vizualizări. Reach-ul e DECLARAT de el: nu avem acces
// la TikTok, deci nu îl verificăm, și scriem asta lângă formular.
import { BadgeCheck, ExternalLink, Eye, Info, Star, TrendingUp } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { DEFAULT_REACH_TIERS, getMyClipReach, submitClipReach, type ReachOverview, type ReachSubmission, type ReachTier } from '../../api/clips'
import { useAuth } from '../../state/AuthContext'
import { Button, Card, cn, Input, Spinner } from '../ui'
import { toast } from '../ui/Toast'

/** 12500 → „12 500” */
const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
/** „1 punct”, „15 puncte”, „60 de puncte” */
const count = (n: number, one: string, many: string) => {
  if (n === 1) return `1 ${one}`
  const tail = n % 100
  return `${fmt(n)} ${n === 0 || (tail >= 1 && tail <= 19) ? '' : 'de '}${many}`
}
const points = (n: number) => count(n, 'punct', 'puncte')
const views = (n: number) => count(n, 'vizualizare', 'vizualizări')

/** „12 500”, „12.500”, „12,5K” sau „1.2M” (cum arată TikTok) → număr; null dacă nu e un număr. */
function parseViews(text: string): number | null {
  const s = text.trim().toLowerCase().replace(/\s+/g, '')
  if (!s) return null
  const short = /^(\d+(?:[.,]\d+)?)(k|m|mii|mil)$/.exec(s)
  if (short) return Math.round(Number(short[1].replace(',', '.')) * (short[2].startsWith('m') && short[2] !== 'mii' ? 1_000_000 : 1_000))
  const digits = s.replace(/[.,]/g, '')
  return /^\d{1,12}$/.test(digits) ? Number(digits) : null
}

const tierOf = (tiers: ReachTier[], n: number) => tiers.reduce((best, t, i) => (n >= t.min_views ? i : best), 0)
const tierName = (t: ReachTier) => (t.min_views === 0 ? `sub ${fmt((t.max_views ?? 99) + 1)}` : `${fmt(t.min_views)}+`)

const shortLink = (url: string) => {
  try {
    const u = new URL(url)
    return (u.hostname.replace(/^www\./, '') + u.pathname).replace(/\/video\/(\d{4})\d+(\d{4})$/, '/video/$1…$2')
  } catch {
    return url
  }
}

/** Scara: fiecare treaptă e mai înaltă și aduce mai multe puncte. */
function Ladder({ tiers, reached, preview }: { tiers: ReachTier[]; reached: number; preview: number | null }) {
  return (
    <ol className="flex items-end gap-1.5 sm:gap-3" aria-label="Treptele de reach și punctele lor">
      {tiers.map((t, i) => {
        const on = i <= reached
        const aim = preview !== null && i === preview && !on
        return (
          <li key={t.min_views} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <div
              style={{ height: `${64 + i * 34}px` }}
              className={cn(
                'flex w-full flex-col items-center justify-start rounded-t-2xl rounded-b-md px-1 pt-3 transition-colors',
                on ? 'bg-primary text-on-primary' : 'bg-subtle text-ink',
                aim && 'ring-2 ring-inset ring-primary',
              )}
            >
              <span className="font-display text-xl leading-none font-bold tabular-nums sm:text-3xl">{t.points}</span>
              <span className={cn('mt-1 text-[11px] font-semibold sm:text-xs', on ? 'text-on-primary' : 'text-muted')}>puncte</span>
              {on && i === reached && <BadgeCheck className="mt-auto mb-2 size-5" aria-label="treapta ta" />}
            </div>
            <p className="text-center text-[11px] leading-tight text-muted sm:text-sm">
              <span className="block font-semibold text-ink tabular-nums">{tierName(t)}</span>
              <span className="hidden sm:inline">vizualizări</span>
            </p>
          </li>
        )
      })}
    </ol>
  )
}

function SubmissionRow({ item, onUpdate }: { item: ReachSubmission; onUpdate(item: ReachSubmission): void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-subtle p-4">
      <div className="min-w-0 flex-1 basis-56">
        <p className="truncate font-semibold text-ink">{item.label || 'Editul tău'}</p>
        <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1.5 text-sm text-link hover:text-link-hover">
          <span className="truncate">{shortLink(item.url)}</span>
          <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only">(se deschide într-o filă nouă)</span>
        </a>
        <p className="mt-1 text-sm text-muted">
          {item.next_tier
            ? `Încă ${views(Math.max(1, item.next_tier.min_views - item.views))} până la ${points(item.next_tier.points)}.`
            : 'Ai ajuns pe ultima treaptă.'}
        </p>
      </div>
      <p className="flex items-center gap-1.5 text-sm text-ink tabular-nums">
        <Eye className="size-4 text-muted" aria-hidden="true" /> {views(item.views)}
      </p>
      <p className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-bold text-on-primary tabular-nums">
        <Star className="size-3.5" aria-hidden="true" /> {points(item.points)}
      </p>
      <Button variant="secondary" size="sm" onClick={() => onUpdate(item)} icon={<TrendingUp className="size-4" aria-hidden="true" />}>
        Actualizează
      </Button>
    </li>
  )
}

export default function ReachPanel({ label }: { label: string | null }) {
  const { user, loading: authLoading } = useAuth()
  const [loaded, setData] = useState<ReachOverview | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [url, setUrl] = useState('')
  const [viewsText, setViewsText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field: 'url' | 'views' | 'form'; text: string } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const viewsBox = useRef<HTMLDivElement>(null)
  const userId = user?.id ?? null

  const load = useCallback(async () => {
    if (userId === null) return
    try {
      setData(await getMyClipReach())
      setLoadError(false)
    } catch {
      setLoadError(true)
    }
  }, [userId])
  useEffect(() => {
    if (!authLoading) void load()
  }, [authLoading, load])

  const data = user ? loaded : null // după ieșirea din cont nu mai arătăm lista
  const tiers = data?.tiers ?? DEFAULT_REACH_TIERS
  const items = data?.items ?? []
  const reached = items.length ? Math.max(...items.map((i) => i.tier)) : -1
  const typed = parseViews(viewsText)
  const preview = typed === null ? null : tierOf(tiers, typed)
  const leftToday = data ? Math.max(0, data.max_links_per_day - data.links_today) : null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setDone(null)
    const link = url.trim()
    if (!link) return setError({ field: 'url', text: 'Lipește linkul clipului tău de pe TikTok.' })
    const n = parseViews(viewsText)
    if (n === null) return setError({ field: 'views', text: 'Scrie numărul de vizualizări, de exemplu 1250.' })
    setError(null)
    setBusy(true)
    try {
      const r = await submitClipReach({ url: link, views: n, label: label ?? undefined })
      setUrl('')
      setViewsText('')
      setDone(
        r.awarded_now > 0
          ? `Ai primit ${points(r.awarded_now)}. Când cresc vizualizările, vino să le actualizezi.`
          : 'Am notat vizualizările. Ești pe aceeași treaptă, deci punctele rămân la fel.',
      )
      if (r.awarded_now > 0) {
        toast({ title: `+${points(r.awarded_now)}`, body: 'Pentru editul tău de pe TikTok.', action: { to: '/puncte', label: 'Vezi punctele' }, tone: 'success' })
      }
      await load()
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Nu am putut trimite. Încearcă din nou.'
      const field = err instanceof ApiError && err.status === 400 && /vizualiz|număr/i.test(text) ? 'views' : err instanceof ApiError && (err.status === 400 || err.status === 409) ? 'url' : 'form'
      setError({ field, text })
    } finally {
      setBusy(false)
    }
  }

  const startUpdate = (item: ReachSubmission) => {
    setUrl(item.url)
    setViewsText('')
    setError(null)
    setDone(null)
    viewsBox.current?.querySelector('input')?.focus()
  }

  return (
    <section id="reach" aria-labelledby="reach-h" className="mt-16 scroll-mt-24">
      <div className="mb-8 max-w-3xl">
        <p className="mb-3 inline-flex items-center gap-2.5 text-[15px] text-muted">
          <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-primary text-sm font-bold text-on-primary">4</span>
          Puncte după reach
        </p>
        <h2 id="reach-h" className="text-4xl text-ink sm:text-5xl">Cu cât îl văd mai mulți, cu atât primești mai multe puncte</h2>
        <p className="mt-4 text-[17px] leading-relaxed text-muted">
          Urcă editul pe TikTok, apoi vino aici cu linkul și cu numărul de vizualizări. Când crește, îl actualizezi și primești diferența.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card as="section" aria-label="Treptele">
          <Ladder tiers={tiers} reached={reached} preview={preview} />
          <p className="mt-5 flex items-start gap-2 text-sm text-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-wave" aria-hidden="true" />
            <span>Punctele unei trepte le includ pe cele de dinainte: un clip cu 1 200 de vizualizări aduce 60 de puncte în total, nu 60 în plus.</span>
          </p>
        </Card>

        <Card as="section" aria-labelledby="reach-form-h">
          <h3 id="reach-form-h" className="text-2xl text-ink">Ai postat editul?</h3>
          {authLoading ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted"><Spinner size="sm" label="Se încarcă" /> Se încarcă…</p>
          ) : !user ? (
            <>
              <p className="mt-2 mb-5 text-sm text-muted">Intră în cont ca să trimiți linkul și să primești punctele.</p>
              <Button to={`/autentificare?next=${encodeURIComponent('/studio-clip')}`}>Intră în cont</Button>
            </>
          ) : (
            <form onSubmit={submit} noValidate className="mt-4 space-y-4">
              <Input label="Linkul clipului tău de pe TikTok" type="url" inputMode="url" autoComplete="off" maxLength={300}
                placeholder="https://www.tiktok.com/@tu/video/…" value={url} onChange={(e) => setUrl(e.target.value)}
                error={error?.field === 'url' ? error.text : undefined}
                hint="În TikTok: Distribuie, apoi Copiază linkul." />
              <div ref={viewsBox}>
                <Input label="Câte vizualizări are acum" inputMode="numeric" autoComplete="off" maxLength={14}
                  placeholder="de exemplu 1250" value={viewsText} onChange={(e) => setViewsText(e.target.value)}
                  error={error?.field === 'views' ? error.text : undefined}
                  hint={preview !== null ? `Treapta ${tierName(tiers[preview])}: ${points(tiers[preview].points)} în total pentru acest clip.` : undefined} />
              </div>
              {error?.field === 'form' && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{error.text}</p>}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button type="submit" loading={busy}>Trimite și ia punctele</Button>
                {leftToday !== null && (
                  <span className="text-sm text-muted">
                    {leftToday > 0 ? `Mai poți trimite ${leftToday === 1 ? 'un clip nou' : `${leftToday} clipuri noi`} azi.` : `Ai trimis deja ${data?.max_links_per_day ?? 3} clipuri noi azi. Pe cele trimise le poți actualiza.`}
                  </span>
                )}
              </div>
              {done && <p role="status" className="rounded-xl bg-success-soft px-4 py-3 text-sm font-medium text-success">{done}</p>}
              <p className="flex items-start gap-2 text-sm text-muted">
                <Info className="mt-0.5 size-4 shrink-0 text-wave" aria-hidden="true" />
                <span>Reach declarat de tine; în demo nu îl verificăm la TikTok. Un link aduce puncte unui singur cont.</span>
              </p>
            </form>
          )}
        </Card>
      </div>

      {user && (
        <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <h3 className="text-2xl text-ink">Clipurile tale</h3>
            {data && data.total_points > 0 && <p className="text-sm text-muted">În total: <span className="font-bold text-ink tabular-nums">{points(data.total_points)}</span> din reach</p>}
          </div>
          {loadError ? (
            <p role="alert" className="rounded-2xl bg-danger-soft p-5 text-sm text-danger">
              Lista nu a putut fi încărcată. <button type="button" className="font-semibold underline" onClick={() => void load()}>Încearcă din nou</button>
            </p>
          ) : items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line-strong p-6 text-center text-muted">
              Niciun link trimis încă. Primul clip postat îți aduce {points(tiers[0].points)} pe loc.
            </p>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => <SubmissionRow key={item.id} item={item} onUpdate={startUpdate} />)}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
