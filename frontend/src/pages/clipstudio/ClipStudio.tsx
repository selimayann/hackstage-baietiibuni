// Owner: Ayan. „Studioul de clipuri” (/studio-clip): fanul își alege clipul și pozele, aplicația le montează
// pe verticală chiar în browser, el descarcă editul și îl urcă pe TikTok, apoi primește puncte după reach.
//
// Limite pe care le ținem:
// - montajul folosește DOAR fișierele fanului; nu luăm imagini, sunet sau live de la vreun festival ori artist;
// - nimic nu se urcă la server pentru montaj;
// - nu postăm pe TikTok în locul omului: el descarcă sau trimite fișierul;
// - reach-ul e declarat de fan (nu avem acces la TikTok) și scriem asta în pagină.
import { Clapperboard, Download, Share2, Shirt, Shuffle, Smartphone, Square, Star, Wand2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BRAND } from '../../brand'
import { findPeaks, type Peak } from '../../components/clipstudio/audio'
import { checkShaders, drawPoster, releaseAudio, releaseStage, renderEdit, sizeOf, suggestSize, unsupportedReason, type RenderResult, type StudioCard, type StudioSize } from '../../components/clipstudio/engine'
import MediaPicker from '../../components/clipstudio/MediaPicker'
import { loadPhoto, loadVideo, MAX_PHOTOS, StudioError, type LoadedPhoto, type LoadedVideo } from '../../components/clipstudio/media'
import { loadProgram, matchMoment, momentLabel, takenAtOf, type MomentMatch, type ProgramSlot } from '../../components/clipstudio/moment'
import MomentCard from '../../components/clipstudio/MomentCard'
import { buildPlan, variantName } from '../../components/clipstudio/plan'
import ReachPanel from '../../components/clipstudio/ReachPanel'
import { newSeed } from '../../components/clipstudio/rng'
import { Button, buttonClasses, Card, cn, PageHeader } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'

type Phase = 'idle' | 'rendering' | 'done'

interface Finished extends RenderResult {
  url: string
  name: string
  variant: string
  canShare: boolean
}

const message = (e: unknown, fallback: string) => (e instanceof StudioError ? e.message : fallback)

const fileSlug = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'edit'

const dateLabel = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <Card as="section" padding="lg" aria-label={title}>
      <div className="mb-6 flex items-start gap-4">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-display text-lg font-bold text-on-primary">{n}</span>
        <div className="min-w-0">
          <h2 className="text-2xl text-ink sm:text-3xl">{title}</h2>
          {hint && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </Card>
  )
}

export default function ClipStudio() {
  const { user } = useAuth()
  const [video, setVideo] = useState<LoadedVideo | null>(null)
  const [photos, setPhotos] = useState<LoadedPhoto[]>([])
  const [peaks, setPeaks] = useState<Peak[] | null>(null)
  const [reading, setReading] = useState(0)
  const [mediaError, setMediaError] = useState<string | null>(null)

  const [slots, setSlots] = useState<ProgramSlot[]>([])
  const [programState, setProgramState] = useState<'loading' | 'ready' | 'failed'>('loading')
  /** null = potrivit automat după oră; '' = fără moment; altfel momentul ales de om */
  const [picked, setPicked] = useState<string | null>(null)

  const [seed, setSeed] = useState(newSeed)
  const [size, setSize] = useState<StudioSize>(suggestSize)
  const [phase, setPhase] = useState<Phase>('idle')
  const [result, setResult] = useState<Finished | null>(null)
  const [renderError, setRenderError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [shareNote, setShareNote] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const percentRef = useRef<HTMLSpanElement>(null)
  const meterRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  // ultimele valori, pentru curățenia de la plecarea din pagină și pentru verificări din funcții asincrone
  const live = useRef({ video, photos, result, phase, alive: true })
  useEffect(() => {
    live.current = { ...live.current, video, photos, result, phase }
  }, [video, photos, result, phase])

  const unsupported = useMemo(() => unsupportedReason(), [])

  // la plecarea din pagină: oprim montajul și eliberăm fișierele, sunetul și adresele locale
  useEffect(() => {
    const state = live.current
    state.alive = true
    const canvas = canvasRef.current
    // în dezvoltare: compilăm o dată toate shaderele și scriem în consolă dacă vreunul nu merge
    if (import.meta.env.DEV) {
      try {
        checkShaders()
      } catch (e) {
        console.error('[studio-clip] Scena 3D nu a putut porni:', e)
      }
    }
    return () => {
      if (canvas) releaseStage(canvas)
      const now = live.current
      now.alive = false
      abortRef.current?.abort()
      if (now.video) {
        releaseAudio(now.video)
        now.video.dispose()
      }
      now.photos.forEach((p) => p.dispose())
      if (now.result) URL.revokeObjectURL(now.result.url)
    }
  }, [])

  // programul din aplicație (de demo)
  useEffect(() => {
    let alive = true
    loadProgram()
      .then((list) => {
        if (!alive) return
        setSlots(list)
        setProgramState(list.length ? 'ready' : 'failed')
      })
      .catch(() => alive && setProgramState('failed'))
    return () => {
      alive = false
    }
  }, [])

  const dropResult = useCallback(() => {
    setResult((old) => {
      if (old) URL.revokeObjectURL(old.url)
      return null
    })
    setPhase('idle')
    setRenderError(null)
    setShareNote(null)
  }, [])

  // ---------- fișierele fanului

  const pickVideo = async (file: File) => {
    if (live.current.phase === 'rendering') return
    setMediaError(null)
    setReading((n) => n + 1)
    try {
      const loaded = await loadVideo(file)
      if (!live.current.alive) return loaded.dispose()
      const old = live.current.video
      if (old) {
        releaseAudio(old)
        old.dispose()
      }
      live.current.video = loaded
      setVideo(loaded)
      setPeaks(null)
      dropResult()
      // momentele tari din sunet, în fundal; dacă nu iese, tăieturile se împart egal
      void findPeaks(file, loaded.duration).then((found) => {
        if (live.current.alive && live.current.video === loaded) setPeaks(found)
      })
    } catch (e) {
      setMediaError(message(e, 'Clipul nu a putut fi citit. Încearcă alt fișier.'))
    } finally {
      setReading((n) => n - 1)
    }
  }

  const removeVideo = () => {
    const old = live.current.video
    if (old) {
      releaseAudio(old)
      old.dispose()
    }
    live.current.video = null
    setVideo(null)
    setPeaks(null)
    setMediaError(null)
    dropResult()
  }

  const addPhotos = async (files: File[]) => {
    if (live.current.phase === 'rendering') return
    const room = MAX_PHOTOS - live.current.photos.length
    let problem: string | null = files.length > room ? `Încap cel mult ${MAX_PHOTOS} poze. ${room > 0 ? `Am luat primele ${room}.` : 'Scoate una ca să pui alta.'}` : null
    setMediaError(null)
    setReading((n) => n + 1)
    try {
      for (const file of files.slice(0, Math.max(0, room))) {
        try {
          const loaded = await loadPhoto(file)
          if (!live.current.alive) return loaded.dispose()
          live.current.photos = [...live.current.photos, loaded]
          setPhotos(live.current.photos)
        } catch (e) {
          problem ??= message(e, `Poza „${file.name}” nu a putut fi citită.`)
        }
      }
      dropResult()
    } finally {
      setReading((n) => n - 1)
      if (problem) setMediaError(problem)
    }
  }

  const removePhoto = (index: number) => {
    const list = live.current.photos
    list[index]?.dispose()
    live.current.photos = list.filter((_, i) => i !== index)
    setPhotos(live.current.photos)
    setMediaError(null)
    dropResult()
  }

  // ---------- momentul

  const takenAt = useMemo(
    () => (video ? takenAtOf(video.file, video.duration) : photos[0] ? takenAtOf(photos[0].file) : null),
    [video, photos],
  )
  const match = useMemo<MomentMatch | null>(() => {
    if (picked === '') return null
    if (picked) {
      const slot = slots.find((s) => s.id === picked)
      return slot ? { slot, how: 'manual' } : null
    }
    return takenAt ? matchMoment(slots, takenAt) : null
  }, [picked, slots, takenAt])

  const firstName = user?.first_name?.trim()
  const card = useMemo<StudioCard>(
    () => ({
      headline: match ? match.slot.artist : 'Am fost acolo',
      sub: match ? `${match.slot.stage} · ${match.slot.hour}` : takenAt ? dateLabel.format(takenAt) : '',
      credit: firstName ? `filmat de ${firstName}` : 'filmat de un fan',
      brand: BRAND.name,
      outro: 'edit făcut de un fan',
    }),
    [match, takenAt, firstName],
  )

  // ---------- editul

  const hasMedia = !!video || photos.length > 0
  const plan = useMemo(
    () => buildPlan({ seed, videoDuration: video?.duration ?? null, photoCount: photos.length, peaks }),
    [seed, video, photos.length, peaks],
  )

  // cât nu se montează, pânza arată primul cadru cu titlul pe el
  useEffect(() => {
    const canvas = canvasRef.current
    if (phase !== 'idle' || !plan || !canvas) return
    let wanted = true
    void drawPoster({ canvas, media: { video, photos }, plan, card, size }, () => wanted && live.current.phase === 'idle').catch(() => undefined)
    return () => {
      wanted = false
    }
  }, [phase, plan, card, size, video, photos])

  const showProgress = (fraction: number) => {
    const pct = Math.min(100, Math.round(fraction * 100))
    if (barRef.current) barRef.current.style.width = `${pct}%`
    if (percentRef.current) percentRef.current.textContent = `${pct}%`
    meterRef.current?.setAttribute('aria-valuenow', String(pct))
  }

  /** Pornită direct din apăsarea butonului (browserul cere un gest ca să pornească sunetul și înregistrarea). */
  const create = (nextSeed: number) => {
    const canvas = canvasRef.current
    const nextPlan = nextSeed === seed ? plan : buildPlan({ seed: nextSeed, videoDuration: video?.duration ?? null, photoCount: photos.length, peaks })
    if (!canvas || !nextPlan || phase === 'rendering' || unsupported) return
    if (result) URL.revokeObjectURL(result.url)
    setResult(null)
    setSeed(nextSeed)
    setRenderError(null)
    setNote(null)
    setShareNote(null)
    setPhase('rendering')
    live.current.phase = 'rendering' // pe loc, ca un cadru de previzualizare aflat pe drum să nu mai deseneze
    showProgress(0)
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    frameRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })

    const abort = new AbortController()
    abortRef.current = abort
    renderEdit({ canvas, media: { video, photos }, plan: nextPlan, card, size, signal: abort.signal, onProgress: showProgress })
      .then((r) => {
        if (!live.current.alive) return
        const variant = variantName(nextSeed)
        const name = `edit-${fileSlug(card.headline)}-${variant.toLowerCase()}.${r.ext}`
        let canShare = false
        try {
          canShare = !!navigator.canShare?.({ files: [new File([r.blob], name, { type: r.mime })] })
        } catch {
          canShare = false
        }
        setResult({ ...r, url: URL.createObjectURL(r.blob), name, variant, canShare })
        setPhase('done')
        if (r.lowered) {
          setSize(720)
          setNote('Dispozitivul ăsta nu ținea pasul la calitatea mare, așa că editul a fost făcut la calitatea rapidă, ca să iasă cursiv.')
        } else if (r.fps > 0 && r.fps < 20 && size === 1080) {
          setSize(720)
          setNote('A mers greu pe dispozitivul ăsta. Varianta următoare se face la calitatea rapidă, ca să iasă cursiv.')
        } else if (r.silent && video) {
          setNote('Browserul ăsta nu ne-a lăsat să luăm sunetul din clip, așa că editul e fără sunet. Poți pune muzica direct în TikTok.')
        }
      })
      .catch((e: unknown) => {
        if (!live.current.alive) return
        setPhase('idle')
        if (!(e instanceof StudioError && e.code === 'cancelled')) setRenderError(message(e, 'Editul nu a putut fi făcut. Încearcă din nou.'))
      })
  }

  const share = async () => {
    if (!result) return
    setShareNote(null)
    try {
      await navigator.share({
        files: [new File([result.blob], result.name, { type: result.mime })],
        title: `${card.headline}: edit făcut în ${BRAND.name}`,
      })
    } catch (e) {
      // omul a închis fereastra de trimitere: nu e o eroare
      if (!(e instanceof DOMException && e.name === 'AbortError')) setShareNote('Trimiterea nu a mers. Descarcă editul și urcă-l tu pe TikTok.')
    }
  }

  const changeSize = (next: StudioSize) => {
    if (next === size || phase === 'rendering') return
    setSize(next)
    setNote(null)
    dropResult()
  }

  const rendering = phase === 'rendering'
  const megabytes = result ? (result.blob.size / (1024 * 1024)).toFixed(1).replace('.', ',') : ''

  return (
    <div className="mx-auto max-w-6xl p-4 pb-24 sm:p-6 sm:pb-24">
      <PageHeader
        eyebrow="Studioul de clipuri"
        title="Fă un edit din clipul tău de la concert"
        description="Alegi clipul filmat de tine și câteva poze. Aplicația le montează singură, pe verticală, cu treceri ca pe TikTok. Îl postezi, apoi primești puncte după câți oameni îl văd."
        actions={
          <>
            <a href="#reach" className={buttonClasses('secondary', 'md')}>
              <Star className="size-4" aria-hidden="true" /> Cum iau puncte
            </a>
            {/* merch-ul de la fani (/merch): din poza de la concert iese un tricou cu artistul */}
            <Button to="/merch" variant="secondary" icon={<Shirt className="size-4" aria-hidden="true" />}>Fă-ți tricoul</Button>
          </>
        }
      />

      {unsupported && (
        <p role="alert" className="mt-4 rounded-2xl bg-warning-soft px-5 py-4 font-medium text-warning">{unsupported}</p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] lg:items-start">
        <div className="space-y-6">
          <Step n={1} title="Alege ce ai filmat" hint="Un clip de-al tău, până la 8 poze de-ale tale, sau amândouă.">
            <MediaPicker
              video={video}
              photos={photos}
              busy={reading > 0}
              disabled={rendering || reading > 0}
              error={mediaError}
              onVideo={(f) => void pickVideo(f)}
              onRemoveVideo={removeVideo}
              onPhotos={(f) => void addPhotos(f)}
              onRemovePhoto={removePhoto}
            />
          </Step>

          <Step n={2} title="Momentul" hint="Căutăm cine era pe scenă la ora la care ai filmat și punem numele pe edit.">
            <MomentCard
              slots={slots}
              loading={programState === 'loading'}
              failed={programState === 'failed'}
              match={match}
              takenAt={takenAt}
              disabled={rendering}
              onPick={(id) => {
                setPicked(id)
                dropResult()
              }}
            />
          </Step>
        </div>

        <Card as="section" padding="lg" aria-label="Editul" className="lg:sticky lg:top-24">
          <div className="mb-5 flex items-start gap-4">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-display text-lg font-bold text-on-primary">3</span>
            <div className="min-w-0">
              <h2 className="text-2xl text-ink sm:text-3xl">Editul</h2>
              <p className="mt-1.5 text-sm text-muted">Pe verticală, între 12 și 20 de secunde. De fiecare dată iese altfel.</p>
            </div>
          </div>

          <div ref={frameRef} className="relative mx-auto aspect-[9/16] w-full max-w-[320px] overflow-hidden rounded-[32px] bg-canvas ring-1 ring-line-strong">
            <canvas
              ref={canvasRef}
              width={sizeOf(size).width}
              height={sizeOf(size).height}
              aria-label="Previzualizarea editului"
              className={cn('h-full w-full', (!hasMedia || phase === 'done') && 'hidden')}
            />
            {result && phase === 'done' && (
              <video key={result.url} src={result.url} controls playsInline loop preload="auto" aria-label="Editul tău" className="h-full w-full bg-black object-contain" />
            )}
            {!hasMedia && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center text-muted">
                <Smartphone className="size-10" aria-hidden="true" />
                <p className="font-display text-xl font-bold text-ink">Aici apare editul tău</p>
                <p className="text-sm">Alege un clip sau o poză la pasul 1.</p>
              </div>
            )}
            {rendering && (
              <div className="absolute inset-x-0 bottom-0 bg-canvas/75 px-4 py-3">
                <p className="mb-2 flex items-center justify-between text-sm font-semibold text-ink">
                  <span>Se montează…</span>
                  <span ref={percentRef} className="tabular-nums">0%</span>
                </p>
                <div ref={meterRef} role="progressbar" aria-label="Cât s-a montat" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="h-2 overflow-hidden rounded-full bg-line-strong">
                  <div ref={barRef} className="h-full w-0 rounded-full bg-primary" />
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 space-y-3" aria-live="polite">
            {rendering ? (
              <>
                <Button variant="secondary" fullWidth onClick={() => abortRef.current?.abort()} icon={<Square className="size-4" aria-hidden="true" />}>
                  Oprește
                </Button>
                <p className="text-center text-sm text-muted">Ține pagina deschisă. Durează cât editul, cam {plan ? Math.round(plan.total) : 15} secunde.</p>
              </>
            ) : phase === 'done' && result ? (
              <>
                <a href={result.url} download={result.name} className={buttonClasses('primary', 'lg', 'w-full')}>
                  <Download className="size-5" aria-hidden="true" /> Descarcă
                </a>
                <div className="grid grid-cols-2 gap-3">
                  {result.canShare ? (
                    <Button variant="secondary" onClick={() => void share()} icon={<Share2 className="size-4" aria-hidden="true" />}>
                      Trimite
                    </Button>
                  ) : null}
                  <Button variant="secondary" className={result.canShare ? undefined : 'col-span-2'} onClick={() => create(newSeed())} icon={<Shuffle className="size-4" aria-hidden="true" />}>
                    Altă variantă
                  </Button>
                </div>
                <p className="text-center text-xs text-muted tabular-nums">
                  Varianta {result.variant} · {result.ext.toUpperCase()} · {result.width} × {result.height} · {Math.round(result.seconds)} s · {megabytes} MB
                </p>
                <p className="rounded-2xl bg-subtle px-4 py-3 text-sm text-muted">
                  {result.canShare
                    ? 'Apasă „Trimite” și alege TikTok, sau descarcă editul și urcă-l tu. Nu postăm nimic în locul tău.'
                    : 'De pe dispozitivul ăsta editul nu poate fi trimis direct: descarcă-l și urcă-l pe TikTok. Nu postăm nimic în locul tău.'}
                </p>
                {shareNote && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{shareNote}</p>}
                {result.ext === 'webm' && (
                  <p className="text-sm text-muted">Browserul ăsta salvează editul ca WebM. Dacă TikTok nu îl primește, fă editul din Chrome, Edge sau Safari aduse la zi, care îl salvează ca MP4.</p>
                )}
                <a href="#reach" className="link block text-center text-sm">L-ai postat? Vino cu linkul și ia punctele</a>
              </>
            ) : (
              <>
                <Button size="lg" fullWidth disabled={!plan || !!unsupported || reading > 0} onClick={() => create(seed)} icon={<Wand2 className="size-5" aria-hidden="true" />}>
                  Creează editul
                </Button>
                {hasMedia && plan && (
                  <p className="flex items-center justify-center gap-2 text-center text-sm text-muted">
                    <Clapperboard className="size-4 shrink-0" aria-hidden="true" />
                    {plan.segments.length} cadre, {plan.transitions.length} treceri{plan.onBeat ? ', tăiate pe momentele tari din sunet' : ', tăiate în ritm'}
                  </p>
                )}
                {hasMedia && !video && <p className="text-center text-sm text-muted">Doar din poze, editul nu are sunet. Muzica o pui în TikTok.</p>}
              </>
            )}
            {renderError && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">{renderError}</p>}
            {note && <p role="status" className="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning">{note}</p>}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p id="quality-label" className="text-sm text-muted">Calitate</p>
            <div role="group" aria-labelledby="quality-label" className="flex rounded-full bg-subtle p-1">
              {([[1080, 'Mare'], [720, 'Rapidă']] as const).map(([value, label]) => (
                <button key={value} type="button" disabled={rendering} aria-pressed={size === value} onClick={() => changeSize(value)}
                  className={cn('min-h-9 rounded-full px-4 text-sm font-semibold transition-colors disabled:opacity-50', size === value ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink')}>
                  {label} <span className="font-normal tabular-nums opacity-80">{value}p</span>
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <ReachPanel label={match ? momentLabel(match.slot) : null} />
    </div>
  )
}
