// Owner: Ayan. Printul de pe tricou, desenat în browser pe un canvas transparent de DESIGN_W x DESIGN_H:
// decupajul pozei (sau varianta „Stil AI”), efectele stilului, forma și textul fanului.
// Nimic de aici nu pleacă la server până când omul nu salvează designul.
import type { CropBox, MerchStyle } from '../../api/merch'
import { makeRng } from '../clipstudio/rng'

export const DESIGN_W = 900
export const DESIGN_H = 1200
/** Printul se desenează de două ori mai mare (1800 x 2400), ca textul și fața să iasă clare la tipar. */
const HD = 2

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
  bootleg: 'Bootleg rap',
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
  /** silueta artistului din decupaj (alfa), ca numele să stea în spatele lui; fără ea, numele stă deasupra capului */
  cutout?: HTMLCanvasElement | null
  /** 0..1 în decupaj: creștetul. Numele se așază după el, ca fața să nu fie acoperită */
  headTop?: number
  /** numele în spatele artistului (implicit când avem silueta); altfel jos, pe piept, în față */
  titleBehind?: boolean
  /** cum arată literele la „Bootleg rap”, după atmosfera momentului */
  lettering?: Lettering
  /** piesa care se cânta, scrisă mare sub artist */
  song?: string | null
}

/** Cum arată literele numelui. Primele trei le alege AI-ul la „Bootleg rap”, după cadru; restul vin din stil. */
export type Lettering = 'ecran' | 'lumina' | 'fum' | 'plin' | 'crom' | 'grunge'

/** Literele fiecărui stil (la „Bootleg rap” le alege AI-ul după atmosfera cadrului). */
const STYLE_LETTERING: Record<Exclude<MerchStyle, 'bootleg'>, Lettering> = {
  neon: 'lumina', halftone: 'ecran', duotone: 'plin', poster: 'plin', chrome: 'crom', grunge: 'grunge',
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

  // efectele au fost gândite pentru o lățime de ~560 px; la rezoluție mare le creștem pe măsură
  const sc = w / 560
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
      // argintiu: umbre reci, lumini aproape albe, cu o dungă de reflexie în tonurile medii
      for (let i = 0; i < n; i++) {
        const t = smooth(0, 1, L[i])
        const steel: RGB = mix([18, 20, 28], mix(light, [200, 205, 215], 0.6), t)
        const shine = Math.exp(-(((t - 0.62) / 0.07) ** 2)) * 0.45
        set(i, mix(t > 0.85 ? mix(steel, [255, 255, 255], (t - 0.85) * 4) : steel, mix(accent, [255, 255, 255], 0.5), shine), 1)
      }
      break
    case 'grunge':
      // tipar în trei tonuri (cerneală plină, cerneală rară, tricoul gol), cu marginile roase de zgomot
      for (let i = 0; i < n; i++) {
        const v = L[i] + rng.next() * 0.08 - 0.04
        if (v > 0.6) set(i, light, 1)
        else if (v > 0.32) set(i, mix(light, dark, 0.45), 0.55 + rng.next() * 0.3)
        else set(i, dark, 0)
      }
      break
    case 'bootleg':
      for (let i = 0; i < n; i++) set(i, mix(dark, light, L[i]), 1)
      break
    case 'halftone': {
      // poza în două culori dedesubt (fața rămâne lizibilă), apoi punctele deasupra (mai jos)
      for (let i = 0; i < n; i++) set(i, mix(dark, light, L[i] * 0.8), 1)
      break
    }
  }

  // aberație cromatică la neon și crom: roșul și albastrul ușor decalate
  if (spec.style === 'neon') {
    const shift = Math.round((2 + spec.intensity * 5) * sc)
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
    const cell = Math.max(6, Math.round((w / 105) * (1.15 - spec.intensity * 0.3)))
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
        const r = (cell / 2) * Math.sqrt(v) * 0.95
        if (r < 0.8 || v < 0.35) continue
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
  for (let i = 0; i < (w * h) / (90 * sc * sc); i++) {
    ctx.globalAlpha = rng.next() * grain * 3
    ctx.fillRect(rng.next() * w, rng.next() * h, 1.5 * sc, 1.5 * sc)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  // neonul strălucește: o copie estompată pusă dedesubt
  if (spec.style === 'neon') {
    const glow = document.createElement('canvas')
    glow.width = w
    glow.height = h
    const g = glow.getContext('2d')!
    g.filter = `blur(${(8 + spec.intensity * 14) * sc}px)`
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

// ------------------------------------------------ bootleg rap tee

// Colajul albastru din spate e fix; culoarea literelor vine din luminile scenei din cadru (`stageLight`).
const BOOT_BG_DARK: RGB = [4, 8, 28]
const BOOT_BG_LIGHT: RGB = [60, 135, 245]

/** `src` redesenat într-un canvas w x h, cu luminanța pusă pe degradeul dark → light (fundalul albastru). */
function blueGhost(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, w: number, h: number, blur: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.filter = `blur(${blur}px)`
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h)
  ctx.filter = 'none'
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const l = Math.pow(smooth(0.12, 0.95, (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255), 1.5) * 0.85
    const c2 = mix(BOOT_BG_DARK, BOOT_BG_LIGHT, l)
    d[i] = c2[0]; d[i + 1] = c2[1]; d[i + 2] = c2[2]
  }
  ctx.putImageData(img, 0, 0)
  return c
}

const WARM: [number, RGB][] = [[0, [10, 5, 4]], [0.3, [96, 40, 16]], [0.58, [214, 128, 56]], [0.82, [255, 212, 140]], [1, [255, 246, 226]]]
function warmRamp(t: number): RGB {
  for (let i = 1; i < WARM.length; i++) {
    if (t <= WARM[i][0]) return mix(WARM[i - 1][1], WARM[i][1], (t - WARM[i - 1][0]) / (WARM[i][0] - WARM[i - 1][0]))
  }
  return WARM[WARM.length - 1][1]
}

/** Portretul airbrush: culori calde și saturate, contrast mare, contururi moi și o strălucire peste. */
function airbrush(spec: DesignSpec, w: number, h: number) {
  const { photo, crop } = spec
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(photo, crop.x * photo.width, crop.y * photo.height, crop.w * photo.width, crop.h * photo.height, 0, 0, w, h)
  const img = ctx.getImageData(0, 0, w, h)
  // claritate (unsharp mask): scădem varianta încețoșată, la două mărimi: muchii fine și relieful feței
  const soft = (px: number) => {
    const b = document.createElement('canvas')
    b.width = w
    b.height = h
    const bc = b.getContext('2d', { willReadFrequently: true })!
    bc.filter = `blur(${px}px)`
    bc.drawImage(c, 0, 0)
    return bc.getImageData(0, 0, w, h).data
  }
  const fine = soft(w / 420), wide = soft(w / 45)
  const d = img.data
  const n = w * h
  // nivelurile întinse între percentila 2 și 98, ca la celelalte stiluri
  const hist = new Uint32Array(256)
  for (let i = 0; i < n; i++) hist[(0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) | 0]++
  let acc = 0, lo = 0, hi = 255
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break } }
  acc = 0
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.006) { hi = v; break } }
  const span = Math.max(24, hi - lo)
  const sat = 1.2 + spec.intensity * 0.4
  const k = 0.68 + spec.intensity * 0.12   // cât de mult din tonul cald
  for (let i = 0; i < n; i++) {
    let r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255
    const l0 = 0.2126 * r + 0.7152 * g + 0.0722 * b
    // contrast în S: umbrele negre, luminile pline
    const lum = (a: Uint8ClampedArray) => 0.2126 * a[i * 4] + 0.7152 * a[i * 4 + 1] + 0.0722 * a[i * 4 + 2]
    const sharp = l0 * 255 + (l0 * 255 - lum(fine)) * 0.9 + (l0 * 255 - lum(wide)) * 0.35
    const t = clamp01((sharp - lo) / span)
    // pe jumătate curba în S, pe jumătate dreaptă, cu vârful coborât: pielea luminată își păstrează trăsăturile
    const l = (smooth(0, 1, t) * 0.55 + t * 0.45) * 0.93
    // luminile de scenă verzi sau mov devin calde: luminanța pusă pe rampa aurie a airbrush-ului
    const warm = warmRamp(l)
    r += l - l0; g += l - l0; b += l - l0
    const grey = (r + g + b) / 3
    r = grey + (r - grey) * sat; g = grey + (g - grey) * sat; b = grey + (b - grey) * sat
    d[i * 4] = clamp01(r * (1 - k) + (warm[0] / 255) * k) * 255
    d[i * 4 + 1] = clamp01(g * (1 - k) + (warm[1] / 255) * k) * 255
    d[i * 4 + 2] = clamp01(b * (1 - k) + (warm[2] / 255) * k) * 255
  }
  ctx.putImageData(img, 0, 0)
  // strălucirea de airbrush
  const glow = document.createElement('canvas')
  glow.width = w
  glow.height = h
  const g = glow.getContext('2d')!
  g.filter = `blur(${w / 45}px)`
  g.drawImage(c, 0, 0)
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = 0.16
  ctx.drawImage(glow, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  return c
}

function bootlegArt(spec: DesignSpec, w: number, h: number): HTMLCanvasElement {
  const { photo, crop } = spec
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  // 1. tot cadrul, umplând zona, în albastru și încețoșat: scena din spate
  const pw = photo.width, ph = photo.height
  const k = Math.max(w / pw, h / ph)
  const cw = w / k, ch = h / k
  const cx = Math.min(Math.max(0, (crop.x + crop.w / 2) * pw - cw / 2), pw - cw)
  const cy = Math.min(Math.max(0, (crop.y + crop.h / 2) * ph - ch / 2), ph - ch)
  ctx.drawImage(blueGhost(photo, cx, cy, cw, ch, w, h, w / 115), 0, 0)
  // 2. două fantome ale artistului, mai mari, sus în stânga și în dreapta
  const gx = crop.x * pw, gy = crop.y * ph, gw = crop.w * pw, gh = crop.h * ph
  const ghost = blueGhost(photo, gx, gy, gw, gh, Math.round(w * 0.62), Math.round(h * 0.62), w / 290)
  ctx.globalAlpha = 0.55
  ctx.drawImage(ghost, -w * 0.1, -h * 0.04)
  ctx.save()
  ctx.translate(w, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(ghost, -w * 0.1, -h * 0.04)
  ctx.restore()
  ctx.globalAlpha = 1
  // umbră în jurul colajului, ca portretul să iasă în față
  const vg = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.3, w / 2, h * 0.5, Math.max(w, h) * 0.7)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(0,0,0,0.6)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, w, h)
  // 3. portretul cald, cu marginile pierdute în colaj
  const front = airbrush(spec, w, h)
  const f = front.getContext('2d')!
  f.globalCompositeOperation = 'destination-in'
  const rg = f.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.26, w / 2, h * 0.55, Math.max(w, h) * 0.55)
  rg.addColorStop(0, 'rgba(0,0,0,1)')
  rg.addColorStop(1, 'rgba(0,0,0,0)')
  f.fillStyle = rg
  f.fillRect(0, 0, w, h)
  ctx.drawImage(front, 0, 0)
  // 4. grăunțele de serigrafie
  const rng = makeRng(spec.seed)
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < (w * h) / 70; i++) {
    ctx.globalAlpha = rng.next() * 0.35
    ctx.fillRect(rng.next() * w, rng.next() * h, 1.5, 1.5)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  return c
}

/** Culoarea luminilor din cadru: nuanța care domină în jurul artistului. Pe o scenă întunecată, un alb rece. */
export function stageLight(spec: DesignSpec): RGB {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 36
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(spec.photo, 0, 0, 64, 36)
  const { data: d } = ctx.getImageData(0, 0, 64, 36)
  const bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }))
  let total = 0
  for (let i = 0; i < 64 * 36; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b), sat = hi - lo
    if (sat < 24) continue
    const hue = hi === r ? ((g - b) / sat + 6) % 6 : hi === g ? (b - r) / sat + 2 : (r - g) / sat + 4
    const w = (sat / 255) ** 1.5
    const bin = bins[Math.floor(hue * 2) % 12]
    bin.w += w; bin.r += r * w; bin.g += g * w; bin.b += b * w
    total += w
  }
  const top = bins.reduce((x, y) => (y.w > x.w ? y : x))
  if (total < 12) return [214, 228, 255]
  const col: RGB = [top.r / top.w, top.g / top.w, top.b / top.w]
  // aceeași nuanță, aprinsă ca lumina, nu ca peretele pe care cade
  const hi = Math.max(...col), lo = Math.min(...col)
  return col.map((v) => 40 + ((v - lo) / Math.max(1, hi - lo)) * 215) as RGB
}

const css = (c: RGB, a = 1) => `rgba(${c.map((v) => Math.round(v)).join(',')},${a})`
const WHITE: RGB = [255, 255, 255]

/** Numele, cât printul de lat, din lumina scenei. Pe canvas propriu, ca efectele să nu atingă poza. */
function stageTitle(spec: DesignSpec, text: string, light: RGB, top: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = DESIGN_W * HD
  c.height = DESIGN_H * HD
  const ctx = c.getContext('2d')!
  ctx.scale(HD, HD)
  // literele, întinse pe lățime: numele scurte cresc, cele lungi se strâng
  const letters = document.createElement('canvas')
  letters.width = DESIGN_W * HD
  letters.height = DESIGN_H * HD
  const l = letters.getContext('2d')!
  l.scale(HD, HD)
  l.font = `400 400px ${FONTS.anton.css}`
  const m = l.measureText(text)
  const capH = m.actualBoundingBoxAscent, width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
  let sy = height / capH
  const sx = Math.min((DESIGN_W - 90) / width, sy * 1.45)
  if (sx < sy * 0.8) sy = sx / 0.8      // nume lung: îl micșorăm, nu îl turtim
  l.translate((DESIGN_W - width * sx) / 2 + m.actualBoundingBoxLeft * sx, top + capH * sy)
  l.scale(sx, sy)
  l.fillStyle = '#fff'
  l.fillText(text, 0, 0)
  l.setTransform(HD, 0, 0, HD, 0, 0)
  const bottom = top + capH * sy
  const look = spec.lettering ?? 'lumina'
  const rng = makeRng(spec.seed + 7)

  l.globalCompositeOperation = 'source-in'
  const g = l.createLinearGradient(0, top, 0, bottom)
  if (look === 'lumina') {
    // arse de reflector: albe sus, în culoarea luminii jos
    g.addColorStop(0, css(mix(light, WHITE, 0.92)))
    g.addColorStop(0.45, css(mix(light, WHITE, 0.45)))
    g.addColorStop(1, css(light))
  } else if (look === 'ecran') {
    g.addColorStop(0, css(mix(light, WHITE, 0.35)))
    g.addColorStop(1, css(light))
  } else if (look === 'plin') {
    // tipar plin, ca la un poster serigrafiat: o singură culoare, aproape fără degrade
    g.addColorStop(0, css(mix(light, WHITE, 0.12)))
    g.addColorStop(1, css(light))
  } else if (look === 'crom') {
    // metal lustruit: alb sus, linia orizontului la mijloc, reflexia închisă dedesubt
    g.addColorStop(0, css(mix(light, WHITE, 0.95)))
    g.addColorStop(0.46, css(mix(light, WHITE, 0.55)))
    g.addColorStop(0.5, css(mix(light, [10, 10, 20], 0.55)))
    g.addColorStop(0.62, css(mix(light, [10, 10, 20], 0.25)))
    g.addColorStop(1, css(mix(light, WHITE, 0.8)))
  } else if (look === 'grunge') {
    g.addColorStop(0, css(mix(light, WHITE, 0.25)))
    g.addColorStop(1, css(mix(light, WHITE, 0.05)))
  } else {
    g.addColorStop(0, css(mix(light, WHITE, 0.75), 0.95))
    g.addColorStop(1, css(mix(light, WHITE, 0.3), 0.5))
  }
  l.fillStyle = g
  l.fillRect(0, 0, DESIGN_W, DESIGN_H)

  if (look === 'ecran') {
    // punctele ecranului LED din spatele scenei
    const P = 11
    const dots = document.createElement('canvas')
    dots.width = P * HD
    dots.height = P * HD
    const dc = dots.getContext('2d')!
    dc.scale(HD, HD)
    dc.beginPath()
    dc.arc(P / 2, P / 2, P * 0.4, 0, Math.PI * 2)
    dc.fill()
    l.globalCompositeOperation = 'destination-in'
    const led = l.createPattern(dots, 'repeat')!
    led.setTransform(new DOMMatrix().scale(1 / HD))
    l.fillStyle = led
    l.fillRect(0, 0, DESIGN_W, DESIGN_H)
    // câteva rânduri stinse, ca la un ecran filmat
    l.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 5; i++) {
      l.globalAlpha = 0.35 + rng.next() * 0.4
      l.fillRect(0, Math.floor((top + rng.next() * (bottom - top)) / P) * P, DESIGN_W, P)
    }
  } else if (look === 'fum') {
    // literele se pierd în fum: pete moi care mușcă mai ales din partea de jos
    l.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 120; i++) {
      const y = top + Math.sqrt(rng.next()) * (bottom - top) * 1.15, x = rng.next() * DESIGN_W, rad = 25 + rng.next() * 95
      const a = (0.2 + rng.next() * 0.5) * smooth(top - 40, bottom, y)
      const s = l.createRadialGradient(x, y, 0, x, y, rad)
      s.addColorStop(0, `rgba(0,0,0,${a})`)
      s.addColorStop(1, 'rgba(0,0,0,0)')
      l.globalAlpha = 1
      l.fillStyle = s
      l.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
  }

  if (look === 'grunge') {
    // cerneală tocită: zgârieturi și pete mari care mușcă din litere, ca un tricou spălat de multe ori
    l.globalCompositeOperation = 'destination-out'
    l.fillStyle = '#000'
    for (let i = 0; i < 80; i++) {
      l.globalAlpha = 0.45 + rng.next() * 0.45
      const x = rng.next() * DESIGN_W, y = top + rng.next() * (bottom - top), len = 15 + rng.next() * 70
      l.save()
      l.translate(x, y)
      l.rotate((rng.next() - 0.5) * 0.5)
      l.fillRect(0, 0, len, 0.8 + rng.next() * 1.4)
      l.restore()
    }
    for (let i = 0; i < 28; i++) {
      l.globalAlpha = 0.3 + rng.next() * 0.4
      const x = rng.next() * DESIGN_W, y = top + rng.next() * (bottom - top), rad = 3 + rng.next() * 10
      l.beginPath()
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2, rr = rad * (0.5 + rng.next() * 0.7)
        l.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      }
      l.fill()
    }
    l.globalAlpha = 1
  }

  // aceeași textură de print ca la poză: puncte mici rămase fără cerneală
  l.globalCompositeOperation = 'destination-out'
  l.fillStyle = '#000'
  for (let i = 0; i < 9000; i++) {
    l.globalAlpha = rng.next() * 0.6
    const r = 1 + rng.next() * 1.6
    l.fillRect(rng.next() * DESIGN_W, top + rng.next() * (bottom - top), r, r)
  }
  l.globalAlpha = 1

  // lumina care se varsă în jurul literelor
  const halo = (blur: number, alpha: number) => {
    ctx.save()
    ctx.filter = `blur(${blur * HD}px)`
    ctx.globalAlpha = alpha
    ctx.drawImage(letters, 0, 0, DESIGN_W, DESIGN_H)
    ctx.restore()
  }
  // umbra plină, decalată: literele de poster stau pe un strat închis, ca la tiparul în două culori
  const drop = (dx: number, dy: number, color: string) => {
    const t = document.createElement('canvas')
    t.width = letters.width
    t.height = letters.height
    const tc = t.getContext('2d')!
    tc.drawImage(letters, 0, 0)
    tc.globalCompositeOperation = 'source-in'
    tc.fillStyle = color
    tc.fillRect(0, 0, t.width, t.height)
    ctx.drawImage(t, dx, dy, DESIGN_W, DESIGN_H)
  }
  if (look === 'fum') { halo(38, 0.8); halo(12, 0.55); ctx.filter = `blur(${1.6 * HD}px)`; ctx.drawImage(letters, 0, 0, DESIGN_W, DESIGN_H); ctx.filter = 'none' }
  else if (look === 'ecran') { halo(22, 0.5); ctx.drawImage(letters, 0, 0, DESIGN_W, DESIGN_H) }
  else if (look === 'plin') { drop(10, 10, css(mix(light, [0, 0, 0], 0.78))); ctx.drawImage(letters, 0, 0, DESIGN_W, DESIGN_H) }
  else if (look === 'crom') { halo(14, 0.35); drop(0, 6, 'rgba(0,0,0,0.65)'); ctx.drawImage(letters, 0, 0, DESIGN_W, DESIGN_H) }
  else if (look === 'grunge') { ctx.drawImage(letters, 0, 0, DESIGN_W, DESIGN_H) }
  else { halo(34, 0.75); halo(9, 0.6); ctx.drawImage(letters, 0, 0, DESIGN_W, DESIGN_H) }
  return c
}

/** Portretul se lucrează la 1,5x: decupajul dintr-un cadru 1080p are cam atâția pixeli. */
const ART = 1.5

/** Culoarea literelor: la „Bootleg rap”, lumina scenei; la celelalte stiluri, cea mai vie culoare din paleta stilului. */
function titleLight(spec: DesignSpec): RGB {
  if (spec.style === 'bootleg') return stageLight(spec)
  const sat = (c: RGB) => Math.max(...c) - Math.min(...c) + Math.max(...c) * 0.25
  const best = fullPalette(spec.palette).reduce((a, b) => (sat(b) > sat(a) ? b : a))
  // aprinsă, ca să se vadă pe un tricou închis
  const hi = Math.max(...best), lo = Math.min(...best)
  return hi - lo < 30 ? [235, 235, 235] : best.map((v) => 40 + ((v - lo) / Math.max(1, hi - lo)) * 215) as RGB
}

/**
 * Așezarea comună tuturor stilurilor: printul mare, numele uriaș în spatele artistului (sau pe piept, când mâna e
 * ridicată), piesa și momentul dedesubt. Stilul schimbă doar tratamentul pozei și literele.
 */
/**
 * Umbrele adânci din spatele artistului devin transparente, ca printul să nu lase un dreptunghi negru pe un tricou
 * colorat (pe negru arată la fel). Artistul, după siluetă, rămâne întreg, cu părul și tricoul lui închise.
 */
function knockDark(layer: HTMLCanvasElement, keep: HTMLCanvasElement | null) {
  const w = layer.width, h = layer.height
  const lc = layer.getContext('2d', { willReadFrequently: true })!
  const img = lc.getImageData(0, 0, w, h)
  const d = img.data
  const k = keep?.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data
  for (let i = 0; i < w * h; i++) {
    const a = d[i * 4 + 3]
    if (!a) continue
    const lum = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255
    const fade = smooth(0.03, 0.2, lum)
    const protect = k ? k[i * 4 + 3] / 255 : 0
    d[i * 4 + 3] = a * (protect + (1 - protect) * fade)
  }
  lc.putImageData(img, 0, 0)
}

function renderBootleg(spec: DesignSpec, ctx: CanvasRenderingContext2D, text: string, sub: string) {
  const look: Lettering = spec.style === 'bootleg' ? spec.lettering ?? 'lumina' : STYLE_LETTERING[spec.style]
  spec = { ...spec, lettering: look }
  // poza din spate și artistul din față: la Bootleg colajul albastru și portretul cald, altfel efectul stilului
  let styled: HTMLCanvasElement | null = null
  const styleArt = (w: number, h: number) => (styled && styled.width === w && styled.height === h ? styled : (styled = processArt(spec, w, h)))
  const backArt = (w: number, h: number) => (spec.style === 'bootleg' ? bootlegArt(spec, w, h) : styleArt(w, h))
  const frontArt = (w: number, h: number) => {
    if (spec.style === 'bootleg') return airbrush(spec, w, h)
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    c.getContext('2d')!.drawImage(styleArt(w, h), 0, 0)
    return c
  }
  const hasText = text.length > 0
  const song = (spec.song ?? '').trim().toLocaleUpperCase('ro-RO')
  // două așezări: numele sus, cu artistul peste el, sau (dacă mâna ori marginea cadrului strică asta) numele jos, pe piept
  const behind = hasText && !!spec.cutout && !spec.ai && (spec.titleBehind ?? true)
  const ay = behind ? 170 : 30
  const ah = hasText ? 880 : 1120
  const aw = Math.min(840, Math.round(ah * (hasText ? 0.82 : 0.75)))
  const ax = Math.round((DESIGN_W - aw) / 2)
  const light = titleLight(spec)
  const layer = document.createElement('canvas')
  layer.width = DESIGN_W * HD
  layer.height = DESIGN_H * HD
  const lctx = layer.getContext('2d')!
  lctx.scale(HD, HD)
  lctx.imageSmoothingQuality = 'high'
  // decupajul umple zona; capul și umerii rămân sus
  const ph = aw / 0.75
  // capul urcă sau coboară până acoperă cam a treia parte de jos a numelui, oriunde ar fi el în decupaj
  const TITLE = { top: 36, height: 330 }
  const py = behind && spec.headTop !== undefined
    ? Math.max(ay + ah - ph, Math.min(ay + 40, TITLE.top + TITLE.height * 0.64 - spec.headTop * ph))
    : ay
  const art = (src: CanvasImageSource) => { lctx.save(); lctx.beginPath(); lctx.rect(ax, Math.min(ay, py), aw, ah + Math.max(0, ay - py)); lctx.clip(); lctx.drawImage(src, ax, py, aw, ph); lctx.restore() }
  if (spec.ai) {
    const k = Math.min(aw / spec.ai.width, ah / spec.ai.height)
    const w = spec.ai.width * k, h = spec.ai.height * k
    lctx.drawImage(spec.ai, ax + (aw - w) / 2, ay + (ah - h) / 2, w, h)
  } else {
    art(backArt(Math.round(aw * ART), Math.round(ph * ART)))
    // marginile se pierd în tricou, ca la un print airbrush
    if (behind || !hasText) shapeMask(lctx, 'fade', ax, ay, aw, ah, spec.seed)
    else {
      // numele e jos, deci capul stă sus: topim doar marginile, nu și fața
      lctx.globalCompositeOperation = 'destination-in'
      for (const [g, size] of [[lctx.createLinearGradient(ax, 0, ax + aw, 0), aw], [lctx.createLinearGradient(0, ay, 0, ay + ah), ah]] as const) {
        const edge = (size === aw ? 150 : 90) / size
        g.addColorStop(0, 'rgba(0,0,0,0)')
        g.addColorStop(edge, '#000')
        g.addColorStop(1 - edge, '#000')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        lctx.fillStyle = g
        lctx.fillRect(0, 0, DESIGN_W, DESIGN_H)
      }
      lctx.globalCompositeOperation = 'source-over'
    }
    // silueta, pusă unde stă artistul în print (puțin lățită, ca marginea părului să nu se piardă)
    let keep: HTMLCanvasElement | null = null
    if (spec.cutout) {
      keep = document.createElement('canvas')
      keep.width = layer.width
      keep.height = layer.height
      const kc = keep.getContext('2d')!
      kc.scale(HD, HD)
      kc.filter = `blur(${4 * HD}px)`
      kc.drawImage(spec.cutout, ax, py, aw, ph)
      kc.drawImage(spec.cutout, ax, py, aw, ph)
    }
    knockDark(layer, keep)
  }
  ctx.drawImage(layer, 0, 0, DESIGN_W, DESIGN_H)
  if (hasText) {
    ctx.save()
    if (behind && spec.cutout) {
      ctx.drawImage(stageTitle(spec, text, light, TITLE.top, TITLE.height), 0, 0, DESIGN_W, DESIGN_H)
      // artistul încă o dată, decupat pe contur, peste nume
      const front = frontArt(Math.round(aw * ART), Math.round(ph * ART))
      const f = front.getContext('2d')!
      f.globalCompositeOperation = 'destination-in'
      f.imageSmoothingQuality = 'high'
      f.drawImage(spec.cutout, 0, 0, front.width, front.height)
      lctx.clearRect(0, 0, DESIGN_W, DESIGN_H)
      art(front)
      // jos și pe margini se topește în poza de dedesubt
      lctx.globalCompositeOperation = 'destination-in'
      const v = lctx.createLinearGradient(0, ay, 0, ay + ah)
      v.addColorStop(0, '#000')
      v.addColorStop(0.5, '#000')
      v.addColorStop(0.75, 'rgba(0,0,0,0)')
      lctx.fillStyle = v
      lctx.fillRect(0, 0, DESIGN_W, DESIGN_H)
      const side = lctx.createLinearGradient(ax, 0, ax + aw, 0)
      side.addColorStop(0, 'rgba(0,0,0,0)')
      side.addColorStop(0.14, '#000')
      side.addColorStop(0.86, '#000')
      side.addColorStop(1, 'rgba(0,0,0,0)')
      lctx.fillStyle = side
      lctx.fillRect(0, 0, DESIGN_W, DESIGN_H)
      // o umbră îngustă desprinde părul închis de litere
      ctx.shadowColor = 'rgba(0,0,0,0.8)'
      ctx.shadowBlur = 9 * HD
      ctx.drawImage(layer, 0, 0, DESIGN_W, DESIGN_H)
    } else {
      // sub litere poza se stinge puțin, ca numele să se citească peste haine
      ctx.globalCompositeOperation = 'destination-out'
      const v = ctx.createLinearGradient(0, 640, 0, 960)
      v.addColorStop(0, 'rgba(0,0,0,0)')
      v.addColorStop(0.55, 'rgba(0,0,0,0.7)')
      v.addColorStop(1, '#000')
      ctx.fillStyle = v
      ctx.fillRect(0, 640, DESIGN_W, DESIGN_H - 640)
      ctx.globalCompositeOperation = 'source-over'
      ctx.drawImage(stageTitle(spec, text, light, 712, 240), 0, 0, DESIGN_W, DESIGN_H)
    }
    ctx.restore()
  }
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let y = hasText ? 1060 : ay + ah + 10
  if (song && hasText) {
    let size = 92
    ctx.letterSpacing = '6px'
    ctx.font = `400 ${size}px ${FONTS.anton.css}`
    while (ctx.measureText(song).width > 760 && size > 40) { size -= 4; ctx.font = `400 ${size}px ${FONTS.anton.css}` }
    ctx.shadowColor = css(light, 0.8)
    ctx.shadowBlur = 26 * HD
    ctx.fillStyle = css(mix(light, WHITE, 0.7))
    ctx.fillText(song, DESIGN_W / 2, y)
    y += size / 2 + 34
  } else y += 40
  if (sub) {
    ctx.shadowBlur = 0
    ctx.font = `700 ${song ? 26 : 40}px ${FONTS.mono.css}`
    ctx.letterSpacing = song ? '7px' : '9px'
    ctx.fillStyle = css(mix(light, WHITE, 0.45))
    ctx.fillText(sub, DESIGN_W / 2, Math.min(DESIGN_H - 24, y))
  }
  ctx.restore()
}

// ------------------------------------------------ totul la un loc

export function renderDesign(spec: DesignSpec, canvas: HTMLCanvasElement) {
  const poster = !spec.ai   // fără varianta redesenată de AI, toate stilurile folosesc așezarea mare
  const hd = poster ? HD : 1
  canvas.width = DESIGN_W * hd
  canvas.height = DESIGN_H * hd
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.scale(hd, hd)
  ctx.clearRect(0, 0, DESIGN_W, DESIGN_H)
  const text = (FONTS[spec.font].upper ? spec.text.toLocaleUpperCase('ro-RO') : spec.text).trim()
  const sub = spec.subtitle.trim().toLocaleUpperCase('ro-RO')
  if (poster) {
    renderBootleg({ ...spec, font: 'anton' }, ctx, text.toLocaleUpperCase('ro-RO'), sub)
    return
  }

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
  // întâi scădem calitatea, nu mărimea: 1800 x 2400 la 0,75 arată mai bine decât 600 px fără pierderi
  for (const q of [0.9, 0.82, 0.74, 0.64]) {
    const webp = canvas.toDataURL('image/webp', q)
    if (!webp.startsWith('data:image/webp')) break
    if (webp.length < 1_150_000) return webp
  }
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
