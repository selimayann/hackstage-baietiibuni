// Owner: Onete. Trusa de construit: forme simple, colorate pe vârfuri, lipite la final în două mesh-uri (mat și luminos).
// Așa o planetă întreagă se desenează în câteva draw call-uri, oricâte clădiri are.
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PlanetLook } from '../../../api/types'

export type Hex = string
interface Opts {
  /** rotația în jurul verticalei, radiani */
  ry?: number
  rx?: number
  rz?: number
  /** strălucește noaptea: nu ține cont de lumină */
  glow?: boolean
  /** din ce e făcut; textura o desenează materialul (material.ts) */
  kind?: Surface
}
/** Suprafețele pe care le știe materialul. */
export const SURFACES = { plain: 0, grass: 1, paving: 2, wood: 3, asphalt: 4, sand: 5, leaf: 6, metal: 7, gloss: 8, house: 9 } as const
export type Role = 'singer' | 'dancer' | 'guitar' | 'dj'
export type Surface = keyof typeof SURFACES

export class Kit {
  private lit: THREE.BufferGeometry[] = []
  private shiny: THREE.BufferGeometry[] = []
  private base = new THREE.Matrix4()
  /** becuri: punct, culoare, mărime */
  lights: { at: THREE.Vector3; color: Hex; size: number }[] = []
  /** reflectoarele scenelor */
  beams: { matrix: THREE.Matrix4; color: Hex; length: number; phase: number; width: number }[] = []
  /** ecranele LED animate */
  screens: { matrix: THREE.Matrix4; w: number; h: number; show?: string[] }[] = []
  /** siglele partenerilor, din atlas */
  logos: { matrix: THREE.Matrix4; size: number; slug: string }[] = []
  /** lumini adevărate, doar lângă scene: costă pe fiecare pixel */
  lamps: { at: THREE.Vector3; color: Hex; power: number; reach: number }[] = []
  /** planetele din Muzeul Planetelor */
  planets: { at: THREE.Vector3; r: number; color: Hex; look: PlanetLook; ring: boolean; moons: number; seed: number }[] = []
  fireworks: THREE.Vector3[] = []
  /** același obiect de multe ori (copaci, mașini): se desenează dintr-o dată */
  copies = new Map<string, { draw: (k: Kit) => void; items: { matrix: THREE.Matrix4; color: Hex }[] }>()
  /** firme cu text: se desenează toate într-o singură textură */
  signs: { matrix: THREE.Matrix4; w: number; h: number; text: string; back: Hex; ink: Hex }[] = []
  /** ce merge în linie dreaptă: oamenii pe tiroliană (mereu în jos) sau trenul și bărcile (dus-întors, cu pauză) */
  riders: { from: THREE.Vector3; to: THREE.Vector3; speed: number; shuttle: boolean; draw: (k: Kit) => void }[] = []
  /** părți care se învârt în jurul axei Z locale */
  wheels: { matrix: THREE.Matrix4; kit: Kit; speed: number; axis: 'x' | 'y' | 'z'; swing: number }[] = []

  /** Tot ce se adaugă în `draw` e mutat la (x, y, z), rotit și scalat. */
  at(x: number, y: number, z: number, ry: number, scale: number, draw: () => void) {
    const before = this.base.clone()
    this.base.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(scale, scale, scale)))
    draw()
    this.base = before
  }

  /** scara la care se desenează acum: lumina unei scene mici trebuie să fie și ea mică */
  get size() { return this.base.getMaxScaleOnAxis() }

  geo(source: THREE.BufferGeometry, color: Hex, x = 0, y = 0, z = 0, { ry = 0, rx = 0, rz = 0, glow, kind }: Opts = {}) {
    const g = source
    g.deleteAttribute('uv')
    g.clearGroups()
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z).premultiply(this.base))
    if (!g.attributes.normal) g.computeVertexNormals()
    const c = new THREE.Color(color)
    const n = g.attributes.position.count
    // index și numere mici: harta întreagă ocupă de câteva ori mai puțină memorie pe telefon
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i))
    const colors = new Uint16Array(n * 3)
    for (let i = 0; i < n; i++) colors.set([c.r * 65535, c.g * 65535, c.b * 65535], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3, true))
    const normal = g.attributes.normal
    const normals = new Int8Array(n * 4)
    for (let i = 0; i < n; i++) normals.set([normal.getX(i) * 127, normal.getY(i) * 127, normal.getZ(i) * 127], i * 4)
    g.setAttribute('normal', new THREE.BufferAttribute(normals, 4, true))
    g.setAttribute('kind', new THREE.BufferAttribute(new Uint8Array(n).fill(SURFACES[kind ?? this.surface]), 1))
    ;(glow ? this.shiny : this.lit).push(g)
  }

  /** vezi World.brand */
  brand?: { logo: string; keep: string[]; acts: string[]; stands: Hex[] }
  private surface: Surface = 'plain'
  /** pe telefon: mai puține fețe la formele rotunde */
  lite = false
  /** artiștii de pe scene, pe roluri */
  cast = new Map<Role, { matrix: THREE.Matrix4; color: Hex }[]>()
  performer(role: Role, x: number, y: number, z: number, scale: number, color: Hex, ry = 0) {
    const m = this.base.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(scale, scale, scale)))
    this.cast.set(role, [...(this.cast.get(role) ?? []), { matrix: m, color }])
  }
  /** Tot ce se adaugă în `draw` e din materialul ăsta. */
  as(kind: Surface, draw: () => void) {
    const before = this.surface
    this.surface = kind
    draw()
    this.surface = before
  }
  copy(name: string, color: Hex, draw: (k: Kit) => void) {
    const c = this.copies.get(name) ?? { draw, items: [] }
    c.items.push({ matrix: this.base.clone(), color })
    this.copies.set(name, c)
  }

  /** Cutie cu muchii rotunjite, pentru ce se vede de aproape. */
  rbox(w: number, h: number, d: number, color: Hex, x = 0, y = 0, z = 0, r = 0.3, o?: Opts) {
    this.geo(this.lite && Math.max(w, h, d) < 5 ? new THREE.BoxGeometry(w, h, d) : softBox(w, h, d, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), color, x, y + h / 2, z, o)
  }
  /** Dreptunghi pe jos: marcaje, pete de culoare. */
  strip(w: number, d: number, color: Hex, x: number, y: number, z: number, o?: Opts) {
    this.geo(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), color, x, y, z, o)
  }
  /** Bară rotundă între două puncte. */
  bar(a: [number, number, number], b: [number, number, number], r: number, color: Hex, o?: Opts) {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
    const g = new THREE.CylinderGeometry(r, r, p.distanceTo(q), this.lite ? 4 : 6, 1, true)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()))
    this.geo(g, color, ...p.add(q).multiplyScalar(0.5).toArray(), o)
  }

  /** `y` e mereu baza formei, nu centrul */
  box(w: number, h: number, d: number, color: Hex, x = 0, y = 0, z = 0, o?: Opts) {
    this.geo(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o)
  }
  cyl(top: number, bottom: number, h: number, color: Hex, x = 0, y = 0, z = 0, seg = 12, o?: Opts) {
    const g = new THREE.CylinderGeometry(top, bottom, h, this.lite && seg > 8 ? Math.ceil(seg * 0.6) : seg)
    if (seg < 6) g.deleteAttribute('normal') // prismele și piramidele rămân cu fețe drepte
    this.geo(seg < 6 ? g.toNonIndexed() : g, color, x, y + h / 2, z, o)
  }
  ball(r: number, color: Hex, x = 0, y = 0, z = 0, detail = 1, o?: Opts) {
    this.geo(new THREE.SphereGeometry(r, ...((this.lite ? [[5, 4], [9, 6], [18, 12]] : [[7, 5], [14, 9], [28, 18]])[detail] as [number, number])), color, x, y, z, o)
  }
  dome(r: number, color: Hex, x = 0, y = 0, z = 0, flat = 1, seg = 22) {
    const g = new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    g.scale(1, flat, 1)
    this.geo(g, color, x, y, z)
  }
  /** Formă plată pe pământ, din puncte [x, z]. */
  flat(points: [number, number][], color: Hex, y: number, height = 0, o?: Opts) {
    const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))
    const g = height ? new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false }) : new THREE.ShapeGeometry(s)
    g.rotateX(-Math.PI / 2)
    this.geo(g, color, 0, y, 0, o)
  }
  disc(r: number, color: Hex, x: number, y: number, z: number, o?: Opts) {
    this.geo(new THREE.CircleGeometry(r, 44).rotateX(-Math.PI / 2), color, x, y, z, o)
  }

  light(x: number, y: number, z: number, color: Hex, size = 4) {
    this.lights.push({ at: new THREE.Vector3(x, y, z).applyMatrix4(this.base), color, size })
  }
  beam(x: number, y: number, z: number, color: Hex, length = 26, phase = 0, width = 0.1) {
    this.beams.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().setPosition(x, y, z)), color, length, phase, width })
  }
  screen(w: number, h: number, x: number, y: number, z: number, ry = 0, show?: string[]) {
    this.screens.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y + h / 2, z)), w, h, show: show && (this.brand?.acts ?? show) })
  }
  lamp(x: number, y: number, z: number, color: Hex, power: number, reach: number) {
    this.lamps.push({ at: new THREE.Vector3(x, y, z).applyMatrix4(this.base), color, power, reach })
  }
  firework(x: number, y: number, z: number) {
    this.fireworks.push(new THREE.Vector3(x, y, z).applyMatrix4(this.base))
  }
  planet(r: number, x: number, y: number, z: number, p: { color: Hex; look: PlanetLook; ring: boolean; moons: number; seed: number }) {
    this.planets.push({ ...p, at: new THREE.Vector3(x, y, z).applyMatrix4(this.base), r: r * this.base.getMaxScaleOnAxis() })
  }
  logo(slug: string, size: number, x: number, y: number, z: number, ry = 0) {
    this.logos.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y + size / 2, z)), size, slug: this.brand && !this.brand.keep.includes(slug) ? this.brand.logo : slug })
  }
  sign(text: string, w: number, h: number, x: number, y: number, z: number, back: Hex, ink: Hex = '#ffffff', ry = 0) {
    this.signs.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y + h / 2, z)), w, h, text, back, ink })
  }
  rider(from: [number, number, number], to: [number, number, number], speed: number, draw: (k: Kit) => void, shuttle = false) {
    this.riders.push({ from: new THREE.Vector3(...from).applyMatrix4(this.base), to: new THREE.Vector3(...to).applyMatrix4(this.base), speed, draw, shuttle })
  }
  /** `swing`: se leagănă până la unghiul ăsta, în loc să se învârtă. */
  wheel(x: number, y: number, z: number, speed: number, draw: (k: Kit) => void, axis: 'x' | 'y' | 'z' = 'z', swing = 0) {
    const kit = new Kit()
    kit.lite = this.lite
    draw(kit)
    this.wheels.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().setPosition(x, y, z)), kit, speed, axis, swing })
  }

  /** Lipește tot. După asta trusa e goală. Cu `cell`, bucățile se grupează pe pătrate de latura asta: ce nu e în cadru nu se mai desenează. */
  build(lit: THREE.Material, shiny: THREE.Material, cell = 0) {
    const work = this.parts(lit, shiny, cell)
    for (;;) { const step = work.next(); if (step.done) return step.value }
  }
  /** La fel, dar cu pauze: telefonul poate răspunde între ele. */
  *parts(lit: THREE.Material, shiny: THREE.Material, cell = 0): Generator<void, THREE.Group> {
    const group = new THREE.Group()
    for (const [list, material] of [[this.lit, lit], [this.shiny, shiny]] as const) {
      const cells = new Map<string, THREE.BufferGeometry[]>()
      let n = 0
      for (const g of list.reverse()) { // ce e deasupra se desenează întâi, iar ce e acoperit nu mai costă
        let key = ''
        if (cell) {
          g.computeBoundingSphere()
          const { center, radius } = g.boundingSphere!
          if (radius < cell * 0.6) key = `${Math.floor(center.x / cell)},${Math.floor(center.z / cell)}`
        }
        const same = cells.get(key)
        if (same) same.push(g)
        else cells.set(key, [g])
        if (n++ % 100 === 0) yield
      }
      for (const [key, some] of cells) {
        const mesh = new THREE.Mesh(mergeGeometries(some), material)
        some.forEach((g) => g.dispose())
        mesh.castShadow = mesh.receiveShadow = material === lit
        mesh.renderOrder = key || !cell ? 0 : 1 // terenul, după clădiri
        group.add(mesh)
        yield
      }
    }
    this.lit = []
    this.shiny = []
    return group
  }
}

/** Cutie cu muchii moi din 24 de vârfuri: fețele sunt trase spre interior, iar lumina trece lin peste teșitura dintre ele. */
function softBox(w: number, h: number, d: number, r: number) {
  const half = [w / 2, h / 2, d / 2]
  const at: number[] = []
  const normal: number[] = []
  const index: number[] = []
  // vârful colțului c (biți: x, y, z) de pe fața axei a
  const id = (c: number, a: number) => c * 3 + a
  const sign = (c: number, a: number) => (c & (1 << a) ? 1 : -1)
  for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) for (let i = 0; i < 3; i++) {
    at.push(sign(c, i) * (half[i] - (i === a ? 0 : r)))
    normal.push(i === a ? sign(c, i) : 0)
  }
  const tri = (p: number, q: number, s: number) => {
    const v = (k: number) => new THREE.Vector3(at[k * 3], at[k * 3 + 1], at[k * 3 + 2])
    const [x, y, z] = [v(p), v(q), v(s)]
    const out = y.clone().sub(x).cross(z.clone().sub(x)).dot(x.clone().add(y).add(z)) > 0
    index.push(p, ...(out ? [q, s] : [s, q]))
  }
  const quad = (p: number, q: number, s: number, t: number) => { tri(p, q, s); tri(q, t, s) }
  for (let a = 0; a < 3; a++) {
    const [b, c] = [(a + 1) % 3, (a + 2) % 3]
    for (const side of [0, 1 << a]) quad(id(side, a), id(side | (1 << b), a), id(side | (1 << c), a), id(side | (1 << b) | (1 << c), a))
    // teșiturile de-a lungul axei a, între fețele b și c
    for (const e of [0, 1 << b, 1 << c, (1 << b) | (1 << c)]) quad(id(e, b), id(e, c), id(e | (1 << a), b), id(e | (1 << a), c))
  }
  for (let c = 0; c < 8; c++) tri(id(c, 0), id(c, 1), id(c, 2))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setIndex(index)
  return g
}

/** Sferă moale cu 42 de vârfuri în loc de 240, pentru frunze și tufe. */
export function softBall(r: number) {
  const g = new THREE.IcosahedronGeometry(r, 1)
  g.deleteAttribute('uv')
  return mergeVertices(g, 1e-3)
}

/** Numere „la întâmplare”, dar aceleași la fiecare deschidere. */
export function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
