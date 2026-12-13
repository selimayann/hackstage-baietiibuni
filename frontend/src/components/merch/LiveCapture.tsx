// Owner: Alex (#270, #281). „Captură live”: un AI urmărește live-ul unui concert și face singur merch din el.
// 1. Sursa: tab-ul sau ecranul pe care rulează transmisiunea (NIBIRU, Beach, Please! sau orice concert live), un
//    fișier video sau live-ul demo desenat de noi. Totul rulează în browser: serverul nu descarcă nicio transmisiune.
// 2. La 2 secunde luăm un cadru și îl notăm local (lumină, culoare, contrast, cât de mult s-a schimbat scena).
// 3. Cel mai bun cadru din fiecare fereastră pleacă la Claude (`/merch/analyze`): găsește artistul, decupajul,
//    stilul și culorile, și sare cadrele nepotrivite.
// 4. OpenAI (`/merch/stylize`, dacă e pornit) redesenează decupajul ca grafică de tricou; altfel, efectele din
//    aplicație. Peste el punem numele artistului, sloganul scris de artist sau textul propus de AI.
// 5. Modelul ajunge la artist (`pending`), care alege din contul lui ce păstrează la vânzare.
import { Clapperboard, FastForward, Film, ListVideo, MonitorPlay, Radio, Sparkles, Square, Wand2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import {
  analyzeMerchPhoto, checkMerchFrames, createMerchDesign, stylizeMerch,
  type CropBox, type MerchDesign, type MerchOptions, type MerchProduct, type MerchStyle,
} from '../../api/merch'
import { useAuth } from '../../state/AuthContext'
import { Badge, Button, Card, cn, Input, Select } from '../ui'
import { autoCrop, cropToDataUrl, exportDesign, type Lettering, loadDesignFonts, PALETTES, renderDesign, STYLE_LABEL, type DesignSpec } from './design'
import { demoMoments } from './moments'
import MerchPreview, { type PreviewItem } from './MerchPreview'
import TeeThumb from './TeeThumb'
import { cutoutPerson, findPerson, loadPersonGate, type Person, personRank, type Silhouette } from './personGate'
import type { PoseLandmarker } from '@mediapipe/tasks-vision'
// Clipul oficial Beach, Please! (Ian x Azteca), servit de noi; sursa e în ./media/SURSA.md
import clipMp4 from './media/beach-please-ian-azteca.mp4'
import clipWebm from './media/beach-please-ian-azteca.webm'
// Momentele bune din concertul lui IAN de la Beach, Please! (clipul oficial de 44:30), lipite într-un singur fișier
import ianClip from './media/beach-please-ian.webm'
import ReplayTimeline from './ReplayTimeline'
import { clock, CONCERT, type Mark, planReplay, type ReplayMoment, span } from './replay'

/** H.264 unde merge (Safari, Chrome), altfel VP9: Chromium și Firefox pe Linux nu au mereu H.264. */
const officialClip = () =>
  document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"') ? clipMp4 : clipWebm

/** Artistul din fiecare clip servit de noi. */
const CLIP_ARTISTS: Partial<Record<Source, string>> = { reluare: 'ian', clip: 'ian-azteca' }

type Source = 'reluare' | 'clip' | 'demo' | 'ecran' | 'fisier'
type TextMode = 'nume' | 'slogan' | 'ai'

const SAMPLE_MS = 500        // cât de des luăm un cadru
const WINDOW_MS = 12000      // cât de des trimitem cel mai bun cadru la Claude (limita serverului: 6 pe minut)
const WORK_MAX = 2560        // latura lungă a cadrului din care facem printul: 1080p și 2K rămân întregi, 4K se micșorează
const ANALYZE_MAX = 1024     // latura lungă a copiei trimise la Claude
const REPLAY_SAMPLE_MS = 250  // în reluare vedem doar câteva secunde pe moment, deci luăm cadre mai des
const SKIP_MS = 1600         // cât durează saltul peste o parte fără reacții
const TRIES = 3              // câte cadre încearcă Claude la un moment din reluare
const MIN_SCORE = 0.12       // sub atât, cadrul e prea întunecat sau prea șters (concertele sunt întunecate)
const MIN_DIFF = 0.036       // cât de diferită trebuie să fie amprenta (8x5 culori) de un moment deja prins

interface Candidate { frame: HTMLCanvasElement; print: Float32Array; score: number; at: Date; person: Person | null; t: number | null; song: string | null }
interface Made { id: string; title: string; image: string; ai: boolean; note: string }
/** Un cadru bun din care încă nu s-a făcut tricou. Îl ținem ca JPEG, nu ca pixeli: un cadru 1080p brut are 8 MB. */
interface Spare { id: number; src: string; c: Omit<Candidate, 'frame'>; note: string | null; used: boolean; refused?: boolean }
interface LogLine { id: number; at: string; text: string; tone: 'muted' | 'ok' | 'warn' }

/** Clipul întreg, în memorie: salturile sunt instant, iar service worker-ul nu poate pune în cache bucăți (206). */
async function clipUrl(src: string): Promise<string> {
  const res = await fetch(src)
  if (!res.ok) throw new Error('Nu am putut încărca clipul.')
  return URL.createObjectURL(await res.blob())
}

const hhmm = (d: Date) => d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Cadrul curent al sursei, la cel mult `max` pixeli pe latura lungă. */
function grab(video: HTMLVideoElement, max: number, into?: HTMLCanvasElement): HTMLCanvasElement | null {
  const w = video.videoWidth, h = video.videoHeight
  if (!w || !h) return null
  const k = Math.min(1, max / Math.max(w, h))
  const c = into ?? document.createElement('canvas')
  const cw = Math.round(w * k), ch = Math.round(h * k)
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch }
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(video, 0, 0, c.width, c.height)
  return c
}

/** Amprenta cadrului: 8x5 culori. Rezistă la mișcarea camerei, dar deosebește momentele (măsurat pe live-ul demo). */
function fingerprint(frame: HTMLCanvasElement): Float32Array {
  const c = document.createElement('canvas')
  c.width = 8
  c.height = 5
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(frame, 0, 0, 8, 5)
  const { data } = ctx.getImageData(0, 0, 8, 5)
  const out = new Float32Array(8 * 5 * 3)
  for (let i = 0; i < 40; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = data[i * 4 + k] / 255
  return out
}

/** Nota locală a cadrului (0..1) și o miniatură în tonuri de gri, ca să vedem cât s-a schimbat scena. */
function scoreFrame(frame: HTMLCanvasElement, prev: Float32Array | null): { score: number; thumb: Float32Array } {
  const W = 48, H = 27
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(frame, 0, 0, W, H)
  const { data } = ctx.getImageData(0, 0, W, H)
  const thumb = new Float32Array(W * H)
  let sum = 0, sum2 = 0, sat = 0, hi = 0
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    thumb[i] = l
    sum += l
    sum2 += l * l
    sat += Math.max(r, g, b) - Math.min(r, g, b)
    if (l > 0.75) hi++
  }
  const n = W * H
  const mean = sum / n
  const contrast = Math.sqrt(Math.max(0, sum2 / n - mean * mean))
  const color = sat / n
  const lights = Math.min(1, (hi / n) * 8)
  const change = prev ? diff(thumb, prev) : 0
  // ecran negru sau alb complet: nu e un moment
  if (mean < 0.06 || mean > 0.94) return { score: 0, thumb }
  const k = (v: number) => Math.min(1, v)
  const score = k(contrast * 3) * 0.5 + k(color * 3) * 0.3 + lights * 0.05 + k(change * 4) * 0.15
  return { score, thumb }
}

/**
 * Decupajul 3:4 pentru un cadru din live. Pornim de la înălțimea dată de Claude (creștet → talie) și tăiem
 * din lățime, nu invers: altfel zona se lungește în jos și prinde subtitrarea scrisă peste video.
 * Cel puțin 38% din înălțimea cadrului, ca printul să nu fie un detaliu neclar.
 */
function liveCrop(box: CropBox, imgW: number, imgH: number, aspect = 3 / 4): CropBox {
  let h = Math.max(box.h, 0.38) * imgH
  let w = h * aspect
  if (w > imgW) { w = imgW; h = w / aspect }
  if (h > imgH) { h = imgH; w = h * aspect }
  const cx = (box.x + box.w / 2) * imgW
  const x = Math.min(Math.max(0, cx - w / 2), imgW - w)
  // ținem creștetul unde l-a pus Claude, cu puțin aer deasupra
  const y = Math.min(Math.max(0, box.y * imgH - h * 0.04), imgH - h)
  return { x: x / imgW, y: y / imgH, w: w / imgW, h: h / imgH }
}

function diff(a: Float32Array, b: Float32Array) {
  let d = 0
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i])
  return d / a.length
}

/** Cea mai deschisă culoare din paletă, ca textul să se vadă pe tricoul închis. */
function lightest(palette: string[]): string {
  const lum = (hex: string) => {
    const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
    return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)
  }
  const best = [...palette].sort((a, b) => lum(b) - lum(a))[0]
  return best && lum(best) > 150 ? best : '#f3f1ea'
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Nu am putut citi imaginea.'))
    img.src = src
  })
}

/** Live-ul demo: cadrele desenate de noi (`moments.ts`), cu mișcare de cameră, lumini și pauze întunecate între piese. */
async function demoStream(artist: { slug: string; name: string }): Promise<{ stream: MediaStream; stop: () => void }> {
  const frames = await Promise.all(demoMoments(artist).map((m) => loadImage(m.image)))
  const c = document.createElement('canvas')
  c.width = 1280
  c.height = 720
  const ctx = c.getContext('2d')!
  const SHOT = 7000, GAP = 1600
  const t0 = performance.now()
  let raf = 0
  const draw = () => {
    const t = performance.now() - t0
    const k = Math.floor(t / (SHOT + GAP))
    const local = t - k * (SHOT + GAP)
    const img = frames[k % frames.length]
    ctx.fillStyle = '#05040a'
    ctx.fillRect(0, 0, c.width, c.height)
    if (local < SHOT) {
      const p = local / SHOT
      const z = 1.05 + 0.12 * p
      const w = c.width * z, h = c.height * z
      ctx.globalAlpha = Math.min(1, local / 500, (SHOT - local) / 500)
      ctx.drawImage(img, (c.width - w) / 2 - 30 * p, (c.height - h) / 2 - 12 * p, w, h)
      // reflectoare care trec peste scenă
      const sx = c.width * (0.5 + 0.4 * Math.sin(t / 900))
      const g = ctx.createRadialGradient(sx, 0, 10, sx, 0, 520)
      g.addColorStop(0, 'rgba(255,255,255,0.28)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(c.width - 214, 24, 190, 44)
    ctx.fillStyle = '#ff3355'
    ctx.beginPath()
    ctx.arc(c.width - 190, 46, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = '700 22px system-ui, sans-serif'
    ctx.fillText('LIVE · DEMO', c.width - 174, 54)
    raf = requestAnimationFrame(draw)
  }
  draw()
  const stream = c.captureStream(15)
  return { stream, stop: () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()) } }
}

export default function LiveCapture({ options, onSent }: { options: MerchOptions; onSent?: () => void }) {
  const { user } = useAuth()
  const isArtist = user?.role === 'artist'
  const clipArtist = (src: Source) => options.artists.find((a) => a.slug === CLIP_ARTISTS[src])?.slug
  const [artist, setArtist] = useState(isArtist ? user?.artist_slug ?? '' : clipArtist('reluare') ?? '')
  const [source, setSource] = useState<Source>('reluare')
  const [file, setFile] = useState<File | null>(null)
  const [textMode, setTextMode] = useState<TextMode>('nume')
  const [slogan, setSlogan] = useState('')
  const [product, setProduct] = useState<MerchProduct>('tricou')
  const [color, setColor] = useState('negru')
  const [maxMoments, setMaxMoments] = useState(3)
  // stilul ales de om; „ai” lasă alegerea la Claude
  const [look, setLook] = useState<MerchStyle | 'ai'>('bootleg')

  const [running, setRunning] = useState(false)
  const [loading, setLoading] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [seen, setSeen] = useState(0)
  const [noArtist, setNoArtist] = useState(0)
  const [best, setBest] = useState<number | null>(null)
  const [working, setWorking] = useState<string | null>(null)
  const [made, setMade] = useState<Made[]>([])
  const [spares, setSpares] = useState<Spare[]>([])
  const [preview, setPreview] = useState<PreviewItem | null>(null)
  const [extra, setExtra] = useState(false)
  const [log, setLog] = useState<LogLine[]>([])

  // reluarea: unde suntem în concert și ce a hotărât AI-ul pentru fiecare secundă văzută
  const [head, setHead] = useState(0)
  const [skipping, setSkipping] = useState<{ from: number; to: number } | null>(null)
  const [current, setCurrent] = useState<number | null>(null)
  const [marks, setMarks] = useState<Mark[]>([])
  const plan = useMemo(() => planReplay(maxMoments), [maxMoments])
  const segment = useRef<ReplayMoment | null>(null)
  const run = useRef(0)

  const video = useRef<HTMLVideoElement>(null)
  const stopSource = useRef<(() => void) | null>(null)
  const timers = useRef<number[]>([])
  const pool = useRef<Candidate[]>([])
  const kept = useRef<Float32Array[]>([])
  const prevThumb = useRef<Float32Array | null>(null)
  const busy = useRef(false)
  const detector = useRef<PoseLandmarker | null>(null)
  const count = useRef(0)
  const logId = useRef(0)
  const runningRef = useRef(false)
  // cadrul de lucru, refolosit la fiecare secundă
  const scratch = useRef<HTMLCanvasElement | null>(null)
  const spareId = useRef(0)
  const refusal = useRef<string | null>(null)

  const artistObj = options.artists.find((a) => a.slug === artist)
  const artistName = artistObj?.name ?? ''
  const colorHex = options.colors.find((c) => c.id === color)?.hex ?? '#141414'
  const textMissing = textMode === 'slogan' && !slogan.trim()
  const missing = !artist ? 'Alege artistul de pe scenă.' : textMissing ? 'Scrie sloganul artistului.' : source === 'fisier' && !file ? 'Alege fișierul video.' : null

  const say = (text: string, tone: LogLine['tone'] = 'muted') =>
    setLog((l) => [{ id: ++logId.current, at: hhmm(new Date()), text, tone }, ...l].slice(0, 40))

  useEffect(() => { void loadDesignFonts() }, [])
  useEffect(() => () => stop(), [])   // eslint-disable-line react-hooks/exhaustive-deps

  // config citit de procesare la momentul în care rulează, fără să repornim captura
  const cfg = useRef({ artist, artistName, textMode, slogan, product, color, maxMoments, look })
  useEffect(() => { cfg.current = { artist, artistName, textMode, slogan, product, color, maxMoments, look } }, [artist, artistName, textMode, slogan, product, color, maxMoments, look])

  function stop() {
    runningRef.current = false
    run.current += 1
    segment.current = null
    setSkipping(null)
    setCurrent(null)
    timers.current.forEach((t) => clearInterval(t))
    timers.current = []
    stopSource.current?.()
    stopSource.current = null
    if (video.current) {
      video.current.pause()
      video.current.srcObject = null
      video.current.removeAttribute('src')
    }
    setRunning(false)
  }

  async function start() {
    if (missing || !artistObj) return
    setStartError(null)
    const v = video.current!
    try {
      if (source === 'demo') {
        const d = await demoStream(artistObj)
        v.srcObject = d.stream
        stopSource.current = d.stop
      } else if (source === 'ecran') {
        if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('Browserul tău nu poate captura ecranul. Încearcă Chrome sau Edge pe calculator.')
        const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false })
        v.srcObject = s
        s.getVideoTracks()[0]?.addEventListener('ended', () => { say('Partajarea ecranului s-a oprit.', 'warn'); stop() })
        stopSource.current = () => s.getTracks().forEach((t) => t.stop())
      } else if (source === 'reluare') {
        const url = await clipUrl(ianClip)
        v.src = url
        v.loop = false
        stopSource.current = () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url) }
      } else if (source === 'clip') {
        const url = await clipUrl(officialClip())
        v.src = url
        v.loop = true
        stopSource.current = () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url) }
      } else if (file) {
        const url = URL.createObjectURL(file)
        v.src = url
        v.loop = true
        stopSource.current = () => URL.revokeObjectURL(url)
      }
      v.muted = true
      await v.play()
      if (source === 'reluare') v.pause()
    } catch (e) {
      stop()
      const denied = e instanceof DOMException && e.name === 'NotAllowedError'
      setStartError(denied ? 'Nu ai ales ce să partajezi. Apasă din nou și alege tab-ul cu live-ul.' : e instanceof Error ? e.message : 'Nu am putut porni sursa.')
      return
    }
    try {
      detector.current = await loadPersonGate()
      say('Detectorul de poză (MediaPipe) rulează în browser: cadrele fără artist nu mai ajung la Claude.')
    } catch {
      detector.current = null
      say('Detectorul de poză nu a pornit în browserul ăsta. Las doar Claude să aleagă cadrele.', 'warn')
    }
    pool.current = []
    kept.current = []
    prevThumb.current = null
    count.current = 0
    setSeen(0)
    setNoArtist(0)
    setBest(null)
    setMade([])
    setSpares([])
    setHead(0)
    setMarks([])
    runningRef.current = true
    setRunning(true)
    // butonul e jos în pagină: aducem video-ul și bara de timp în față
    requestAnimationFrame(() => v.closest('[data-live]')?.scrollIntoView({ block: 'start' }))
    if (source === 'reluare') {
      say(`Reluarea concertului (${clock(CONCERT.duration)}). Din ${CONCERT.comments} de comentarii, Haiku a ales minutele cu reacții. Urmăresc ${plan.length}, restul le sar.`, 'ok')
      timers.current.push(window.setInterval(sample, REPLAY_SAMPLE_MS))
      void replay(plan, ++run.current)
      return
    }
    say(`Urmăresc live-ul cu ${artistObj.name}. Caut cel mult ${maxMoments} momente.`, 'ok')
    timers.current.push(window.setInterval(sample, SAMPLE_MS), window.setInterval(() => void pick(), WINDOW_MS))
  }

  /** Trece prin concert: sare părțile fără reacții, vede momentele bune și alege din fiecare un cadru. */
  async function replay(moments: ReplayMoment[], id: number) {
    const v = video.current!
    const alive = () => runningRef.current && run.current === id
    const tick = () => new Promise<void>((ok) => setTimeout(ok, 100))   // bara se mișcă de 10 ori pe secundă, destul și pe un telefon
    const skipTo = async (from: number, to: number) => {
      setCurrent(null)
      setSkipping({ from, to })
      const t0 = performance.now()
      for (let k = 0; k < 1 && alive(); ) {
        await tick()
        k = Math.min(1, (performance.now() - t0) / SKIP_MS)
        setHead(from + (to - from) * k)
      }
      if (alive()) { setSkipping(null); say(`Sărit ${clock(from)}–${clock(to)} (${span(to - from)}): fără reacții mari.`) }
    }
    let at = 0
    try {
      for (const [i, m] of moments.entries()) {
        await skipTo(at, m.from)
        if (!alive()) return
        pool.current = []
        v.currentTime = m.file
        await v.play()
        segment.current = m
        setCurrent(i)
        const end = m.file + m.to - m.from
        while (alive() && v.currentTime < end - 0.05 && !v.ended) {
          await tick()
          // cât se face saltul în fișier, currentTime poate fi încă puțin înainte de bucată
          setHead(Math.min(m.to, Math.max(m.from, m.from + v.currentTime - m.file)))
        }
        if (!alive()) return
        v.pause()
        segment.current = null
        at = m.to
        const tries = pool.current.splice(0)
        let asked = 0
        let done = false
        const held: [Candidate, string | null][] = []   // cadrele bune nefolosite, verificate la final de moment
        if (!tries.length) say(`La ${clock(m.at)} artistul nu se vede destul de bine. Trec mai departe.`, 'warn')
        for (const c of tries) {
          // după un refuz, cadrele aproape la fel (același plan cu publicul) nu mai merită un apel
          if (done || asked >= TRIES || kept.current.some((x) => diff(x, c.print) < MIN_DIFF)) { held.push([c, null]); continue }
          asked += 1
          refusal.current = null
          done = await makeDesign(c)
          if (!alive()) return
          if (done) setMarks((l) => [...l, { t: c.t!, kind: 'prins' }])
          else held.push([c, refusal.current])
        }
        await keepSpares(held)
        if (!alive()) return
        setWorking(null)
      }
      await skipTo(at, CONCERT.duration)
      if (!alive()) return
      say(`Gata: ${count.current} modele din ${moments.length} momente. Organizatorul le trimite la artist din „Preț și stoc”.`, 'ok')
      stop()
    } catch (e) {
      if (!alive()) return
      stop()
      setStartError(e instanceof Error ? e.message : 'Reluarea s-a oprit.')
    }
  }

  function sample() {
    const v = video.current
    if (!v || !runningRef.current) return
    const m = segment.current
    if (source === 'reluare' && (!m || v.seeking)) return   // între momente nu ne uităm la cadre
    const t = m ? m.from + v.currentTime - m.file : null
    const mark = (kind: Mark['kind']) => { if (t !== null) setMarks((l) => [...l, { t, kind }]) }
    const frame = grab(v, WORK_MAX, (scratch.current ??= document.createElement('canvas')))
    if (!frame) return
    const { score, thumb } = scoreFrame(frame, prevThumb.current)
    prevThumb.current = thumb
    setSeen((n) => n + 1)
    setBest((b) => Math.max(b ?? 0, score))
    if (score < MIN_SCORE) { mark('sarit'); return }
    const print = fingerprint(frame)
    if (kept.current.some((k) => diff(k, print) < MIN_DIFF)) { mark('sarit'); return }
    // fără un om destul de mare în cadru (doar reflectoare, ecrane, fum), cadrul nu e un moment cu artistul
    let person: Person | null = null
    if (detector.current) {
      try { person = findPerson(detector.current, frame) } catch { person = null }
      if (!person) { setNoArtist((n) => n + 1); mark('sarit'); return }
    }
    // clar, cu fața liberă și de aproape; fără detector rămâne nota de lumină și contrast
    const rank = person ? personRank(person) : score
    mark('bun')
    // cadrele din aceeași secundă sunt aproape la fel: îl păstrăm pe cel mai bun
    const now = Date.now()
    const twin = pool.current.findIndex((c) => (t !== null && c.t !== null ? Math.abs(c.t - t) : Math.abs(now - c.at.getTime()) / 1000) < 1.2)
    if (twin >= 0) {
      if (pool.current[twin].score >= rank) return
      pool.current.splice(twin, 1)
    } else if (pool.current.length >= 4 && pool.current[pool.current.length - 1].score >= rank) return
    const still = document.createElement('canvas')
    still.width = frame.width
    still.height = frame.height
    still.getContext('2d')!.drawImage(frame, 0, 0)
    pool.current.push({ frame: still, print, score: rank, at: new Date(), person, t, song: m && m.song_on_print !== false ? m.song : null })
    pool.current.sort((a, b) => b.score - a.score)
    pool.current.length = Math.min(pool.current.length, 4)
  }

  /**
   * Din cadrele nefolosite ale unui moment, le păstrează doar pe cele cu artistul: întâi detectorul (fața liberă,
   * filmat de aproape), apoi Claude, o singură dată pentru tot momentul (publicul și planurile largi ies).
   */
  async function keepSpares(held: [Candidate, string | null][]) {
    const list = held
      .filter(([c]) => !c.person || (c.person.close >= 0.22 && c.person.face >= 0.5))
      .sort((a, b) => b[0].score - a[0].score)
      .slice(0, 8)
    if (!list.length) return
    setWorking('Claude verifică celelalte cadre din moment…')
    let ok: (boolean | null)[] = list.map(() => null)
    try {
      const thumbs = list.map(([c]) => {
        const k = Math.min(1, 512 / Math.max(c.frame.width, c.frame.height))
        const t = document.createElement('canvas')
        t.width = Math.round(c.frame.width * k)
        t.height = Math.round(c.frame.height * k)
        t.getContext('2d')!.drawImage(c.frame, 0, 0, t.width, t.height)
        return t.toDataURL('image/jpeg', 0.8)
      })
      ok = (await checkMerchFrames({ images: thumbs, artist_slug: cfg.current.artist, look: list[0][0].t === null ? undefined : CONCERT.look })).artist
    } catch { /* fără verificare: rămân doar cadrele filmate de aproape */ }
    for (const [i, [c, note]] of list.entries()) {
      if (ok[i] === true || (ok[i] === null && (c.person?.close ?? 0) >= 0.35)) spare(c, note)
    }
  }

  /** Pune deoparte un cadru bun nefolosit, ca omul să poată face tricou și din el. */
  function spare({ frame, ...c }: Candidate, note: string | null) {
    setSpares((l) => [...l, { id: ++spareId.current, src: frame.toDataURL('image/jpeg', 0.95), c, note, used: false }])
  }

  async function makeFromSpare(s: Spare) {
    setExtra(true)
    try {
      const img = await loadImage(s.src)
      const frame = document.createElement('canvas')
      frame.width = img.width
      frame.height = img.height
      frame.getContext('2d')!.drawImage(img, 0, 0)
      refusal.current = null
      const ok = await makeDesign({ ...s.c, frame }, true)
      const note = refusal.current
      if (ok || note) setSpares((l) => l.map((x) => (x.id === s.id ? { ...x, used: ok, refused: !ok, note: ok ? x.note : note } : x)))
    } finally {
      setWorking(null)
      setExtra(false)
    }
  }

  async function pick() {
    if (busy.current || !runningRef.current) return
    const c = pool.current.shift()
    pool.current = []
    if (!c) return
    busy.current = true
    try {
      await makeDesign(c)
    } finally {
      busy.current = false
      if (count.current >= cfg.current.maxMoments && runningRef.current) {
        say(`Gata: am prins ${count.current} momente. Organizatorul le trimite la artist din „Preț și stoc”.`, 'ok')
        stop()
      }
    }
  }

  /** true dacă modelul a plecat spre vânzare (întâi la organizator, apoi la artist). */
  async function makeDesign(c: Candidate, chosenByHand = false): Promise<boolean> {
    const { artist: slug, artistName: name, textMode: mode, slogan: sl, product: prod, color: col, look: chosen } = cfg.current
    // în reluare, minutul din concert; altfel, ora la care am prins cadrul
    const at = c.t === null ? hhmm(c.at) : clock(c.t)
    setWorking(`Claude se uită la cadrul de la ${at}…`)
    const small = document.createElement('canvas')
    const k = Math.min(1, ANALYZE_MAX / Math.max(c.frame.width, c.frame.height))
    small.width = Math.round(c.frame.width * k)
    small.height = Math.round(c.frame.height * k)
    small.getContext('2d')!.drawImage(c.frame, 0, 0, small.width, small.height)

    let crop: CropBox | null = null
    // fără Claude, fiecare moment primește alt stil, ca modelele să nu semene între ele
    const FALLBACK: MerchStyle[] = ['neon', 'duotone', 'halftone', 'poster', 'chrome', 'grunge']
    let style: MerchStyle = FALLBACK[count.current % FALLBACK.length]
    let palette = PALETTES[count.current % PALETTES.length]
    let headline: string | null = null
    let lettering: Lettering = (['lumina', 'ecran', 'fum'] as const)[count.current % 3]
    let subject: string | null = null
    let viaClaude = false
    try {
      const a = await analyzeMerchPhoto({ image: small.toDataURL('image/jpeg', 0.85), width: small.width, height: small.height, artist_slug: slug, live: true, look: c.t === null ? undefined : CONCERT.look })
      if (chosenByHand && !a.ai) {
        say('Claude nu răspunde acum, deci nu pot verifica dacă omul din cadru e artistul. Încearcă din nou mai târziu.', 'warn')
        return false
      }
      if (a.ai && !a.suitable && a.is_artist && chosenByHand) say(`Claude are o rezervă la ${at}: ${a.note ?? 'cadrul nu pare potrivit'} Îl fac, fiindcă l-ai ales tu.`, 'warn')
      else if (a.ai && !a.suitable) {
        refusal.current = a.note ?? 'cadrul nu e potrivit pentru un print'
        say(`Cadrul de la ${at} sărit: ${a.note ?? 'nu e potrivit pentru un print'}`, 'warn')
        kept.current.push(c.print)   // nu-l mai propunem
        return false
      }
      viaClaude = a.ai
      if (a.crop && a.suitable) crop = liveCrop(a.crop, c.frame.width, c.frame.height)
      if (a.style) style = a.style
      if (a.palette.length >= 2) palette = a.palette
      headline = a.headline
      if (a.lettering) lettering = a.lettering
      subject = a.subject
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) { say('Prea multe cadre la Claude într-un minut. Aștept puțin.', 'warn'); return false }
      if (chosenByHand) { say('Analiza AI nu a mers, deci nu pot verifica dacă omul din cadru e artistul. Încearcă din nou.', 'warn'); return false }
      say('Analiza AI nu a mers pe cadrul ăsta. Decupez automat.', 'warn')
    }
    // fără decupaj de la Claude: jumătatea de sus a omului găsit de detector, altfel zona cea mai luminoasă
    crop ??= c.person ? liveCrop({ ...c.person, h: c.person.h * 0.55 }, c.frame.width, c.frame.height) : autoCrop(c.frame)
    if (chosen !== 'ai') style = chosen
    kept.current.push(c.print)
    say(viaClaude ? `Moment prins la ${at}: ${subject ?? 'artistul pe scenă'} (nota ${Math.round(c.score * 100)}).` : `Moment prins la ${at} (nota ${Math.round(c.score * 100)}).`, 'ok')

    let ai: HTMLImageElement | null = null
    if (options.stylize) {
      setWorking('OpenAI redesenează decupajul ca grafică de tricou…')
      try {
        const r = await stylizeMerch({ image: cropToDataUrl(c.frame, crop), style, palette })
        ai = await loadImage(r.image)
      } catch (e) {
        say(`${e instanceof Error ? e.message : 'Stilul AI nu a mers.'} Folosesc efectele din aplicație.`, 'warn')
      }
    }

    const text = (mode === 'nume' ? name : mode === 'slogan' ? sl.trim() : headline ?? name).slice(0, 24)
    const subtitle = mode !== 'nume' ? name : c.t === null ? `LIVE ${c.at.toLocaleDateString('ro-RO')}` : `Beach, Please! · ${at}`
    // silueta artistului, ca numele să stea în spatele lui
    let who: Silhouette | null = null
    if (style === 'bootleg' && !ai && detector.current) {
      try { who = await cutoutPerson(detector.current, c.frame, crop) } catch { who = null }
    }
    const spec: DesignSpec = {
      photo: c.frame, crop, style, palette, shape: ai ? 'none' : style === 'bootleg' ? 'fade' : 'arc', intensity: 0.65, seed: count.current + 1, ai,
      text, textPos: style === 'bootleg' ? 'bottom' : 'top', textFx: style === 'neon' || style === 'chrome' ? 'neon' : 'solid', font: 'anton',
      textColor: lightest(palette), subtitle, cutout: who?.mask, headTop: who?.headTop, titleBehind: who?.behind, lettering, song: c.song,
    }
    const canvas = document.createElement('canvas')
    renderDesign(spec, canvas)
    setWorking('Trimit modelul la artist…')
    try {
      const full = `${name} · Live ${at}${subject ? `, ${subject}` : ''}`
      const title = full.length <= 48 ? full : full.slice(0, 49).replace(/[\s,]+\S*$/, '')   // tăiat la cuvânt întreg
      const d: MerchDesign = await createMerchDesign({
        image: exportDesign(canvas), artist_slug: slug, title, text: text || undefined, style, product: prod, color: col, publish: true,
      })
      count.current += 1
      setMade((m) => [...m, { id: d.id, title: d.title, image: d.image_url, ai: !!ai, note: subject ?? '' }])
      say(`„${d.title}” așteaptă la organizator, apoi merge la ${name} cu prețul lui.`, 'ok')
      onSent?.()
      return true
    } catch (e) {
      say(e instanceof Error ? e.message : 'Nu am putut salva modelul.', 'warn')
      return false
    } finally {
      setWorking(null)
    }
  }

  const sources: [Source, string, typeof Radio][] = useMemo(() => [
    ['reluare', 'Concert întreg: IAN la Beach, Please! (reluare)', ListVideo],
    ['clip', 'Clip Beach, Please! (Ian x Azteca)', Radio],
    ['demo', 'Live demo', Clapperboard],
    ['ecran', 'Tab sau ecran cu live-ul', MonitorPlay],
    ['fisier', 'Fișier video', Film],
  ], [])

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-start">
      <div className="space-y-6">
        <div data-live className="scroll-mt-24">
        <Card padding="none" className="overflow-hidden">
          <div className="relative aspect-video bg-black">
            <video ref={video} playsInline muted className="size-full object-contain" aria-label="Live-ul urmărit de AI" />
            {!running && (
              <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/70">
                <span><Radio className="mx-auto mb-2 size-8" aria-hidden />Pornește captura ca AI-ul să urmărească live-ul.</span>
              </div>
            )}
            {running && (
              <span className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">
                <span className="size-2 animate-pulse rounded-full bg-red-500" aria-hidden /> {source === 'reluare' ? 'Reluare · demo' : 'AI-ul urmărește'}
              </span>
            )}
            {running && skipping && (
              <div className="absolute inset-0 grid place-items-center bg-black/85 p-6 text-center text-white">
                <span>
                  <FastForward className="mx-auto mb-2 size-9" aria-hidden />
                  <span className="block font-mono text-3xl tabular-nums">{clock(head)}</span>
                  <span className="mt-1 block text-sm text-white/70">sar {span(skipping.to - skipping.from)} fără reacții mari</span>
                </span>
              </div>
            )}
          </div>
          {source === 'reluare' && <ReplayTimeline plan={plan} head={head} skipping={skipping} current={current} marks={marks} />}
          <div className="grid grid-cols-3 divide-x divide-line border-t border-line text-center">
            <div className="p-3"><p className="text-xl font-bold">{seen}</p><p className="text-xs text-muted">cadre văzute{noArtist > 0 ? `, ${noArtist} fără artist` : ''}</p></div>
            <div className="p-3"><p className="text-xl font-bold">{best === null ? '–' : Math.round(best * 100)}</p><p className="text-xs text-muted">cea mai bună notă</p></div>
            <div className="p-3"><p className="text-xl font-bold">{made.length}/{maxMoments}</p><p className="text-xs text-muted">modele trimise</p></div>
          </div>
        </Card>
        </div>

        {working && (
          <p role="status" className="flex items-center gap-2 rounded-2xl bg-subtle p-3 text-sm text-ink">
            <Sparkles className="size-4 shrink-0 text-primary" aria-hidden /> {working}
          </p>
        )}

        {made.length > 0 && (
          <section aria-labelledby="modele-live">
            <h2 id="modele-live" className="mb-3 text-2xl">Modelele făcute din live</h2>
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {made.map((m) => (
                <Card as="li" key={m.id} padding="sm" interactive>
                  <button type="button" className="block w-full rounded-2xl bg-canvas p-3" aria-label={`Previzualizează ${m.title}`}
                    onClick={() => setPreview({ title: m.title, image: m.image, product, color: cfg.current.color, subtitle: 'Așteaptă la organizator, apoi merge la artist.' })}>
                    <TeeThumb product={product} color={colorHex} image={m.image} className="mx-auto aspect-[29/34] w-full" label={m.title} />
                  </button>
                  <p className="mt-2 px-1 text-sm font-semibold leading-tight">{m.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1 px-1">
                    <Badge tone="accent">La organizator</Badge>
                    {m.ai && <Badge tone="primary">OpenAI</Badge>}
                  </div>
                </Card>
              ))}
            </ul>
          </section>
        )}

        <MerchPreview item={preview} options={options} onClose={() => setPreview(null)} />

        {spares.length > 0 && (
          <section aria-labelledby="cadre-bune">
            <h2 id="cadre-bune" className="text-2xl">Alte cadre din concert</h2>
            <p className="mb-3 mt-1 text-sm text-muted">Nu au ajuns pe tricou, dar Claude a verificat că în ele e artistul. Alege unul care îți place și fă tricou din el.</p>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {spares.map((s) => (
                <Card as="li" key={s.id} padding="none" className="flex flex-col overflow-hidden">
                  <img src={s.src} alt={`Cadrul de la ${s.c.t === null ? hhmm(s.c.at) : clock(s.c.t)}`} className="aspect-video w-full object-cover" />
                  <div className="flex flex-1 flex-col gap-2 p-3">
                    <p className="text-sm font-semibold">{s.c.t === null ? hhmm(s.c.at) : clock(s.c.t)}{s.c.song ? ` · ${s.c.song}` : ''}</p>
                    {s.note && <p className="line-clamp-2 text-xs text-muted" title={s.note}>Sărit de Claude: {s.note}</p>}
                    <Button size="sm" variant="secondary" className="mt-auto w-full" disabled={running || extra || s.used || s.refused} onClick={() => void makeFromSpare(s)}>
                      {s.used ? 'Făcut' : s.refused ? 'Nu se poate' : 'Fă tricou din el'}
                    </Button>
                  </div>
                </Card>
              ))}
            </ul>
          </section>
        )}

        {log.length > 0 && (
          <Card padding="md" as="section" aria-label="Ce a făcut AI-ul">
            <h2 className="mb-2 text-lg">Ce a făcut AI-ul</h2>
            <ol className="max-h-64 space-y-1 overflow-y-auto text-sm" aria-live="polite">
              {log.map((l) => (
                <li key={l.id} className={cn(l.tone === 'ok' ? 'text-ink' : l.tone === 'warn' ? 'text-warning' : 'text-muted')}>
                  <span className="mr-2 font-mono text-xs text-faint">{l.at}</span>{l.text}
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>

      <Card padding="lg" className="space-y-5 lg:sticky lg:top-24">
        <div>
          <h2 className="text-2xl">Captură live</h2>
          <p className="mt-1 text-sm text-muted">
            AI-ul urmărește concertul, prinde momentele bune cu artistul, le decupează și le face modele de tricou.
            {isArtist ? ' Tu alegi apoi ce păstrezi la vânzare.' : ' Artistul alege apoi ce păstrează la vânzare.'}
          </p>
        </div>

        {isArtist ? (
          <p className="text-sm"><span className="text-muted">Artistul:</span> <span className="font-semibold">{artistName || 'contul tău nu are un artist legat'}</span></p>
        ) : (
          <Select label="Artistul de pe scenă" value={artist} placeholder="Alege artistul" disabled={running}
            onChange={(e) => setArtist(e.target.value)} options={options.artists.map((a) => ({ value: a.slug, label: a.name }))} />
        )}

        <fieldset disabled={running} className="space-y-2">
          <legend className="mb-2 text-sm font-semibold text-muted">Sursa</legend>
          {sources.map(([id, label, Icon]) => (
            <label key={id} className={cn('flex cursor-pointer items-center gap-3 rounded-2xl p-3 ring-2 ring-inset', source === id ? 'bg-subtle ring-primary' : 'ring-line')}>
              <input type="radio" name="sursa" value={id} checked={source === id} onChange={() => { setSource(id); const a = clipArtist(id); if (a && !isArtist) setArtist(a) }} className="sr-only" />
              <Icon className="size-5 shrink-0 text-primary" aria-hidden />
              <span className="text-sm font-semibold">{label}</span>
            </label>
          ))}
          {source === 'ecran' && (
            <p className="text-xs text-muted">Deschide live-ul (NIBIRU, Beach, Please!, YouTube Live) într-un tab, apoi alege tab-ul acela când browserul te întreabă ce partajezi.</p>
          )}
          {source === 'fisier' && (
            <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-subtle file:px-4 file:py-2 file:font-semibold" />
          )}
          {source === 'reluare' && (
            <p className="text-xs text-muted">
              Clipul oficial de 44 de minute de pe canalul BEACH, PLEASE! Festival, servit de noi doar cu momentele bune. Minutele
              vin din comentariile reale de pe YouTube. Modelele ajung la vânzare doar dacă artistul le aprobă (contract de imagine semnat).
            </p>
          )}
          {source === 'clip' && (
            <p className="text-xs text-muted">
              Clipul oficial de pe canalul BEACH, PLEASE! Festival (Beach, Please! 2026), servit de noi.
              Modelele ajung la vânzare doar dacă artistul le aprobă (contract de imagine semnat).
            </p>
          )}
          {source === 'demo' && <p className="text-xs text-muted">Un concert desenat de echipa WAVEZ, ca să vezi captura fără transmisiune.</p>}
        </fieldset>

        <fieldset disabled={running} className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-muted">Textul de pe tricou</legend>
          <div role="radiogroup" aria-label="Textul de pe tricou" className="flex flex-wrap gap-1.5">
            {([['nume', 'Numele artistului'], ['slogan', isArtist ? 'Sloganul meu' : 'Sloganul artistului'], ['ai', 'Propus de AI']] as [TextMode, string][]).map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={textMode === id} onClick={() => setTextMode(id)}
                className={cn('min-h-10 rounded-full px-4 text-sm font-semibold transition', textMode === id ? 'bg-ink text-canvas' : 'bg-subtle hover:bg-line-strong')}>
                {label}
              </button>
            ))}
          </div>
          {textMode === 'slogan' && (
            <Input label={isArtist ? 'Sloganul tău' : 'Sloganul, scris sau aprobat de artist'} value={slogan} maxLength={24}
              onChange={(e) => setSlogan(e.target.value)} placeholder="de exemplu CÂNTĂM PÂNĂ DIMINEAȚA" />
          )}
          {textMode === 'ai' && <p className="text-xs text-muted">Claude propune 1-3 cuvinte despre moment, fără citate puse în gura artistului.</p>}
        </fieldset>

        <fieldset disabled={running} className="grid grid-cols-2 gap-3">
          <Select label="Produsul" value={product} onChange={(e) => setProduct(e.target.value as MerchProduct)}
            options={options.products.map((p) => ({ value: p.id, label: p.name }))} />
          <Select label="Culoarea" value={color} onChange={(e) => setColor(e.target.value)}
            options={options.colors.map((c) => ({ value: c.id, label: c.name }))} />
          <Select label="Stilul printului" value={look} onChange={(e) => setLook(e.target.value as MerchStyle | 'ai')}
            options={[{ value: 'ai', label: 'Ales de AI' }, ...options.styles.map((st) => ({ value: st, label: STYLE_LABEL[st] ?? st }))]} className="col-span-2" />
          <Select label="Câte momente" value={String(maxMoments)} onChange={(e) => setMaxMoments(Number(e.target.value))}
            options={[2, 3, 4, 6].map((n) => ({ value: String(n), label: `${n} momente` }))} className="col-span-2" />
        </fieldset>

        <p className="flex items-start gap-2 text-xs text-muted">
          <Wand2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          {options.stylize ? 'Claude alege cadrele și decupajul, iar OpenAI le redesenează ca grafică de tricou.' : 'Claude alege cadrele și decupajul. Stilul OpenAI nu e pornit pe server, așa că folosim efectele din aplicație.'}
        </p>

        {running ? (
          <Button variant="secondary" className="w-full" onClick={() => { say('Captura oprită.'); stop() }} icon={<Square className="size-4" aria-hidden />}>
            Oprește captura
          </Button>
        ) : (
          <Button className="w-full" onClick={() => { setLoading(true); void start().finally(() => setLoading(false)) }} disabled={!!missing || loading} icon={<Radio className="size-4" aria-hidden />}>
            {loading ? 'Se încarcă…' : 'Pornește captura'}
          </Button>
        )}
        {missing && !running && <p className="text-sm text-muted">{missing}</p>}
        {startError && <p role="alert" className="text-sm text-danger">{startError}</p>}
        <p className="text-xs text-faint">
          Transmisiunea rămâne în browserul tău: la server pleacă doar cadrele alese, pentru analiză, și modelele finale.
          Folosește doar transmisiuni pe care festivalul are dreptul să le folosească.
        </p>
      </Card>
    </div>
  )
}
