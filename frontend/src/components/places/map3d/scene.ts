// Owner: Onete. Motorul hărții 3D: lumină, cameră, mulțime și animații. Nu știe de React; Map3D.tsx îl pornește și îl oprește.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import type { CrowdLevel } from '../../../api/types'
import { Glow } from './glow'
import { planTrip, type RouteMode, type RouteZone, type Trip } from '../crowdRoute'
import { worldOnPlan } from '../plan'
import { findPath } from './graph'
import { Kit, seeded } from './kit'
import { MOOD, People, peopleLook, type PeopleLook, type Person } from './people'
import { MODELS, RADIUS, type ModelName } from './models'
import type { PlanetTheme, Spot3D } from './planets'
import { seedOf } from '../../galaxy/PlanetOrb'
import { S, X, Z, type Walk, type World } from './scenery'
import { GRAIN, grainTexture, lampUniforms, MAX_LAMPS, NOISE, plainVertex, planetMaterial, screenFragment, surfaceMaterial } from './material'
import { atlas, cellOf } from './nibiru/logos'
import { drawStand } from './nibiru/models'

/** O zonă cu oameni; `x`, `y`, `size` în procente din desen, ca în GET /zones. */
export interface CrowdSpot { slug: string; x: number; y: number; size: number; level: CrowdLevel; /** câți oameni desenăm, dacă nu după `level` */ fill?: CrowdLevel; /** publicul stă exact în forma asta (pixeli din desen), nu într-un cerc */ area?: [number, number][] }

const FILL: Record<CrowdLevel, number> = { ok: 0.22, busy: 0.5, crowded: 0.8, danger: 1 }
/** cât se vede umplerea zonei: liberele aproape deloc, ca să nu acopere harta (#235) */
const FILL_OPACITY: Record<CrowdLevel, number> = { ok: 0.05, busy: 0.12, crowded: 0.38, danger: 0.5 }
const RING: Record<CrowdLevel, string> = { ok: '#3ddc84', busy: '#ffc53d', crowded: '#ff4d4d', danger: '#d10f2f' }
/** Unde nu încap oameni într-un loc: [dx, dz, rază]. Restul clădirilor ocupă cam jumătate din raza lor. */
const SOLID: Partial<Record<ModelName, [number, number, number]>> = {
  garden: [0, 0, 0], camping: [0, 0, 0], yoga: [0, 0, 0], sledding: [0, -3, 17],
 exhibit: [0, 0, 5], namedStand: [0, 0, 4.4], museum: [0, 0, 0], campingField: [0, 0, 0], rides: [0, 0, 18], parkingNorth: [0, 0, 43], parkingSouth: [0, 0, 43], bpCamping: [0, 0, 0], bpVip: [0, 0, 15], chillZone: [0, 0, 0], helipad: [0, 0, 12],
}
/** Scenele mari din orașe au toate aceeași formă: podiumul, regia și turnurile de întârziere */
const bigStage = (x: number, z: number) => (Math.abs(x) < 37 && z < 10.5) || (Math.abs(x) < 5.4 && Math.abs(z - 44) < 4) || (Math.abs(Math.abs(x) - 17) < 2.4 && Math.abs(z - 34) < 2.4)
/** Scenele ocupă forme mai complicate decât un cerc; coordonate locale, scena se uită spre +z. */
const STAGES: Partial<Record<ModelName, (x: number, z: number) => boolean>> = {
  arena: (x, z) => (Math.abs(x) < 53 && z < 13.5) || (Math.abs(x) < 5.8 && z < 31.5) || (Math.abs(x) < 6 && Math.abs(z - 45) < 4.5) || (Math.abs(Math.abs(x) - 21) < 3 && Math.abs(z - 37) < 3),
  centralStage: (x, z) => Math.abs(x) < 41 && z < 10.5,
  bpEssence: (x, z) => Math.abs(x) < 41 && z < 10.5,
  bpMain: (x, z) => (Math.abs(x) < 54 && z < 12) || (Math.abs(x) < 4 && z < 38) || Math.hypot(x, z - 40) < 7.5 || (Math.abs(x) < 6.5 && Math.abs(z - 54.6) < 4.5) || (Math.abs(Math.abs(x) - 21.5) < 3 && Math.abs(z - 46) < 3),
  ...Object.fromEntries((['satStage', 'jupiterStage', 'neptuneStage', 'marsStage', 'venusStage', 'mercuryStage', 'terraStage', 'uranusStage'] as ModelName[]).map((m) => [m, bigStage])),
  smallStage: (x, z) => Math.hypot(x, z) < 10 || (Math.abs(x) < 11.5 && Math.abs(z) < 2.4),
  leafStage: (x, z) => Math.hypot(x, z) < 16.5,
  hallStage: (x, z) => Math.abs(x) < 12 && z < 5.5,
  // mesele rămân libere, doar scena și remorcile sunt ocupate
  beerGarden: (x, z) => z > 11 || Math.abs(x) > 13,
}
const SHIRTS = ['#ff7a59', '#5ad8f2', '#f8fafc', '#ffd84a', '#2b2d3a', '#ff6fae', '#3f7d5a', '#f8fafc', '#a78bfa', '#c8202f', '#d6ff3d', '#2f5bd6', '#7ee2a8', '#e0b98a']

const glowVertex = `
attribute float size; attribute vec3 tint; varying vec3 vTint; uniform float uScale;
void main() { vTint = tint; vec4 p = modelViewMatrix * vec4(position, 1.); gl_PointSize = min(size * uScale / -p.z, 150.); gl_Position = projectionMatrix * p; }`
const glowFragment = `
varying vec3 vTint; uniform float uPower;
void main() { float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 2.6); gl_FragColor = vec4(vTint, a * uPower); }`
const skyFragment = `varying vec3 vDir; uniform vec3 uTop; uniform vec3 uLow; uniform float uNight;
${NOISE}
void main() {
  vec3 d = normalize(vDir); vec3 c = mix(uLow, uTop, smoothstep(-.12, .5, d.y));
  float n = fbm(d * 3.2 + 4.);
  c += uLow * smoothstep(.45, .8, n) * .8 * uNight;
  if (uNight < .5) c = mix(c, vec3(1.), smoothstep(.5, .75, fbm(d * vec3(4., 11., 4.))) * .6);
  gl_FragColor = vec4(c, 1.);
}`
const fireVertex = `attribute vec3 dir; varying float vLife; uniform float uAge; uniform float uScale;
void main() {
  float e = 1. - pow(1. - min(uAge, 1.), 3.); vec3 p = dir * e; p.y -= uAge * uAge * 6.; vLife = max(0., 1. - uAge);
  vec4 v = modelViewMatrix * vec4(p, 1.); gl_PointSize = (.7 + vLife * 1.1) * uScale / -v.z; gl_Position = projectionMatrix * v;
}`

export interface SceneOptions {
  theme: PlanetTheme
  world: World
  spots: Spot3D[]
  night: boolean
  still: boolean
  onPick: (slug: string | null) => void
  /** la fiecare cadru, ca pinii din pagină să urmeze camera */
  onFrame: () => void
  /** telefonul a rămas fără memorie grafică */
  onLost: () => void
}

/** Latura pătratelor în care se împart copacii, mașinile, umbrelele. */
const CELL = 80
/** Modelele repetate care sunt oameni: le desenează people.ts. [ce fac, scara, cât urcă] */
const CALM: Record<string, [number, number, number]> = { guest: [MOOD.chat, 1, 0.12], sitter: [MOOD.sit, 1, 0.05], fan: [MOOD.cheer, 0.84, 0.1] }
/** De la ce distanță nu se mai vede un detaliu mic, oricum sub doi pixeli. */
const DETAILS: Record<string, number> = { tuft: 110, flowers: 250, sunflower: 340, sunbather: 170, swimmer: 190, bench: 190, lounger: 260, blanket: 260 }

/** Câți pixeli desenăm cel mult pe cadru: pe ecrane mari imaginea se mărește puțin, dar mișcarea rămâne fluentă. */
const PIXELS = 1.7e6
/** Cadre pe secundă: peste ~75 ochiul nu câștigă nimic, iar placa video a laptopului se sufocă (ecrane de 120–144 Hz). */
const FRAME = 10

/** Cât lucrăm fără pauză la construcția hărții, în milisecunde: sub atât, o atingere răspunde imediat. */
const SLICE = 10
/** O pauză în care pagina răspunde la atingeri și desenează. */
const rest = () => new Promise<void>((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok() }; c.port2.postMessage(0) })

export class FestivalScene {
  readonly stats = { fps: 0, calls: 0, triangles: 0 }
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(36, 1, 2, 2400)
  private controls: MapControls
  private o: SceneOptions
  /** cât de mare e planeta față de cea obișnuită; după el se potrivesc distanțele */
  readonly size: number
  private time = { value: 0 }
  private power = { value: 1 }
  private scale = { value: 1 }
  private windows = { value: 1 }
  private screenPower = { value: 1 }
  private museum = { value: 1 }
  private glow = lampUniforms()
  private lit = surfaceMaterial(this.windows, this.glow)
  private shiny = new THREE.MeshBasicMaterial({ vertexColors: true })
  private sky = { uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uNight: { value: 1 } }
  private nightOnly: THREE.Object3D[] = []
  private bloom = new Glow()
  private hemi = new THREE.HemisphereLight()
  private sun = new THREE.DirectionalLight()
  private stars = new THREE.Group()
  private crowd = new THREE.Group()
  private overlay = new THREE.Group()
  private look?: PeopleLook
  /** oamenii care stau pe loc: se reîmpart în apropiați și depărtați când se mișcă harta */
  private still: People[] = []
  private public?: People
  private moving: ((t: number, dt: number) => void)[] = []
  private targets: THREE.Mesh[] = []
  private flight?: { from: THREE.Vector3; to: THREE.Vector3; eye: THREE.Vector3; eyeTo: THREE.Vector3; t: number; time: number }
  private cleanup: (() => void)[] = []
  private visible = true
  private walks: Walk[] = []
  /** până la ce distanță au oamenii corpul detaliat */
  private reach = 95
  /** telefon: mai puține fețe, oameni și umbre mai mici */
  private few = matchMedia('(max-width: 640px), (pointer: coarse)').matches
  private slow = 0
  /** strălucirea e pornită; pe telefoane slabe se stinge */
  private glowing = true
  private ratio: number

  /** Construiește harta pe bucăți scurte. Întoarce nimic dacă omul a plecat între timp (`gone`). */
  static async open(canvas: HTMLCanvasElement, o: SceneOptions, gone: () => boolean) {
    const scene = new FestivalScene(canvas, o)
    try {
      const work = scene.build()
      let from = performance.now()
      while (!work.next().done) {
        if (performance.now() - from < SLICE) continue
        await rest()
        if (gone()) return void scene.dispose()
        from = performance.now()
      }
      await scene.bloom.warm(scene.renderer, scene.scene, scene.camera)
      // ce ar încărca primul cadru deodată: programele grafice și imaginile, pe rând
      for (const prepare of scene.firstFrame()) {
        if (gone()) return void scene.dispose()
        prepare()
        await rest()
      }
      if (gone()) return void scene.dispose()
      scene.start(canvas)
      return scene
    } catch (e) {
      scene.dispose()
      throw e
    }
  }

  private constructor(canvas: HTMLCanvasElement, o: SceneOptions) {
    this.o = o
    const { plate } = o.world
    this.size = plate.half / 120
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.info.autoReset = false
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.ratio = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 1.75)
    const few = this.few

    this.cleanup.push(() => this.bloom.dispose())

    // ---------- cerul și luminile
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1200, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: this.sky, fragmentShader: skyFragment,
        vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      }),
    )
    dome.renderOrder = 2 // după restul: se desenează doar unde chiar se vede cer
    this.sun.castShadow = true
    this.sun.position.set(-110, 150, 70).multiplyScalar(this.size)
    this.sun.shadow.mapSize.setScalar(few ? 2048 : 4096)
    Object.assign(this.sun.shadow.camera, { left: -145 * this.size, right: 145 * this.size, top: 118 * this.size, bottom: -118 * this.size, near: 10, far: 420 * this.size })
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.5
    this.scene.add(dome, this.hemi, this.sun, this.stars, this.crowd, this.overlay)
    this.addSky()
    this.controls = new MapControls(this.camera, canvas)
  }

  /** Tot ce e pe hartă. Fiecare `yield` e un loc unde pagina poate răspunde la atingeri. */
  private *build(): Generator<void, void> {
    const { o, few } = this
    const kit = new Kit()
    kit.lite = few
    kit.brand = o.world.brand
    const walks = (this.walks = yield* o.world.ground(kit, o.spots, few))
    for (const s of o.spots) {
      kit.at(X(s.x), 0, Z(s.y), s.ry ?? 0, s.scale ?? 1, () => (s.model === 'namedStand' ? drawStand(kit, s.name, s.category, s.slug) : MODELS[s.model](kit, o.theme)))
      if (s.planet) kit.planet(s.planet.r, X(s.x), s.planet.r + 1.1, Z(s.y), { ...s.planet, seed: seedOf(s.planet.slug) })
      const r = Math.max(3.5, (RADIUS[s.model] ?? 4.5) * (s.scale ?? 1) * 0.8)
      const target = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 9 * (s.scale ?? 1), 10))
      target.position.set(X(s.x), 4, Z(s.y))
      target.updateMatrixWorld()
      target.userData.slug = s.slug
      this.targets.push(target)
      yield
    }
    this.scene.add(yield* kit.parts(this.lit, this.shiny, 90))
    this.addEffects(kit)
    yield
    this.addSigns(kit)
    yield
    this.addRiders(kit)
    yield
    yield* this.addCopies(kit)
    this.addLogos(kit)
    yield
    this.addPlanets(kit)
    yield
    this.addFireworks(kit)
    yield
    this.addWater()
    yield
    this.addParticles(few)
    yield

    // ---------- oamenii
    this.look = peopleLook(this.time, this.glow, kit.copies.has('pineSnow'), this.reach)
    yield
    this.addWalkers(walks, few)
    yield
    this.addGuests(kit)
    yield
    for (const [role, items] of kit.cast) this.scene.add(new People(this.look!, items.map((x) => ({ ...x, mood: MOOD[role] })), 0, 0, true).group)
    this.setNight(o.night)
  }

  private firstFrame() {
    const images = new Set<THREE.Texture>()
    this.scene.traverse((x) => {
      const material = (x as THREE.Mesh).material as (THREE.Material & { map?: THREE.Texture | null; uniforms?: Record<string, { value: unknown }> }) | undefined
      for (const t of [material?.map, ...Object.values(material?.uniforms ?? {}).map((u) => u.value)]) if (t instanceof THREE.Texture && t.image) images.add(t)
    })
    return [...(this.renderer.info.programs ?? []).map((p) => () => void p.getUniforms()), ...[...images].map((t) => () => this.renderer.initTexture(t))]
  }

  /** Camera, atingerile și desenarea cadrelor. */
  private start(canvas: HTMLCanvasElement) {
    const { o, few } = this
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.38, minDistance: 22, maxDistance: 420 * this.size, zoomToCursor: true, screenSpacePanning: false })
    this.controls.addEventListener('start', () => (this.flight = undefined))
    this.resize()
    const home = this.home()
    this.controls.target.copy(home.target)
    this.camera.position.copy(home.eye)
    if (!o.still) {
      this.camera.position.sub(home.target).multiplyScalar(1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.7).add(home.target)
      this.fly(home.target, home.eye, 2.2)
    }

    // ---------- atingeri
    let down = [0, 0]
    this.listen(canvas, 'pointerdown', (e) => (down = [e.clientX, e.clientY]))
    this.listen(canvas, 'pointerup', (e) => Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 7 && e.button === 0 && o.onPick(this.hit(e)))
    this.listen(canvas, 'pointermove', (e) => e.pointerType === 'mouse' && !e.buttons && (canvas.style.cursor = this.hit(e) ? 'pointer' : 'grab'))
    const size = new ResizeObserver(() => this.resize())
    size.observe(canvas.parentElement!)
    const seen = new IntersectionObserver(([e]) => (this.visible = e.isIntersecting))
    seen.observe(canvas)
    this.cleanup.push(() => size.disconnect(), () => seen.disconnect())

    canvas.addEventListener('webglcontextlost', o.onLost)
    this.cleanup.push(() => canvas.removeEventListener('webglcontextlost', o.onLost))
    let touched = 0
    this.controls.addEventListener('change', () => (touched = performance.now()))
    let odd = false
    let last = 0

    const timer = new THREE.Timer()
    let frames = 0
    let since = 0
    this.renderer.setAnimationLoop((now) => {
      if (!this.visible || now - last < FRAME) return
      last = now
      timer.update(now)
      // pe telefon, când harta stă pe loc, ajung 30 de cadre: bateria ține mai mult
      odd = !odd
      if (few && odd && !this.flight && now - touched > 1500) return
      const raw = timer.getDelta()
      const dt = Math.min(raw, 0.05)
      if (!o.still) {
        this.time.value += dt
        this.moving.forEach((f) => f(this.time.value, dt))
      }
      this.travel(dt)
      this.controls.update()
      this.keepInside()
      if (frames % 12 === 0) for (const p of [...this.still, ...(this.public ? [this.public] : [])]) p.sort(this.camera)
      for (const d of this.near) d.mesh.visible = d.center.distanceTo(this.camera.position) < d.far
      this.renderer.info.reset()
      this.bloom.render(this.renderer, this.scene, this.camera)
      o.onFrame()
      frames++
      since += raw
      if (since > 1) {
        Object.assign(this.stats, { fps: Math.round(frames / since), calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles })
        this.adapt()
        frames = since = 0
      }
    })
  }

  // ---------- ce poate cere pagina

  setNight(night: boolean) {
    const [top, low] = this.o.theme[night ? 'night' : 'day']
    this.sky.uTop.value.set(top)
    this.sky.uLow.value.set(low)
    this.stars.visible = night
    this.sky.uNight.value = night ? 1 : 0
    this.windows.value = night ? 1 : 0
    this.power.value = night ? 0.4 : 0.03
    this.screenPower.value = night ? 0.8 : 0.6
    this.museum.value = night ? 0.85 : 1.05
    this.shiny.color.setScalar(night ? 1.6 : 0.95)
    this.bloom.enabled = night && this.glowing
    this.glow.uLampPower.value = night ? 1 : 0
    this.nightOnly.forEach((x) => (x.visible = night))
    this.hemi.color.set(night ? '#b4b6f2' : '#eaf4ff')
    this.hemi.groundColor.set(night ? '#4a3350' : '#b7a58c')
    this.hemi.intensity = night ? 1.25 : 1.45
    this.sun.color.set(night ? '#c3ccff' : '#fff0d2')
    this.sun.intensity = night ? 0.95 : 2.3
    this.renderer.toneMappingExposure = night ? 1.05 : 0.95
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
  }

  /** Oamenii din fiecare zonă, după cât de aglomerată e. Fără zone, rămân doar cei care se plimbă. */
  setCrowd(zones: CrowdSpot[], rings: boolean) {
    this.empty(this.crowd)
    this.public?.dispose()
    this.public = undefined
    const { few } = this
    const spots: { x: number; y: number; z: number; ry: number; mood: number }[] = []
    const rand = seeded(99)
    // un pătrățel ocupat = un om, ca să nu stea unul în altul
    const taken = new Set<string>()
    for (const zone of zones) {
      const [cx, r] = [X(zone.x * 10), zone.size * 10 * S]
      const cz = Z(zone.y * 6.4)
      const shape = zone.area?.map(([x, y]) => new THREE.Vector2(X(x), Z(y)))
      const size = shape ? Math.abs(THREE.ShapeUtils.area(shape)) / 2.6 : r * r
      const box = shape && new THREE.Box2().setFromPoints(shape)
      const full = Math.round(size * (few ? 0.5 : 0.95) * FILL[zone.fill ?? zone.level])
      // pe stadioane podeaua e mai sus decât iarba
      const floor = shape && ['satStage', 'jupiterStage'].includes(this.stageOf(zone.slug).model) ? 0.56 : 0.2
      for (let i = 0, n = 0; n < full && i < full * 8; i++) {
        const a = rand() * Math.PI * 2
        const d = Math.sqrt(rand()) * r
        const [x, z] = box ? [box.min.x + rand() * (box.max.x - box.min.x), box.min.y + rand() * (box.max.y - box.min.y)] : [cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.9]
        if ((shape && !contains(shape, x, z)) || this.solid(x, z) || this.onLane(x, z)) continue
        const [gx, gz] = [Math.round(x / 0.75), Math.round(z / 0.75)]
        if ([-1, 0, 1].some((i) => taken.has(`${gx + i},${gz}`) || taken.has(`${gx},${gz + i}`))) continue
        taken.add(`${gx},${gz}`)
        // publicul unei scene se uită la ea
        const k = (n * 0.618) % 1
        const mood = shape ? (k < 0.5 ? MOOD.dance : k < 0.74 ? MOOD.cheer : k < 0.88 ? MOOD.film : MOOD.chat) : k < 0.72 ? MOOD.chat : k < 0.9 ? MOOD.dance : MOOD.film
        spots.push({ x, y: floor, z, mood, ry: shape ? Math.atan2(X(this.stageOf(zone.slug).x) - x, Z(this.stageOf(zone.slug).y) - z) + (rand() - 0.5) * 0.7 : rand() * 6 })
        n++
      }
      if (rings) {
        const ring = new THREE.Mesh(
          shape ? outline(shape) : new THREE.RingGeometry(r * 0.94, r, 48).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: RING[zone.level], transparent: true, opacity: zone.level === 'ok' ? 0.55 : 1, depthWrite: false, toneMapped: false }),
        )
        const fill = new THREE.Mesh(shape ? new THREE.ShapeGeometry(new THREE.Shape(shape.map((p) => new THREE.Vector2(p.x, -p.y)))).rotateX(-Math.PI / 2) : new THREE.CircleGeometry(r * 0.94, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: RING[zone.level], transparent: true, opacity: FILL_OPACITY[zone.level], depthWrite: false }))
        ring.position.set(shape ? 0 : cx, 0.95, shape ? 0 : cz)
        fill.position.set(shape ? 0 : cx, 0.9, shape ? 0 : cz)
        this.crowd.add(ring, fill)
      }
    }
    if (!spots.length) return
    const m = new THREE.Object3D()
    const list = spots.map((s, i): Person => {
      m.position.set(s.x, s.y, s.z)
      m.rotation.y = s.ry
      m.scale.setScalar(0.94 + (i % 5) * 0.05)
      m.updateMatrix()
      return { matrix: m.matrix.clone(), color: SHIRTS[i % SHIRTS.length], mood: s.mood }
    })
    this.public = new People(this.look!, list, this.reach, few ? 80 : 210)
    this.public.sort(this.camera)
    this.crowd.add(this.public.group)
    // telefoanele ridicate din public
    const phones = spots.filter((s) => s.mood === MOOD.film)
    this.crowd.add(this.points(phones.flatMap(({ x, z, ry }) => [x - Math.cos(ry) * 0.35 + Math.sin(ry) * 0.5, 2.55, z + Math.sin(ry) * 0.35 + Math.cos(ry) * 0.5]), phones.flatMap(() => [0.85, 0.92, 1]), phones.map(() => 1.2), this.power))
  }

  /** Locul ales: inel pe jos. Ruta: un tub luminos, cu mișcarea spre destinație. Întoarce drumul, cu minutele și zonele ocolite. */
  setFocus(spot: Spot3D | undefined, from?: Spot3D, zones: RouteZone[] = [], mode: RouteMode = 'calm'): Trip<THREE.Vector2> | undefined {
    this.empty(this.overlay)
    const trip = spot && from && from !== spot
      ? planTrip<THREE.Vector2>(zones, mode, (cost) => findPath(this.walks, doorOf(from), doorOf(spot), cost, this.o.world.blocked), (p) => worldOnPlan(p.x, p.y), (a, b) => a.distanceTo(b), this.o.world.pace)
      : undefined
    const line = trip?.line
    // când se schimbă doar aglomerația, drumul se mută, dar camera rămâne unde a pus-o omul
    const focus = `${from?.slug}>${spot?.slug}`
    if (focus !== this.focus) {
      if (line) this.flyToRoute(line)
      else if (spot) this.flyTo(spot)
    }
    this.focus = focus
    if (spot && (RADIUS[spot.model] ?? 5) * (spot.scale ?? 1) < 30) {
      const r = (RADIUS[spot.model] ?? 5) * (spot.scale ?? 1) + 1
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.9, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d6ff3d', transparent: true, depthWrite: false }))
      ring.position.set(X(spot.x), 0.8, Z(spot.y))
      this.overlay.add(ring)
    }
    if (line && line.length > 1) {
      const curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(p.x, 1.5, p.y)), false, 'centripetal')
      const length = curve.getLength()
      const material = new THREE.ShaderMaterial({
        vertexShader: plainVertex, uniforms: { uTime: this.time, uLength: { value: length } },
        fragmentShader: 'varying vec2 vUv; uniform float uTime; uniform float uLength; void main() { float d = fract(vUv.x * uLength / 5. - uTime * 1.4); gl_FragColor = vec4(mix(vec3(.5,.72,.06), vec3(.95,1.,.6), smoothstep(.45,.6,d)), 1.); }',
      })
      this.overlay.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.ceil(length * 1.5), 0.6 * Math.sqrt(this.size), 7), material))
    }
    return trip
  }
  private focus = ''

  private flyTo(spot: Spot3D) {
    const r = Math.min(42, (RADIUS[spot.model] ?? 5) * (spot.scale ?? 1))
    const target = new THREE.Vector3(X(spot.x), 2, Z(spot.y))
    // scenele se privesc din fața lor, restul din direcția în care ne uităm deja
    const facing = spot.view ?? (spot.program && spot.ry)
    const away = facing ? new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)) : this.camera.position.clone().sub(this.controls.target).setY(0).normalize()
    this.fly(target, target.clone().addScaledVector(away, 32 + r * 2).setY(21 + r * 1.3), 1.4)
  }
  /** Tot drumul în cadru, de la plecare la destinație. */
  private flyToRoute(line: THREE.Vector2[]) {
    const box = new THREE.Box3().setFromPoints(line.map((p) => new THREE.Vector3(p.x, 0, p.y)))
    const target = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const far = Math.max(70, size.x * 2 / Math.min(1.6, this.camera.aspect) + 30, size.z * 2.2 + 40)
    this.fly(target, target.clone().add(new THREE.Vector3(0, 0.7, 0.72).setLength(Math.min(far, 400 * this.size))), 1.4)
  }
  flyHome() {
    const { target, eye } = this.home()
    this.fly(target, eye, 1.4)
  }
  zoom(by: number) {
    const { target } = this.controls
    const eye = this.camera.position.clone().sub(target)
    this.fly(target.clone(), eye.setLength(THREE.MathUtils.clamp(eye.length() * by, 24, 400 * this.size)).add(target), 0.4)
  }
  turn(by: number) {
    const { target } = this.controls
    this.fly(target.clone(), this.camera.position.clone().sub(target).applyAxisAngle(new THREE.Vector3(0, 1, 0), by).add(target), 0.6)
  }

  /** Poziția pe ecran a unui loc, în pixeli, și cât de departe e de cameră. */
  project(spot: Spot3D, height: number, out: { x: number; y: number; far: number; on: boolean }) {
    const p = this.scratch.set(X(spot.x), height, Z(spot.y))
    out.far = p.distanceTo(this.camera.position)
    p.project(this.camera)
    const { w, h } = this.view
    out.x = ((p.x + 1) / 2) * w
    out.y = ((1 - p.y) / 2) * h
    out.on = p.z < 1 && out.x > -20 && out.x < w + 20 && out.y > 0 && out.y < h + 40
  }
  private view = { w: 1, h: 1 }
  private scratch = new THREE.Vector3()

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.cleanup.forEach((f) => f())
    this.controls.dispose()
    this.empty(this.scene)
    this.look?.dispose()
    this.targets.forEach((t) => t.geometry.dispose())
    this.renderer.dispose()
  }

  // ---------- intern

  private listen<K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, f: (e: HTMLElementEventMap[K]) => void) {
    el.addEventListener(type, f)
    this.cleanup.push(() => el.removeEventListener(type, f))
  }

  private empty(group: THREE.Object3D) {
    group.traverse((x) => {
      if (!(x instanceof THREE.Mesh || x instanceof THREE.Points)) return
      if (x.material === this.look?.material || x.material === this.look?.shade) return
      x.geometry.dispose()
      ;(x.material as THREE.Material).dispose()
      if (x instanceof THREE.InstancedMesh) x.dispose()
    })
    group.clear()
  }

  private home() {
    const { plate } = this.o.world
    const view: NonNullable<World['view']> = this.o.world.view ?? { x: 0, z: (plate.top + plate.bottom) / 2 + 2, half: plate.half }
    const target = new THREE.Vector3(view.x, 0, view.z)
    // pe telefon nu încape toată insula: pornim mai aproape, iar omul o plimbă cu degetul
    const wide = (view.half / 120) * (this.camera.aspect > 1 ? 372 / Math.min(1.7, this.camera.aspect) : 265)
    return { target, eye: target.clone().add(new THREE.Vector3(0, 0.6, 0.8).setLength(wide).applyAxisAngle(new THREE.Vector3(0, 1, 0), view.turn ?? 0)) }
  }

  private fly(to: THREE.Vector3, eyeTo: THREE.Vector3, time: number) {
    if (this.o.still) {
      this.controls.target.copy(to)
      this.camera.position.copy(eyeTo)
      return
    }
    this.flight = { from: this.controls.target.clone(), to, eye: this.camera.position.clone(), eyeTo, t: 0, time }
  }
  private travel(dt: number) {
    const f = this.flight
    if (!f) return
    f.t = Math.min(1, f.t + dt / f.time)
    const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2
    this.controls.target.lerpVectors(f.from, f.to, e)
    this.camera.position.lerpVectors(f.eye, f.eyeTo, e)
    if (f.t === 1) this.flight = undefined
  }
  /** Harta nu poate fi trasă în afara insulei. */
  private keepInside() {
    const t = this.controls.target
    const { half, top, bottom } = this.o.world.plate
    const x = THREE.MathUtils.clamp(t.x, -half, half)
    const z = THREE.MathUtils.clamp(t.z, top, bottom)
    this.camera.position.x += x - t.x
    this.camera.position.z += z - t.z
    t.set(x, t.y, z)
  }

  private hit(e: PointerEvent): string | null {
    const box = this.renderer.domElement.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera)
    return ray.intersectObjects(this.targets, false)[0]?.object.userData.slug ?? null
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement.parentElement!
    if (!w || !h) return
    this.view = { w, h }
    this.ratio = Math.min(this.ratio, Math.sqrt(PIXELS / (w * h)))
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(w, h)
    this.bloom.setSize(Math.round(w * this.ratio), Math.round(h * this.ratio))
    this.camera.aspect = w / h
    // cadrul e ridicat puțin: sus ar rămâne doar cer, iar jos stă fișa locului
    this.camera.setViewOffset(w, h, 0, h * 0.09, w, h)
    this.scale.value = (h * this.ratio) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / 2
  }
  /** Pe un dispozitiv slab scădem întâi rezoluția, apoi strălucirea, nu cadrele. Prima secundă nu se pune: atunci se pregătesc materialele. */
  private adapt() {
    if (this.age++ < 2) return
    this.slow = this.stats.fps < (this.few ? 26 : 45) ? this.slow + 1 : 0
    if (this.slow < 2) return
    if (this.ratio <= 0.75) this.glowing = this.bloom.enabled = false
    this.ratio = Math.max(0.7, this.ratio * 0.82)
    this.slow = 0
    this.resize()
  }
  private age = 0

  private stageOf(slug: string) {
    return this.o.spots.find((s) => s.slug === slug || s.slug === slug.replace(/^beach-please-/, 'bp-') || s.model === { arena: 'arena', central: 'centralStage', berarie: 'beerGarden' }[slug]) ?? this.o.spots[0]
  }
  /** Aleile rămân libere: publicul nu stă pe drumul de trecere. */
  private onLane(x: number, z: number) {
    return this.walks.some((w) => w.line.some((p) => (p.x - x) ** 2 + (p.y - z) ** 2 < ((w.width ?? 0) / 2 + 1.3) ** 2))
  }
  private solid(x: number, z: number) {
    if (!this.o.world.dry(x, z)) return true
    return this.o.spots.some((s) => {
      const k = s.scale ?? 1
      const stage = STAGES[s.model]
      if (stage) {
        const [a, b, t] = [(x - X(s.x)) / k, (z - Z(s.y)) / k, s.ry ?? 0]
        return Math.hypot(a, b) < 60 && Math.hypot(a, b) < (RADIUS[s.model] ?? 0) + 4 && stage(a * Math.cos(t) - b * Math.sin(t), a * Math.sin(t) + b * Math.cos(t))
      }
      const [dx, dz, r] = SOLID[s.model] ?? [0, 0, Math.min(8, (RADIUS[s.model] ?? 5) * 0.8)]
      return Math.hypot(x - X(s.x) - dx * k, z - Z(s.y) - dz * k) < r * k
    })
  }

  private points(at: number[], tint: number[], size: number[], power: { value: number }) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3))
    g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1))
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: glowVertex, fragmentShader: glowFragment, uniforms: { uScale: this.scale, uPower: power }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    p.frustumCulled = false
    return p
  }

  private addSky() {
    const rand = seeded(3)
    const [at, tint, size]: number[][] = [[], [], []]
    for (let i = 0; i < 520; i++) {
      const a = rand() * Math.PI * 2
      const y = rand() * 1.3 - 0.45
      const v = new THREE.Vector3(Math.cos(a), y, Math.sin(a)).setLength(900)
      at.push(...v)
      const b = 0.45 + rand() * 0.55
      tint.push(b, b, 1)
      size.push(5 + rand() ** 3 * 13)
    }
    this.stars.add(this.points(at, tint, size, { value: 1 }))
    // doi sori mici de galaxie, în culorile planetei
    const big = new THREE.Mesh(new THREE.IcosahedronGeometry(46, 4), new THREE.MeshLambertMaterial({ color: this.o.theme.accent2, emissive: this.o.theme.accent2, emissiveIntensity: 0.25 }))
    big.position.set(-420, 190, -640)
    const ring = new THREE.Mesh(new THREE.RingGeometry(62, 84, 64), new THREE.MeshBasicMaterial({ color: this.o.theme.accent, transparent: true, opacity: 0.35, side: THREE.DoubleSide }))
    ring.position.copy(big.position)
    ring.rotation.set(1.9, 0.35, 0)
    const small = new THREE.Mesh(new THREE.IcosahedronGeometry(17, 3), new THREE.MeshLambertMaterial({ color: this.o.theme.accent, emissive: this.o.theme.accent, emissiveIntensity: 0.3 }))
    small.position.set(470, 150, -600)
    this.stars.add(big, ring, small)
  }

  private addEffects(kit: Kit) {
    const tone = new THREE.Color()
    const halo = this.points(
      kit.lights.flatMap((l) => [l.at.x, l.at.y, l.at.z]),
      kit.lights.flatMap((l) => tone.set(l.color).toArray()),
      kit.lights.map((l) => l.size),
      this.power,
    )
    this.scene.add(halo)

    const names = new Map<string[], THREE.Texture>()
    for (const [i, s] of kit.screens.entries()) {
      if (s.show && !names.has(s.show)) names.set(s.show, this.nameTexture(s.show))
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.ShaderMaterial({
        vertexShader: plainVertex, fragmentShader: screenFragment, side: THREE.DoubleSide,
        uniforms: {
          uTime: this.time, uPower: this.screenPower, uA: { value: new THREE.Color(this.o.theme.accent) }, uB: { value: new THREE.Color(this.o.theme.accent2) }, uSeed: { value: s.show ? 0 : (i % 3) + 0.37 },
          uRatio: { value: s.w / s.h }, uNames: { value: s.show ? names.get(s.show) : null }, uCount: { value: s.show?.length ?? 0 },
        },
      }))
      mesh.applyMatrix4(s.matrix)
      this.scene.add(mesh)
    }
    kit.lamps.slice(0, MAX_LAMPS).forEach((l, i) => {
      this.glow.uLampAt.value[i].set(l.at.x, l.at.y, l.at.z, l.reach)
      this.glow.uLampColor.value[i].set(l.color).multiplyScalar(l.power)
    })

    for (const b of kit.beams) {
      const cone = new THREE.ConeGeometry(b.length * b.width, b.length, 14, 1, true).rotateX(Math.PI).translate(0, b.length / 2, 0)
      const mesh = new THREE.Mesh(cone, new THREE.ShaderMaterial({
        vertexShader: plainVertex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTint: { value: new THREE.Color(b.color) }, uPower: this.power, uThin: { value: b.width < 0.02 ? 9 : 1.9 } },
        fragmentShader: 'varying vec2 vUv; uniform vec3 uTint; uniform float uPower; uniform float uThin; void main() { gl_FragColor = vec4(uTint, (1. - pow(clamp(1. - vUv.y, 0., 1.), 2.2)) * .3 * uPower * uThin * smoothstep(0., .5, vUv.y)); }',
      }))
      const pivot = new THREE.Group()
      pivot.applyMatrix4(b.matrix)
      pivot.add(mesh)
      const sweep = (t: number) => mesh.rotation.set(0.45 + Math.sin(t * 0.6 + b.phase) * 0.35, 0, Math.sin(t * 0.45 + b.phase * 2) * 0.6)
      sweep(0)
      this.moving.push(sweep)
      this.scene.add(pivot)
    }

    for (const w of kit.wheels) {
      const wheel = w.kit.build(this.lit, this.shiny)
      const pivot = new THREE.Group()
      pivot.applyMatrix4(w.matrix)
      pivot.add(wheel)
      wheel.traverse((x) => (x.castShadow = false)) // umbrele se calculează o singură dată
      this.moving.push((t, dt) => (wheel.rotation[w.axis] = w.swing ? Math.sin(t * w.speed) * w.swing : wheel.rotation[w.axis] + dt * w.speed))
      this.scene.add(pivot)
    }
  }

  /** Toate firmele într-o singură textură și un singur mesh. */
  private addSigns(kit: Kit) {
    if (!kit.signs.length) return
    const [cols, cell] = [4, [512, 112]]
    const texts = [...new Map(kit.signs.map((s) => [`${s.text}|${s.back}|${s.ink}`, s])).entries()]
    const rows = Math.ceil(texts.length / cols)
    const canvas = document.createElement('canvas')
    canvas.width = cols * cell[0]
    canvas.height = rows * cell[1]
    const c = canvas.getContext('2d')!
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const spot = new Map<string, [number, number]>()
    texts.forEach(([key, s], i) => {
      const [x, y] = [(i % cols) * cell[0], Math.floor(i / cols) * cell[1]]
      spot.set(key, [x, y])
      c.fillStyle = s.back
      c.fillRect(x, y, cell[0], cell[1])
      c.fillStyle = s.ink
      let size = 76
      do c.font = `800 ${size}px "Inter Variable", system-ui, sans-serif`
      while (c.measureText(s.text).width > cell[0] - 40 && (size -= 3) > 24)
      c.fillText(s.text, x + cell[0] / 2, y + cell[1] / 2 + 4)
    })
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    // fiecare firmă are și spate, scris corect
    const boards = kit.signs.flatMap((s) => [0, Math.PI].map((turn) => {
      const g = new THREE.PlaneGeometry(s.w, s.h).rotateY(turn)
      const [x, y] = spot.get(`${s.text}|${s.back}|${s.ink}`)!
      const uv = g.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < 4; i++) uv.setXY(i, (x + uv.getX(i) * cell[0]) / canvas.width, 1 - (y + (1 - uv.getY(i)) * cell[1]) / canvas.height)
      return g.applyMatrix4(s.matrix)
    }))
    this.scene.add(new THREE.Mesh(mergeGeometries(boards), new THREE.MeshBasicMaterial({ map })))
    boards.forEach((g) => g.dispose())
    this.cleanup.push(() => map.dispose())
  }

  private nameTexture(names: string[]) {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = names.length * 256
    const c = canvas.getContext('2d')!
    c.fillStyle = '#000'
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    names.forEach((name, i) => {
      let size = 190
      do c.font = `900 ${size}px "Inter Variable", system-ui, sans-serif`
      while (c.measureText(name).width > 800 && (size -= 6) > 40)
      c.fillText(name, 512, i * 256 + 134)
    })
    const map = new THREE.CanvasTexture(canvas)
    this.cleanup.push(() => map.dispose())
    return map
  }

  /** Siglele partenerilor: un singur mesh, o singură imagine. */
  private addLogos(kit: Kit) {
    if (!kit.logos.length) return
    const main = kit.brand?.logo
    // sigla festivalului are imaginea ei, transparentă și lată 4:3; partenerii stau toți într-un atlas
    for (const own of [true, false]) {
      const logos = kit.logos.filter((l) => (l.slug === main) === own)
      if (!logos.length) continue
      const map = new THREE.TextureLoader().load(own ? `/planets/${main}.webp` : atlas.url)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 8
      const boards = logos.map((l) => {
        const g = new THREE.PlaneGeometry(l.size, l.size * (own ? 0.753 : 1))
        if (!own) {
          const [col, row] = cellOf(l.slug)
          const uv = g.attributes.uv as THREE.BufferAttribute
          for (let i = 0; i < 4; i++) uv.setXY(i, (col + 0.01 + uv.getX(i) * 0.98) / atlas.cols, 1 - (row + 0.99 - uv.getY(i) * 0.98) / atlas.rows)
        }
        return g.applyMatrix4(l.matrix)
      })
      this.scene.add(new THREE.Mesh(mergeGeometries(boards), new THREE.MeshBasicMaterial({ map, alphaTest: own ? 0.4 : 0 })))
      boards.forEach((g) => g.dispose())
      this.cleanup.push(() => map.dispose())
    }
  }

  private *addCopies(kit: Kit) {
    const c = new THREE.Color()
    for (const [name, { draw, items }] of kit.copies) {
      yield
      if (name in CALM) continue
      const proto = new Kit()
      proto.lite = kit.lite || name === 'car'
      draw(proto)
      const parts = proto.build(this.lit, this.shiny).children as THREE.Mesh[]
      // pe pătrate: ce nu e în cadru nu se desenează, iar detaliile mici apar abia de aproape
      const cells = new Map<string, typeof items>()
      for (const x of items) {
        const key = `${Math.floor(x.matrix.elements[12] / CELL)},${Math.floor(x.matrix.elements[14] / CELL)}`
        const same = cells.get(key)
        if (same) same.push(x)
        else cells.set(key, [x])
      }
      const far = DETAILS[name]
      for (const some of cells.values()) for (const part of parts) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, some.length)
        some.forEach((x, i) => {
          mesh.setMatrixAt(i, x.matrix)
          if (part.material === this.lit) mesh.setColorAt(i, c.set(x.color))
        })
        mesh.castShadow = part.material === this.lit && !far
        mesh.receiveShadow = part.material === this.lit
        mesh.computeBoundingSphere()
        this.scene.add(mesh)
        if (far) {
          const { center, radius } = mesh.boundingSphere!
          this.near.push({ mesh, center, far: far + radius })
        }
      }
    }
  }
  private near: { mesh: THREE.Object3D; center: THREE.Vector3; far: number }[] = []

  /** Muzeul Planetelor: planetele din galaxia WAVEZ, cu scoarța, inelul și sateliții lor. */
  private addPlanets(kit: Kit) {
    for (const p of kit.planets) {
      const group = new THREE.Group()
      group.position.copy(p.at)
      const ball = new THREE.Mesh(new THREE.SphereGeometry(p.r, 48, 32), planetMaterial(p, this.museum))
      ball.castShadow = true
      ball.rotation.z = 0.2
      this.moving.push((_, dt) => (ball.rotation.y += dt * 0.12))
      group.add(ball)
      if (p.ring) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(p.r * 1.3, p.r * 2.05, 80, 1), new THREE.ShaderMaterial({
          side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uColor: { value: new THREE.Color(p.color) }, uR: { value: p.r } },
          vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: 'varying vec3 vAt; uniform vec3 uColor; uniform float uR; void main() { float r = (length(vAt) / uR - 1.3) / .75; float b = .72 + .16 * sin(r * 31.) + .12 * sin(r * 83.); float gap = smoothstep(.02, .05, abs(r - .62)); gl_FragColor = vec4(mix(uColor, vec3(1.), .35) * (.5 + b * .6), (.55 + b * .4) * gap * smoothstep(0., .06, r) * smoothstep(1., .92, r)); }',
        }))
        ring.rotation.set(-1.25, 0.25, 0)
        group.add(ring)
      }
      for (let i = 0; i < p.moons; i++) {
        const orbit = new THREE.Group()
        orbit.rotation.set(0.35 - i * 0.3, i * 2.1 + p.seed, 0)
        const moon = new THREE.Mesh(new THREE.SphereGeometry(p.r * (0.15 - i * 0.025), 16, 12), new THREE.MeshStandardMaterial({ color: '#d9d4e4', roughness: 0.9 }))
        moon.position.x = p.r * (p.ring ? 2.3 : 1.35 + i * 0.22)
        orbit.add(moon)
        this.moving.push((_, dt) => (orbit.rotation.y += dt * (0.5 - i * 0.14)))
        group.add(orbit)
      }
      this.scene.add(group)
    }
  }

  /** Artificii deasupra arenei, din când în când, doar noaptea. */
  private addFireworks(kit: Kit) {
    if (this.o.still) return
    const rand = seeded(44)
    const colors = ['#ff4fa3', '#ffd27a', '#8ea0ff', '#7ee2ff', '#ff8a5a']
    for (const [n, base] of kit.fireworks.entries()) for (let i = 0; i < 4; i++) {
      const dir: number[] = []
      for (let j = 0; j < 130; j++) dir.push(...new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).setLength(13 + rand() * 4))
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(dir.length).fill(0), 3))
      g.setAttribute('dir', new THREE.Float32BufferAttribute(dir, 3))
      const age = { value: 2 }
      const tint = { value: new THREE.Color(colors[0]) }
      const burst = new THREE.Points(g, new THREE.ShaderMaterial({
        vertexShader: fireVertex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAge: age, uScale: this.scale, uTint: tint },
        fragmentShader: 'varying float vLife; uniform vec3 uTint; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(uTint * 2.4, pow(max(0., 1. - d), 2.) * vLife * smoothstep(1., .8, vLife)); }',
      }))
      burst.frustumCulled = false
      let round = -1
      this.moving.push((t) => {
        // o salvă de patru, la fiecare 14 secunde
        const at = t / 14 + n * 0.5
        age.value = ((at % 1) * 14 - i * 0.7) / 2.2
        burst.visible = this.sky.uNight.value > 0 && age.value > 0 && age.value < 1
        if (Math.floor(at) === round) return
        round = Math.floor(at)
        burst.position.copy(base).add(new THREE.Vector3(((round * 7 + i * 13) % 11) * 5 - 25, ((round + i * 5) % 7) * 2.6, 0))
        tint.value.set(colors[(round + i) % colors.length])
      })
      this.scene.add(burst)
    }
  }

  private addRiders(kit: Kit) {
    for (const [i, r] of kit.riders.entries()) {
      const rider = new Kit()
      r.draw(rider)
      const group = rider.build(this.lit, this.shiny)
      group.traverse((x) => (x.castShadow = false))
      const step = (t: number) => {
        const at = t * r.speed + i * 0.4
        const back = THREE.MathUtils.smoothstep(Math.abs((at % 2) - 1), 0.12, 0.88)
        group.visible = r.shuttle || at % 1.4 < 1
        group.position.lerpVectors(r.from, r.to, r.shuttle ? back : Math.min(1, at % 1.4))
      }
      step(0.6)
      this.moving.push(step)
      this.scene.add(group)
    }
  }

  private addWater() {
    const { water } = this.o.world
    if (!water) return
    const g = water.geometry()
    const material = new THREE.MeshStandardMaterial({ color: water.color, roughness: 0.22, metalness: 0.1, transparent: true, opacity: 0.94, side: THREE.DoubleSide })
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uTime: this.time, uGrain: { value: grainTexture() } })
      shader.vertexShader = `uniform float uTime; varying vec3 vSea;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vSea = position; if (position.y > -2.) transformed.y += sin(position.x * .16 + uTime * 1.1) * .28 + sin(position.z * .34 - uTime * 1.5 + position.x * .05) * .3;',
      )
      // valurile mărunte sunt doar în lumină: normala tremură după zgomot
      shader.fragmentShader = `uniform float uTime; varying vec3 vSea;\n${GRAIN}\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', '#include <color_fragment>\n float swell = (grain(vSea.xz * .09 + uTime * .04, 0.) * .6 + grain(vSea.xz * .21 - uTime * .07, 1.) * .4); diffuseColor.rgb *= .62 + swell * .8; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85, .95, 1.), smoothstep(.72, .95, (grain(vSea.xz * vec2(.5, .22) + uTime * .12, 2.) * .6 + grain(vSea.xz * vec2(1.1, .5) - uTime * .1, 3.) * .4)) * .5);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n vec2 ripple = vec2(grain(vSea.xz * .9 + uTime * .5, 0.), grain(vSea.zx * .9 - uTime * .4, 5.)) - .5; normal = normalize(normal + (viewMatrix * vec4(ripple.x, 0., ripple.y, 0.)).xyz * .5);')
    }
    const mesh = new THREE.Mesh(g, material)
    mesh.receiveShadow = true
    this.scene.add(mesh)
  }

  private addParticles(few: boolean) {
    const p = this.o.theme.particles
    if (!p || this.o.still) return
    const rand = seeded(21)
    const { half, top, bottom } = this.o.world.plate
    const count = few ? p.count / 2 : p.count
    const at: number[] = []
    for (let i = 0; i < count; i++) at.push((rand() - 0.5) * half * 2, rand() * 60, top + rand() * (bottom - top))
    const c = new THREE.Color(p.color)
    const dots = this.points(at, at.map((_, i) => c.toArray()[i % 3]), at.slice(0, count).map(() => 1.6), { value: 0.9 })
    const pos = dots.geometry.attributes.position as THREE.BufferAttribute
    this.moving.push((t, dt) => {
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) - p.fall * dt
        pos.setXYZ(i, pos.getX(i) + Math.sin(t * 0.7 + i) * dt * 1.6, y < 0 ? 60 : y > 60 ? 0 : y, pos.getZ(i))
      }
      pos.needsUpdate = true
    })
    this.scene.add(dots)
  }

  /** Oameni care se plimbă pe alei. */
  private addWalkers(walks: Walk[], few: boolean) {
    const lanes = walks.filter((w) => w.length > 15)
    if (!lanes.length) return
    const rand = seeded(5)
    const total = lanes.reduce((n, w) => n + w.length, 0)
    const who = lanes.flatMap((walk) =>
      Array.from({ length: Math.round((walk.length / total) * (few ? 80 : 170)) }, () => ({ walk, at: rand() * walk.length, speed: (1.3 + rand() * 1.6) * (rand() > 0.5 ? 1 : -1), side: (rand() - 0.5) * 2.6, ry: 0 })),
    )
    // unii merg câte doi, unul lângă altul
    who.forEach((w, i) => i % 3 === 1 && Object.assign(w, { walk: who[i - 1].walk, at: who[i - 1].at, speed: who[i - 1].speed, side: who[i - 1].side + 1.7 }))
    const list = who.map((w, i): Person => ({ matrix: new THREE.Matrix4(), color: SHIRTS[(i * 3) % SHIRTS.length], mood: MOOD.walk, pace: Math.abs(w.speed) }))
    const people = new People(this.look!, list, this.reach, few ? 20 : 50)
    const m = new THREE.Object3D()
    const step = (_: number, dt: number) => {
      who.forEach((w, i) => {
        // la capătul aleii se întorc
        w.at += w.speed * dt
        if (w.at < 0 || w.at > w.walk.length) { w.speed *= -1; w.at = THREE.MathUtils.clamp(w.at, 0, w.walk.length) }
        const { line } = w.walk
        let left = w.at
        let n = 1
        for (; n < line.length - 1; n++) {
          const d = line[n].distanceTo(line[n - 1])
          if (left < d) break
          left -= d
        }
        const [a, b] = [line[n - 1], line[n]]
        const d = a.distanceTo(b) || 1
        const t = Math.min(1, left / d)
        const [dx, dz] = [(b.x - a.x) / d, (b.y - a.y) / d]
        m.position.set(a.x + (b.x - a.x) * t - dz * w.side * 0.5, 0.3, a.y + (b.y - a.y) * t + dx * w.side * 0.5)
        const to = Math.atan2(dx, dz) + (w.speed < 0 ? Math.PI : 0)
        const turn = Math.atan2(Math.sin(to - w.ry), Math.cos(to - w.ry))
        w.ry += dt ? turn * Math.min(1, dt * 7) : turn
        m.rotation.y = w.ry
        m.updateMatrix()
        list[i].matrix.copy(m.matrix)
      })
      people.sort(this.camera, true)
    }
    step(0, 0)
    this.moving.push(step)
    this.scene.add(people.group)
  }

  /** Cei de la cozi, de pe bănci și din tribune. */
  private addGuests(kit: Kit) {
    const list: Person[] = []
    const fit = new THREE.Matrix4()
    for (const [name, [mood, scale, up]] of Object.entries(CALM)) {
      for (const x of kit.copies.get(name)?.items ?? []) {
        const i = list.length
        list.push({ matrix: x.matrix.clone().multiply(fit.makeScale(scale, scale, scale).setPosition(0, up, 0)), color: name === 'fan' ? x.color : SHIRTS[(i * 5) % SHIRTS.length], mood: mood === MOOD.cheer && i % 3 ? MOOD.dance : mood })
      }
    }
    if (!list.length) return
    const people = new People(this.look!, list, this.reach, this.few ? 40 : 110)
    this.still.push(people)
    this.scene.add(people.group)
  }
}

const doorOf = (s: Spot3D) => new THREE.Vector2(X(s.door?.[0] ?? s.x), Z(s.door?.[1] ?? s.y))
const contains = (poly: THREE.Vector2[], x: number, z: number) => poly.reduce((on, p, i) => {
  const q = poly[(i + 1) % poly.length]
  return p.y > z !== q.y > z && x < ((q.x - p.x) * (z - p.y)) / (q.y - p.y) + p.x ? !on : on
}, false)
/** Marginea unei zone, ca bandă. */
function outline(poly: THREE.Vector2[]) {
  const parts = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length]
    return new THREE.PlaneGeometry(p.distanceTo(q) + 0.8, 0.8).rotateX(-Math.PI / 2).rotateY(-Math.atan2(q.y - p.y, q.x - p.x)).translate((p.x + q.x) / 2, 0, (p.y + q.y) / 2)
  })
  return mergeGeometries(parts)
}
