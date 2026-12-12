// Owner: Onete. Motorul hărții 3D: lumină, cameră, mulțime și animații. Nu știe de React; Map3D.tsx îl pornește și îl oprește.
import * as THREE from 'three'
import { MapControls } from 'three/examples/jsm/controls/MapControls.js'
import type { CrowdLevel } from '../../../api/types'
import type { Point } from '../route'
import { Kit, seeded } from './kit'
import { MODELS, RADIUS, type ModelName } from './models'
import type { PlanetTheme, Spot3D } from './planets'
import { buildGround, HALF, inside, S, waterGeometry, X, Z, type Walk } from './scenery'

/** O zonă cu oameni; `x`, `y`, `size` în procente din desen, ca în GET /zones. */
export interface CrowdSpot { slug: string; x: number; y: number; size: number; level: CrowdLevel }

const FILL: Record<CrowdLevel, number> = { ok: 0.22, busy: 0.5, crowded: 0.8, danger: 1 }
const RING: Record<CrowdLevel, string> = { ok: '#3ddc84', busy: '#ffc53d', crowded: '#ff7a1a', danger: '#ff3b4e' }
/** Unde nu încap oameni într-un loc: [dx, dz, rază]. Restul clădirilor ocupă cam jumătate din raza lor. */
const SOLID: Partial<Record<ModelName, [number, number, number]>> = {
  mainStage: [0, -4, 20], bowl: [0, -15, 17], garden: [0, 0, 0], camping: [0, 0, 0], umbrellas: [0, 0, 0], lanterns: [0, 0, 0], lightsCourt: [0, 0, 3], yoga: [0, 0, 0], terrace: [0, 0, 14], sledding: [0, -3, 17],
}
const SHIRTS = ['#ff7a59', '#5ad8f2', '#ffd84a', '#ff6fae', '#d6ff3d', '#f8fafc', '#a78bfa', '#7ee2a8']

const glowVertex = `
attribute float size; attribute vec3 tint; varying vec3 vTint; uniform float uScale;
void main() { vTint = tint; vec4 p = modelViewMatrix * vec4(position, 1.); gl_PointSize = min(size * uScale / -p.z, 220.); gl_Position = projectionMatrix * p; }`
const glowFragment = `
varying vec3 vTint; uniform float uPower;
void main() { float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 2.6); gl_FragColor = vec4(vTint, a * uPower); }`
const plainVertex = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
/** Ecranele scenelor: valuri și bare care bat în ritm. */
const screenFragment = `
varying vec2 vUv; uniform float uTime; uniform vec3 uA; uniform vec3 uB;
void main() {
  float col = floor(vUv.x * 26.);
  float h = .16 + .7 * abs(sin(col * 1.7 + uTime * 3.1) * sin(col * .55 - uTime * 1.7));
  float gap = step(.16, fract(vUv.x * 26.)) * step(.2, fract(vUv.y * 16.));
  vec3 c = mix(uA, uB, vUv.y) * step(vUv.y, h) * gap * 1.25;
  float wave = sin(vUv.x * 9. + uTime * 1.3 + sin(vUv.y * 6. + uTime)) * .5 + .5;
  c += mix(uB, uA, wave) * .3 + .03;
  gl_FragColor = vec4(c, 1.);
}`
const skyFragment = `varying vec3 vDir; uniform vec3 uTop; uniform vec3 uLow; void main() { gl_FragColor = vec4(mix(uLow, uTop, smoothstep(-.12, .5, normalize(vDir).y)), 1.); }`

export interface SceneOptions {
  theme: PlanetTheme
  spots: Spot3D[]
  night: boolean
  still: boolean
  onPick: (slug: string | null) => void
  /** la fiecare cadru, ca pinii din pagină să urmeze camera */
  onFrame: () => void
}

export class FestivalScene {
  readonly stats = { fps: 0, calls: 0, triangles: 0 }
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(36, 1, 2, 1600)
  private controls: MapControls
  private o: SceneOptions
  private bottom: number
  private time = { value: 0 }
  private power = { value: 1 }
  private scale = { value: 1 }
  private lit = new THREE.MeshLambertMaterial({ vertexColors: true })
  private shiny = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  private sky = { uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() } }
  private hemi = new THREE.HemisphereLight()
  private sun = new THREE.DirectionalLight()
  private stars = new THREE.Group()
  private crowd = new THREE.Group()
  private overlay = new THREE.Group()
  private people: THREE.Material
  private person: THREE.BufferGeometry
  private moving: ((t: number, dt: number) => void)[] = []
  private targets: THREE.Mesh[] = []
  private flight?: { from: THREE.Vector3; to: THREE.Vector3; eye: THREE.Vector3; eyeTo: THREE.Vector3; t: number; time: number }
  private cleanup: (() => void)[] = []
  private visible = true
  private slow = 0
  private ratio: number

  constructor(canvas: HTMLCanvasElement, o: SceneOptions) {
    this.o = o
    this.bottom = Z(o.theme.bottom)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.ratio = Math.min(devicePixelRatio, 1.75)
    const few = matchMedia('(max-width: 640px)').matches

    // ---------- cerul și luminile
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1200, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: this.sky, fragmentShader: skyFragment,
        vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      }),
    )
    dome.renderOrder = -1
    this.sun.castShadow = true
    this.sun.position.set(-110, 150, 70)
    this.sun.shadow.mapSize.setScalar(few ? 1024 : 2048)
    Object.assign(this.sun.shadow.camera, { left: -145, right: 145, top: 115, bottom: -115, near: 10, far: 420 })
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.5
    this.scene.add(dome, this.hemi, this.sun, this.stars, this.crowd, this.overlay)
    this.addSky()

    // ---------- planeta
    const kit = new Kit()
    const walks = buildGround(kit, o.theme, o.spots, few)
    for (const s of o.spots) {
      kit.at(X(s.x), 0, Z(s.y), s.ry ?? 0, s.scale ?? 1, () => MODELS[s.model](kit, o.theme))
      const r = Math.max(3.5, (RADIUS[s.model] ?? 4.5) * (s.scale ?? 1) * 0.8)
      const target = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 9 * (s.scale ?? 1), 10))
      target.position.set(X(s.x), 4, Z(s.y))
      target.updateMatrixWorld()
      target.userData.slug = s.slug
      this.targets.push(target)
    }
    this.scene.add(kit.build(this.lit, this.shiny))
    this.addEffects(kit)
    this.addWater()
    this.addParticles(few)

    // ---------- oamenii
    this.person = personGeometry()
    this.people = new THREE.MeshLambertMaterial({ emissive: '#222', vertexColors: true })
    this.people.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.time
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.y += abs(sin(uTime * 4.2 + instanceMatrix[3].x * 2.3 + instanceMatrix[3].z * 1.7)) * .45;',
      )
    }
    this.addWalkers(walks, few)

    // ---------- camera
    this.controls = new MapControls(this.camera, canvas)
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: 1.38, minDistance: 22, maxDistance: 420, zoomToCursor: true, screenSpacePanning: false })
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

    this.setNight(o.night)
    const timer = new THREE.Timer()
    let frames = 0
    let since = 0
    this.renderer.setAnimationLoop((now) => {
      timer.update(now)
      if (!this.visible) return
      const raw = timer.getDelta()
      const dt = Math.min(raw, 0.05)
      if (!o.still) {
        this.time.value += dt
        this.moving.forEach((f) => f(this.time.value, dt))
      }
      this.travel(dt)
      this.controls.update()
      this.keepInside()
      this.renderer.render(this.scene, this.camera)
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
    this.power.value = night ? 1 : 0.16
    this.hemi.color.set(night ? '#aab4ff' : '#ffffff')
    this.hemi.groundColor.set(night ? '#4a3a5e' : '#b7a58c')
    this.hemi.intensity = night ? 1.5 : 2.1
    this.sun.color.set(night ? '#b9c4ff' : '#fff0d2')
    this.sun.intensity = night ? 1.5 : 3
    this.renderer.toneMappingExposure = night ? 1.12 : 0.95
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
  }

  /** Oamenii din fiecare zonă, după cât de aglomerată e. Fără zone, rămân doar cei care se plimbă. */
  setCrowd(zones: CrowdSpot[], rings: boolean) {
    this.empty(this.crowd)
    const few = matchMedia('(max-width: 640px)').matches
    const spots: { x: number; z: number; ry: number }[] = []
    const rand = seeded(99)
    for (const zone of zones) {
      const [cx, r] = [X(zone.x * 10), zone.size * 10 * S]
      // publicul stă în fața scenei, nu în jurul ei
      const stage = this.o.spots.some((s) => s.slug === zone.slug && s.model === 'mainStage')
      const cz = Z(zone.y * 6.4) + (stage ? 22 : 0)
      const full = Math.round(r * r * (few ? 0.55 : 0.95) * FILL[zone.level])
      for (let i = 0, n = 0; n < full && i < full * 5; i++) {
        const a = rand() * Math.PI * 2
        const d = Math.sqrt(rand()) * r
        const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.9]
        if (this.solid(x, z)) continue
        spots.push({ x, z, ry: rand() * 6 })
        n++
      }
      if (rings) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(r * 0.94, r, 48).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: RING[zone.level], transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }),
        )
        const fill = new THREE.Mesh(new THREE.CircleGeometry(r * 0.94, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: RING[zone.level], transparent: true, opacity: 0.24, depthWrite: false }))
        ring.position.set(cx, 0.75, cz)
        fill.position.set(cx, 0.7, cz)
        this.crowd.add(ring, fill)
      }
    }
    if (!spots.length) return
    const mesh = new THREE.InstancedMesh(this.person, this.people, spots.length)
    const m = new THREE.Object3D()
    spots.forEach((s, i) => {
      m.position.set(s.x, 0.2, s.z)
      m.rotation.y = s.ry
      m.scale.setScalar(0.9 + (i % 5) * 0.07)
      m.updateMatrix()
      mesh.setMatrixAt(i, m.matrix)
      mesh.setColorAt(i, new THREE.Color(SHIRTS[i % SHIRTS.length]))
    })
    this.crowd.add(mesh)
  }

  /** Locul ales: inel pe jos. Ruta: un tub luminos, cu săgeata timpului spre destinație. */
  setFocus(spot: Spot3D | undefined, line?: Point[]) {
    this.empty(this.overlay)
    if (spot) {
      const r = (RADIUS[spot.model] ?? 5) * (spot.scale ?? 1) + 1
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.9, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d6ff3d', transparent: true, depthWrite: false, toneMapped: false }))
      ring.position.set(X(spot.x), 0.8, Z(spot.y))
      this.overlay.add(ring)
    }
    if (line && line.length > 1) {
      const curve = new THREE.CatmullRomCurve3(line.map(([x, y]) => new THREE.Vector3(X(x), 1.3, Z(y))), false, 'centripetal')
      const length = curve.getLength()
      const material = new THREE.ShaderMaterial({
        vertexShader: plainVertex, uniforms: { uTime: this.time, uLength: { value: length } },
        fragmentShader: 'varying vec2 vUv; uniform float uTime; uniform float uLength; void main() { float d = fract(vUv.x * uLength / 5. - uTime * 1.4); gl_FragColor = vec4(mix(vec3(.5,.72,.06), vec3(.95,1.,.6), smoothstep(.45,.6,d)), 1.); }',
      })
      this.overlay.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.ceil(length * 1.5), 0.6, 7), material))
    }
  }

  flyTo(spot: Spot3D) {
    const r = (RADIUS[spot.model] ?? 5) * (spot.scale ?? 1)
    const target = new THREE.Vector3(X(spot.x), 2, Z(spot.y))
    const away = this.camera.position.clone().sub(this.controls.target).setY(0).normalize()
    this.fly(target, target.clone().addScaledVector(away, 32 + r * 2).setY(21 + r * 1.3), 1.4)
  }
  /** Tot drumul în cadru, de la plecare la destinație. */
  flyToRoute(line: Point[]) {
    const box = new THREE.Box3().setFromPoints(line.map(([x, y]) => new THREE.Vector3(X(x), 0, Z(y))))
    const target = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const far = Math.max(70, size.x * 2 / Math.min(1.6, this.camera.aspect) + 30, size.z * 2.2 + 40)
    this.fly(target, target.clone().add(new THREE.Vector3(0, 0.7, 0.72).setLength(Math.min(far, 400))), 1.4)
  }
  flyHome() {
    const { target, eye } = this.home()
    this.fly(target, eye, 1.4)
  }
  zoom(by: number) {
    const { target } = this.controls
    const eye = this.camera.position.clone().sub(target)
    this.fly(target.clone(), eye.setLength(THREE.MathUtils.clamp(eye.length() * by, 24, 400)).add(target), 0.4)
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
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement
    out.x = ((p.x + 1) / 2) * w
    out.y = ((1 - p.y) / 2) * h
    out.on = p.z < 1 && out.x > -20 && out.x < w + 20 && out.y > 0 && out.y < h + 40
  }
  private scratch = new THREE.Vector3()

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.cleanup.forEach((f) => f())
    this.controls.dispose()
    this.empty(this.scene)
    this.person.dispose()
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
      if (x.geometry !== this.person) x.geometry.dispose()
      if (x.material !== this.people) (x.material as THREE.Material).dispose()
      if (x instanceof THREE.InstancedMesh) x.dispose()
    })
    group.clear()
  }

  private home() {
    const target = new THREE.Vector3(0, 0, (Z(-20) + this.bottom) / 2 + 2)
    // pe telefon nu încape toată insula: pornim mai aproape, iar omul o plimbă cu degetul
    const wide = this.camera.aspect > 1 ? 418 / Math.min(1.7, this.camera.aspect) : 265
    return { target, eye: target.clone().add(new THREE.Vector3(0, 0.6, 0.8).setLength(wide)) }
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
    const x = THREE.MathUtils.clamp(t.x, -HALF, HALF)
    const z = THREE.MathUtils.clamp(t.z, Z(0), this.bottom)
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
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.scale.value = (h * this.ratio) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / 2
  }
  /** Pe un telefon slab scădem rezoluția, nu cadrele. */
  private adapt() {
    this.slow = this.stats.fps < 32 ? this.slow + 1 : 0
    if (this.slow < 3 || this.ratio <= 0.8) return
    this.ratio = Math.max(0.8, this.ratio * 0.8)
    this.slow = 0
    this.resize()
  }

  private solid(x: number, z: number) {
    const t = this.o.theme
    if (!inside(x, z, this.bottom, 2) || (t.water && z > Z(t.water.shore(x / S + 500)) - 1.5)) return true
    return this.o.spots.some((s) => {
      const k = s.scale ?? 1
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

    const screen = new THREE.ShaderMaterial({ vertexShader: plainVertex, fragmentShader: screenFragment, uniforms: { uTime: this.time, uA: { value: new THREE.Color(this.o.theme.accent) }, uB: { value: new THREE.Color(this.o.theme.accent2) } }, side: THREE.DoubleSide })
    for (const s of kit.screens) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), screen)
      mesh.applyMatrix4(s.matrix)
      this.scene.add(mesh)
    }

    for (const b of kit.beams) {
      const cone = new THREE.ConeGeometry(b.length * 0.1, b.length, 14, 1, true).rotateX(Math.PI).translate(0, b.length / 2, 0)
      const mesh = new THREE.Mesh(cone, new THREE.ShaderMaterial({
        vertexShader: plainVertex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uTint: { value: new THREE.Color(b.color) }, uPower: this.power },
        fragmentShader: 'varying vec2 vUv; uniform vec3 uTint; uniform float uPower; void main() { gl_FragColor = vec4(uTint, pow(vUv.y, 1.6) * .34 * uPower); }',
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
      this.moving.push((_, dt) => (wheel.rotation.z += dt * w.speed))
      this.scene.add(pivot)
    }
  }

  private addWater() {
    const g = waterGeometry(this.o.theme)
    if (!g) return
    const material = new THREE.MeshPhongMaterial({ color: this.o.theme.water!.color, specular: '#9fdcff', shininess: 60, flatShading: true, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.time
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n if (position.y > -2.) transformed.y += sin(position.x * .16 + uTime * 1.1) * .28 + sin(position.z * .34 - uTime * 1.5 + position.x * .05) * .3;',
      )
    }
    const mesh = new THREE.Mesh(g, material)
    mesh.receiveShadow = true
    this.scene.add(mesh)
  }

  private addParticles(few: boolean) {
    const p = this.o.theme.particles
    if (!p || this.o.still) return
    const rand = seeded(21)
    const count = few ? p.count / 2 : p.count
    const at: number[] = []
    for (let i = 0; i < count; i++) at.push((rand() - 0.5) * HALF * 2, rand() * 60, Z(0) + rand() * (this.bottom - Z(0)))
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
      Array.from({ length: Math.round((walk.length / total) * (few ? 70 : 150)) }, () => ({ walk, at: rand() * walk.length, speed: (1.3 + rand() * 1.6) * (rand() > 0.5 ? 1 : -1), side: (rand() - 0.5) * 2.6 })),
    )
    const mesh = new THREE.InstancedMesh(this.person, this.people, who.length)
    mesh.frustumCulled = false
    who.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(SHIRTS[(i * 3) % SHIRTS.length])))
    const m = new THREE.Object3D()
    const step = (_: number, dt: number) => {
      who.forEach((w, i) => {
        w.at = (w.at + w.speed * dt + w.walk.length) % w.walk.length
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
        m.rotation.y = Math.atan2(dx, dz)
        m.updateMatrix()
        mesh.setMatrixAt(i, m.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
    step(0, 0)
    this.moving.push(step)
    this.scene.add(mesh)
  }
}

/** Un om: tricou colorat (culoarea vine din instanță) și cap. */
function personGeometry() {
  const kit = new Kit()
  kit.cyl(0.24, 0.42, 1.25, '#ffffff', 0, 0, 0, 5)
  kit.ball(0.32, '#ffe0c2', 0, 1.6, 0, 0)
  const mesh = kit.build(new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()).children[0] as THREE.Mesh
  return mesh.geometry
}
