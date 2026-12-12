// Owner: Ayan. Studioul de clipuri: citirea clipului și a pozelor fanului, doar în browser.
// Nimic de aici nu pleacă la server: fișierele sunt deschise cu adrese locale (object URL), eliberate la `dispose`.

export const MAX_FILE_BYTES = 200 * 1024 * 1024
export const MAX_PHOTOS = 8
/** latura lungă la care micșorăm pozele mari, ca desenul să rămână rapid */
const PHOTO_MAX_SIDE = 2160

/** Eroare cu un mesaj pe care îl putem arăta omului așa cum e. */
export class StudioError extends Error {
  code: 'unsupported' | 'too_large' | 'decode' | 'hidden' | 'cancelled' | 'record'
  constructor(code: StudioError['code'], message: string) {
    super(message)
    this.code = code
  }
}

export interface LoadedVideo {
  file: File
  duration: number
  width: number
  height: number
  /** două playere de imagine pe același fișier: unul redă cadrul de acum, celălalt e deja dus la cadrul următor */
  els: [HTMLVideoElement, HTMLVideoElement]
  /** al treilea player, doar pentru sunet: merge neîntrerupt cât imaginea sare dintr-un loc în altul */
  sound: HTMLAudioElement
  dispose(): void
}

export interface LoadedPhoto {
  file: File
  /** adresa locală pentru miniatura din pagină */
  thumb: string
  image: HTMLCanvasElement
  width: number
  height: number
  dispose(): void
}

const mb = (bytes: number) => Math.round(bytes / (1024 * 1024))

export function checkSize(file: File): void {
  if (file.size > MAX_FILE_BYTES) {
    throw new StudioError('too_large', `„${file.name}” are ${mb(file.size)} MB. Alege un fișier de cel mult 200 MB.`)
  }
}

function once(el: HTMLMediaElement, ok: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (fn: () => void) => {
      el.removeEventListener(ok, onOk)
      el.removeEventListener('error', onErr)
      window.clearTimeout(timer)
      fn()
    }
    const onOk = () => done(resolve)
    const onErr = () => done(() => reject(new Error('media error')))
    const timer = window.setTimeout(() => done(() => reject(new Error('timeout'))), timeoutMs)
    el.addEventListener(ok, onOk)
    el.addEventListener('error', onErr)
  })
}

function makeVideo(url: string): HTMLVideoElement {
  const v = document.createElement('video')
  v.preload = 'auto'
  v.playsInline = true
  v.setAttribute('playsinline', '')
  v.setAttribute('webkit-playsinline', '')
  v.muted = false
  v.loop = false
  v.src = url
  return v
}

/** Duce playerul la o secundă anume și așteaptă cadrul. Nu se blochează dacă browserul nu răspunde. */
export async function seekTo(v: HTMLMediaElement, time: number, timeoutMs = 2500): Promise<void> {
  const target = Math.max(0, Math.min(time, Math.max(0, (v.duration || time) - 0.05)))
  if (Math.abs(v.currentTime - target) < 0.02 && v.readyState >= 2) return
  const wait = once(v, 'seeked', timeoutMs).catch(() => undefined)
  try {
    v.currentTime = target
  } catch {
    return
  }
  await wait
}

export async function loadVideo(file: File): Promise<LoadedVideo> {
  checkSize(file)
  const cannot = new StudioError(
    'decode',
    'Browserul nu poate citi clipul ăsta. Încearcă un clip MP4 filmat cu telefonul sau deschide pagina în alt browser.',
  )
  if (file.type && !file.type.startsWith('video/')) throw cannot
  const url = URL.createObjectURL(file)
  const els: [HTMLVideoElement, HTMLVideoElement] = [makeVideo(url), makeVideo(url)]
  els.forEach((v) => (v.muted = true))
  const sound = document.createElement('audio')
  sound.preload = 'auto'
  sound.src = url
  const dispose = () => {
    for (const v of [...els, sound]) {
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
    URL.revokeObjectURL(url)
  }
  try {
    await Promise.all(els.map((v) => (v.readyState >= 1 ? Promise.resolve() : once(v, 'loadedmetadata', 12000))))
    const main = els[0]
    // unele fișiere (de exemplu WebM înregistrat în browser) nu își știu durata până nu sari la capăt
    if (!Number.isFinite(main.duration)) {
      const changed = once(main, 'durationchange', 4000).catch(() => undefined)
      main.currentTime = 1e7
      await changed
      main.currentTime = 0
    }
    const duration = main.duration
    if (!Number.isFinite(duration) || duration < 0.3 || !main.videoWidth || !main.videoHeight) throw cannot
    // primul cadru, ca previzualizarea să aibă ce desena
    await Promise.all(els.map((v) => (v.readyState >= 2 ? Promise.resolve() : once(v, 'loadeddata', 12000))))
    return { file, duration, width: main.videoWidth, height: main.videoHeight, els, sound, dispose }
  } catch (e) {
    dispose()
    throw e instanceof StudioError ? e : cannot
  }
}

async function decodeImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close(): void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      // ține cont de felul în care a fost ținut telefonul (EXIF)
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
    } catch {
      /* încercăm și cu <img> */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => undefined }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function loadPhoto(file: File): Promise<LoadedPhoto> {
  checkSize(file)
  const cannot = new StudioError('decode', `Poza „${file.name}” nu a putut fi citită. Încearcă una JPG sau PNG.`)
  if (file.type && !file.type.startsWith('image/')) throw cannot
  let decoded: Awaited<ReturnType<typeof decodeImage>>
  try {
    decoded = await decodeImage(file)
  } catch {
    throw cannot
  }
  if (!decoded.width || !decoded.height) throw cannot
  const k = Math.min(1, PHOTO_MAX_SIDE / Math.max(decoded.width, decoded.height))
  const image = document.createElement('canvas')
  image.width = Math.max(1, Math.round(decoded.width * k))
  image.height = Math.max(1, Math.round(decoded.height * k))
  const g = image.getContext('2d')
  if (!g) throw cannot
  g.imageSmoothingQuality = 'high'
  g.drawImage(decoded.source, 0, 0, image.width, image.height)
  decoded.close()
  const thumb = URL.createObjectURL(file)
  return {
    file,
    thumb,
    image,
    width: image.width,
    height: image.height,
    dispose: () => {
      URL.revokeObjectURL(thumb)
      image.width = image.height = 0 // eliberează memoria pozei
    },
  }
}

export const formatDuration = (s: number) => {
  const total = Math.max(0, Math.round(s))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
