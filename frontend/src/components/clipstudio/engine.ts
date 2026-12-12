// Owner: Ayan. Studioul de clipuri: montajul, făcut cu totul în browser.
// Scena 3D (stage.ts) desenează editul pe <canvas> în timp real (asta e și previzualizarea), iar MediaRecorder
// înregistrează pânza. Sunetul vine din clipul fanului, prin WebAudio, ca o singură bucată neîntreruptă.
// Nimic nu se urcă la server.
import { seekTo, StudioError, type LoadedVideo } from './media'
import { rateAt, type EditPlan, type VideoSeg } from './plan'
import { clamp } from './rng'
import { Stage, type StudioCard, type StudioMedia } from './stage'

export type { StudioCard, StudioMedia } from './stage'

export type StudioSize = 1080 | 720
export const sizeOf = (size: StudioSize) => (size === 1080 ? { width: 1080, height: 1920 } : { width: 720, height: 1280 })

/** Pe telefoane și pe calculatoare mai slabe pornim cu 720 × 1280, ca editul să nu sacadeze. */
export function suggestSize(): StudioSize {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const weak = (nav.hardwareConcurrency ?? 4) <= 4 || (nav.deviceMemory ?? 8) <= 4
  return weak || /Android|iPhone|iPad|Mobile/i.test(nav.userAgent) ? 720 : 1080
}

export function recorderMime(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null
  const wanted = [
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4;codecs=avc1.4d0028,mp4a.40.2',
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ]
  return wanted.find((m) => MediaRecorder.isTypeSupported(m)) ?? null
}

let webgl: boolean | null = null
/** Scena are nevoie de WebGL 2. Verificăm o singură dată, pe o pânză de probă. */
function hasWebGL(): boolean {
  if (webgl === null) {
    try {
      const probe = document.createElement('canvas')
      const gl = probe.getContext('webgl2')
      webgl = !!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      webgl = false
    }
  }
  return webgl
}

/** Poate browserul ăsta să facă editul? Dacă nu, întoarce mesajul de arătat. */
export function unsupportedReason(): string | null {
  const canvas = document.createElement('canvas')
  if (typeof canvas.captureStream !== 'function' || recorderMime() === null) {
    return 'Browserul ăsta nu poate salva video. Deschide pagina în Chrome, Edge sau Safari, aduse la zi.'
  }
  return hasWebGL() ? null : 'Browserul ăsta nu poate desena editul în 3D. Deschide pagina în Chrome, Edge sau Safari, aduse la zi.'
}

// ------------------------------------------------ sunet

interface AudioRig {
  ctx: AudioContext
  master: GainNode
  dest: MediaStreamAudioDestinationNode
  /** ascultă ce iese din player, ca să știm clipa în care sunetul chiar a pornit */
  probe: AnalyserNode
}

const rigs = new WeakMap<LoadedVideo, AudioRig | null>()

/** Leagă playerul de sunet la WebAudio. Se face o singură dată pe clip (un player nu poate fi legat de două ori). */
function audioRig(video: LoadedVideo): AudioRig | null {
  const existing = rigs.get(video)
  if (existing !== undefined) return existing
  let rig: AudioRig | null = null
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctor) {
      const ctx = new Ctor()
      const master = ctx.createGain()
      master.gain.value = 0
      const dest = ctx.createMediaStreamDestination()
      master.connect(dest)
      master.connect(ctx.destination) // omul aude editul cât se face
      const source = ctx.createMediaElementSource(video.sound)
      source.connect(master)
      const probe = ctx.createAnalyser()
      probe.fftSize = 256
      source.connect(probe)
      rig = { ctx, master, dest, probe }
    }
  } catch {
    rig = null
  }
  rigs.set(video, rig)
  return rig
}

/** Închide sunetul unui clip scos din studio. */
export function releaseAudio(video: LoadedVideo): void {
  const rig = rigs.get(video)
  rigs.delete(video)
  if (!rig) return
  rig.dest.stream.getTracks().forEach((t) => t.stop())
  void rig.ctx.close().catch(() => undefined)
}

// ------------------------------------------------ scena

const stages = new WeakMap<HTMLCanvasElement, Stage>()

/** O pânză are o singură scenă (un singur context WebGL), refolosită la fiecare previzualizare și la fiecare edit. */
function stageFor(canvas: HTMLCanvasElement): Stage {
  let stage = stages.get(canvas)
  if (!stage) {
    try {
      stage = new Stage(canvas)
    } catch {
      throw new StudioError('unsupported', 'Browserul ăsta nu poate desena editul în 3D. Încearcă Chrome, Edge sau Safari, aduse la zi.')
    }
    stages.set(canvas, stage)
  }
  return stage
}

/** Eliberează scena unei pânze care dispare din pagină. */
export function releaseStage(canvas: HTMLCanvasElement): void {
  // pânza scoasă din pagină nu mai e folosită de nimeni: îi închidem și contextul WebGL
  stages.get(canvas)?.dispose(!canvas.isConnected)
  stages.delete(canvas)
}

/**
 * Verificare pentru dezvoltare: compilează toate shaderele o dată, pe o pânză de probă, și scrie în consolă care nu merg.
 * Întoarce numele celor stricate.
 */
export function checkShaders(): string[] {
  const stage = new Stage(document.createElement('canvas'))
  try {
    stage.resize(360, 640)
    return stage.checkShaders()
  } finally {
    stage.dispose()
  }
}

/** Fonturile aplicației trebuie încărcate înainte să scriem cu ele pe pânză (altfel iese fontul de rezervă). */
async function loadFonts(card: StudioCard): Promise<void> {
  if (!document.fonts?.load) return
  const css = getComputedStyle(document.documentElement)
  const display = css.getPropertyValue('--font-display').trim() || 'system-ui, sans-serif'
  const sans = css.getPropertyValue('--font-sans').trim() || 'system-ui, sans-serif'
  const text = `${card.headline} ${card.sub} ${card.credit} ${card.brand} ${card.outro}`
  await Promise.all([document.fonts.load(`700 80px ${display}`, text), document.fonts.load(`600 40px ${sans}`, text)]).catch(() => undefined)
}

// ------------------------------------------------ redarea clipului pe cadre

/**
 * Imaginea: pornește fiecare cadru video la timp, îi schimbă viteza (încet la început, repede spre tăietură),
 * îl ține pe loc în momentul înghețat și pregătește din vreme playerul următor.
 * Sunetul: un al treilea player, care merge neîntrerupt de la `plan.audioStart`.
 */
class Playback {
  private videos: { seg: VideoSeg; enter: number }[] = []
  private started = -1
  private prepared = 1
  private video: LoadedVideo
  private rig: AudioRig | null
  private plan: EditPlan
  private heard = new Float32Array(256)

  constructor(video: LoadedVideo, plan: EditPlan, rig: AudioRig | null) {
    this.video = video
    this.rig = rig
    this.plan = plan
    plan.segments.forEach((seg, i) => {
      if (seg.kind === 'video') this.videos.push({ seg, enter: i > 0 ? plan.transitions[i - 1].dur : 0 })
    })
  }

  /** Duce playerele la primele două cadre video și sunetul la locul lui, înainte să pornească înregistrarea. */
  async prepare(): Promise<void> {
    const [first, second] = this.videos
    const { els, sound, duration } = this.video
    els.forEach((el) => {
      el.pause()
      el.muted = true
      el.playbackRate = 1
    })
    sound.pause()
    sound.loop = duration < this.plan.total + 0.5 // clip mai scurt decât editul: sunetul o ia de la capăt
    await Promise.all([
      first ? seekTo(els[first.seg.slot], first.seg.src) : undefined,
      second ? seekTo(els[second.seg.slot], second.seg.src) : undefined,
      this.rig ? seekTo(sound, this.plan.audioStart ?? 0) : undefined,
    ])
  }

  /** Pornește sunetul. Între `play()` și primele sunete trec câteva zecimi de secundă: editul pornește abia când se aud. */
  startSound() {
    if (!this.rig) return
    this.rig.master.gain.setTargetAtTime(1, this.rig.ctx.currentTime, 0.01)
    void this.video.sound.play().catch(() => undefined)
  }

  /** A ajuns sunetul din player în WebAudio? */
  soundArrived(): boolean {
    if (!this.rig) return true
    this.rig.probe.getFloatTimeDomainData(this.heard)
    return this.heard.some((x) => Math.abs(x) > 1e-5)
  }

  update(t: number) {
    const els = this.video.els
    const upcoming = this.videos[this.started + 1]
    if (upcoming && t >= upcoming.seg.start) this.started++
    const cur = this.videos[this.started]
    if (cur) {
      const el = els[cur.seg.slot]
      const rate = t > cur.seg.start + cur.seg.dur ? 0 : rateAt(cur.seg, t)
      if (rate <= 0) {
        if (!el.paused) el.pause()
      } else {
        if (Math.abs(el.playbackRate - rate) > 0.04) el.playbackRate = rate
        if (el.paused) void el.play().catch(() => undefined)
      }
      // după ce cadrul de acum a intrat de tot, playerul celălalt e liber: îl ducem la cadrul video care urmează
      if (this.prepared < this.started + 1 && t >= cur.seg.start + cur.enter + 0.03) {
        this.prepared = this.started + 1
        const free = els[cur.seg.slot === 0 ? 1 : 0]
        const then = this.videos[this.started + 1]
        free.pause()
        if (then) {
          try {
            free.playbackRate = 1
            free.currentTime = clamp(then.seg.src, 0, Math.max(0, this.video.duration - 0.05))
          } catch {
            /* rămâne unde e */
          }
        }
      }
    }
    if (this.rig) {
      const now = this.rig.ctx.currentTime
      this.rig.master.gain.setTargetAtTime(clamp((this.plan.total - t) / 0.5), now, 0.02)
    }
  }

  stop() {
    this.video.els.forEach((el) => {
      el.pause()
      el.playbackRate = 1
    })
    this.video.sound.pause()
    if (this.rig) {
      const now = this.rig.ctx.currentTime
      this.rig.master.gain.cancelScheduledValues(now)
      this.rig.master.gain.setTargetAtTime(0, now, 0.01)
    }
  }
}

// ------------------------------------------------ previzualizarea statică și înregistrarea

interface Job {
  canvas: HTMLCanvasElement
  media: StudioMedia
  plan: EditPlan
  card: StudioCard
  size: StudioSize
}

/** Desenează un cadru de început, cu titlul pe el, ca omul să vadă cum va arăta editul înainte să-l facă. */
export async function drawPoster(job: Job, stillWanted: () => boolean): Promise<void> {
  await loadFonts(job.card)
  const first = job.plan.segments[0]
  if (first.kind === 'video' && job.media.video) {
    const el = job.media.video.els[first.slot]
    el.pause()
    await seekTo(el, first.src + 0.3)
  }
  if (!stillWanted()) return
  const stage = stageFor(job.canvas)
  stage.setJob({ media: job.media, plan: job.plan, card: job.card, ...sizeOf(job.size) })
  // titlul întreg, chiar înainte să plece
  stage.frame(Math.min(1.75, Math.max(0.9, first.dur * 0.6)))
}

export interface RenderResult {
  blob: Blob
  /** tipul fișierului, fără codecuri: video/mp4 sau video/webm */
  mime: string
  ext: 'mp4' | 'webm'
  /** cadre pe secundă, în medie, cât s-a făcut editul */
  fps: number
  /** true dacă editul a ieșit fără sunet */
  silent: boolean
  width: number
  height: number
  seconds: number
  /** true dacă am coborât singuri la 720 × 1280, pentru că dispozitivul nu ținea pasul la calitatea mare */
  lowered: boolean
}

export interface RenderJob extends Job {
  onProgress(fraction: number): void
  signal: AbortSignal
}

/**
 * Prima înregistrare dintr-o pagină pornește greu (codorul video are nevoie de până la o secundă), iar în timpul ăsta
 * imaginea și sunetul ajung în fișier decalate. De aceea facem întâi o înregistrare de probă, pe care o aruncăm:
 * după ea, cea adevărată pornește pe loc și rămâne sincronizată. (Măsurat în Chrome, cu o „clachetă” sintetică.)
 */
function warmRecorder(stream: MediaStream, mimeType: string, draw: () => void): Promise<void> {
  return new Promise((resolve) => {
    let probe: MediaRecorder
    try {
      probe = new MediaRecorder(stream, { mimeType })
    } catch {
      return resolve()
    }
    let raf = 0
    let over = false
    const finish = () => {
      if (over) return
      over = true
      cancelAnimationFrame(raf)
      window.clearTimeout(limit)
      resolve()
    }
    const stop = () => {
      try {
        if (probe.state !== 'inactive') probe.stop()
        else finish()
      } catch {
        finish()
      }
      window.setTimeout(finish, 600) // dacă oprirea nu e anunțată
    }
    const loop = () => {
      draw() // pânza trebuie să se schimbe, altfel codorul nu primește cadre
      raf = requestAnimationFrame(loop)
    }
    probe.onstart = () => window.setTimeout(stop, 160)
    probe.onstop = finish
    probe.onerror = finish
    const limit = window.setTimeout(stop, 2500)
    try {
      probe.start()
    } catch {
      return finish()
    }
    raf = requestAnimationFrame(loop)
  })
}

/** cât așteptăm cel mult ca sunetul să pornească, înainte să dăm drumul editului fără el */
const SOUND_WAIT_MS = 1500
/** peste atâtea milisecunde pe cadru, editul nu mai iese cursiv la 30 de cadre pe secundă */
const SLOW_FRAME_MS = 26

/**
 * Redă editul pe pânză și îl înregistrează. Trebuie chemată direct din apăsarea unui buton:
 * browserele pornesc sunetul și clipurile doar după un gest al omului.
 */
export async function renderEdit(job: RenderJob): Promise<RenderResult> {
  const problem = unsupportedReason()
  const mimeType = recorderMime()
  if (problem || !mimeType) throw new StudioError('unsupported', problem ?? 'Browserul ăsta nu poate salva video.')
  const { canvas, media, plan, card, signal } = job
  const video = plan.segments.some((s) => s.kind === 'video') ? media.video : null

  // 1. înainte de orice așteptare, cât încă suntem „în” apăsarea butonului: deblocăm sunetul și playerele
  const rig = video ? audioRig(video) : null
  const unlock: Promise<unknown>[] = []
  if (rig) unlock.push(rig.ctx.resume().catch(() => undefined))
  if (video) {
    for (const el of video.els) {
      el.muted = true
      unlock.push(el.play().then(() => el.pause()).catch(() => undefined))
    }
    if (rig) unlock.push(video.sound.play().then(() => video.sound.pause()).catch(() => undefined))
  }
  await Promise.all(unlock)
  await loadFonts(card)

  // 2. scena: o pregătim, îi încălzim shaderele și măsurăm dacă dispozitivul ține pasul
  const stage = stageFor(canvas)
  let size = sizeOf(job.size)
  stage.setJob({ media, plan, card, ...size })
  const playback = video ? new Playback(video, plan, rig) : null
  await playback?.prepare()
  if (signal.aborted) throw new StudioError('cancelled', 'Editul a fost oprit.')
  let lowered = false
  if (stage.warmUp(SLOW_FRAME_MS) > SLOW_FRAME_MS && job.size === 1080) {
    lowered = true
    size = sizeOf(720)
    stage.setJob({ media, plan, card, ...size })
    stage.warmUp(SLOW_FRAME_MS)
  }
  stage.frame(0)

  // 3. pânza și sunetul intră în același flux, pe care îl înregistrăm
  const picture = canvas.captureStream(30)
  const stream = new MediaStream(picture.getVideoTracks())
  if (rig) rig.dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t))
  let recorder: MediaRecorder
  try {
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: size.width === 1080 ? 10_000_000 : 6_000_000,
      audioBitsPerSecond: 160_000,
    })
  } catch {
    picture.getTracks().forEach((t) => t.stop())
    throw new StudioError('unsupported', 'Browserul ăsta nu poate salva video. Încearcă Chrome, Edge sau Safari, aduse la zi.')
  }
  await warmRecorder(stream, recorder.mimeType || mimeType, () => stage.frame(0))
  if (signal.aborted) {
    picture.getTracks().forEach((t) => t.stop())
    throw new StudioError('cancelled', 'Editul a fost oprit.')
  }
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data)
  }

  let raf = 0
  let stopTimer = 0
  let onHidden: (() => void) | null = null
  let onAbort: (() => void) | null = null
  try {
    return await new Promise<RenderResult>((resolve, reject) => {
      let settled = false
      let failure: StudioError | null = null
      let t0 = -1
      let frames = 0
      let elapsed = 0
      let lastDraw = -1e9
      let rolling = 0

      const fail = (error: StudioError) => {
        if (settled || failure) return
        failure = error
        cancelAnimationFrame(raf)
        playback?.stop()
        if (recorder.state !== 'inactive') recorder.stop()
        else {
          settled = true
          reject(error)
        }
      }
      recorder.onerror = () => fail(new StudioError('record', 'Înregistrarea s-a oprit. Încearcă din nou sau alege calitatea rapidă.'))
      recorder.onstop = () => {
        if (settled) return
        settled = true
        if (failure) return reject(failure)
        const mime = (recorder.mimeType || mimeType).split(';')[0] || 'video/webm'
        const blob = new Blob(chunks, { type: mime })
        if (!blob.size) return reject(new StudioError('record', 'Editul a ieșit gol. Încearcă din nou sau alege calitatea rapidă.'))
        resolve({
          blob,
          mime,
          ext: mime.includes('mp4') ? 'mp4' : 'webm',
          fps: elapsed > 0 ? frames / elapsed : 0,
          silent: !rig,
          width: size.width,
          height: size.height,
          seconds: plan.total,
          lowered,
        })
      }
      onAbort = () => fail(new StudioError('cancelled', 'Editul a fost oprit.'))
      signal.addEventListener('abort', onAbort)
      // într-o filă ascunsă browserul nu mai desenează, iar editul ar ieși înghețat
      onHidden = () => {
        if (document.hidden) fail(new StudioError('hidden', 'Editul s-a oprit pentru că ai plecat din pagină. Ține pagina deschisă cât se face.'))
      }
      document.addEventListener('visibilitychange', onHidden)

      const tick = (now: number) => {
        if (settled || failure) return
        if (t0 < 0) {
          // înregistrarea stă pe pauză până când sunetul chiar se aude; atunci pornesc împreună, fără început „mort”
          stage.frame(0)
          const waited = now - rolling
          if ((waited > 60 && (playback?.soundArrived() ?? true)) || waited > SOUND_WAIT_MS) {
            if (recorder.state === 'paused') recorder.resume()
            t0 = now
          } else {
            raf = requestAnimationFrame(tick)
            return
          }
        }
        // pe ecranele rapide (120 Hz și peste) nu desenăm mai des de 60 de ori pe secundă: fișierul are oricum 30
        if (now - lastDraw < 15 && (now - t0) / 1000 < plan.total) {
          raf = requestAnimationFrame(tick)
          return
        }
        lastDraw = now
        elapsed = (now - t0) / 1000
        const t = Math.min(elapsed, plan.total)
        try {
          playback?.update(t)
          stage.frame(t)
        } catch {
          return fail(new StudioError('record', 'Editul nu a putut fi desenat. Încearcă din nou sau alege calitatea rapidă.'))
        }
        frames++
        job.onProgress(t / plan.total)
        if (elapsed >= plan.total) {
          playback?.stop()
          // încă o clipă, ca ultimele cadre să ajungă în fișier
          stopTimer = window.setTimeout(() => {
            if (recorder.state !== 'inactive') recorder.stop()
          }, 160)
          return
        }
        raf = requestAnimationFrame(tick)
      }

      try {
        recorder.start()
      } catch {
        return fail(new StudioError('record', 'Înregistrarea nu a putut porni. Încearcă din nou.'))
      }
      try {
        recorder.pause()
      } catch {
        /* fără pauză, fișierul începe cu o clipă de imagine nemișcată */
      }
      playback?.startSound()
      rolling = performance.now()
      raf = requestAnimationFrame(tick)
    })
  } finally {
    cancelAnimationFrame(raf)
    window.clearTimeout(stopTimer)
    if (onAbort) signal.removeEventListener('abort', onAbort)
    if (onHidden) document.removeEventListener('visibilitychange', onHidden)
    playback?.stop()
    picture.getTracks().forEach((t) => t.stop())
  }
}
