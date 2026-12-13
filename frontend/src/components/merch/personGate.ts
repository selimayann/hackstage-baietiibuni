// Filtrul de dinaintea lui Claude, la captura din live: detectorul de poză MediaPipe (PoseLandmarker lite,
// Apache 2.0), care rulează în browser și găsește corpul omului din cadru. Dacă nu e niciun om sau e prea mic
// (doar reflectoare, ecrane, fum, un cameraman în colț), cadrul nu mai pleacă la Claude.
// Detectorul de obiecte (EfficientDet) și cel de fețe au fost încercați pe clipul de demo și ratau artistul
// (blana de leopard ieșea „pasăre”, fețele de pe scenă sunt prea departe pentru detectorul de fețe).
// Versiunea rămâne 0.10.35: de la 1.0, pachetul trimite statistici de folosire la Google (odml.pa.googleapis.com).
// Modelul și fișierele WASM sunt servite de noi (sursa e în ./models/SURSA.md): nu facem request-uri către Google.
import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import type { CropBox } from '../../api/merch'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import modelAssetPath from './models/pose_landmarker_lite.task?url'

const SIDE = 512            // latura lungă a copiei pe care rulează detectorul (~40 ms pe cadru)
const MIN_HEIGHT = 0.4      // corpul vizibil trebuie să ocupe măcar atât din înălțimea cadrului (măsurat pe clipul demo)

let ready: Promise<PoseLandmarker> | null = null

/** Încarcă detectorul o singură dată. Aruncă eroare dacă browserul nu poate rula WASM-ul. */
export function loadPersonGate(): Promise<PoseLandmarker> {
  ready ??= import('@mediapipe/tasks-vision').then(({ PoseLandmarker }) =>
    PoseLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetPath, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numPoses: 3,
      minPoseDetectionConfidence: 0.3,
    }),
  ).catch((e) => { ready = null; throw e })
  return ready
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export interface Person extends CropBox {
  /** 0..1: fața se vede (ochii și gura spre cameră) și nu e acoperită de mâini */
  face: number
  /** 0..1: cât de clar e capul și bustul (un cadru mișcat are puține muchii) */
  sharp: number
  /** 0..1: cât de aproape e filmat (capul raportat la cadru); un om întreg, de departe, are puțini pixeli pe față */
  close: number
}

type Landmarks = { x: number; y: number; visibility?: number }[]

/** Cât de bine se vede fața: ochii și gura văzute de model, fără mână sau braț peste ele. */
function faceScore(p: Landmarks, ratio: number): { face: number; close: number } {
  const seen = [0, 2, 5, 9, 10].reduce((n, i) => n + (p[i].visibility ?? 1), 0) / 5
  // mărimea capului: distanța nas - mijlocul umerilor
  const sx = (p[11].x + p[12].x) / 2, sy = (p[11].y + p[12].y) / 2
  const head = Math.max(0.02, Math.hypot((p[0].x - sx) * ratio, p[0].y - sy))
  let hand = 1
  for (const i of [15, 16, 19, 20]) {
    if ((p[i].visibility ?? 0) < 0.4) continue
    // un microfon la gură e normal (mâna sub nas); mâna pe ochi nu
    const d = Math.hypot((p[i].x - p[0].x) * ratio, p[i].y - (p[0].y - head * 0.15)) / head
    hand = Math.min(hand, clamp01((d - 0.25) / 0.35))
  }
  // umerii deschiși spre cameră, nu din spate (la cineva întors, umărul stâng apare în dreapta)
  const turned = p[11].x < p[12].x - 0.01 ? 0.25 : 1
  return { face: seen * (0.25 + 0.75 * hand) * turned, close: clamp01(head / 0.17) }
}

/** Claritatea capului și a bustului, raportată la contrastul lor, ca lumina scenei să nu conteze. */
function sharpness(frame: HTMLCanvasElement, b: CropBox): number {
  const W = 200, H = 200
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const side = Math.min(b.h * 0.55, 1) * frame.height
  ctx.drawImage(frame, (b.x + b.w / 2) * frame.width - side / 2, b.y * frame.height, side, side, 0, 0, W, H)
  const { data } = ctx.getImageData(0, 0, W, H)
  const g = new Float32Array(W * H)
  let mean = 0
  for (let i = 0; i < g.length; i++) { g[i] = 0.3 * data[i * 4] + 0.6 * data[i * 4 + 1] + 0.1 * data[i * 4 + 2]; mean += g[i] }
  mean /= g.length
  let lap = 0, vari = 0
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x
    const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W]
    lap += l * l
    vari += (g[i] - mean) ** 2
  }
  return clamp01(Math.sqrt(lap / Math.max(1, vari)) / 0.9)
}

function detectIn(detector: PoseLandmarker, frame: HTMLCanvasElement, zone: CropBox): Person | null {
  const zw = zone.w * frame.width, zh = zone.h * frame.height
  const k = Math.min(1, SIDE / Math.max(zw, zh))
  const c = document.createElement('canvas')
  c.width = Math.round(zw * k)
  c.height = Math.round(zh * k)
  c.getContext('2d')!.drawImage(frame, zone.x * frame.width, zone.y * frame.height, zw, zh, 0, 0, c.width, c.height)
  let best: Person | null = null
  for (const raw of detector.detect(c).landmarks) {
    const pose = raw.map((p) => ({ x: zone.x + p.x * zone.w, y: zone.y + p.y * zone.h, visibility: p.visibility }))
    // doar partea din cadru a corpului: picioarele ies des sub marginea de jos
    const xs = pose.map((p) => clamp01(p.x)), ys = pose.map((p) => clamp01(p.y))
    const top = Math.max(0, Math.min(...ys) - 0.06)   // reperul de sus e nasul: lăsăm loc pentru creștet
    const box = { x: Math.min(...xs), y: top, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - top }
    if (box.h < MIN_HEIGHT) continue
    if (!best || box.h > best.h) best = { ...box, ...faceScore(pose, frame.width / frame.height), sharp: 0 }
  }
  return best
}

/**
 * Cel mai mare om din cadru (coordonate 0..1, de la creștet în jos), sau null dacă nu e niciunul destul de mare.
 * Modelul ratează uneori un om clar (luminile schimbă fundalul), așa că mai încercăm o dată, mai de aproape.
 */
export function findPerson(detector: PoseLandmarker, frame: HTMLCanvasElement): Person | null {
  const best = detectIn(detector, frame, { x: 0, y: 0, w: 1, h: 1 }) ?? detectIn(detector, frame, { x: 0.2, y: 0, w: 0.6, h: 1 })
  if (best) best.sharp = sharpness(frame, best)
  return best
}

/** Cât de bun e omul din cadru pentru un print: clar, cu fața liberă, destul de mare. */
export const personRank = (p: Person) => p.sharp * 0.3 + p.face * 0.35 + p.close * 0.35

/** Silueta artistului din decupaj și unde poate sta numele față de el. */
export interface Silhouette {
  /** alfa pe un canvas cu proporțiile decupajului */
  mask: HTMLCanvasElement
  /** 0..1: înălțimea creștetului în decupaj */
  headTop: number
  /**
   * false când numele nu poate sta curat în spatele capului: mâna e ridicată peste ochi, brațele ies din decupaj
   * sau creștetul e tăiat de marginea cadrului. Atunci numele coboară pe piept, în față.
   */
  behind: boolean
}

/** Media pe o fereastră pătrată de rază r, în timp liniar. */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length)
  for (let y = 0; y < h; y++) {
    let sum = 0, n = 0
    for (let x = 0; x < Math.min(r, w); x++) { sum += src[y * w + x]; n++ }
    for (let x = 0; x < w; x++) {
      if (x + r < w) { sum += src[y * w + x + r]; n++ }
      if (x - r - 1 >= 0) { sum -= src[y * w + x - r - 1]; n-- }
      tmp[y * w + x] = sum / n
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0, n = 0
    for (let y = 0; y < Math.min(r, h); y++) { sum += tmp[y * w + x]; n++ }
    for (let y = 0; y < h; y++) {
      if (y + r < h) { sum += tmp[(y + r) * w + x]; n++ }
      if (y - r - 1 >= 0) { sum -= tmp[(y - r - 1) * w + x]; n-- }
      out[y * w + x] = sum / n
    }
  }
  return out
}

/** Lipește masca grosieră a modelului de muchiile din poză (guided filter): șuvițele și degetele revin în contur. */
function refine(mask: Float32Array, photo: Float32Array, w: number, h: number): Float32Array {
  const r = Math.round(w / 60), eps = 0.0015
  const mul = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i])
  const mI = boxBlur(photo, w, h, r), mP = boxBlur(mask, w, h, r)
  const cIP = boxBlur(mul(photo, mask), w, h, r), cII = boxBlur(mul(photo, photo), w, h, r)
  const a = new Float32Array(mask.length), b = new Float32Array(mask.length)
  for (let i = 0; i < a.length; i++) {
    a[i] = (cIP[i] - mI[i] * mP[i]) / (cII[i] - mI[i] * mI[i] + eps)
    b[i] = mP[i] - a[i] * mI[i]
  }
  const mA = boxBlur(a, w, h, r), mB = boxBlur(b, w, h, r)
  return photo.map((v, i) => mA[i] * v + mB[i])
}

/**
 * Silueta artistului din decupaj (aceeași poză, alt rezultat al modelului). O cerem doar pentru cadrul ales,
 * nu la fiecare secundă. Null dacă modelul nu găsește omul.
 */
export async function cutoutPerson(detector: PoseLandmarker, frame: HTMLCanvasElement, crop: CropBox): Promise<Silhouette | null> {
  const drawCrop = (height: number) => {
    const c = document.createElement('canvas')
    c.width = Math.round((crop.w * frame.width * height) / (crop.h * frame.height))
    c.height = height
    const x = c.getContext('2d', { willReadFrequently: true })!
    x.imageSmoothingQuality = 'high'
    x.drawImage(frame, crop.x * frame.width, crop.y * frame.height, crop.w * frame.width, crop.h * frame.height, 0, 0, c.width, c.height)
    return c
  }
  await detector.setOptions({ outputSegmentationMasks: true })
  try {
    const r = detector.detect(drawCrop(SIDE))
    // omul din mijlocul decupajului, nu cel din spate
    let best = -1, bestD = Infinity
    r.landmarks.forEach((p, i) => { const d = Math.abs(p[0].x - 0.5) + Math.abs(p[0].y - 0.25) * 0.5; if (d < bestD) { bestD = d; best = i } })
    const raw = best >= 0 ? r.segmentationMasks?.[best] : undefined
    if (!raw) { r.close(); return null }
    const pose = r.landmarks[best]
    // masca modelului, mărită la rezoluția la care îi refacem conturul
    const small = document.createElement('canvas')
    small.width = raw.width
    small.height = raw.height
    const sc = small.getContext('2d')!
    const si = sc.createImageData(raw.width, raw.height)
    const values = raw.getAsFloat32Array()
    for (let i = 0; i < values.length; i++) { si.data[i * 4] = values[i] * 255; si.data[i * 4 + 3] = 255 }
    sc.putImageData(si, 0, 0)
    r.close()

    const photo = drawCrop(900)
    const w = photo.width, h = photo.height
    const big = document.createElement('canvas')
    big.width = w
    big.height = h
    const bc = big.getContext('2d', { willReadFrequently: true })!
    bc.imageSmoothingQuality = 'high'
    bc.drawImage(small, 0, 0, w, h)
    const md = bc.getImageData(0, 0, w, h), pd = photo.getContext('2d')!.getImageData(0, 0, w, h).data
    const m = new Float32Array(w * h), lum = new Float32Array(w * h)
    for (let i = 0; i < m.length; i++) {
      m[i] = md.data[i * 4] / 255
      lum[i] = (0.3 * pd[i * 4] + 0.6 * pd[i * 4 + 1] + 0.1 * pd[i * 4 + 2]) / 255
    }
    const fine = refine(m, lum, w, h)

    // la păr și la mâini modelul e nesigur: acolo acceptăm și valori mai mici
    const head = Math.max(0.05, Math.hypot(((pose[11].x + pose[12].x) / 2 - pose[0].x) * (w / h), (pose[11].y + pose[12].y) / 2 - pose[0].y))
    const eyes = (pose[2].y + pose[5].y) / 2
    const soft = [
      { x: pose[0].x, y: eyes - head * 0.35, r: head * 1.1 },
      ...[15, 16, 19, 20].map((i) => ({ x: pose[i].x, y: pose[i].y, r: head * 0.55 })),
    ]
    let sum = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      let near = 0
      for (const s of soft) near = Math.max(near, 1 - Math.hypot((x / w - s.x) * (w / h), y / h - s.y) / s.r)
      const v = clamp01((fine[i] - (0.4 - 0.2 * clamp01(near * 2))) / 0.32)
      sum += v
      md.data[i * 4 + 3] = v * 255
    }
    if (sum / m.length < 0.08) return null
    bc.putImageData(md, 0, 0)

    // creștetul: primul rând cu destul contur deasupra feței
    const x0 = Math.max(0, Math.round((pose[0].x - head * 0.6 * (h / w)) * w)), x1 = Math.min(w, Math.round((pose[0].x + head * 0.6 * (h / w)) * w))
    let top = 0
    for (; top < h * 0.6; top++) {
      let n = 0
      for (let x = x0; x < x1; x++) if (md.data[(top * w + x) * 4 + 3] > 128) n++
      if (n > (x1 - x0) * 0.2) break
    }
    const headTop = top / h
    const shoulder = Math.min(pose[11].y, pose[12].y)
    const handOverEyes = [15, 16, 17, 18, 19, 20].some((i) => pose[i].y < eyes + head * 0.27)
    const armOut = [13, 14, 15, 16].some((i) => pose[i].y < shoulder && (pose[i].x < 0.02 || pose[i].x > 0.98))
    return { mask: big, headTop, behind: !handOverEyes && !armOut && headTop > 0.008 && headTop < 0.4 }
  } finally {
    await detector.setOptions({ outputSegmentationMasks: false })
  }
}
