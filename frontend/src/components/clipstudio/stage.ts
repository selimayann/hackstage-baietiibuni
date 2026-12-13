// Owner: Ayan. Studioul de clipuri: scena 3D pe care se desenează editul (three.js, în timp real, pe pânza înregistrată).
//
// Cum e făcut un cadru:
// 1. fiecare clip sau poză vizibilă e așezată pe verticală într-o textură (shaderul FRAME);
// 2. textura stă pe un ecran dintr-un mic decor 3D: cameră cu perspectivă, lumină, particule, raze, podea cu reflexie;
// 3. trecerile sunt obiecte 3D adevărate (cioburi, cub, carte, hârtie împăturită, pagină rulată, cuburi, tunel de poze,
//    întoarcerea camerei), plus câteva efecte făcute direct pe imagine;
// 4. titlul e din litere groase care vin din adâncime; restul textelor sunt desenate pe o pânză 2D pusă deasupra;
// 5. la sfârșit: strălucire (bloom) și trecerea de finisare (culoare, vignetă, granulație, aberație cromatică).
// Folosim doar fișierele fanului. Nicio imagine, niciun sunet și nicio siglă nu vin din altă parte.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import type { LoadedPhoto, LoadedVideo } from './media'
import { INTRO_SECONDS, OUTRO_SECONDS, PHOTO_STYLES, TRANSITION_KINDS, type EditPlan, type TransitionKind, type TransitionSpec } from './plan'
import { clamp, makeRng } from './rng'
import {
  BEAM_FRAG, DUST_FRAG, DUST_VERT, FACE_FRAG, FACE_VERT, FINISH_SHADER, FRAME_FRAG, MIX_FRAG, PEEL_FRAG, PEEL_VERT, PLAIN_VERT, QUAD_VERT,
  SET_FRAG, SHADE_FRAG, SHARD_FRAG, SHARD_VERT, SOLID_FRAG, TEXT_FRAG, TEXT_VERT, VOXEL_FRAG, VOXEL_VERT, type MixKind,
} from './shaders'

export interface StudioMedia {
  video: LoadedVideo | null
  photos: LoadedPhoto[]
}

/** Textele de pe edit: titlul de la început, eticheta din timpul editului și cartonul de la sfârșit. */
export interface StudioCard {
  /** rândul mare: artistul */
  headline: string
  /** eticheta: scena și ora */
  sub: string
  /** rândul mic de sub titlu, de exemplu „filmat de Ioana” */
  credit: string
  /** numele aplicației, din brand.ts */
  brand: string
  /** rândul mic de pe cartonul de final */
  outro: string
}

export interface StageJob {
  media: StudioMedia
  plan: EditPlan
  card: StudioCard
  width: number
  height: number
}

// ecranul pe care stă imaginea: 9:16, în unități de scenă; camera îl vede exact cât cadrul
const PW = 0.9
const PH = 1.6
const FOV = 35
const D0 = PH / 2 / Math.tan((FOV * Math.PI) / 360)
/** ecranul e puțin mai mare decât cadrul, ca legănatul camerei să nu-i arate marginile */
const OV = 1.05
/** distanța de la cameră la titlu */
const ZT = 2
const DIRS: readonly (readonly [number, number])[] = [[-1, 0], [1, 0], [0, 1], [0, -1]]

const io = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3)
const outBack = (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2)
/** își ia avânt, trece de țintă și se așază */
const inOutBack = (t: number) => {
  const c = 1.15
  return t < 0.5 ? (Math.pow(2 * t, 2) * ((c + 1) * 2 * t - c)) / 2 : (Math.pow(2 * t - 2, 2) * ((c + 1) * (2 * t - 2) + c) + 2) / 2
}
const bump = (p: number) => clamp(p / 0.12) * clamp((1 - p) / 0.12)
const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** lovitura scurtă de pe o bătaie: urcă în 30 ms, apoi se stinge */
const hit = (d: number) => (d < 0 ? 0 : d < 0.03 ? d / 0.03 : Math.exp(-(d - 0.03) / 0.1))

const cssVar = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

/** O culoare CSS, oricum ar fi scrisă, ca trei numere 0..1 (o desenăm pe un pixel și îl citim înapoi). */
function cssColor(value: string, fallback: [number, number, number]): THREE.Vector3 {
  try {
    const c = document.createElement('canvas')
    c.width = c.height = 1
    const g = c.getContext('2d', { willReadFrequently: true })
    if (g) {
      g.fillStyle = '#000'
      g.fillStyle = value
      g.fillRect(0, 0, 1, 1)
      const [r, gr, b] = g.getImageData(0, 0, 1, 1).data
      if (r + gr + b > 0) return new THREE.Vector3(r / 255, gr / 255, b / 255)
    }
  } catch {
    /* rămâne culoarea de rezervă */
  }
  return new THREE.Vector3(...fallback)
}

interface Rig {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  roll: number
  fov: number
  streakX: number
  streakY: number
  zoomBlur: number
  flash: number
  ca: number
  bloom: number
}

interface FxCtx {
  a: THREE.Texture
  b: THREE.Texture
  spec: TransitionSpec
  time: number
  rig: Rig
}

interface Fx {
  group: THREE.Group
  update(p: number, c: FxCtx): void
}

type FaceMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>

interface Glyph {
  mesh: FaceMesh
  /** al câtelea cuvânt și a câta literă din el */
  word: number
  inWord: number
  index: number
}
interface GlyphSet {
  root: THREE.Group
  glyphs: Glyph[]
  words: number
  dispose(): void
}

interface TitleLayout {
  lines: string[]
  size: number
  left: number
  top: number
  blockH: number
}

const isMix = (kind: TransitionKind): kind is MixKind => kind in MIX_FRAG

/** Ecranul spart în triunghiuri neregulate. */
function shardGeometry(): THREE.BufferGeometry {
  const rng = makeRng(20261212)
  const nx = 8
  const ny = 14
  const pts: [number, number][] = []
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const jx = i === 0 || i === nx ? 0 : rng.range(-0.38, 0.38)
      const jy = j === 0 || j === ny ? 0 : rng.range(-0.38, 0.38)
      pts.push([(i + jx) / nx - 0.5, (j + jy) / ny - 0.5])
    }
  }
  const pos: number[] = []
  const uv: number[] = []
  const center: number[] = []
  const rand: number[] = []
  const bary: number[] = []
  const tri = (a: [number, number], b: [number, number], c: [number, number]) => {
    const cx = ((a[0] + b[0] + c[0]) / 3) * PW
    const cy = ((a[1] + b[1] + c[1]) / 3) * PH
    const r = [rng.next(), rng.next(), rng.next(), rng.next()]
    ;[a, b, c].forEach((v, k) => {
      pos.push(v[0] * PW, v[1] * PH, 0)
      uv.push(v[0] + 0.5, v[1] + 0.5)
      center.push(cx, cy, 0)
      rand.push(...r)
      bary.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0)
    })
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p00 = pts[j * (nx + 1) + i]
      const p10 = pts[j * (nx + 1) + i + 1]
      const p01 = pts[(j + 1) * (nx + 1) + i]
      const p11 = pts[(j + 1) * (nx + 1) + i + 1]
      if (rng.chance(0.5)) {
        tri(p00, p10, p11)
        tri(p00, p11, p01)
      } else {
        tri(p00, p10, p01)
        tri(p10, p11, p01)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('aCenter', new THREE.Float32BufferAttribute(center, 3))
  geo.setAttribute('aRand', new THREE.Float32BufferAttribute(rand, 4))
  geo.setAttribute('aBary', new THREE.Float32BufferAttribute(bary, 3))
  return geo
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

export class Stage {
  readonly canvas: HTMLCanvasElement
  width = 0
  height = 0

  private renderer: THREE.WebGLRenderer
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private finish: ShaderPass
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(FOV, PW / PH, 0.05, 60)
  private quad = new FullScreenQuad()
  private frameMat: THREE.ShaderMaterial
  private mixMats = {} as Record<MixKind, THREE.ShaderMaterial>
  private rts: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private mixRT: THREE.WebGLRenderTarget

  private light = new THREE.Vector3(-0.9, 1.3, 2.6)
  private accent = new THREE.Vector3(1, 0.24, 0.6)
  private second = new THREE.Vector3(0.72, 0.61, 1)
  private accentCss = '#ff3d9a'
  private fonts = { display: 'system-ui, sans-serif', sans: 'system-ui, sans-serif' }

  private plane = new THREE.PlaneGeometry(PW, PH)
  private unit = new THREE.PlaneGeometry(1, 1)
  private box = new THREE.BoxGeometry(1, 1, 1)
  private dark: THREE.DataTexture
  private trash: { dispose(): void }[] = []
  private shaders = new Map<string, THREE.ShaderMaterial>()

  private main: FaceMesh
  private fx: Partial<Record<TransitionKind, Fx>> = {}
  private dust: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private backdrop: FaceMesh
  private shade: FaceMesh

  private overlayCanvas = document.createElement('canvas')
  private overlayTex: THREE.CanvasTexture
  private overlayKey = ''

  private job: StageJob | null = null
  private videoSrc: LoadedVideo | null = null
  private videoTex: THREE.VideoTexture[] = []
  private photoTex = new Map<LoadedPhoto, THREE.CanvasTexture>()
  private textKey = ''
  private title: GlyphSet | null = null
  private brand: GlyphSet | null = null
  private layout: TitleLayout = { lines: [], size: 100, left: 70, top: 1300, blockH: 100 }
  private wordTimes: number[] = []
  private introEnd = INTRO_SECONDS
  private lastFov = FOV

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    // preserveDrawingBuffer: cadrul rămâne pe pânză și după ce a fost arătat, deci fluxul înregistrat nu iese negru
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(1)
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace // lucrăm direct în culorile de pe ecran, fără conversii
    renderer.toneMapping = THREE.NoToneMapping
    this.renderer = renderer
    this.scene.background = new THREE.Color().setRGB(0.012, 0.012, 0.02)
    this.scene.add(this.camera)

    const rt = () => {
      const target = new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
      this.trash.push(target)
      return target
    }
    this.rts = [rt(), rt()]
    this.mixRT = rt()

    this.dark = new THREE.DataTexture(new Uint8Array([9, 9, 14, 255]), 1, 1)
    this.dark.needsUpdate = true
    this.trash.push(this.dark, this.plane, this.unit, this.box, this.quad)

    this.frameMat = this.shader('cadru', {
      vertexShader: QUAD_VERT,
      fragmentShader: FRAME_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tSrc: { value: null }, uSrcAspect: { value: 1 }, uOutAspect: { value: PW / PH }, uLandscape: { value: 0 }, uStyle: { value: 0 },
        uT: { value: 0 }, uQ: { value: 0 }, uZoom: { value: new THREE.Vector2(1, 1) }, uPanA: { value: new THREE.Vector2() }, uPanB: { value: new THREE.Vector2() },
        uRot: { value: new THREE.Vector2() }, uSeed: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) }, uLod: { value: 4 },
      },
    })
    for (const kind of Object.keys(MIX_FRAG) as MixKind[]) {
      this.mixMats[kind] = this.shader(`trecere:${kind}`, {
        vertexShader: QUAD_VERT,
        fragmentShader: MIX_FRAG[kind],
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tA: { value: null }, tB: { value: null }, uP: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) }, uAspect: { value: PW / PH },
          uSeed: { value: 0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(720, 1280) },
        },
      })
    }

    // ---------- decorul
    this.backdrop = new THREE.Mesh(this.unit, this.shader('decor', {
      vertexShader: PLAIN_VERT, fragmentShader: SET_FRAG, depthTest: false, depthWrite: false,
      uniforms: { uColorA: { value: this.accent }, uColorB: { value: this.second }, uTime: { value: 0 } },
    }))
    this.backdrop.position.z = -30
    this.backdrop.scale.set(34, 44, 1)
    this.backdrop.renderOrder = -100
    this.camera.add(this.backdrop)
    ;[[-0.95, 0.3, 0], [0.25, -0.15, 1], [1.05, 0.22, 0]].forEach(([x, tilt, which]) => {
      const beam = this.beam(which === 0 ? this.accent : this.second, 0.5)
      beam.position.set(x, 0.4, -1.5)
      beam.rotation.z = tilt
      this.scene.add(beam)
    })

    this.main = new THREE.Mesh(this.plane, this.face())
    this.main.scale.setScalar(OV)
    const mirror = new THREE.Mesh(this.plane, this.face(true))
    mirror.material.uniforms.map = this.main.material.uniforms.map
    mirror.material.uniforms.uFade.value = 1
    mirror.material.uniforms.uOpacity.value = 0.9
    mirror.scale.y = -1
    mirror.position.y = -PH - 0.03
    this.main.add(mirror)
    this.scene.add(this.main)

    // ---------- particulele care plutesc în fața imaginii
    const count = 90
    const rng = makeRng(77)
    const position = new Float32Array(count * 3)
    const rand = new Float32Array(count * 4)
    const tone = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      position.set([rng.range(-0.6, 0.6), rng.range(-0.9, 0.9), rng.range(0.25, 1.7)], i * 3)
      rand.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4)
      tone[i * 3] = i % 3 // 0 = culoarea aplicației, 1 = a doua culoare, 2 = alb; culorile se pun în `colors()`
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(position, 3))
    dustGeo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4))
    dustGeo.setAttribute('aColor', new THREE.BufferAttribute(tone, 3))
    this.trash.push(dustGeo)
    this.dust = new THREE.Points(dustGeo, this.shader('particule', {
      vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
    }))
    this.dust.frustumCulled = false
    this.dust.renderOrder = 40
    this.scene.add(this.dust)

    // ---------- umbra de sub titlu și vălul de la final, lipite de cameră
    this.shade = new THREE.Mesh(this.unit, this.shader('umbra', {
      vertexShader: PLAIN_VERT, fragmentShader: SHADE_FRAG, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uAmt: { value: 0 }, uFlat: { value: 0 } },
    }))
    this.shade.position.z = -(ZT + 0.2)
    this.shade.scale.set(1.3, 2.3, 1)
    this.shade.renderOrder = 50
    this.camera.add(this.shade)

    // ---------- textele plate, puse peste tot restul în trecerea de finisare
    this.overlayTex = new THREE.CanvasTexture(this.overlayCanvas)
    this.overlayTex.premultiplyAlpha = true
    this.overlayTex.generateMipmaps = false
    this.overlayTex.minFilter = THREE.LinearFilter
    this.trash.push(this.overlayTex)

    // ---------- strălucirea și finisarea
    const target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(renderer, target)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(360, 640), 0.26, 0.55, 0.86)
    this.composer.addPass(this.bloom)
    this.finish = new ShaderPass(FINISH_SHADER)
    this.finish.uniforms.uRes.value = new THREE.Vector2(720, 1280)
    this.finish.uniforms.uStreak.value = new THREE.Vector2()
    this.finish.uniforms.tOverlay.value = this.overlayTex
    this.finish.material.name = 'finisare'
    this.shaders.set('finisare', this.finish.material)
    this.composer.addPass(this.finish)
    this.trash.push(target, this.composer)
  }

  // ------------------------------------------------ materiale

  private shader(name: string, params: THREE.ShaderMaterialParameters): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial(params)
    mat.name = name
    this.shaders.set(name, mat)
    this.trash.push(mat)
    return mat
  }

  /** O față cu imagine pe ea. */
  private face(transparent = false): THREE.ShaderMaterial {
    return this.shader(transparent ? 'fata-transparenta' : 'fata', {
      vertexShader: FACE_VERT,
      fragmentShader: FACE_FRAG,
      side: THREE.DoubleSide,
      transparent,
      depthWrite: !transparent,
      uniforms: {
        map: { value: this.dark }, uUvRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uLit: { value: 0 }, uLight: { value: this.light }, uOpacity: { value: 1 },
        uDim: { value: 1 }, uFade: { value: 0 }, uSweep: { value: 0 }, uSweepAmt: { value: 0 },
      },
    })
  }

  private screen(transparent = false): FaceMesh {
    return new THREE.Mesh(this.plane, this.face(transparent))
  }

  private beam(color: THREE.Vector3, amount: number): FaceMesh {
    const mesh = new THREE.Mesh(this.unit, this.shader('raza', {
      vertexShader: PLAIN_VERT, fragmentShader: BEAM_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: color }, uAmt: { value: amount } },
    }))
    mesh.scale.set(0.55, 3.4, 1)
    return mesh
  }

  /** Ecranul cu imaginea următoare, tras puțin în spate și întunecat; `u` = 1 la începutul trecerii, 0 la sfârșit. */
  private setBack(mesh: FaceMesh, u: number, tex: THREE.Texture) {
    mesh.material.uniforms.map.value = tex
    mesh.position.z = -0.35 * u
    mesh.scale.setScalar(1 + 0.16 * u)
    mesh.material.uniforms.uDim.value = 1 - 0.5 * u
  }

  // ------------------------------------------------ trecerile 3D

  private getFx(kind: TransitionKind): Fx {
    const existing = this.fx[kind]
    if (existing) return existing
    const make: Partial<Record<TransitionKind, () => Fx>> = {
      shatter: () => this.makeShatter(),
      cube: () => this.makeCube(),
      gallery: () => this.makeGallery(),
      orbit: () => this.makeOrbit(),
      voxel: () => this.makeVoxel(),
      flip: () => this.makeFlip(),
      fold: () => this.makeFold(),
      peel: () => this.makePeel(),
    }
    const fx = (make[kind] ?? (() => this.makeFlip()))()
    fx.group.scale.setScalar(OV)
    fx.group.visible = false
    this.scene.add(fx.group)
    this.fx[kind] = fx
    return fx
  }

  /** Cioburi: imaginea se sparge de la un punct de impact, iar bucățile zboară pe lângă cameră. */
  private makeShatter(): Fx {
    const group = new THREE.Group()
    const back = this.screen()
    const geo = shardGeometry()
    this.trash.push(geo)
    const mat = this.shader('cioburi', {
      vertexShader: SHARD_VERT, fragmentShader: SHARD_FRAG, side: THREE.DoubleSide, transparent: true,
      uniforms: { map: { value: this.dark }, uP: { value: 0 }, uImpact: { value: new THREE.Vector2() }, uLight: { value: this.light }, uTint: { value: this.accent } },
    })
    const shards = new THREE.Mesh(geo, mat)
    shards.frustumCulled = false
    shards.renderOrder = 2
    group.add(back, shards)
    return {
      group,
      update: (p, c) => {
        mat.uniforms.map.value = c.a
        mat.uniforms.uP.value = p
        mat.uniforms.uImpact.value.set((c.spec.seed - 0.5) * 0.4, (((c.spec.seed * 7.3) % 1) - 0.5) * 0.7)
        this.setBack(back, 1 - outCubic(p), c.b)
        const shock = Math.exp(-p * 9)
        c.rig.z -= 0.12 * Math.sin(Math.PI * p)
        c.rig.x += Math.sin(p * 55) * 0.014 * shock
        c.rig.y += Math.cos(p * 47) * 0.014 * shock
        c.rig.flash += 0.28 * Math.exp(-p * 16)
        c.rig.ca += 0.008 * shock
      },
    }
  }

  /** Cub: imaginea de acum e pe fața din față, cea următoare pe o față alăturată; cubul se rotește, camera se trage înapoi. */
  private makeCube(): Fx {
    const group = new THREE.Group()
    const pivot = new THREE.Group()
    const front = this.screen()
    const side = this.screen()
    const core = new THREE.Mesh(this.box, this.face())
    core.material.uniforms.uLit.value = 1
    pivot.add(core, front, side)
    group.add(pivot)
    return {
      group,
      update: (p, c) => {
        const horizontal = c.spec.dir < 2
        const sign = c.spec.dir % 2 === 0 ? 1 : -1
        const depth = horizontal ? PW : PH
        const e = inOutBack(p)
        const lit = bump(p)
        pivot.position.z = -depth / 2
        front.position.set(0, 0, depth / 2)
        core.scale.set(PW * 0.995, PH * 0.995, depth * 0.995)
        if (horizontal) {
          side.position.set((sign * PW) / 2, 0, 0)
          side.rotation.set(0, (sign * Math.PI) / 2, 0)
          pivot.rotation.set(0, (-sign * Math.PI * e) / 2, 0)
          c.rig.streakX += sign * 0.02 * Math.sin(Math.PI * p)
        } else {
          side.position.set(0, (sign * PH) / 2, 0)
          side.rotation.set((-sign * Math.PI) / 2, 0, 0)
          pivot.rotation.set((sign * Math.PI * e) / 2, 0, 0)
          c.rig.streakY += sign * 0.02 * Math.sin(Math.PI * p)
        }
        for (const [mesh, tex] of [[front, c.a], [side, c.b]] as const) {
          const u = mesh.material.uniforms
          u.map.value = tex
          u.uLit.value = lit
          u.uSweep.value = p * 2.2 - 0.4
          u.uSweepAmt.value = 0.2 * lit
        }
        c.rig.z += (horizontal ? 1.05 : 1.75) * Math.pow(Math.sin(Math.PI * p), 0.8)
        c.rig.bloom += 0.1 * lit
      },
    }
  }

  /** Carte groasă: imaginea de acum pe față, cea următoare pe spate; se întoarce, iar muchia strălucește. */
  private makeFlip(): Fx {
    const th = 0.04
    const group = new THREE.Group()
    const pivot = new THREE.Group()
    pivot.position.z = -th / 2
    const front = this.screen()
    front.position.z = th / 2
    const back = this.screen()
    back.position.z = -th / 2
    const edge = new THREE.Mesh(this.box, this.shader('muchie', {
      vertexShader: PLAIN_VERT, fragmentShader: SOLID_FRAG, uniforms: { uColor: { value: new THREE.Vector3() } },
    }))
    edge.scale.set(PW * 1.012, PH * 1.008, th * 0.96)
    pivot.add(edge, front, back)
    group.add(pivot)
    return {
      group,
      update: (p, c) => {
        const horizontal = c.spec.dir < 2
        const sign = c.spec.dir % 2 === 0 ? 1 : -1
        const e = inOutBack(p)
        const lit = bump(p)
        back.rotation.set(horizontal ? 0 : Math.PI, horizontal ? Math.PI : 0, 0)
        pivot.rotation.set(horizontal ? 0 : sign * Math.PI * e, horizontal ? sign * Math.PI * e : 0, (c.spec.seed - 0.5) * 0.5 * Math.sin(Math.PI * p))
        ;(edge.material.uniforms.uColor.value as THREE.Vector3).copy(this.accent).multiplyScalar(1.5 * lit)
        for (const [mesh, tex] of [[front, c.a], [back, c.b]] as const) {
          const u = mesh.material.uniforms
          u.map.value = tex
          u.uLit.value = lit
          u.uSweep.value = p * 2.2 - 0.4
          u.uSweepAmt.value = 0.16 * lit
        }
        c.rig.z += (horizontal ? 0.85 : 1.2) * Math.sin(Math.PI * p)
        c.rig.bloom += 0.15 * lit
      },
    }
  }

  /** Hârtie împăturită: imaginea se strânge în trei, ca un evantai, spre o margine. */
  private makeFold(): Fx {
    const group = new THREE.Group()
    const back = this.screen()
    const strips = [0, 1, 2].map(() => {
      const mesh = new THREE.Mesh(this.unit, this.face(true))
      mesh.renderOrder = 2
      return mesh
    })
    group.add(back, ...strips)
    return {
      group,
      update: (p, c) => {
        const vertical = c.spec.dir >= 2 // se strânge în sus sau în jos
        const toward = c.spec.dir % 2 === 0 ? 1 : -1
        const e = io(p)
        const angle = e * 1.5
        const full = vertical ? PH : PW
        const len = full / 3
        const cos = Math.cos(angle)
        const rise = (len / 2) * Math.sin(angle)
        strips.forEach((mesh, i) => {
          const along = toward * (full / 2 - (i + 0.5) * len * cos)
          const turn = (i % 2 === 0 ? 1 : -1) * angle
          const u = mesh.material.uniforms
          const from = toward > 0 ? 1 - (i + 1) / 3 : i / 3
          if (vertical) {
            mesh.position.set(0, along, rise)
            mesh.rotation.set(turn, 0, 0)
            mesh.scale.set(PW, len, 1)
            ;(u.uUvRect.value as THREE.Vector4).set(0, from, 1, 1 / 3)
          } else {
            mesh.position.set(along, 0, rise)
            mesh.rotation.set(0, turn, 0)
            mesh.scale.set(len, PH, 1)
            ;(u.uUvRect.value as THREE.Vector4).set(from, 0, 1 / 3, 1)
          }
          u.map.value = c.a
          u.uLit.value = clamp(p / 0.12)
          // fețele întoarse de la lumină se întunecă: așa se văd îndoiturile
          u.uDim.value = i % 2 === 0 ? 1 + 0.12 * Math.sin(angle) : 1 - 0.5 * Math.sin(angle)
          u.uOpacity.value = 1 - clamp((p - 0.82) / 0.18)
        })
        this.setBack(back, 1 - e, c.b)
        c.rig.z += 0.18 * Math.sin(Math.PI * p)
      },
    }
  }

  /** Pagină rulată: imaginea se desprinde de pe o margine și se rulează peste ea însăși. */
  private makePeel(): Fx {
    const group = new THREE.Group()
    const back = this.screen()
    const geo = new THREE.PlaneGeometry(PW, PH, 28, 48)
    this.trash.push(geo)
    const mat = this.shader('pagina', {
      vertexShader: PEEL_VERT, fragmentShader: PEEL_FRAG, side: THREE.DoubleSide,
      uniforms: { map: { value: this.dark }, uP: { value: 0 }, uCurlDir: { value: new THREE.Vector2(1, 0) }, uRadius: { value: 0.13 }, uExtent: { value: 0.5 }, uLight: { value: this.light } },
    })
    const page = new THREE.Mesh(geo, mat)
    page.frustumCulled = false
    group.add(back, page)
    return {
      group,
      update: (p, c) => {
        const [dx, dy] = DIRS[c.spec.dir]
        // pornește de la marginea opusă direcției, puțin pe diagonală
        const curl = (mat.uniforms.uCurlDir.value as THREE.Vector2).set(-dx + (dx === 0 ? 0.32 : 0), -dy + (dy === 0 ? 0.32 : 0)).normalize()
        mat.uniforms.uExtent.value = (Math.abs(curl.x) * PW) / 2 + (Math.abs(curl.y) * PH) / 2
        const e = 0.55 * io(p) + 0.45 * p
        mat.uniforms.uP.value = e
        mat.uniforms.map.value = c.a
        this.setBack(back, 1 - e, c.b)
        c.rig.z += 0.1 * Math.sin(Math.PI * p)
      },
    }
  }

  /** Cuburi: imaginea se desface în cuburi care se împrăștie, se rotesc și se adună la loc ca imaginea următoare. */
  private makeVoxel(): Fx {
    const cell = 0.05
    const nx = Math.round(PW / cell)
    const ny = Math.round(PH / cell)
    const geo = new THREE.InstancedBufferGeometry()
    geo.index = this.box.index
    geo.setAttribute('position', this.box.getAttribute('position'))
    geo.setAttribute('normal', this.box.getAttribute('normal'))
    const cells = new Float32Array(nx * ny * 2)
    const rand = new Float32Array(nx * ny * 4)
    const rng = makeRng(4242)
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i
        cells.set([-PW / 2 + (i + 0.5) * cell, -PH / 2 + (j + 0.5) * cell], k * 2)
        rand.set([rng.next(), rng.next(), rng.next(), rng.next()], k * 4)
      }
    }
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2))
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 4))
    geo.instanceCount = nx * ny
    this.trash.push(geo)
    const mat = this.shader('cuburi', {
      vertexShader: VOXEL_VERT, fragmentShader: VOXEL_FRAG,
      uniforms: {
        tA: { value: this.dark }, tB: { value: this.dark }, uP: { value: 0 }, uCell: { value: cell }, uGrid: { value: new THREE.Vector2(PW, PH) },
        uTime: { value: 0 }, uWave: { value: new THREE.Vector2(1, 0) }, uLight: { value: this.light },
      },
    })
    const cubes = new THREE.Mesh(geo, mat)
    cubes.frustumCulled = false
    const group = new THREE.Group()
    group.add(cubes)
    return {
      group,
      update: (p, c) => {
        const [dx, dy] = DIRS[c.spec.dir]
        mat.uniforms.tA.value = c.a
        mat.uniforms.tB.value = c.b
        mat.uniforms.uP.value = p
        mat.uniforms.uTime.value = c.time
        ;(mat.uniforms.uWave.value as THREE.Vector2).set(dx || 0.25, dy || 0.25)
        c.rig.z += 0.3 * Math.sin(Math.PI * p)
        c.rig.bloom += 0.15 * Math.sin(Math.PI * p)
      },
    }
  }

  /** Tunel: camera zboară printre pozele și cadrele fanului, până la imaginea următoare, care umple cadrul. */
  private makeGallery(): Fx {
    const count = 9
    const step = 0.8
    const length = 0.9 + count * step + 0.5
    const group = new THREE.Group()
    const tunnel = new THREE.Group()
    const door = new THREE.Group()
    const from = this.screen()
    const to = this.screen()
    to.position.z = -length
    door.add(from)
    const panels = Array.from({ length: count }, () => {
      const mesh = this.screen()
      mesh.scale.setScalar(0.72)
      return mesh
    })
    tunnel.add(door, to, ...panels)
    group.add(tunnel)
    return {
      group,
      update: (p, c) => {
        const sign = c.spec.dir % 2 === 0 ? 1 : -1
        const e = io(Math.pow(p, 1.1))
        // imaginea de acum se dă la o parte ca o ușă, iar camera trece pe lângă ea
        door.position.x = (sign * PW) / 2
        from.position.x = (-sign * PW) / 2
        door.rotation.y = -sign * 1.8 * io(clamp(p / 0.4))
        from.material.uniforms.map.value = c.a
        to.material.uniforms.map.value = c.b
        to.material.uniforms.uDim.value = 0.55 + 0.45 * e
        tunnel.position.z = length * e
        const pics = this.panelSources(c)
        panels.forEach((mesh, i) => {
          const sideOf = (i % 2 === 0 ? -1 : 1) * sign
          const z = -(0.9 + i * step)
          mesh.position.set(sideOf * (0.66 + 0.08 * rnd(i + c.spec.seed * 31)), (rnd(i * 3 + 7 + c.spec.seed * 17) - 0.5) * 0.7, z)
          mesh.rotation.y = -sideOf * 1.0
          const src = pics[(i + Math.floor(c.spec.seed * 8)) % pics.length]
          const u = mesh.material.uniforms
          u.map.value = src.tex
          ;(u.uUvRect.value as THREE.Vector4).copy(src.rect)
          u.uLit.value = 0.6
          u.uDim.value = clamp(1.5 - (D0 - (z + length * e) * OV) / 7, 0.3, 1.1)
        })
        const speed = Math.sin(Math.PI * p)
        c.rig.fov += 22 * speed
        c.rig.zoomBlur += 0.07 * speed * speed
        c.rig.bloom += 0.2 * speed
      },
    }
  }

  /** Ce se pune pe pereții tunelului: pozele fanului; dacă nu are poze, bucăți din cele două cadre. */
  private panelSources(c: FxCtx): { tex: THREE.Texture; rect: THREE.Vector4 }[] {
    const photos = this.job?.media.photos ?? []
    const out: { tex: THREE.Texture; rect: THREE.Vector4 }[] = []
    for (const photo of photos) {
      const tex = this.photoTex.get(photo)
      if (!tex) continue
      const aspect = photo.width / photo.height
      const target = PW / PH
      const rect = aspect > target ? new THREE.Vector4(0.5 - target / aspect / 2, 0, target / aspect, 1) : new THREE.Vector4(0, 0.5 - aspect / target / 2, 1, aspect / target)
      out.push({ tex, rect })
    }
    if (out.length >= 2) return out
    const full = new THREE.Vector4(0, 0, 1, 1)
    const close = new THREE.Vector4(0.22, 0.25, 0.5, 0.5)
    return [...out, { tex: c.b, rect: full }, { tex: c.a, rect: close }, { tex: c.b, rect: close }, { tex: c.a, rect: full }]
  }

  /** Întoarcerea camerei: cele două imagini stau pe două ecrane într-un decor cu podea lucioasă și raze de lumină. */
  private makeOrbit(): Fx {
    const d = D0 / OV
    const group = new THREE.Group()
    const pivot = new THREE.Group()
    pivot.position.z = d
    group.add(pivot)
    const stand = () => {
      const holder = new THREE.Group()
      const mesh = this.screen()
      const mirror = this.screen(true)
      mirror.material.uniforms.uFade.value = 1
      mirror.material.uniforms.uOpacity.value = 0.95
      mirror.scale.y = -1
      mirror.position.y = -PH - 0.03
      holder.add(mesh, mirror)
      pivot.add(holder)
      return { holder, mesh, mirror }
    }
    const from = stand()
    const to = stand()
    from.holder.position.z = -d
    const beams = [0, 1, 2].map((i) => {
      const beam = this.beam(i === 1 ? this.second : this.accent, 0.9)
      pivot.add(beam)
      return beam
    })
    return {
      group,
      update: (p, c) => {
        const sign = c.spec.dir % 2 === 0 ? 1 : -1
        const theta = sign * 0.92
        const e = inOutBack(p)
        to.holder.position.set(-Math.sin(theta) * d, 0, -Math.cos(theta) * d)
        to.holder.rotation.y = theta
        pivot.rotation.y = -theta * e
        beams.forEach((beam, i) => {
          const at = theta * (0.5 + (i - 1) * 0.45)
          beam.position.set(-Math.sin(at) * d * 1.7, 0.5, -Math.cos(at) * d * 1.7)
          beam.rotation.set(0, at, (i - 1) * 0.3)
        })
        for (const [side, tex] of [[from, c.a], [to, c.b]] as const) {
          side.mesh.material.uniforms.map.value = tex
          side.mirror.material.uniforms.map.value = tex
          side.mesh.material.uniforms.uLit.value = 0.5 * bump(p)
        }
        const speed = Math.abs(inOutBack(Math.min(1, p + 0.02)) - inOutBack(Math.max(0, p - 0.02))) / 0.04
        c.rig.streakX += -sign * Math.min(0.05, 0.012 * speed) * bump(p)
        c.rig.z += 1.15 * Math.sin(Math.PI * p)
        c.rig.y -= 0.3 * Math.sin(Math.PI * p) // camera coboară puțin: se vede podeaua cu reflexia ecranelor
        c.rig.bloom += 0.25 * Math.sin(Math.PI * p)
      },
    }
  }

  // ------------------------------------------------ pregătirea unui edit

  setJob(job: StageJob) {
    this.job = job
    this.colors()
    this.resize(job.width, job.height)

    // texturile clipului (două playere) și ale pozelor
    if (job.media.video !== this.videoSrc) {
      this.videoTex.forEach((t) => t.dispose())
      this.videoSrc = job.media.video
      this.videoTex = (job.media.video?.els ?? []).map((el) => {
        const tex = new THREE.VideoTexture(el)
        tex.generateMipmaps = true
        tex.minFilter = THREE.LinearMipmapLinearFilter
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
        return tex
      })
    }
    for (const [photo, tex] of this.photoTex) {
      if (!job.media.photos.includes(photo)) {
        tex.dispose()
        this.photoTex.delete(photo)
      }
    }
    for (const photo of job.media.photos) {
      if (this.photoTex.has(photo) || !photo.image.width) continue
      const tex = new THREE.CanvasTexture(photo.image)
      tex.anisotropy = 4
      this.photoTex.set(photo, tex)
    }

    // textele
    const key = JSON.stringify([job.card, job.width, this.fonts, this.accentCss])
    if (key !== this.textKey) {
      this.textKey = key
      this.buildTexts(job.card)
    }
    this.overlayKey = ''

    // cuvintele titlului intră pe primele bătăi
    const { plan } = job
    const next = plan.segments[1]
    this.introEnd = clamp(Math.min(INTRO_SECONDS, next ? next.start + 0.1 : INTRO_SECONDS), 1.3, INTRO_SECONDS)
    const marks = plan.beats.map((b) => b.t).filter((t) => t > 0.3 && t < this.introEnd - 0.75)
    this.wordTimes = []
    for (let w = 0; w < (this.title?.words ?? 0); w++) {
      const prev = this.wordTimes[w - 1] ?? 0
      this.wordTimes.push(w === 0 ? 0.15 : Math.min(marks.find((t) => t > prev + 0.12) ?? prev + 0.2, this.introEnd - 0.75))
    }
  }

  /** Culorile și fonturile aplicației, citite din temă în clipa montajului. */
  private colors() {
    this.accentCss = cssVar('--color-primary', '#ff3d9a')
    this.accent.copy(cssColor(this.accentCss, [1, 0.24, 0.6]))
    this.second.set(0.72, 0.61, 1)
    this.fonts = { display: cssVar('--font-display', 'system-ui, sans-serif'), sans: cssVar('--font-sans', 'system-ui, sans-serif') }
    const tone = this.dust.geometry.getAttribute('aColor') as THREE.BufferAttribute
    for (let i = 0; i < tone.count; i++) {
      const c = i % 3 === 0 ? this.accent : i % 3 === 1 ? this.second : new THREE.Vector3(1, 1, 1)
      tone.setXYZ(i, c.x, c.y, c.z)
    }
    tone.needsUpdate = true
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height && this.canvas.width === width && this.canvas.height === height) return
    this.width = width
    this.height = height
    this.renderer.setSize(width, height, false)
    this.composer.setSize(width, height)
    this.rts.forEach((rt) => rt.setSize(width, height))
    this.mixRT.setSize(width, height)
    ;(this.finish.uniforms.uRes.value as THREE.Vector2).set(width, height)
    for (const mat of Object.values(this.mixMats)) (mat.uniforms.uRes.value as THREE.Vector2).set(width, height)
    this.dust.material.uniforms.uScale.value = (height / 1920) * 2.4
    this.overlayCanvas.width = width
    this.overlayCanvas.height = height
    this.overlayTex.dispose() // textura are mărimea veche: la următoarea desenare se face una nouă
    this.overlayKey = ''
    this.textKey = ''
  }

  // ------------------------------------------------ texte

  /** Titlul mare: pe un rând dacă încape, altfel pe două, micșorat până intră în lățime. Măsuri pe o pânză lată de 1080. */
  private fitHeadline(g: CanvasRenderingContext2D, text: string): TitleLayout {
    const max = 1080 - 150
    const width = (line: string, size: number) => {
      g.font = `700 ${size}px ${this.fonts.display}`
      return g.measureText(line).width
    }
    const words = text.trim().split(/\s+/)
    let lines = [words.join(' ')]
    if (words.length > 1 && width(lines[0], 150) > max) {
      let best = 1
      let bestDiff = Infinity
      for (let i = 1; i < words.length; i++) {
        const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length)
        if (diff < bestDiff) {
          bestDiff = diff
          best = i
        }
      }
      lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')]
    }
    let size = 172
    while (size > 56 && lines.some((l) => width(l, size) > max)) size -= 6
    const blockH = size * 1.02 * lines.length
    return { lines, size, left: 70, top: 1920 * 0.79 - blockH, blockH }
  }

  private buildTexts(card: StudioCard) {
    this.title?.dispose()
    this.brand?.dispose()
    const g = this.overlayCanvas.getContext('2d')
    if (!g) return
    this.layout = this.fitHeadline(g, card.headline || card.brand)
    this.title = this.glyphs(this.layout.lines, this.layout.size, 'left')
    const unit = (2 * ZT * Math.tan((FOV * Math.PI) / 360) * (PW / PH)) / 1080
    this.title.root.position.set((this.layout.left - 540) * unit, (960 - this.layout.top) * unit, -ZT)
    this.title.root.rotation.y = 0.16

    let size = 200
    g.font = `700 ${size}px ${this.fonts.display}`
    while (size > 70 && g.measureText(card.brand).width > 1080 * 0.8) {
      size -= 8
      g.font = `700 ${size}px ${this.fonts.display}`
    }
    this.brand = this.glyphs([card.brand], size, 'center')
    this.brand.root.position.set(0, (size * 0.55 + 20) * unit, -ZT)
    this.camera.add(this.title.root, this.brand.root)
  }

  /**
   * Text „gros”: fiecare literă e un teanc de straturi așezate în adâncime (cel din față alb, cele din spate în culoarea
   * aplicației), ca să pară extrudată. Literele sunt obiecte separate, ca să poată veni una câte una.
   * `size` e în pixeli pe o pânză lată de 1080; originea grupului e colțul din stânga sus (sau mijlocul de sus).
   */
  private glyphs(lines: string[], size: number, align: 'left' | 'center'): GlyphSet {
    const s = this.width / 1080
    const font = `700 ${size * s}px ${this.fonts.display}`
    const px = size * s
    const pad = Math.ceil(px * 0.16)
    const cellH = Math.ceil(px * 1.32)
    const measure = document.createElement('canvas').getContext('2d')
    const atlas = document.createElement('canvas')
    const cells: { ch: string; line: number; x0: number; w: number; ax: number; ay: number; word: number; inWord: number; lineW: number }[] = []
    let ax = 0
    let ay = 0
    let word = 0
    let widest = 1
    if (measure) {
      measure.font = font
      lines.forEach((line, li) => {
        const chars = Array.from(line)
        const lineW = measure.measureText(line).width
        let inWord = 0
        chars.forEach((ch, k) => {
          if (ch === ' ') {
            word++
            inWord = 0
            return
          }
          const x0 = measure.measureText(chars.slice(0, k).join('')).width
          const w = measure.measureText(chars.slice(0, k + 1).join('')).width - x0
          if (ax + w + pad * 2 > 4000) {
            ax = 0
            ay += cellH
          }
          cells.push({ ch, line: li, x0, w, ax, ay, word, inWord: inWord++, lineW })
          ax += Math.ceil(w + pad * 2) + 2
          widest = Math.max(widest, ax)
        })
        word++
      })
    }
    atlas.width = Math.min(4096, widest)
    atlas.height = ay + cellH
    const g = atlas.getContext('2d')
    if (g) {
      g.font = font
      g.fillStyle = '#fff'
      g.textBaseline = 'alphabetic'
      for (const c of cells) g.fillText(c.ch, c.ax + pad, c.ay + px)
    }
    const tex = new THREE.CanvasTexture(atlas)
    tex.generateMipmaps = false
    tex.minFilter = THREE.LinearFilter

    const unit = (2 * ZT * Math.tan((FOV * Math.PI) / 360) * (PW / PH)) / this.width
    const layers = 12
    const depth = 0.0065
    const lineH = px * 1.02
    const root = new THREE.Group()
    const made: { dispose(): void }[] = [tex]
    const glyphs: Glyph[] = cells.map((c, index) => {
      const hw = ((c.w + pad * 2) / 2) * unit
      const hh = (cellH / 2) * unit
      const u0 = c.ax / atlas.width
      const u1 = (c.ax + c.w + pad * 2) / atlas.width
      const v0 = 1 - (c.ay + cellH) / atlas.height
      const v1 = 1 - c.ay / atlas.height
      const pos: number[] = []
      const uv: number[] = []
      const shadeOf: number[] = []
      const idx: number[] = []
      for (let j = layers - 1; j >= 0; j--) {
        const base = pos.length / 3
        const z = -j * depth
        pos.push(-hw, -hh, z, hw, -hh, z, hw, hh, z, -hw, hh, z)
        uv.push(u0, v0, u1, v0, u1, v1, u0, v1)
        const sh = j === 0 ? 1 : 1 - j / layers
        shadeOf.push(sh, sh, sh, sh)
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geo.setAttribute('aShade', new THREE.Float32BufferAttribute(shadeOf, 1))
      geo.setIndex(idx)
      const mat = new THREE.ShaderMaterial({
        vertexShader: TEXT_VERT, fragmentShader: TEXT_FRAG, transparent: true, depthTest: false, depthWrite: false,
        uniforms: { map: { value: tex }, uFront: { value: new THREE.Vector3(1, 1, 1) }, uSide: { value: this.accent }, uOpacity: { value: 0 }, uGlow: { value: 1 } },
      })
      mat.name = 'litere'
      this.shaders.set('litere', mat)
      made.push(geo, mat)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.renderOrder = 60 + index
      mesh.frustumCulled = false
      // unde stă litera: stânga ei vine din măsurarea rândului, ca distanțele dintre litere să rămână cele ale fontului
      const left = (align === 'center' ? -c.lineW / 2 : 0) + c.x0
      const top = c.line * lineH + lineH * 0.82 - px
      mesh.userData.home = new THREE.Vector3((left + c.w / 2) * unit, -(top + cellH / 2) * unit, 0)
      mesh.position.copy(mesh.userData.home as THREE.Vector3)
      root.add(mesh)
      return { mesh, word: c.word, inWord: c.inWord, index }
    })
    root.visible = false
    return {
      root,
      glyphs,
      words: word,
      dispose: () => {
        root.removeFromParent()
        made.forEach((m) => m.dispose())
      },
    }
  }

  /** Literele vin din adâncime, trec puțin de locul lor și se așază; la plecare zboară spre cameră. */
  private animateGlyphs(set: GlyphSet | null, t: number, start: (g: Glyph) => number, leave: number | null) {
    if (!set) return
    let any = false
    for (const g of set.glyphs) {
      const since = t - start(g)
      const u = clamp(since / 0.42)
      const e = u <= 0 ? 0 : outBack(u)
      const out = leave === null ? 0 : clamp((t - leave - g.index * 0.012) / 0.26)
      const opacity = clamp(since / 0.1) * (1 - out)
      const mat = g.mesh.material.uniforms
      mat.uOpacity.value = opacity
      mat.uGlow.value = 1.05 + 1.3 * Math.exp(-Math.max(0, since) * 5)
      g.mesh.visible = opacity > 0.001
      if (!g.mesh.visible) continue
      any = true
      const home = g.mesh.userData.home as THREE.Vector3
      g.mesh.position.set(home.x, home.y + Math.sin(t * 2.2 + g.index) * 0.0012, (1 - e) * -1.7 + out * out * 1.3)
      g.mesh.rotation.set((1 - e) * -0.5, (1 - e) * 0.9, 0)
    }
    set.root.visible = any
  }

  /** Textele plate (eticheta, creditul, numele mic al aplicației): redesenate doar când se schimbă starea. */
  private drawOverlay(state: 'intro' | 'tag' | 'outro') {
    const job = this.job
    const key = `${state}|${this.textKey}`
    if (!job || key === this.overlayKey) return
    this.overlayKey = key
    const g = this.overlayCanvas.getContext('2d')
    if (!g) return
    const { card } = job
    const s = this.width / 1080
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, this.width, this.height)
    g.setTransform(s, 0, 0, s, 0, 0)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    const { left, top, blockH } = this.layout
    if (state === 'intro') {
      if (card.sub) {
        g.font = `600 38px ${this.fonts.sans}`
        const label = card.sub.toLocaleUpperCase('ro-RO')
        const tw = g.measureText(label).width
        const y = top - 68 - 34
        roundRect(g, left, y, tw + 56, 68, 34)
        g.fillStyle = this.accentCss
        g.fill()
        g.fillStyle = '#12060c'
        g.fillText(label, left + 28, y + 36)
      }
      g.fillStyle = this.accentCss
      g.fillRect(left, top + blockH + 30, 220, 8)
      if (card.credit) {
        g.font = `600 40px ${this.fonts.sans}`
        g.fillStyle = 'rgba(255,255,255,0.94)'
        g.shadowColor = 'rgba(0,0,0,0.6)'
        g.shadowBlur = 14
        g.fillText(card.credit, left, top + blockH + 96)
        g.shadowBlur = 0
      }
    } else if (state === 'tag') {
      g.shadowColor = 'rgba(0,0,0,0.65)'
      g.shadowBlur = 14
      g.font = `700 38px ${this.fonts.display}`
      g.fillStyle = '#fff'
      g.fillText(card.brand, 56, 92)
      g.shadowBlur = 0
      const tag = [card.headline, card.sub].filter(Boolean).join(' · ')
      if (tag) {
        g.font = `600 30px ${this.fonts.sans}`
        let text = tag
        while (text.length > 12 && g.measureText(text).width > 860) text = `${text.slice(0, -2).trimEnd()}…`
        const tw = g.measureText(text).width
        roundRect(g, 48, 130, tw + 64, 56, 28)
        g.fillStyle = 'rgba(8,8,12,0.55)'
        g.fill()
        g.beginPath()
        g.arc(48 + 24, 158, 7, 0, Math.PI * 2)
        g.fillStyle = this.accentCss
        g.fill()
        g.fillStyle = 'rgba(255,255,255,0.95)'
        g.fillText(text, 48 + 42, 160)
      }
    } else {
      g.textAlign = 'center'
      g.fillStyle = this.accentCss
      g.fillRect(540 - 110, 960 + 96, 220, 6)
      if (card.outro) {
        g.font = `600 40px ${this.fonts.sans}`
        g.fillStyle = 'rgba(255,255,255,0.92)'
        g.fillText(card.outro, 540, 960 + 160)
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    this.overlayTex.needsUpdate = true
  }

  // ------------------------------------------------ un cadru

  /** Așază clipul sau poza cadrului `index` pe verticală, în textura lui. */
  private renderFrame(index: number, t: number): THREE.Texture {
    const job = this.job as StageJob
    const { plan, media } = job
    const seg = plan.segments[index]
    const u = this.frameMat.uniforms
    let tex: THREE.Texture | undefined
    let aspect = 1
    let style = 0
    let time = t
    if (seg.kind === 'video') {
      tex = this.videoTex[seg.slot]
      const el = media.video?.els[seg.slot]
      if (media.video) aspect = media.video.width / media.video.height
      if (tex && el && el.readyState >= 2) tex.needsUpdate = true
    } else {
      const photo = media.photos[seg.index]
      tex = photo ? this.photoTex.get(photo) : undefined
      if (photo) aspect = photo.width / photo.height
      style = PHOTO_STYLES.indexOf(seg.style)
      // cât ține momentul înghețat, și mișcarea pozei stă pe loc
      const hold = plan.freeze
      if (hold && hold.at >= seg.start && hold.at < seg.start + seg.dur) time = t < hold.at ? t : Math.max(hold.at, t - hold.dur)
    }
    const target = this.rts[index % 2]
    const m = seg.motion
    // felul în care intră poza (apropiere, alunecare, polaroid) pornește spre sfârșitul trecerii, ca să se vadă și după ea
    const entry = index > 0 ? seg.start + plan.transitions[index - 1].dur * 0.7 : 0
    u.tSrc.value = tex ?? this.dark
    u.uSrcAspect.value = aspect
    u.uLandscape.value = aspect > 0.8 ? 1 : 0
    u.uStyle.value = style
    u.uT.value = Math.max(0, time - entry)
    u.uQ.value = clamp((time - seg.start) / seg.dur)
    ;(u.uZoom.value as THREE.Vector2).set(m.s0, m.s1)
    ;(u.uPanA.value as THREE.Vector2).set(m.x0, m.y0)
    ;(u.uPanB.value as THREE.Vector2).set(m.x1, m.y1)
    ;(u.uRot.value as THREE.Vector2).set(m.r0, m.r1)
    u.uSeed.value = seg.seed
    ;(u.uDir.value as THREE.Vector2).set(...DIRS[seg.dir])
    this.quad.material = this.frameMat
    this.renderer.setRenderTarget(target)
    this.quad.render(this.renderer)
    return target.texture
  }

  /** Desenează cadrul de la secunda `time` a editului. */
  frame(time: number) {
    const job = this.job
    if (!job) return
    const { plan } = job
    const { segments, transitions, total } = plan
    const t = clamp(time, 0, total)

    // cadrul de bază: ultimul a cărui trecere de intrare s-a terminat
    let i = 0
    while (i + 1 < segments.length && t >= segments[i + 1].start + transitions[i].dur) i++
    const next = segments[i + 1]
    const spec = next && t >= next.start ? transitions[i] : null
    const seg = segments[i]
    const texA = this.renderFrame(i, t)
    const texB = spec ? this.renderFrame(i + 1, t) : texA

    // camera: se leagănă încet tot timpul; trecerile și bătăile adaugă peste
    const rig: Rig = {
      x: 0, y: 0, z: 0,
      yaw: 0.034 * Math.sin(t * 0.62 + plan.seed % 7), pitch: 0.018 * Math.sin(t * 0.47 + 1.3), roll: 0,
      fov: 0, streakX: 0, streakY: 0, zoomBlur: 0, flash: 0, ca: 0, bloom: 0,
    }
    this.light.set(-0.9 + 0.5 * Math.sin(t * 0.9), 1.3, 2.6)

    for (const fx of Object.values(this.fx)) fx.group.visible = false
    const mainU = this.main.material.uniforms
    mainU.uSweepAmt.value = 0
    this.main.visible = true
    if (spec) {
      const p = clamp((t - next.start) / spec.dur)
      if (isMix(spec.kind)) {
        const mat = this.mixMats[spec.kind]
        const u = mat.uniforms
        u.tA.value = texA
        u.tB.value = texB
        u.uP.value = p
        u.uSeed.value = spec.seed
        u.uTime.value = t
        ;(u.uDir.value as THREE.Vector2).set(...DIRS[spec.dir])
        this.quad.material = mat
        this.renderer.setRenderTarget(this.mixRT)
        this.quad.render(this.renderer)
        mainU.map.value = this.mixRT.texture
        const k = Math.sin(Math.PI * p)
        if (spec.kind === 'glitch') {
          rig.x += (rnd(Math.floor(t * 30)) - 0.5) * 0.03 * k
          rig.ca += 0.012 * k
        } else if (spec.kind === 'flash') rig.bloom += 0.45 * k
        else if (spec.kind === 'burn') rig.bloom += 0.15 * k
        else if (spec.kind === 'zoom') rig.z -= 0.1 * k
      } else {
        const fx = this.getFx(spec.kind)
        fx.group.visible = true
        this.main.visible = false
        fx.update(p, { a: texA, b: texB, spec, time: t, rig })
      }
    } else {
      mainU.map.value = texA
      // o dungă de lumină trece peste imagine imediat după tăietură
      const landed = t - (i > 0 ? seg.start + transitions[i - 1].dur : 0)
      if ((seg.kind === 'photo' || seg.seed > 0.45) && landed < 0.9) {
        mainU.uSweep.value = -0.4 + (landed / 0.9) * 2.2
        mainU.uSweepAmt.value = 0.22
      }
    }

    // bătăile: camera se apropie scurt; la fel când o trecere se așază
    let pulse = 0
    for (const b of plan.beats) {
      if (b.t > t) break
      if (t - b.t < 0.6) pulse = Math.max(pulse, (0.55 + 0.45 * b.e) * hit(t - b.t))
    }
    if (i > 0 && !spec) pulse = Math.max(pulse, 0.75 * hit(t - (seg.start + transitions[i - 1].dur)))
    rig.z -= 0.14 * pulse
    rig.roll += 0.008 * pulse * (i % 2 ? 1 : -1)
    rig.ca += 0.004 * pulse

    // momentul înghețat: imaginea stă, camera se apropie, apare o ramă albă
    const u = this.finish.uniforms
    u.uFreeze.value = -1
    if (plan.freeze) {
      const since = t - plan.freeze.at
      if (since >= 0 && since < plan.freeze.dur) {
        u.uFreeze.value = since
        rig.z -= 0.24 * outCubic(since / plan.freeze.dur)
      } else if (since >= plan.freeze.dur) rig.z -= 0.24 * Math.exp(-(since - plan.freeze.dur) / 0.07)
    }

    // textele
    const outro = total - OUTRO_SECONDS
    const ending = clamp((t - outro) / 0.45)
    this.animateGlyphs(this.title, t, (g) => (this.wordTimes[g.word] ?? 0.15) + g.inWord * 0.035, this.introEnd - 0.4)
    this.animateGlyphs(this.brand, t, (g) => outro + 0.12 + g.index * 0.05, null)
    const introShade = clamp((t - 0.05) / 0.3) * (1 - clamp((t - (this.introEnd - 0.35)) / 0.35))
    const shadeU = this.shade.material.uniforms
    shadeU.uFlat.value = t >= outro ? 1 : 0
    shadeU.uAmt.value = t >= outro ? outCubic(ending) * 0.78 : introShade
    this.shade.visible = shadeU.uAmt.value > 0.002
    if (t >= outro) {
      this.drawOverlay('outro')
      u.uOverlay.value = clamp((t - outro - 0.4) / 0.4)
      // la final imaginea rămâne ca un ecran în decor, cu reflexia ei pe podea
      rig.z += 0.7 * outCubic(ending)
      rig.y -= 0.05 * outCubic(ending)
    } else if (t < this.introEnd) {
      this.drawOverlay('intro')
      u.uOverlay.value = clamp((t - 0.25) / 0.35) * (1 - clamp((t - (this.introEnd - 0.35)) / 0.3))
    } else {
      this.drawOverlay('tag')
      u.uOverlay.value = clamp((t - this.introEnd - 0.05) / 0.4) * (1 - clamp((t - (outro - 0.3)) / 0.3))
    }

    // camera
    const dist = D0 + rig.z
    const fov = FOV + rig.fov
    if (Math.abs(fov - this.lastFov) > 0.001) {
      this.lastFov = fov
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }
    this.camera.position.set(dist * Math.sin(rig.yaw) + rig.x, dist * Math.sin(rig.pitch) + rig.y, dist * Math.cos(rig.yaw) * Math.cos(rig.pitch))
    this.camera.lookAt(rig.x, rig.y, 0)
    this.camera.rotateZ(rig.roll)

    this.dust.material.uniforms.uTime.value = t
    this.backdrop.material.uniforms.uTime.value = t
    u.uTime.value = t
    u.uGrade.value = plan.grade
    ;(u.uStreak.value as THREE.Vector2).set(rig.streakX, rig.streakY)
    u.uZoomBlur.value = rig.zoomBlur
    u.uFlash.value = rig.flash
    u.uCA.value = rig.ca
    this.bloom.strength = 0.26 + rig.bloom
    this.renderer.setRenderTarget(null)
    this.composer.render()
  }

  /**
   * Desenează o dată fiecare trecere din edit (ca shaderele să fie gata înainte de înregistrare), apoi măsoară
   * cât durează un cadru greu. Întoarce milisecundele pe cadru (mediana).
   */
  warmUp(slowMs: number): number {
    const job = this.job
    if (!job) return 0
    const gl = this.renderer.getContext()
    const times = job.plan.transitions.map((tr) => tr.at)
    if (!times.length) times.push(job.plan.total / 2)
    // citirea unui pixel obligă placa video să termine desenul; altfel am măsura doar cât durează să-l cerem
    const pixel = new Uint8Array(4)
    const timed = (at: number) => {
      const from = performance.now()
      this.frame(at)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      return performance.now() - from
    }
    const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]
    // întâi o probă scurtă: pe un dispozitiv mult prea lent nu are rost să desenăm tot
    timed(times[0])
    const quick = median([timed(times[0] + 0.02), timed(times[0] + 0.04), timed(times[0] + 0.06)])
    if (quick > slowMs * 2) return quick
    for (const at of [0.8, ...times, job.plan.total - 0.4]) this.frame(at)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    return median(Array.from({ length: 7 }, (_, k) => timed(times[k % times.length] + (k % 3) * 0.02)))
  }

  /**
   * Verificarea shaderelor: le compilează pe toate o dată și spune clar care nu merg.
   * Întoarce numele celor stricate (listă goală = toate sunt bune).
   */
  checkShaders(): string[] {
    if (!this.width) this.resize(360, 640)
    for (const kind of TRANSITION_KINDS) if (!isMix(kind)) this.getFx(kind)
    if (!this.title) {
      const set = this.glyphs(['Ab'], 120, 'left')
      set.dispose()
    }
    const failed: string[] = []
    let current = ''
    const debug = this.renderer.debug
    const before = { check: debug.checkShaderErrors, on: debug.onShaderError }
    debug.checkShaderErrors = true
    debug.onShaderError = (gl, _program, vs, fs) => {
      failed.push(current)
      const log = [gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n')
      console.error(`[studio-clip] Shaderul „${current}” nu se compilează:\n${log || 'eroare la legarea programului'}`)
    }
    const target = new THREE.WebGLRenderTarget(4, 4)
    const scene = new THREE.Scene()
    const mesh = new THREE.Mesh(this.unit, this.frameMat)
    scene.add(mesh)
    this.renderer.setRenderTarget(target)
    for (const [name, mat] of this.shaders) {
      current = name
      mesh.material = mat
      try {
        this.renderer.render(scene, this.camera)
      } catch (e) {
        failed.push(name)
        console.error(`[studio-clip] Shaderul „${name}” a dat eroare la desenare:`, e)
      }
    }
    this.renderer.setRenderTarget(null)
    target.dispose()
    debug.checkShaderErrors = before.check
    debug.onShaderError = before.on
    const bad = [...new Set(failed)]
    if (!bad.length) console.info(`[studio-clip] Toate cele ${this.shaders.size} shadere se compilează.`)
    return bad
  }

  dispose(loseContext = true) {
    this.title?.dispose()
    this.brand?.dispose()
    this.videoTex.forEach((t) => t.dispose())
    this.photoTex.forEach((t) => t.dispose())
    this.photoTex.clear()
    this.trash.forEach((item) => item.dispose())
    this.trash = []
    this.bloom.dispose()
    this.renderer.dispose()
    if (loseContext) this.renderer.forceContextLoss()
    this.job = null
  }
}
