// Owner: Onete. Trusa de construit: forme simple, colorate pe vârfuri, lipite la final în două mesh-uri (mat și luminos).
// Așa o planetă întreagă se desenează în câteva draw call-uri, oricâte clădiri are.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Hex = string
interface Opts {
  /** rotația în jurul verticalei, radiani */
  ry?: number
  rx?: number
  rz?: number
  /** strălucește noaptea: nu ține cont de lumină */
  glow?: boolean
}

export class Kit {
  private lit: THREE.BufferGeometry[] = []
  private shiny: THREE.BufferGeometry[] = []
  private base = new THREE.Matrix4()
  /** becuri: punct, culoare, mărime */
  lights: { at: THREE.Vector3; color: Hex; size: number }[] = []
  /** reflectoarele scenelor */
  beams: { matrix: THREE.Matrix4; color: Hex; length: number; phase: number }[] = []
  /** ecranele LED animate */
  screens: { matrix: THREE.Matrix4; w: number; h: number }[] = []
  /** firme cu text: se desenează toate într-o singură textură */
  signs: { matrix: THREE.Matrix4; w: number; h: number; text: string; back: Hex; ink: Hex }[] = []
  /** cabine care merg pe cablu, dus-întors */
  riders: { from: THREE.Vector3; to: THREE.Vector3; speed: number; color: Hex }[] = []
  /** părți care se învârt în jurul axei Z locale */
  wheels: { matrix: THREE.Matrix4; kit: Kit; speed: number; axis: 'x' | 'y' | 'z'; swing: number }[] = []

  /** Tot ce se adaugă în `draw` e mutat la (x, y, z), rotit și scalat. */
  at(x: number, y: number, z: number, ry: number, scale: number, draw: () => void) {
    const before = this.base.clone()
    this.base.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(scale, scale, scale)))
    draw()
    this.base = before
  }

  geo(source: THREE.BufferGeometry, color: Hex, x = 0, y = 0, z = 0, { ry = 0, rx = 0, rz = 0, glow }: Opts = {}) {
    const g = source.index ? source.toNonIndexed() : source
    g.deleteAttribute('uv')
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z).premultiply(this.base))
    g.computeVertexNormals() // fețe plate, aspect low-poly
    const c = new THREE.Color(color)
    const n = g.attributes.position.count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    ;(glow ? this.shiny : this.lit).push(g)
  }

  /** `y` e mereu baza formei, nu centrul */
  box(w: number, h: number, d: number, color: Hex, x = 0, y = 0, z = 0, o?: Opts) {
    this.geo(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, o)
  }
  cyl(top: number, bottom: number, h: number, color: Hex, x = 0, y = 0, z = 0, seg = 8, o?: Opts) {
    this.geo(new THREE.CylinderGeometry(top, bottom, h, seg), color, x, y + h / 2, z, o)
  }
  ball(r: number, color: Hex, x = 0, y = 0, z = 0, detail = 1, o?: Opts) {
    this.geo(new THREE.IcosahedronGeometry(r, detail), color, x, y, z, o)
  }
  dome(r: number, color: Hex, x = 0, y = 0, z = 0, flat = 1, seg = 14) {
    const g = new THREE.SphereGeometry(r, seg, 5, 0, Math.PI * 2, 0, Math.PI / 2)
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
    this.geo(new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2), color, x, y, z, o)
  }

  light(x: number, y: number, z: number, color: Hex, size = 4) {
    this.lights.push({ at: new THREE.Vector3(x, y, z).applyMatrix4(this.base), color, size })
  }
  beam(x: number, y: number, z: number, color: Hex, length = 26, phase = 0) {
    this.beams.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().setPosition(x, y, z)), color, length, phase })
  }
  screen(w: number, h: number, x: number, y: number, z: number, ry = 0) {
    this.screens.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y + h / 2, z)), w, h })
  }
  sign(text: string, w: number, h: number, x: number, y: number, z: number, back: Hex, ink: Hex = '#ffffff', ry = 0) {
    this.signs.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y + h / 2, z)), w, h, text, back, ink })
  }
  rider(from: [number, number, number], to: [number, number, number], speed: number, color: Hex) {
    this.riders.push({ from: new THREE.Vector3(...from).applyMatrix4(this.base), to: new THREE.Vector3(...to).applyMatrix4(this.base), speed, color })
  }
  /** `swing`: se leagănă până la unghiul ăsta, în loc să se învârtă. */
  wheel(x: number, y: number, z: number, speed: number, draw: (k: Kit) => void, axis: 'x' | 'y' | 'z' = 'z', swing = 0) {
    const kit = new Kit()
    draw(kit)
    this.wheels.push({ matrix: this.base.clone().multiply(new THREE.Matrix4().setPosition(x, y, z)), kit, speed, axis, swing })
  }

  /** Lipește tot. După asta trusa e goală. */
  build(lit: THREE.Material, shiny: THREE.Material) {
    const group = new THREE.Group()
    for (const [list, material] of [[this.lit, lit], [this.shiny, shiny]] as const) {
      if (!list.length) continue
      const mesh = new THREE.Mesh(mergeGeometries(list), material)
      list.forEach((g) => g.dispose())
      mesh.castShadow = mesh.receiveShadow = material === lit
      group.add(mesh)
    }
    this.lit = []
    this.shiny = []
    return group
  }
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
