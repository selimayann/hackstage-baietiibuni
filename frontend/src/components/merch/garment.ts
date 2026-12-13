// Owner: Ayan (hanoracul ajustat de Alex, #270). Tricoul și hanoracul în 3D, fără modele descărcate: pornim de la silueta plată a produsului
// și o „umflăm” (fața în față, spatele în spate), ca o haină pusă pe un manechin plat. Printul e o textură
// desenată pe canvas, peste culoarea materialului, cu tivuri și cusături desenate tot de noi.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { MerchProduct } from '../../api/merch'

type P = [number, number]

// Jumătatea dreaptă a siluetei, de la mijlocul gâtului, în sensul acelor de ceas. Unități: ~1 = jumătate de piept.
const SHAPES: Record<MerchProduct, { front: P[]; back: P[]; print: { top: number; width: number } }> = {
  tricou: {
    front: [[0, 1.06], [0.14, 1.1], [0.24, 1.2], [0.29, 1.31], [0.55, 1.25], [0.8, 1.16], [1.05, 0.98], [1.3, 0.74],
      [1.08, 0.5], [0.86, 0.64], [0.7, 0.7], [0.69, 0.3], [0.68, -0.4], [0.7, -1.18], [0.35, -1.21], [0, -1.22]],
    back: [[0, 1.24], [0.16, 1.26], [0.29, 1.31]],
    print: { top: 0.99, width: 1.0 },
  },
  hanorac: {
    front: [[0, 1.12], [0.18, 1.16], [0.3, 1.28], [0.58, 1.22], [0.84, 1.12], [1.02, 0.7], [1.18, 0.1], [1.3, -0.55],
      [1.06, -0.66], [1.0, -0.05], [0.86, 0.45], [0.74, 0.62], [0.74, 0.2], [0.74, -0.9], [0.71, -1.22], [0.35, -1.25], [0, -1.26]],
    back: [[0, 1.24], [0.18, 1.26], [0.3, 1.28]],
    print: { top: 0.8, width: 0.8 },   // sub șnururi
  },
}
// Gluga lăsată pe spate (#270, Alex): mai joasă și mai lată decât capul, cu vârful ușor ascuțit, ca la un hanorac adevărat.
const HOOD: P[] = [[0, 1.7], [0.2, 1.69], [0.42, 1.6], [0.56, 1.42], [0.58, 1.24], [0.46, 1.1], [0, 1.04]]

/** Silueta întreagă (cu jumătatea stângă în oglindă), netezită. `neck` = gâtul din față sau din spate. */
function outline(product: MerchProduct, side: 'front' | 'back'): THREE.Vector2[] {
  const s = SHAPES[product]
  let right = s.front
  if (side === 'back') right = [...s.back, ...s.front.slice(s.back.length)]
  return closedMirror(right)
}

function closedMirror(right: P[]): THREE.Vector2[] {
  const full: P[] = [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P)]
  return chaikin(full.map(([x, y]) => new THREE.Vector2(x, y)), 2)
}

function chaikin(pts: THREE.Vector2[], rounds: number): THREE.Vector2[] {
  let out = pts
  for (let r = 0; r < rounds; r++) {
    const next: THREE.Vector2[] = []
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length]
      next.push(a.clone().lerp(b, 0.25), a.clone().lerp(b, 0.75))
    }
    out = next
  }
  return out
}

function inside(poly: THREE.Vector2[], x: number, y: number): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

/** Distanța până la contur și punctul cel mai apropiat de pe el. */
function nearest(poly: THREE.Vector2[], x: number, y: number): { d: number; px: number; py: number } {
  let best = Infinity, bx = x, by = y
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i]
    const vx = b.x - a.x, vy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy || 1)))
    const px = a.x + vx * t, py = a.y + vy * t
    const d = (x - px) ** 2 + (y - py) ** 2
    if (d < best) { best = d; bx = px; by = py }
  }
  return { d: Math.sqrt(best), px: bx, py: by }
}

const THICK = 0.2   // cât de „plin” e corpul
const ROUND = 0.32  // pe ce distanță de la margine se rotunjește
const bend = (x: number) => -0.09 * x * x   // corpul se curbează ușor spre spate, ca pe un om

function puff(d: number, x: number, y: number) {
  const t = Math.min(d / ROUND, 1)
  const wrinkle = (Math.sin(x * 7 + y * 2.3) + Math.sin(x * 3.1 - y * 5.7)) * 0.006 * t
  return THICK * Math.sqrt(1 - (1 - t) * (1 - t)) + wrinkle
}

/** O jumătate (fața sau spatele) ca rețea de triunghiuri, din grila care acoperă silueta. */
function panel(poly: THREE.Vector2[], dir: 1 | -1, bounds: THREE.Box2, thick = 1): THREE.BufferGeometry {
  const size = bounds.getSize(new THREE.Vector2())
  const cols = 150
  const cell = size.x / cols
  const rows = Math.ceil(size.y / cell)
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  const map = new Int32Array((cols + 1) * (rows + 1)).fill(-1)
  const isIn = new Uint8Array((cols + 1) * (rows + 1))
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      let x = bounds.min.x + c * cell, y = bounds.min.y + r * cell
      const inn = inside(poly, x, y)
      const near = nearest(poly, x, y)
      let z = 0
      if (inn) z = puff(near.d, x, y) * thick
      else if (near.d < cell * 1.6) { x = near.px; y = near.py }
      else continue
      const k = r * (cols + 1) + c
      map[k] = pos.length / 3
      isIn[k] = inn ? 1 : 0
      pos.push(x, y, bend(x) + dir * z)
      uv.push((x - bounds.min.x) / size.x, (y - bounds.min.y) / size.y)
    }
  }
  const tri = (a: number, b: number, c: number) => {
    if (map[a] < 0 || map[b] < 0 || map[c] < 0 || !(isIn[a] || isIn[b] || isIn[c])) return
    if (dir > 0) idx.push(map[a], map[b], map[c])
    else idx.push(map[a], map[c], map[b])
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1
      tri(a, b, e)
      tri(a, e, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function boundsOf(...polys: THREE.Vector2[][]) {
  const b = new THREE.Box2()
  polys.flat().forEach((p) => b.expandByPoint(p))
  return b.expandByScalar(0.04)
}

// ------------------------------------------------ texturi

const shade = (hex: string, k: number) => {
  const c = new THREE.Color(hex)
  return k < 0 ? c.lerp(new THREE.Color(0x000000), -k) : c.lerp(new THREE.Color(0xffffff), k)
}
const css = (c: THREE.Color) => `#${c.getHexString()}`

let knit: HTMLCanvasElement | null = null
/** Țesătura: un model fin de zgomot, desenat o singură dată. */
function knitTile(): HTMLCanvasElement {
  if (knit) return knit
  knit = document.createElement('canvas')
  knit.width = knit.height = 128
  const ctx = knit.getContext('2d')!
  const img = ctx.createImageData(128, 128)
  for (let i = 0; i < 128 * 128; i++) {
    const x = i % 128, y = (i / 128) | 0
    const v = 128 + (Math.random() - 0.5) * 70 + Math.sin(x * 1.6) * 18 + Math.sin(y * 0.9 + x * 0.3) * 8
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return knit
}

interface Painter {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  toPx: (x: number, y: number) => [number, number]
  unit: number
}

function painter(bounds: THREE.Box2, width = 1024): Painter {
  const size = bounds.getSize(new THREE.Vector2())
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.round((width * size.y) / size.x)
  const unit = width / size.x
  return {
    canvas, ctx: canvas.getContext('2d')!, unit,
    toPx: (x, y) => [(x - bounds.min.x) * unit, (bounds.max.y - y) * unit],
  }
}

function fabric(p: Painter, color: string) {
  const { ctx, canvas } = p
  ctx.fillStyle = color
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.globalAlpha = 0.09
  ctx.globalCompositeOperation = 'overlay'
  ctx.fillStyle = ctx.createPattern(knitTile(), 'repeat')!
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.restore()
}

function stroke(p: Painter, pts: P[], color: string, width: number, dash?: number[]) {
  const { ctx, toPx, unit } = p
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width * unit
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (dash) ctx.setLineDash(dash.map((d) => d * unit))
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(...toPx(x, y)) : ctx.moveTo(...toPx(x, y))))
  ctx.stroke()
  ctx.restore()
}

const both = (pts: P[]): P[][] => [pts, pts.map(([x, y]) => [-x, y] as P)]

function details(p: Painter, product: MerchProduct, color: string, side: 'front' | 'back') {
  const dark = css(shade(color, -0.16))
  const seam = css(shade(color, -0.3))
  const s = SHAPES[product]
  const neck = side === 'front' ? s.front.slice(0, 4) : [...s.back, s.front[3]]
  // gulerul (doar la tricou), cusăturile umerilor și tivul
  if (product === 'tricou') {
    stroke(p, [...neck.slice().reverse().map(([x, y]) => [-x, y] as P), ...neck.slice(1)], dark, 0.075)
    both([[0.8, 1.16], [0.7, 0.7]]).forEach((l) => stroke(p, l, seam, 0.008))
    both([[1.25, 0.69], [1.05, 0.47]]).forEach((l) => stroke(p, l, dark, 0.025))
    stroke(p, [[-0.7, -1.12], [0.7, -1.12]], seam, 0.008, [0.03, 0.02])
  } else {
    both([[0.84, 1.12], [0.74, 0.62]]).forEach((l) => stroke(p, l, seam, 0.008))
    // manșetele și banda de jos, în rips
    both([[1.27, -0.47], [1.03, -0.58]]).forEach((l) => stroke(p, l, dark, 0.12))
    p.ctx.fillStyle = dark
    const [x0, y0] = p.toPx(-0.74, -1.08)
    const [x1, y1] = p.toPx(0.74, -1.3)
    p.ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
    if (side === 'front') {
      // buzunarul cangur
      const { ctx, toPx } = p
      ctx.save()
      ctx.beginPath()
      ;([[-0.48, -1.05], [-0.34, -0.46], [0.34, -0.46], [0.48, -1.05]] as P[]).forEach(([x, y], i) =>
        i ? ctx.lineTo(...toPx(x, y)) : ctx.moveTo(...toPx(x, y)))
      ctx.fillStyle = css(shade(color, -0.06))
      ctx.fill()
      ctx.strokeStyle = seam
      ctx.lineWidth = 0.01 * p.unit
      ctx.setLineDash([0.025 * p.unit, 0.018 * p.unit])
      ctx.stroke()
      ctx.restore()
      both([[-0.34, -0.46], [-0.48, -1.05]]).forEach((l) => stroke(p, l, dark, 0.03))
    }
  }
}

// ------------------------------------------------ modelele 3D reale (GLB), dacă există

/** Modelele descărcate (licențe libere, cu autorul notat în MODEL_CREDITS) stau în ./models/<produs>.glb. Fără fișier, folosim silueta de mai sus. */
const MODEL_URLS = import.meta.glob('./models/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>

/** Autorul și licența fiecărui model, afișate sub previzualizare (CC BY cere atribuirea). */
export const MODEL_CREDITS: Partial<Record<MerchProduct, { title: string; author: string; url: string; license: string }>> = {
  tricou: { title: 'garment', author: 'Prashant Verma', license: 'MIT',
    url: 'https://github.com/prashant3285/garment' },
  hanorac: { title: 'Pink drawstring hooded sweatshirt', author: 'Style3D CG', license: 'CC BY 4.0',
    url: 'https://sketchfab.com/3d-models/pink-drawstring-hooded-sweatshirt-fd03f442026f4252b2507dda53bba564' },
}

/** Cum stă fiecare model: rotația până când fața privește spre cameră și unde e pieptul (fracții din înălțime/lățime). */
const MODEL_FIT: Record<MerchProduct, { rotY: number; chestY: number; printW: number }> = {
  tricou: { rotY: 0, chestY: 0.57, printW: 0.4 },
  hanorac: { rotY: 0, chestY: 0.6, printW: 0.36 },
}

export const hasModel = (product: MerchProduct) => !!MODEL_URLS[`./models/${product}.glb`]

const HEIGHT = 2.7   // înălțimea la care aducem orice haină, ca să încapă la fel în cadru
const loaded = new Map<MerchProduct, Promise<THREE.Group>>()

/** Aduce toate bucățile în același spațiu, cu coordonate float (modelul comprimat le ține cuantizate). */
function bake(scene: THREE.Object3D): THREE.Group {
  scene.updateMatrixWorld(true)
  const out = new THREE.Group()
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const src = o.geometry as THREE.BufferGeometry
    const g = new THREE.BufferGeometry()
    for (const name of ['position', 'uv'] as const) {
      const a = src.getAttribute(name)
      if (!a) continue
      const n = a.itemSize, arr = new Float32Array(a.count * n)
      for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) arr[i * n + k] = a.getComponent(i, k)
      g.setAttribute(name, new THREE.BufferAttribute(arr, n))
    }
    if (src.index) g.setIndex(src.index.clone())
    g.applyMatrix4(o.matrixWorld)
    const m = new THREE.Mesh(g, o.material)
    m.name = o.name
    out.add(m)
  })
  return out
}

/**
 * Face tricoul mai larg și drept (oversized). Fiecare felie orizontală se lățește cu același factor,
 * deci bucățile rămân cusute: sub subraț corpul devine drept (nu se mai strânge în talie),
 * deasupra totul se lățește puțin, iar mânecile ies mai în afară, ca la umerii căzuți.
 */
function oversize(root: THREE.Group) {
  const meshes = root.children as THREE.Mesh[]
  const box = new THREE.Box3().setFromObject(root)
  const top = box.max.y, bottom = box.min.y, H = top - bottom
  const half = (box.max.x - box.min.x) / 2
  const boxes = meshes.map((m) => new THREE.Box3().setFromObject(m))
  const torso = meshes.filter((_, i) => boxes[i].min.x < -half * 0.3 && boxes[i].max.x > half * 0.3 && boxes[i].max.y - boxes[i].min.y > H * 0.4)
  const sleeves = boxes.filter((b) => b.min.x > half * 0.4 || b.max.x < -half * 0.4)
  const armpit = sleeves.length ? Math.min(...sleeves.map((b) => b.min.y)) : bottom + H * 0.62
  // lățimea corpului la fiecare înălțime, sub subraț
  const BINS = 30
  const hw = new Float32Array(BINS)
  let cz = 0, cn = 0
  for (const m of torso) {
    const p = m.geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      cz += p.getZ(i); cn++
      if (y > armpit) continue
      const k = Math.min(BINS - 1, Math.max(0, Math.floor(((y - bottom) / (armpit - bottom)) * BINS)))
      hw[k] = Math.max(hw[k], Math.abs(p.getX(i)))
    }
  }
  if (!torso.length || !cn) return
  cz /= cn
  for (let k = 1; k < BINS; k++) if (!hw[k]) hw[k] = hw[k - 1]
  for (let k = BINS - 2; k >= 0; k--) if (!hw[k]) hw[k] = hw[k + 1]
  // pieptul: lățimea puțin sub subraț (chiar la subraț marginea se curbează spre mânecă)
  const chest = Math.max(...hw.slice(Math.floor(BINS * 0.6), Math.floor(BINS * 0.92)))
  const S = 1.2                                    // cât lărgim la piept și la umeri
  const target = chest * S
  const below = (armpit - bottom) * 0.35           // pe porțiunea asta trecem lin de la S la corpul drept
  const scaleAt = (y: number) => {
    if (y >= armpit) {
      // de la subraț la gât: de la S spre 1.04, ca gâtul să nu se lărgească
      return THREE.MathUtils.lerp(S, 1.04, THREE.MathUtils.smoothstep(y, armpit, top))
    }
    const t = Math.min(BINS - 1.001, Math.max(0, ((y - bottom) / (armpit - bottom)) * BINS - 0.5))
    const k = Math.floor(t), f = t - k
    const w = hw[k] * (1 - f) + hw[Math.min(BINS - 1, k + 1)] * f
    const box = Math.min(1.4, target / Math.max(w, chest * 0.5))
    return THREE.MathUtils.lerp(box, S, THREE.MathUtils.smoothstep(y, armpit - below, armpit))
  }
  const v = new THREE.Vector3()
  for (const m of meshes) {
    const p = m.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const sx = scaleAt(v.y)
      const y = v.y < armpit ? armpit - (armpit - v.y) * 1.05 : v.y   // tivul puțin mai jos
      p.setXYZ(i, v.x * sx, y, cz + (v.z - cz) * 1.22)
    }
    p.needsUpdate = true
    m.geometry.computeVertexNormals()
    m.geometry.computeBoundingBox()
    m.geometry.computeBoundingSphere()
  }
}

async function loadModel(product: MerchProduct): Promise<THREE.Group> {
  const url = MODEL_URLS[`./models/${product}.glb`]
  if (!loaded.has(product)) {
    loaded.set(product, (async () => {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'),
      ])
      const loader = new GLTFLoader()
      loader.setMeshoptDecoder(MeshoptDecoder)
      const gltf = await loader.loadAsync(url)
      const root = bake(gltf.scene)
      if (product === 'tricou') oversize(root)
      root.rotation.y = MODEL_FIT[product].rotY
      root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(root)
      const size = box.getSize(new THREE.Vector3())
      const k = HEIGHT / size.y
      root.scale.setScalar(k)
      root.updateMatrixWorld(true)
      const b2 = new THREE.Box3().setFromObject(root)
      const c = b2.getCenter(new THREE.Vector3())
      root.position.sub(c)
      const wrap = new THREE.Group()
      wrap.add(root)
      wrap.updateMatrixWorld(true)
      return wrap
    })())
  }
  return (await loaded.get(product)!).clone(true)
}

// ------------------------------------------------ studioul

/** Peretele și podeaua studioului: bej cald, cu umbra moale a unei ferestre. */
function backdropTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(540, 420, 60, 512, 512, 760)
  g.addColorStop(0, '#f1ede6')
  g.addColorStop(1, '#cfc7bb')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.save()
  ctx.filter = 'blur(28px)'
  ctx.globalAlpha = 0.16
  ctx.fillStyle = '#6e6152'
  ctx.translate(512, 512)
  ctx.rotate(-0.5)
  for (const x of [-420, -60, 300]) ctx.fillRect(x, -900, 46, 1800)   // ramele ferestrei
  ctx.fillRect(-700, -120, 1400, 38)
  ctx.restore()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export interface GarmentOptions {
  product: MerchProduct
  color: string
  art: HTMLCanvasElement | HTMLImageElement | null
  accent: string
  /** 0.7 piept mic, 1 normal, 1.35 toată fața */
  printScale?: number
}

export class GarmentStage {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60)
  private pivot = new THREE.Group()     // se rotește cu degetul
  private garment = new THREE.Group()   // haina curentă
  private decal: THREE.Mesh | null = null
  private artTex: THREE.Texture | null = null
  private opts: GarmentOptions | null = null
  private built: string | null = null
  private buildId = 0
  private decalId = 0
  private raf = 0
  private resize: ResizeObserver
  private disposed = false
  private host: HTMLElement
  // rotirea: unghiul curent, viteza și dacă omul a pus mâna
  private rotY = -0.35
  private rotX = 0
  private vel = 0.0035
  private dragging: { x: number; y: number } | null = null
  private touched = false
  private target: number | null = null
  private started = performance.now()
  private artSize = ''
  onModel?: (real: boolean) => void

  constructor(host: HTMLElement) {
    this.host = host
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true }))
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    r.outputColorSpace = THREE.SRGBColorSpace
    r.toneMapping = THREE.NeutralToneMapping
    r.toneMappingExposure = 1.0
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    host.appendChild(r.domElement)
    r.domElement.style.touchAction = 'pan-y'
    this.scene.background = new THREE.Color('#d8d1c6')

    const pmrem = new THREE.PMREMGenerator(r)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.35
    pmrem.dispose()

    // lumina principală vine de sus-stânga, ca printr-o fereastră, și aruncă umbra hainei pe perete
    const key = new THREE.DirectionalLight(0xfff4e6, 2.6)
    key.position.set(-3.2, 4.2, 4.5)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.radius = 9
    key.shadow.blurSamples = 20
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.02
    const cam = key.shadow.camera as THREE.OrthographicCamera
    cam.left = -4; cam.right = 4; cam.top = 4; cam.bottom = -4; cam.near = 0.5; cam.far = 20
    const fill = new THREE.DirectionalLight(0xffffff, 0.7)
    fill.position.set(4, 1.5, 3)
    const rim = new THREE.DirectionalLight(0xffffff, 0.9)
    rim.position.set(0.5, 2.5, -4)
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9ad9d, 0.55), key, fill, rim)

    const tex = backdropTexture()
    const wallMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 })
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 11), wallMat)
    wall.position.set(0, 1.4, -2.6)
    wall.receiveShadow = true
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), wallMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, -2.05, 1.5)
    floor.receiveShadow = true
    this.scene.add(wall, floor)

    this.pivot.add(this.garment)
    this.scene.add(this.pivot)
    this.camera.position.set(0, 0.15, 8.2)
    this.camera.lookAt(0, -0.05, 0)

    const el = r.domElement
    el.addEventListener('pointerdown', this.down)
    el.addEventListener('pointermove', this.move)
    el.addEventListener('pointerup', this.up)
    el.addEventListener('pointercancel', this.up)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.vel = 0

    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(host)
    this.fit()
    const loop = () => {
      if (this.disposed) return
      this.tick()
      r.render(this.scene, this.camera)
      this.raf = requestAnimationFrame(loop)
    }
    loop()
  }

  private down = (e: PointerEvent) => {
    this.dragging = { x: e.clientX, y: e.clientY }
    this.touched = true
    this.target = null
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }

  private move = (e: PointerEvent) => {
    if (!this.dragging) return
    const dx = e.clientX - this.dragging.x, dy = e.clientY - this.dragging.y
    this.dragging = { x: e.clientX, y: e.clientY }
    this.rotY += dx * 0.011
    this.vel = dx * 0.011
    this.rotX = Math.max(-0.3, Math.min(0.3, this.rotX + dy * 0.004))
  }

  private up = () => { this.dragging = null }

  private tick() {
    const t = (performance.now() - this.started) / 1000
    if (this.target !== null) {
      const d = this.target - this.rotY
      this.rotY += d * 0.12
      if (Math.abs(d) < 0.002) this.target = null
    } else if (!this.dragging) {
      this.rotY += this.vel
      // după ce l-a învârtit omul, se oprește încet; până atunci se rotește singur, lent
      this.vel = this.touched ? this.vel * 0.94 : this.vel
    }
    if (!this.dragging) this.rotX *= 0.95
    this.pivot.rotation.set(this.rotX, this.rotY, 0)
    this.pivot.position.y = Math.sin(t * 1.1) * 0.035   // plutește
  }

  private fit() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.camera.aspect = w / h
    // pe ecrane înguste dăm camera puțin înapoi, ca mânecile să încapă
    this.camera.position.z = 8.2 * Math.max(1, 0.8 / this.camera.aspect)
    this.camera.updateProjectionMatrix()
  }

  /** Vedere din față sau din spate (butoanele de lângă scenă). */
  view(side: 'front' | 'back') {
    this.touched = true
    this.vel = 0
    const base = side === 'front' ? 0 : Math.PI
    const turns = Math.round((this.rotY - base) / (Math.PI * 2))
    this.target = base + turns * Math.PI * 2
  }

  update(opts: GarmentOptions) {
    const key = `${opts.product}|${opts.color}`
    const prev = this.opts
    this.opts = opts
    if (key !== this.built) {
      this.built = key
      this.build(opts)
      return
    }
    const art = opts.art
    const size = art ? `${art.width}x${art.height}` : ''
    // o textură WebGL nu-și schimbă mărimea: dacă s-a redimensionat canvasul, o facem din nou
    if (!prev || prev.art !== art || prev.printScale !== opts.printScale || size !== this.artSize) this.placeDecal()
    else if (this.artTex) this.artTex.needsUpdate = true
  }

  private clear() {
    this.removeDecal()
    this.garment.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const shared = o.userData.shared === true
        if (!shared) o.geometry.dispose()
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        mats.forEach((m) => {
          if (!shared) (m as THREE.MeshStandardMaterial).map?.dispose()
          m.dispose()
        })
      }
    })
    this.garment.clear()
  }

  private fabric(color: string, base?: THREE.MeshStandardMaterial | null, side: THREE.Side = THREE.FrontSide) {
    // pe culorile închise, un luciu de catifea (sheen) face cutele vizibile, ca la bumbacul adevărat
    const dark = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.2
    return new THREE.MeshPhysicalMaterial({
      color, roughness: 0.92, metalness: 0, side, specularIntensity: dark ? 0.3 : 0.15,
      sheen: dark ? 0.9 : 0.35, sheenRoughness: dark ? 0.6 : 0.85,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), dark ? 0.22 : 0.08),
      normalMap: base?.normalMap ?? null, normalScale: base?.normalScale?.clone() ?? new THREE.Vector2(1, 1),
      roughnessMap: base?.roughnessMap ?? null, aoMap: base?.aoMap ?? null,
    })
  }

  private async build(opts: GarmentOptions) {
    const id = ++this.buildId
    const real = hasModel(opts.product)
    let next: THREE.Group
    if (real) {
      try {
        const model = await loadModel(opts.product)
        model.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = true
          o.receiveShadow = true
          o.userData.shared = true
          const src = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial
          // culoarea vine de la noi: păstrăm doar relieful țesăturii (normal, roughness, ao), nu și culoarea modelului
          o.material = this.fabric(opts.color, src, THREE.DoubleSide)
        })
        next = model
      } catch {
        next = this.procedural(opts)
      }
    } else {
      next = this.procedural(opts)
    }
    if (id !== this.buildId || this.disposed) return
    this.clear()
    this.garment.add(next)
    this.garment.updateMatrixWorld(true)
    this.onModel?.(real)
    this.placeDecal()
  }

  /** Silueta umflată (rezerva, când nu avem modelul real). */
  private procedural(opts: GarmentOptions): THREE.Group {
    const g = new THREE.Group()
    const front = outline(opts.product, 'front')
    const back = outline(opts.product, 'back')
    const bounds = boundsOf(front, back)
    const pf = painter(bounds, 1024)
    fabric(pf, opts.color)
    details(pf, opts.product, opts.color, 'front')
    const pb = painter(bounds, 512)
    fabric(pb, opts.color)
    details(pb, opts.product, opts.color, 'back')
    const tex = (p: Painter) => {
      const t = new THREE.CanvasTexture(p.canvas)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    }
    const mat = (t: THREE.Texture | null, side: THREE.Side = THREE.FrontSide, color = '#ffffff') => {
      const m = this.fabric(opts.color, null, side)
      m.color.set(color)   // cu textură, culoarea e în textură
      m.map = t
      return m
    }
    // hanoracul e mai puțin „umflat” decât tricoul, ca să nu arate ca o pernă
    const body = opts.product === 'hanorac' ? 0.72 : 1
    const f = new THREE.Mesh(panel(front, 1, bounds, body), mat(tex(pf)))
    const b = new THREE.Mesh(panel(back, -1, bounds, body), mat(tex(pb), THREE.DoubleSide))
    g.add(f, b)
    const dark = css(shade(opts.color, -0.18))
    if (opts.product === 'hanorac') {
      const hood = closedMirror(HOOD)
      const hb = boundsOf(hood)
      const ph = painter(hb, 512)
      fabric(ph, opts.color)
      // deschiderea glugii: interiorul, mai închis, cu tivul gros în jur
      const { ctx, toPx, unit } = ph
      const opening: P[] = [[0, 1.6], [0.26, 1.56], [0.42, 1.4], [0.42, 1.2], [0.26, 1.09], [0, 1.07]]
      const ring = closedMirror(opening)
      ctx.beginPath()
      ring.forEach((v, k) => (k ? ctx.lineTo(...toPx(v.x, v.y)) : ctx.moveTo(...toPx(v.x, v.y))))
      ctx.closePath()
      ctx.fillStyle = css(shade(opts.color, -0.55))
      ctx.fill()
      ctx.strokeStyle = css(shade(opts.color, -0.12))
      ctx.lineWidth = 0.07 * unit
      ctx.stroke()
      const hg = new THREE.Group()
      const hf = new THREE.Mesh(panel(hood, 1, hb, 0.45), mat(tex(ph)))
      const hk = new THREE.Mesh(panel(hood, -1, hb, 0.7), mat(null, THREE.FrontSide, opts.color))
      hf.position.y = hk.position.y = -1.05
      hg.add(hf, hk)
      // gluga stă pe umeri, lăsată pe spate
      hg.position.set(0, 1.04, -0.09)
      hg.rotation.x = -0.32
      g.add(hg)
      // gulerul: un tiv gros în jurul gâtului
      const neck: P[] = [[0.3, 1.26], [0.22, 1.16], [0.11, 1.1], [0, 1.08]]
      const npts = [...neck.slice(1).reverse().map(([x, y]) => [-x, y] as P), ...neck]
      const ncurve = new THREE.CatmullRomCurve3(npts.map(([x, y]) => new THREE.Vector3(x, y, bend(x) + 0.08)))
      g.add(new THREE.Mesh(new THREE.TubeGeometry(ncurve, 40, 0.045, 10), mat(null, THREE.FrontSide, css(shade(opts.color, -0.08)))))
      // șnururile, cu capetele de plastic
      const lace = css(shade(opts.color, opts.color === '#f2efe8' ? -0.25 : 0.55))
      for (const x of [-0.1, 0.1]) {
        const c = new THREE.CatmullRomCurve3([
          new THREE.Vector3(x, 1.1, 0.12), new THREE.Vector3(x * 1.1, 1.0, 0.19), new THREE.Vector3(x * 1.2, 0.88, 0.2),
        ])
        g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.012, 6), mat(null, THREE.FrontSide, lace)))
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 8), mat(null, THREE.FrontSide, css(shade(opts.color, -0.4))))
        tip.position.set(x * 1.2, 0.85, 0.2)
        g.add(tip)
      }
    } else {
      const neck = SHAPES.tricou.front.slice(0, 4)
      const pts = [...neck.slice(1).reverse().map(([x, y]) => [-x, y] as P), ...neck]
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y - 0.012, bend(x) + 0.03)))
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.032, 10), mat(null, THREE.FrontSide, dark)))
    }
    g.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true } })
    g.position.y = 0.05
    g.userData.procedural = true
    return g
  }

  private removeDecal() {
    if (!this.decal) return
    this.decal.removeFromParent()
    this.decal.geometry.dispose()
    ;(this.decal.material as THREE.Material).dispose()
    this.decal = null
  }

  /** Printul, proiectat pe pieptul hainei ca un decal (merge pe orice model, oricum i-ar fi hărțile UV). */
  private async placeDecal() {
    const id = ++this.decalId
    this.removeDecal()
    if (!this.opts?.art || !this.garment.children.length) return
    const { DecalGeometry } = await import('three/examples/jsm/geometries/DecalGeometry.js')
    if (id !== this.decalId || this.disposed) return
    const opts = this.opts
    if (!opts?.art) return
    this.removeDecal()
    const artSize = `${opts.art.width}x${opts.art.height}`
    if (!this.artTex || this.artTex.image !== opts.art || artSize !== this.artSize) {
      this.artSize = artSize
      this.artTex?.dispose()
      this.artTex = opts.art instanceof HTMLCanvasElement ? new THREE.CanvasTexture(opts.art) : new THREE.Texture(opts.art)
      this.artTex.colorSpace = THREE.SRGBColorSpace
      this.artTex.anisotropy = 8
      this.artTex.needsUpdate = true
    }
    // pieptul: punctul din față al hainei, la înălțimea potrivită
    const saved = this.pivot.rotation.clone()
    const savedY = this.pivot.position.y
    this.pivot.rotation.set(0, 0, 0)
    this.pivot.position.y = 0
    this.pivot.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(this.garment)
    const size = box.getSize(new THREE.Vector3())
    const real = hasModel(opts.product) && !this.garment.children.some((c) => c.userData.procedural)
    const fit = MODEL_FIT[opts.product]
    const scale = opts.printScale ?? 1
    let width: number, chestY: number
    if (real) {
      width = size.x * fit.printW * scale
      chestY = box.min.y + size.y * fit.chestY
    } else {
      // centrul printului rămâne în mijlocul zonei obișnuite; mărimea crește în jurul lui
      const pr = SHAPES[opts.product].print
      width = pr.width * scale
      chestY = pr.top + 0.05 - (pr.width * 4) / 3 / 2
    }
    const height = (width * 4) / 3
    const meshes: THREE.Mesh[] = []
    this.garment.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o) })
    const ray = new THREE.Raycaster(new THREE.Vector3(0, chestY, box.max.z + 2), new THREE.Vector3(0, 0, -1))
    const hit = ray.intersectObjects(meshes, false)[0]
    if (!hit) {
      this.pivot.rotation.copy(saved)
      this.pivot.position.y = savedY
      return
    }
    const mesh = hit.object as THREE.Mesh
    const geo = new DecalGeometry(mesh, hit.point, new THREE.Euler(0, 0, 0), new THREE.Vector3(width, height, Math.max(0.25, size.z * 0.45)))
    const mat = new THREE.MeshPhysicalMaterial({
      map: this.artTex, transparent: true, depthWrite: false, roughness: 0.78, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -4, specularIntensity: 0.3,
      normalMap: (mesh.material as THREE.MeshStandardMaterial).normalMap ?? null,
    })
    const decal = new THREE.Mesh(geo, mat)
    decal.receiveShadow = true
    // DecalGeometry dă vârfurile în coordonatele lumii; le aducem în spațiul grupului rotit
    this.garment.add(decal)
    decal.applyMatrix4(this.garment.matrixWorld.clone().invert())
    this.decal = decal
    this.pivot.rotation.copy(saved)
    this.pivot.position.y = savedY
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.resize.disconnect()
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this.down)
    el.removeEventListener('pointermove', this.move)
    el.removeEventListener('pointerup', this.up)
    el.removeEventListener('pointercancel', this.up)
    this.clear()
    this.artTex?.dispose()
    this.scene.environment?.dispose()
    this.renderer.dispose()
    el.remove()
  }
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

/** Silueta ca drum SVG (viewBox „-1.45 -2.05 2.9 3.4”), pentru miniaturile din galerie. */
export function svgOutline(product: MerchProduct): string {
  const pts = outline(product, 'front')
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(3)} ${(-p.y).toFixed(3)}`).join(' ') + 'Z'
}
export const SVG_PRINT = SHAPES
