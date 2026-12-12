// Owner: Ayan. Printul de pe tricou, desenat în browser pe un canvas transparent de DESIGN_W x DESIGN_H:
// decupajul pozei (sau varianta „Stil AI”), efectele stilului, forma și textul fanului.
// Nimic de aici nu pleacă la server până când omul nu salvează designul.
import type { CropBox, MerchStyle } from '../../api/merch'
import { makeRng } from '../clipstudio/rng'

export const DESIGN_W = 900
export const DESIGN_H = 1200

export type Shape = 'arc' | 'circle' | 'fade' | 'square' | 'torn' | 'none'
export type TextPos = 'top' | 'bottom' | 'arc'
export type TextFx = 'solid' | 'outline' | 'neon' | 'shadow'
export type FontId = 'anton' | 'bricolage' | 'mono'

export const FONTS: Record<FontId, { label: string; css: string; weight: number; upper: boolean }> = {
  anton: { label: 'Poster', css: 'Anton', weight: 400, upper: true },
  bricolage: { label: 'Rotund', css: '"Bricolage Grotesque Variable", "Bricolage Grotesque"', weight: 800, upper: false },
  mono: { label: 'Tipar', css: 'ui-monospace, "Cascadia Mono", Consolas, monospace', weight: 700, upper: true },
}

export const STYLE_LABEL: Record<MerchStyle, string> = {
  neon: 'Neon', halftone: 'Puncte', duotone: 'Duoton', chrome: 'Crom', grunge: 'Grunge', poster: 'Poster',
}
export const SHAPE_LABEL: Record<Shape, string> = {
  arc: 'Arcadă', circle: 'Cerc', fade: 'Estompat', square: 'Pătrat', torn: 'Rupt', none: 'Fără',
}

/** Palete gata făcute, pe lângă cea propusă de AI. Prima culoare e umbra, a doua lumina, a treia accentul. */
export const PALETTES: string[][] = [
  ['#1b0638', '#ff3d9a', '#5ad8f2'],
  ['#08243a', '#5ad8f2', '#ffd84a'],
  ['#2a0a00', '#ff7a59', '#ffd84a'],
  ['#0b0b0b', '#f3f1ea', '#ff3d9a'],
  ['#102a12', '#b6f36b', '#f3f1ea'],
  ['#1a1033', '#b18cff', '#ff9ad5'],
]

export interface DesignSpec {
  photo: CanvasImageSource & { width: number; height: number }
  crop: CropBox
  style: MerchStyle
  palette: string[]
  shape: Shape
  /** 0..1: cât de tare se văd efectele */
  intensity: number
  seed: number
  /** varianta redesenată de AI (transparentă); când există, ia locul decupajului */
  ai: (CanvasImageSource & { width: number; height: number }) | null
  text: string
  textPos: TextPos
  textFx: TextFx
  font: FontId
  textColor: string
  subtitle: string
}

// ------------------------------------------------ culori

type RGB = [number, number, number]

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/** Paleta completată la trei culori, ca stilurile să aibă mereu umbră, lumină și accent. */
export function fullPalette(p: string[]): [RGB, RGB, RGB] {
  const list = p.filter((c) => /^#[0-9a-f]{6}$/i.test(c))
  const base = list.length ? list : PALETTES[0]
  const rgb = base.map(hexToRgb)
  // umbra e cea mai întunecată, lumina cea mai deschisă
  const lum = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  const sorted = [...rgb].sort((a, b) => lum(a) - lum(b))
  const dark = sorted[0]
  const light = sorted[sorted.length - 1]
  const accent = rgb.find((c) => c !== dark && c !== light) ?? mix(light, [255, 255, 255], 0.4)
  return [lum(dark) > 90 ? mix(dark, [0, 0, 0], 0.7) : dark, light, accent]
}

// ------------------------------------------------ decupajul

/** Decupaj fără AI: zona cea mai luminoasă și mai colorată (de obicei omul din lumina reflectoarelor). */
export function autoCrop(img: CanvasImageSource & { width: number; height: number }): CropBox {
  const S = 64
  const c = document.createElement('canvas')
  const ratio = img.width / img.height
  c.width = ratio >= 1 ? S : Math.max(8, Math.round(S * ratio))
  c.height = ratio >= 1 ? Math.max(8, Math.round(S / ratio)) : S
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, c.width, c.height)
  const { data } = ctx.getImageData(0, 0, c.width, c.height)
  const scores: number[] = []
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
      const dx = x / c.width - 0.5, dy = y / c.height - 0.45
      scores.push((0.55 * (0.3 * r + 0.59 * g + 0.11 * b) + 0.45 * (mx - mn)) * (1 - 0.9 * (dx * dx + dy * dy)))
    }
  }
  const cut = [...scores].sort((a, b) => b - a)[Math.floor(scores.length * 0.12)]
  let sx = 0, sy = 0, sw = 0
  scores.forEach((s, i) => {
    if (s < cut) return
    sx += (i % c.width) * s
    sy += Math.floor(i / c.width) * s
    sw += s
  })
  const cx = sw ? sx / sw / c.width : 0.5
  const cy = sw ? sy / sw / c.height : 0.45
  return fitCrop({ x: cx - 0.3, y: cy - 0.35, w: 0.6, h: 0.7 }, img.width, img.height)
}

/** Zona din poză întinsă la proporția zonei de print (3:4), ținută în imagine. */
export function fitCrop(box: CropBox, imgW: number, imgH: number, aspect = 3 / 4): CropBox {
  // în pixeli
  let w = box.w * imgW, h = box.h * imgH
  const cx = (box.x + box.w / 2) * imgW, cy = (box.y + box.h / 2) * imgH
  if (w / h > aspect) h = w / aspect
  else w = h * aspect
  // puțin aer în jurul subiectului
  w *= 1.12; h *= 1.12
  if (w > imgW) { w = imgW; h = w / aspect }
  if (h > imgH) { h = imgH; w = h * aspect }
  const x = Math.min(Math.max(0, cx - w / 2), imgW - w)
  const y = Math.min(Math.max(0, cy - h / 2), imgH - h)
  return { x: x / imgW, y: y / imgH, w: w / imgW, h: h / imgH }
}

/** Decupajul ca JPEG (pentru „Stil AI”), la cel mult `max` pixeli pe latura lungă. */
export function cropToDataUrl(img: CanvasImageSource & { width: number; height: number }, crop: CropBox, max = 1024): string {
  const sw = crop.w * img.width, sh = crop.h * img.height
  const k = Math.min(1, max / Math.max(sw, sh))
  const c = document.createElement('canvas')
  c.width = Math.round(sw * k)
  c.height = Math.round(sh * k)
  c.getContext('2d')!.drawImage(img, crop.x * img.width, crop.y * img.height, sw, sh, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.9)
}

// ------------------------------------------------ efectele

function processArt(spec: DesignSpec, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const { photo, crop } = spec
  ctx.drawImage(photo, crop.x * photo.width, crop.y * photo.height, crop.w * photo.width, crop.h * photo.height, 0, 0, w, h)
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const n = w * h
  const L = new Float32Array(n)
  // luminanța, cu nivelurile întinse între percentila 2 și 98 (pozele de concert sunt fie arse, fie întunecate)
  const hist = new Uint32Array(256)
  for (let i = 0; i < n; i++) {
    const v = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]
    L[i] = v
    hist[v | 0]++
  }
  let acc = 0, lo = 0, hi = 255
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break } }
  acc = 0
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.02) { hi = v; break } }
  const span = Math.max(24, hi - lo)
  const k = 0.6 + spec.intensity * 0.9   // contrast
  for (let i = 0; i < n; i++) L[i] = clamp01(((L[i] - lo) / span - 0.5) * k + 0.5)

  const [dark, light, accent] = fullPalette(spec.palette)
  const rng = makeRng(spec.seed)
  const out = ctx.createImageData(w, h)
  const o = out.data
  const set = (i: number, c: RGB, a: number) => {
    o[i * 4] = c[0]; o[i * 4 + 1] = c[1]; o[i * 4 + 2] = c[2]; o[i * 4 + 3] = a * 255
  }
  const edge = (x: number, y: number) => {   // Sobel, pentru contururi
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return 0
    const p = (xx: number, yy: number) => L[yy * w + xx]
    const gx = -p(x - 1, y - 1) - 2 * p(x - 1, y) - p(x - 1, y + 1) + p(x + 1, y - 1) + 2 * p(x + 1, y) + p(x + 1, y + 1)
    const gy = -p(x - 1, y - 1) - 2 * p(x, y - 1) - p(x + 1, y - 1) + p(x - 1, y + 1) + 2 * p(x, y + 1) + p(x + 1, y + 1)
    return Math.sqrt(gx * gx + gy * gy)
  }

  switch (spec.style) {
    case 'duotone':
      for (let i = 0; i < n; i++) set(i, mix(dark, light, L[i]), 1)
      break
    case 'poster': {
      const steps = [dark, mix(dark, accent, 0.85), light, mix(light, [255, 255, 255], 0.6)]
      for (let i = 0; i < n; i++) set(i, steps[Math.min(3, Math.floor(L[i] * 3.999))], 1)
      break
    }
    case 'neon':
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x
          const e = clamp01(edge(x, y) * (1.4 + spec.intensity * 1.6))
          const base = mix([6, 2, 14], mix(dark, light, 0.55), Math.pow(L[i], 1.6))
          set(i, mix(base, mix(accent, [255, 255, 255], 0.25), e), 1)
        }
      }
      break
    case 'chrome':
      for (let i = 0; i < n; i++) {
        const t = 0.5 + 0.5 * Math.sin(L[i] * Math.PI * (2.2 + spec.intensity * 2))
        const c = t < 0.5 ? mix(dark, light, t * 2) : mix(light, mix(accent, [255, 255, 255], 0.5), (t - 0.5) * 2)
        set(i, c, 1)
      }
      break
    case 'grunge':
      for (let i = 0; i < n; i++) {
        const noise = rng.next() * 0.22 - 0.11
        const ink = smooth(0.42, 0.5, L[i] + noise)
        set(i, mix(light, accent, L[i] > 0.85 ? 0.35 : 0), ink)
      }
      break
    case 'halftone': {
      // fundal estompat, apoi puncte desenate deasupra (mai jos)
      for (let i = 0; i < n; i++) set(i, mix(dark, light, L[i] * 0.5), 0.55)
      break
    }
  }

  // aberație cromatică la neon și crom: roșul și albastrul ușor decalate
  if (spec.style === 'neon' || spec.style === 'chrome') {
    const shift = Math.round(2 + spec.intensity * 5)
    const copy = new Uint8ClampedArray(o)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        o[i] = copy[(y * w + Math.min(w - 1, x + shift)) * 4]
        o[i + 2] = copy[(y * w + Math.max(0, x - shift)) * 4 + 2]
      }
    }
  }
  ctx.putImageData(out, 0, 0)

  if (spec.style === 'halftone') {
    const cell = Math.round(14 - spec.intensity * 5)
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.rotate(Math.PI / 4)
    const R = Math.hypot(w, h) / 2
    for (let gy = -R; gy < R; gy += cell) {
      for (let gx = -R; gx < R; gx += cell) {
        const px = Math.round(gx * Math.cos(-Math.PI / 4) - gy * Math.sin(-Math.PI / 4) + w / 2)
        const py = Math.round(gx * Math.sin(-Math.PI / 4) + gy * Math.cos(-Math.PI / 4) + h / 2)
        if (px < 0 || py < 0 || px >= w || py >= h) continue
        const v = L[py * w + px]
        const r = (cell / 2) * Math.sqrt(v) * 1.15
        if (r < 0.6) continue
        const col = mix(accent, light, v)
        ctx.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`
        ctx.beginPath()
        ctx.arc(gx, gy, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }

  // grăunțe fine peste tot, ca la un print serigrafiat
  const grain = 0.05 + spec.intensity * 0.07
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < (w * h) / 90; i++) {
    ctx.globalAlpha = rng.next() * grain * 3
    ctx.fillRect(rng.next() * w, rng.next() * h, 1.5, 1.5)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  // neonul strălucește: o copie estompată pusă dedesubt
  if (spec.style === 'neon') {
    const glow = document.createElement('canvas')
    glow.width = w
    glow.height = h
    const g = glow.getContext('2d')!
    g.filter = `blur(${8 + spec.intensity * 14}px)`
    g.drawImage(c, 0, 0)
    g.filter = 'none'
    g.globalCompositeOperation = 'lighter'
    g.drawImage(c, 0, 0)
    return glow
  }
  return c
}

function shapeMask(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number, w: number, h: number, seed: number) {
  ctx.save()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.beginPath()
  switch (shape) {
    case 'arc':
      ctx.moveTo(x, y + h)
      ctx.lineTo(x, y + w / 2)
      ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0)
      ctx.lineTo(x + w, y + h)
      ctx.closePath()
      ctx.fill()
      break
    case 'circle': {
      const r = Math.min(w, h) / 2
      ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'square':
      ctx.roundRect(x, y, w, h, 28)
      ctx.fill()
      break
    case 'torn': {
      const rng = makeRng(seed ^ 0x5eed)
      const edge = (ax: number, ay: number, bx: number, by: number) => {
        const steps = 26
        for (let i = 1; i <= steps; i++) {
          const t = i / steps
          const nx = -(by - ay), ny = bx - ax
          const len = Math.hypot(nx, ny) || 1
          const j = (rng.next() - 0.5) * 22
          ctx.lineTo(ax + (bx - ax) * t + (nx / len) * j, ay + (by - ay) * t + (ny / len) * j)
        }
      }
      ctx.moveTo(x + 10, y + 10)
      edge(x + 10, y + 10, x + w - 10, y + 10)
      edge(x + w - 10, y + 10, x + w - 10, y + h - 10)
      edge(x + w - 10, y + h - 10, x + 10, y + h - 10)
      edge(x + 10, y + h - 10, x + 10, y + 10)
      ctx.fill()
      break
    }
    case 'fade': {
      const g = ctx.createRadialGradient(x + w / 2, y + h * 0.45, Math.min(w, h) * 0.22, x + w / 2, y + h * 0.5, Math.max(w, h) * 0.56)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(x, y, w, h)
      break
    }
    case 'none':
      ctx.rect(x, y, w, h)
      ctx.fill()
      break
  }
  ctx.restore()
  // marginea de jos se pierde ușor în tricou la formele deschise
  if (shape === 'arc' || shape === 'none') {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    const g = ctx.createLinearGradient(0, y + h * 0.82, 0, y + h)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,1)')
    ctx.fillStyle = g
    ctx.fillRect(x, y + h * 0.8, w, h * 0.2 + 2)
    ctx.restore()
  }
}

// ------------------------------------------------ textul

function textStyle(ctx: CanvasRenderingContext2D, spec: DesignSpec, size: number) {
  const f = FONTS[spec.font]
  ctx.font = `${f.weight} ${size}px ${f.css}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
}

function paintText(ctx: CanvasRenderingContext2D, spec: DesignSpec, draw: (mode: 'stroke' | 'fill') => void, size: number) {
  const color = spec.textColor
  const [dark, , accent] = fullPalette(spec.palette)
  const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
  ctx.save()
  if (spec.textFx === 'shadow') {
    ctx.fillStyle = css(accent)
    ctx.translate(size * 0.06, size * 0.06)
    draw('fill')
    ctx.translate(-size * 0.06, -size * 0.06)
  }
  if (spec.textFx === 'neon') {
    ctx.shadowColor = color
    ctx.shadowBlur = size * 0.35
    ctx.fillStyle = color
    draw('fill')
    draw('fill')
    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    draw('fill')
    ctx.restore()
    return
  }
  if (spec.textFx === 'outline') {
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(3, size * 0.045)
    draw('stroke')
    ctx.restore()
    return
  }
  ctx.strokeStyle = css(dark)
  ctx.lineWidth = Math.max(4, size * 0.07)
  if (spec.textFx === 'solid') draw('stroke')
  ctx.fillStyle = color
  draw('fill')
  ctx.restore()
}

function fitSize(ctx: CanvasRenderingContext2D, spec: DesignSpec, text: string, maxW: number, start: number) {
  let size = start
  textStyle(ctx, spec, size)
  while (size > 28 && ctx.measureText(text).width > maxW) {
    size -= 4
    textStyle(ctx, spec, size)
  }
  return size
}

function drawLine(ctx: CanvasRenderingContext2D, spec: DesignSpec, text: string, cy: number, start: number) {
  const size = fitSize(ctx, spec, text, DESIGN_W - 90, start)
  textStyle(ctx, spec, size)
  paintText(ctx, spec, (mode) => (mode === 'fill' ? ctx.fillText(text, DESIGN_W / 2, cy) : ctx.strokeText(text, DESIGN_W / 2, cy)), size)
}

function drawArc(ctx: CanvasRenderingContext2D, spec: DesignSpec, text: string, cx: number, cy: number, radius: number) {
  let size = 120
  textStyle(ctx, spec, size)
  // textul încape pe cel mult 150° de arc
  const maxArc = (150 / 180) * Math.PI * radius
  while (size > 30 && ctx.measureText(text).width * 1.06 > maxArc) {
    size -= 4
    textStyle(ctx, spec, size)
  }
  const chars = [...text]
  const widths = chars.map((ch) => ctx.measureText(ch).width * 1.06)
  const total = widths.reduce((a, b) => a + b, 0)
  const r = radius + size * 0.45
  paintText(ctx, spec, (mode) => {
    let a = -Math.PI / 2 - total / r / 2
    chars.forEach((ch, i) => {
      const mid = a + widths[i] / r / 2
      ctx.save()
      ctx.translate(cx + Math.cos(mid) * r, cy + Math.sin(mid) * r)
      ctx.rotate(mid + Math.PI / 2)
      if (mode === 'fill') ctx.fillText(ch, 0, 0)
      else ctx.strokeText(ch, 0, 0)
      ctx.restore()
      a += widths[i] / r
    })
  }, size)
}

/** Așteaptă fonturile folosite, ca primul desen să nu iasă cu fontul de rezervă. */
export async function loadDesignFonts() {
  if (!('fonts' in document)) return
  await Promise.all(Object.values(FONTS).map((f) => document.fonts.load(`${f.weight} 80px ${f.css}`).catch(() => null)))
}

// ------------------------------------------------ totul la un loc

export function renderDesign(spec: DesignSpec, canvas: HTMLCanvasElement) {
  canvas.width = DESIGN_W
  canvas.height = DESIGN_H
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, DESIGN_W, DESIGN_H)
  const text = (FONTS[spec.font].upper ? spec.text.toLocaleUpperCase('ro-RO') : spec.text).trim()
  const sub = spec.subtitle.trim().toLocaleUpperCase('ro-RO')

  // unde stă imaginea, după unde e textul
  const hasText = text.length > 0
  let ax = 100, aw = 700, ay = 70, ah = 933
  if (hasText && spec.textPos === 'top') ay = 250
  if (hasText && spec.textPos === 'arc') { ay = 200; aw = 640; ax = 130 }
  if (hasText && spec.textPos === 'bottom') ay = 40
  ah = Math.min(ah, (hasText ? 1010 : 1150) - ay)
  aw = Math.min(aw, Math.round(ah * 0.75))
  ax = Math.round((DESIGN_W - aw) / 2)

  const layer = document.createElement('canvas')
  layer.width = DESIGN_W
  layer.height = DESIGN_H
  const lctx = layer.getContext('2d')!
  if (spec.ai) {
    // varianta AI e deja decupată pe fundal transparent: o încadrăm întreagă
    const k = Math.min(aw / spec.ai.width, ah / spec.ai.height)
    const w = spec.ai.width * k, h = spec.ai.height * k
    lctx.drawImage(spec.ai, ax + (aw - w) / 2, ay + (ah - h) / 2, w, h)
    if (spec.shape !== 'none') shapeMask(lctx, spec.shape, ax, ay, aw, ah, spec.seed)
  } else {
    const art = processArt(spec, Math.round(aw * 0.8), Math.round(ah * 0.8))
    lctx.imageSmoothingQuality = 'high'
    lctx.drawImage(art, ax, ay, aw, ah)
    shapeMask(lctx, spec.shape, ax, ay, aw, ah, spec.seed)
  }

  // un inel sau o umbră de culoare în spatele formei, ca printul să aibă un contur
  const [, light, accent] = fullPalette(spec.palette)
  if (spec.shape === 'circle' || spec.shape === 'arc') {
    ctx.save()
    ctx.strokeStyle = `rgb(${accent.map((v) => v | 0).join(',')})`
    ctx.lineWidth = 8
    ctx.beginPath()
    if (spec.shape === 'circle') ctx.arc(ax + aw / 2, ay + ah / 2, Math.min(aw, ah) / 2 + 16, 0, Math.PI * 2)
    else {
      ctx.moveTo(ax - 16, ay + ah * 0.86)
      ctx.lineTo(ax - 16, ay + aw / 2)
      ctx.arc(ax + aw / 2, ay + aw / 2, aw / 2 + 16, Math.PI, 0)
      ctx.lineTo(ax + aw + 16, ay + ah * 0.86)
    }
    ctx.stroke()
    ctx.restore()
  }
  ctx.drawImage(layer, 0, 0)

  if (hasText) {
    if (spec.textPos === 'top') drawLine(ctx, spec, text, 130, 170)
    else if (spec.textPos === 'bottom') drawLine(ctx, spec, text, ay + ah + 80, 170)
    else drawArc(ctx, spec, text, ax + aw / 2, ay + aw / 2, aw / 2 + 14)
  }
  if (sub) {
    ctx.save()
    ctx.font = `700 52px ${FONTS.mono.css}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.letterSpacing = '12px'
    ctx.fillStyle = `rgb(${light.map((v) => v | 0).join(',')})`
    const y = hasText && spec.textPos === 'bottom' ? Math.min(DESIGN_H - 40, ay + ah + 175) : Math.min(DESIGN_H - 40, ay + ah + 50)
    ctx.fillText(sub, DESIGN_W / 2, y)
    ctx.restore()
  }
}

/** Designul ca imagine de salvat: WebP dacă browserul știe, altfel PNG (amândouă păstrează transparența). */
export function exportDesign(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL('image/webp', 0.9)
  if (webp.startsWith('data:image/webp') && webp.length < 1_150_000) return webp
  for (const w of [600, 480, 360]) {
    const small = document.createElement('canvas')
    small.width = w
    small.height = Math.round((w * DESIGN_H) / DESIGN_W)
    small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
    const png = small.toDataURL('image/png')
    if (png.length < 1_150_000) return png
  }
  throw new Error('Designul e prea mare pentru salvare.')
}
