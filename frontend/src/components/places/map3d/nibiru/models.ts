// Owner: Onete. Reperele NIBIRU, desenate de noi din forme simple după planul real al locului. Fără sigle: firmele sunt text.
import * as THREE from 'three'
import type { Hex, Kit } from '../kit'
import type { Look, Model } from '../models'

const DARK = '#191527'
const STEEL = '#6a6f8c'
const PINK = '#ff4fa3'
const VIOLET = '#7c3aed'
const GOLD = '#ffc53d'
const WHITE = '#f6f3fa'
const WOOD = '#9a6a3c'

const ring = (k: Kit, r: number, tube: number, color: Hex, x: number, y: number, z: number, glow = true, seg = 40) => k.geo(new THREE.TorusGeometry(r, tube, 6, seg), color, x, y, z, { glow })
const truss = (k: Kit, x: number, z: number, h: number, w = 1.3) => {
  for (const a of [-w / 2, w / 2]) for (const b of [-w / 2, w / 2]) k.box(0.22, h, 0.22, STEEL, x + a, 0, z + b)
  for (let y = 1; y < h; y += 1.8) { k.box(w, 0.16, 0.16, STEEL, x, y, z + w / 2); k.box(w, 0.16, 0.16, STEEL, x, y, z - w / 2) }
}
/** Dom geodezic. */
const geodesic = (k: Kit, r: number, color: Hex, line: Hex, x = 0, z = 0) => {
  const g = new THREE.IcosahedronGeometry(r, 2)
  g.scale(1, 0.86, 1)
  k.geo(g, color, x, r * 0.18, z)
  const edges = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(r * 1.01, 1)).attributes.position
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < edges.count; i += 2) {
    a.fromBufferAttribute(edges, i); b.fromBufferAttribute(edges, i + 1)
    if (a.y < -0.1 && b.y < -0.1) continue
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const tube = new THREE.CylinderGeometry(0.1, 0.1, a.distanceTo(b), 4)
    tube.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
    k.geo(tube, line, x + mid.x, r * 0.18 + mid.y * 0.86, z + mid.z)
  }
}

/** NIBIRU Arena: scena lată cât piața, cu inelul LED în mijloc și aripile deschise spre public. */
const arena: Model = (k) => {
  k.box(44, 2.2, 13, DARK)
  k.box(44.2, 0.4, 0.3, GOLD, 0, 1.7, 6.6, { glow: true })
  k.box(46, 19, 1.4, DARK, 0, 1, -6.2)
  // acoperișul arcuit
  for (let i = -5; i <= 5; i++) {
    const y = 19.5 + Math.cos((i / 5.6) * Math.PI / 2) * 4.6
    k.box(4.3, 1.1, 14, i % 2 ? '#2a2140' : DARK, i * 4.1, y, 0, { rz: -i * 0.06 })
    k.box(4.2, 0.35, 0.3, i % 2 ? PINK : GOLD, i * 4.1, y + 0.3, 7.1, { rz: -i * 0.06, glow: true })
  }
  for (const s of [-1, 1]) for (const z of [-5, 5.6]) truss(k, s * 21.5, z, 20, 1.6)
  // inelul cu planeta
  ring(k, 7.2, 0.55, GOLD, 0, 12, -5)
  ring(k, 5.9, 0.28, PINK, 0, 12, -4.9)
  k.geo(new THREE.CircleGeometry(5.6, 40), '#2b1650', 0, 12, -5.3)
  k.ball(3, VIOLET, 0, 12, -4, 2, { glow: true })
  k.geo(new THREE.TorusGeometry(4.6, 0.22, 4, 40).rotateX(1.25), GOLD, 0, 12, -4, { rz: 0.35, glow: true })
  for (const s of [-1, 1]) {
    k.screen(11, 12, s * 14.6, 5, -5.3)
    // treptele aurii din scenă
    for (let i = 0; i < 4; i++) k.box(5 - i, 0.7, 1, GOLD, s * (10 + i * 1.6), 2.2 + i * 1.1, -2.4 - i * 0.5)
    // aripile
    k.at(s * 31, 0, 2.6, -s * 0.36, 1, () => {
      k.box(20, 14, 1.6, DARK, 0, 1)
      k.screen(17, 9, 0, 4, 1)
      k.box(20.2, 0.45, 0.3, PINK, 0, 14.6, 1, { glow: true })
      for (const x of [-9, 9]) truss(k, x, -0.4, 17)
      k.light(0, 8, 3, PINK, 26)
    })
    for (let i = 0; i < 6; i++) k.box(2.1, 1.5, 2.1, i % 2 ? '#2b2544' : DARK, s * 23.8, 7 + i * 1.65, 6.8 - i * 0.14)
  }
  k.sign('NIBIRU ARENA', 25, 3.4, 0, 26, 7, DARK, '#ffffff')
  k.sign('NIBIRU ARENA', 25, 3.4, 0, 14, -7.1, DARK, '#ffffff', Math.PI)
  k.box(27, 4.2, 0.6, DARK, 0, 25.6, 6.5)
  k.box(3.6, 1.8, 11, DARK, 0, 0, 12)
  k.cyl(3.6, 3.6, 1.8, DARK, 0, 0, 18, 24)
  k.cyl(3.7, 3.7, 0.3, PINK, 0, 1.4, 18, 24, { glow: true })
  ;[-18, -12, -6, 0, 6, 12, 18].forEach((x, i) => { k.beam(x, 20, 6, i % 2 ? PINK : '#9d6bff', 46, i * 1.1); k.light(x, 19, 7.4, i % 2 ? PINK : GOLD, 10) })
  k.light(0, 12, -2, VIOLET, 48)
}

/** Platforma VIP de lângă arenă, pe două niveluri. */
const vip: Model = (k) => {
  k.box(11, 3.4, 14, '#3a1f5c')
  k.box(11.3, 0.3, 14.3, PINK, 0, 3.4, 0, { glow: true })
  k.box(8, 3, 9, '#4b2a73', 0, 3.6, -1.6)
  k.box(8.3, 0.3, 9.3, GOLD, 0, 6.6, -1.6, { glow: true })
  for (const [x, z] of [[-2.4, -3.5], [2.2, -3.5], [-2.4, 0.5], [2.2, 0.5]]) { k.cyl(0.8, 0.8, 0.9, WHITE, x, 6.9, z, 8); k.box(2, 0.7, 0.8, PINK, x, 6.9, z - 1.4) }
  for (const x of [-4, 0, 4]) k.box(2.6, 0.9, 1.2, GOLD, x, 3.7, 5.2)
  k.light(0, 7.6, 0, PINK, 18)
}

/** NIBIRU Central Stage: arcul violet, cu bannere și planeta în vârf. */
const centralStage: Model = (k) => {
  k.box(40, 2, 14, DARK)
  k.box(40.2, 0.35, 0.3, PINK, 0, 1.5, 7.1, { glow: true })
  for (const [r, c] of [[14.5, '#6d7ad0'], [12.6, PINK], [10.9, '#b79bff']] as const) k.geo(new THREE.TorusGeometry(r, 0.95, 6, 26, Math.PI), c, 0, 2, r === 14.5 ? 1.5 : -0.6, { glow: r === 12.6 })
  k.ball(3, VIOLET, 0, 17.4, 2, 2, { glow: true })
  k.geo(new THREE.TorusGeometry(4.5, 0.25, 4, 36).rotateX(1.3), PINK, 0, 17.4, 2, { rz: 0.3, glow: true })
  k.box(21, 12, 0.8, DARK, 0, 2, -5)
  k.screen(19, 10, 0, 3, -4.5)
  for (const s of [-1, 1]) {
    for (const x of [13.6, 18.6]) { k.box(2.4, 17 - (x - 13) * 0.7, 2.4, '#5f6cc0', s * x, 0, 0); k.cyl(0, 1.9, 2.4, '#8ea0ff', s * x, 17 - (x - 13) * 0.7, 0, 4, { ry: Math.PI / 4 }) }
    k.box(2.4, 10, 0.3, PINK, s * 16.1, 3, 1.4, { glow: true })
    k.screen(6, 7, s * 24, 3, 2)
    k.box(7, 9.6, 1, DARK, s * 24, 1.6, 1.2)
    for (const x of [13.6, 18.6]) k.light(s * x, 17, 1, '#b79bff', 12)
  }
  k.sign('CENTRAL STAGE', 17, 2.4, 0, 0, 7.4, DARK)
  for (const x of [-10, -4, 4, 10]) k.beam(x, 13, 3, x % 4 ? PINK : '#8ea0ff', 36, x)
  k.light(0, 8, 2, PINK, 42)
}

/** Berăria NIBIRU: mese lungi, remorci cu bere pe margini și scenă mică. */
const beerGarden: Model = (k) => {
  k.box(27, 0.25, 31, '#8a6038')
  for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) {
    const [x, z] = [c * 4.7 - 9.4, r * 3 - 11.5]
    k.box(3.5, 0.25, 0.95, '#d9a866', x, 1.15, z)
    for (const s of [-1, 1]) k.box(3.5, 0.2, 0.4, '#b5824a', x, 0.7, z + s * 0.95)
  }
  for (let r = 0; r < 5; r++) for (let i = 0; i <= 12; i++) {
    const [x, z] = [i * 2.1 - 12.6, r * 6.4 - 12.8]
    const y = 6 - Math.sin((i % 4) / 4 * Math.PI) * 0.8
    k.ball(0.2, '#ffd98a', x, y, z, 0, { glow: true })
    if (i % 4 === 0) { k.cyl(0.12, 0.15, 6, STEEL, x, 0, z, 5); k.light(x, y, z, '#ffc861', 7) }
  }
  for (const s of [-1, 1]) for (const z of [-9, 2]) { k.box(3, 3.6, 7.4, '#c8202f', s * 15.4, 0.5, z); k.box(0.2, 1.7, 5.6, '#ffe2a6', s * 13.8, 1.7, z, { glow: true }); k.box(3.4, 0.4, 7.8, '#f6f3fa', s * 15.4, 4.1, z) }
  k.box(18, 1.2, 5.4, DARK, 0, 0.2, 15)
  k.box(18, 8, 0.6, DARK, 0, 1.2, 17.4)
  k.screen(15, 5, 0, 2.6, 17, Math.PI)
  k.box(19, 0.7, 6.4, '#c8202f', 0, 9, 15)
  k.sign('BERĂRIA NIBIRU', 18, 2.5, 0, 9.8, 15.2, '#c8202f')
  for (const s of [-1, 1]) truss(k, s * 9.2, 13, 9)
  k.light(0, 5, 13, '#ff8a3d', 28)
}

/** Space Theater: peretele înalt cu ecran și gradenele din fața lui. */
const spaceTheater: Model = (k) => {
  k.cyl(9, 9, 0.6, '#2b2544', -3, 0, 0, 26)
  k.box(2.6, 12, 21, '#c9c7e8', 3.4, 0, 0)
  k.box(2.9, 0.6, 21.4, PINK, 3.4, 12, 0, { glow: true })
  k.screen(18, 9, 4.8, 1.6, 0, Math.PI / 2)
  k.screen(18, 9, 2, 1.6, 0, -Math.PI / 2)
  for (let r = 0; r < 6; r++) for (let i = -5; i <= 5; i++) k.ball(0.45, r % 2 ? '#f6f3fa' : '#b79bff', 8 + r * 1.9, 0.45, i * 1.7, 0)
  k.sign('SPACE THEATER', 14, 1.9, 4.9, 12.4, 0, DARK, '#ffffff', Math.PI / 2)
  k.sign('SPACE THEATER', 12, 1.7, 3.4, 12.6, 10.9, DARK)
  k.light(8, 6, 0, '#8ea0ff', 26)
}

/** The Fool: sala de stand-up, cu intrare în trepte roz. */
const foolHall: Model = (k) => {
  k.box(19, 6, 12.6, WHITE)
  k.geo(new THREE.CylinderGeometry(6.4, 6.4, 19, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.5, 1), '#dcd6ee', 0, 6, 0, { rx: 0 })
  for (let i = 0; i < 4; i++) k.geo(new THREE.TorusGeometry(1.6 + i * 1.1, 0.5, 5, 18, Math.PI), i % 2 ? PINK : VIOLET, 0, 0.1, 6.5 + i * 0.25, { glow: i % 2 === 1 })
  k.box(2, 2.6, 0.3, '#ffd98a', 0, 0, 6.7, { glow: true })
  k.sign('THE FOOL', 11, 2.3, 0, 6.2, 6.5, VIOLET)
  for (const [x, z, c] of [[-12, 2, PINK], [-13.6, 5, GOLD], [-11, 6.4, '#f6f3fa']] as const) k.box(2.4, 0.5, 2.4, c, x, 0.2, z, { ry: x })
  k.light(0, 4, 8, PINK, 18)
}

/** Magazinul Lidl: hala albă cu banda colorată. */
const lidlStore: Model = (k) => {
  k.box(21, 5.2, 16, WHITE)
  k.box(21.3, 1.5, 16.3, '#0050aa', 0, 4.2)
  k.box(21.4, 0.3, 16.4, '#ffe500', 0, 4, 0, { glow: true })
  k.box(13, 2.8, 0.2, '#9fe3ff', -1, 0.4, 8.1, { glow: true })
  k.sign('LIDL', 6.4, 3.4, 0, 5.7, 8.4, '#ffe500', '#0050aa')
  k.light(0, 3, 9, '#9fe3ff', 18)
}

/** Hype Play: domul, toboganele curcubeu și traseele gonflabile. */
const hypePlay: Model = (k) => {
  geodesic(k, 5.2, '#d9d6ea', PINK, -8, -26)
  const colors = [PINK, '#ffc53d', '#5ad8f2', VIOLET, '#ff7a59', '#7ee2a8']
  k.box(16, 6.6, 3, DARK, -3, 0, -16)
  colors.forEach((c, i) => {
    for (let s = 0; s < 9; s++) k.box(1.9, 0.5, 2.2, s % 2 ? c : new THREE.Color(c).multiplyScalar(0.75).getStyle(), i * 2.1 - 8.2, 6 - s * 0.72 + Math.sin(s * 1.4) * 0.45, -13.6 + s * 2)
  })
  k.sign('HYPE PLAY', 15, 2.6, -3, 6.8, -14.4, DARK, '#ffffff')
  k.box(18, 4.6, 11, WHITE, -3, 0, 12)
  k.box(18.4, 0.5, 11.4, PINK, -3, 4.6, 12, { glow: true })
  // traseul gonflabil, pe dreapta
  k.at(15, 0, -2, 0.14, 1, () => {
    k.box(7.4, 1, 40, '#2f5bff')
    for (let i = 0; i < 10; i++) {
      const z = i * 4 - 18
      for (const s of [-1, 1]) k.cyl(0.65, 0.65, 2.7, i % 2 ? '#ffd84a' : PINK, s * 3.3, 0.6, z, 8)
      if (i % 3 === 0) k.geo(new THREE.TorusGeometry(3, 0.55, 6, 12, Math.PI), '#ff7a59', 0, 1, z)
      else if (i % 3 === 1) k.ball(1.3, '#5ad8f2', i % 2 ? -1 : 1, 1.8, z, 1)
      else k.box(6, 1.4, 0.9, '#7ee2a8', 0, 1, z)
    }
  })
  k.light(-3, 5, -8, PINK, 30)
  k.light(15, 4, 0, '#5ad8f2', 24)
}

const umbrellaRink: Model = (k) => {
  k.cyl(8.6, 8.6, 0.3, '#3d66d8', 0, 0, 0, 24)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.18, 0.18, 4.6, STEEL, Math.cos(a) * 7.6, 0, Math.sin(a) * 7.6, 5); k.light(Math.cos(a) * 7.6, 4.4, Math.sin(a) * 7.6, '#dff3ff', 7) }
  k.cyl(0.6, 8.8, 3.2, WHITE, 0, 4.6, 0, 8)
  k.cyl(0.8, 0.8, 0.7, '#5ad8f2', 0, 7.7, 0, 8, { glow: true })
  k.sign('ROLLER RINK', 9, 1.5, 0, 3, 8.5, '#3d66d8')
}

const carousel: Model = (k) => {
  k.cyl(6.4, 6.8, 0.8, VIOLET, 0, 0, 0, 20)
  k.cyl(0.8, 0.8, 7, GOLD, 0, 0.8, 0, 10)
  k.wheel(0, 0.8, 0, 0.5, (w) => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      const [x, z] = [Math.cos(a) * 4.8, Math.sin(a) * 4.8]
      w.cyl(0.09, 0.09, 5, GOLD, x, 0, z, 5)
      w.box(0.7, 0.9, 1.7, i % 2 ? WHITE : PINK, x, 1.1 + (i % 3) * 0.5, z, { ry: -a })
    }
    for (let i = 0; i < 12; i++) w.geo(new THREE.ConeGeometry(6.9, 2.6, 3, 1, false, (i / 12) * Math.PI * 2, Math.PI / 6), i % 2 ? PINK : WHITE, 0, 6.2, 0)
  }, 'y')
  k.light(0, 4, 0, '#ffd98a', 22)
}
const bumperCars: Model = (k) => {
  k.box(16, 0.5, 8.4, '#2b2544')
  for (const x of [-7.6, 7.6]) for (const z of [-3.8, 3.8]) k.box(0.4, 4.4, 0.4, GOLD, x, 0, z)
  k.box(16.6, 0.7, 9, VIOLET, 0, 4.4)
  k.box(16.8, 0.25, 9.2, PINK, 0, 4.5, 0, { glow: true })
  ;[[-5, -1], [-2, 2], [1, -2], [4, 1], [6, -2.4]].forEach(([x, z], i) => k.box(1.5, 0.9, 2, [PINK, '#5ad8f2', GOLD, '#7ee2a8', '#ff7a59'][i], x, 0.5, z, { ry: i * 1.3 }))
  k.sign('MAȘINUȚE', 9, 1.6, 0, 5, 4.7, DARK)
  k.light(0, 3, 0, PINK, 18)
}
const flyTower: Model = (k) => {
  truss(k, 0, 0, 25, 2.2)
  k.cyl(2.4, 3, 1, DARK, 0, 0, 0, 10)
  k.cyl(2.6, 2.6, 1.1, PINK, 0, 17, 0, 12, { glow: true })
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(0.8, 1.4, 0.8, GOLD, Math.cos(a) * 3, 15.8, Math.sin(a) * 3) }
  k.ball(1, GOLD, 0, 26, 0, 1, { glow: true })
  k.light(0, 26, 0, GOLD, 14)
}
const pendulum: Model = (k) => {
  for (const s of [-1, 1]) for (const z of [-1, 1]) k.cyl(0.25, 0.35, 13.4, STEEL, s * 2.6, 0, z * 1.6, 5, { rz: s * 0.4 })
  k.wheel(0, 12.6, 0, 1.2, (w) => {
    w.box(0.5, 10, 0.5, WHITE, 0, -10)
    w.geo(new THREE.TorusGeometry(2.4, 0.5, 6, 18).rotateX(Math.PI / 2), PINK, 0, -10, 0, { glow: true })
    w.box(0.5, 2.4, 0.5, GOLD, 0, 0)
  }, 'z', 1.1)
  k.light(0, 6, 0, PINK, 14)
}
const rides: Model = (k) => {
  k.disc(17, '#453a66', 0, 0.16, 0)
  k.at(0, 0, 2, 0, 0.82, () => carousel(k, {} as Look))
  k.at(-2, 0, -10, 0, 0.78, () => bumperCars(k, {} as Look))
  k.at(14, 0, -5.5, 0, 0.85, () => pendulum(k, {} as Look))
  k.at(11, 0, 5, 0, 0.8, () => flyTower(k, {} as Look))
}

/** Muzeul Planetelor: globuri mari în iarbă, fiecare cu altă scoarță. */
const PLANET_LIST: [x: number, y: number, r: number, color: Hex, band: Hex, ringed?: boolean][] = [
  [275, 748, 34, '#ff9a2e', '#ffcf5a'], [242, 860, 23, '#e9ddc3', '#b9a88a', true], [378, 883, 29, '#7a2b2b', '#a6463c'], [473, 790, 21, '#8ea0ff', '#c9d2ff'],
  [485, 710, 27, '#ff4fa3', '#ff9acb'], [557, 733, 25, '#c98a3a', '#8a5524'], [457, 652, 21, '#8f5340', '#5f3327'], [406, 708, 16, '#a9e0e6', '#f6f3fa'],
  [521, 643, 16, '#ffe07a', '#ffc53d'], [553, 825, 17, '#3b45c9', '#5a7bff'],
]
const museum: Model = (k) => {
  for (const [x, y, size, color, band, ringed] of PLANET_LIST) {
    const r = size * 0.24
    const [cx, cz] = [(x - 415) * 0.24, (y - 760) * 0.24]
    k.cyl(r * 0.45, r * 0.6, 0.8, '#e6e0f0', cx, 0, cz, 12)
    const g = new THREE.SphereGeometry(r, 22, 14)
    k.geo(g, color, cx, r + 0.5, cz)
    for (const lat of [-0.45, 0.05, 0.5]) k.geo(new THREE.SphereGeometry(r * 1.012, 22, 2, 0, Math.PI * 2, Math.PI / 2 - lat - 0.09, 0.18), band, cx, r + 0.5, cz)
    if (ringed) k.geo(new THREE.RingGeometry(r * 1.35, r * 1.95, 36).rotateX(-1.2), '#f3e6c8', cx, r + 0.5, cz, { rz: 0.25 }), k.geo(new THREE.RingGeometry(r * 1.35, r * 1.95, 36).rotateX(Math.PI - 1.2), '#f3e6c8', cx, r + 0.5, cz, { rz: 0.25 })
    k.light(cx, r + 1, cz, color, r * 5.4)
  }
}

/** Balonul roz, legat cu frânghii. */
const balloon: Model = (k) => {
  for (let i = 0; i < 12; i++) k.geo(new THREE.SphereGeometry(9.5, 3, 12, (i / 12) * Math.PI * 2, Math.PI / 6), i % 2 ? PINK : '#ffc6e0', 0, 19, 0)
  k.cyl(1.5, 1.2, 1.8, WOOD, 0, 5, 0, 8)
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.6; k.cyl(0.07, 0.07, 14, WHITE, Math.cos(a) * 7, 0, Math.sin(a) * 7, 4, { ry: -a, rz: 0.62 }); k.box(1, 0.7, 1, DARK, Math.cos(a) * 11, 0, Math.sin(a) * 11) }
  k.light(0, 12, 0, PINK, 34)
}

const domes: Model = (k) => { geodesic(k, 4.6, '#efe9dc', '#caa45a', -11, 0); geodesic(k, 4.6, '#efe9dc', '#caa45a', 11, -2); k.light(-11, 3, 0, '#ffe0a3', 13); k.light(11, 3, -2, '#ffe0a3', 13) }
const hospital: Model = (k) => {
  k.box(18, 4.4, 23, '#5a4a86')
  k.box(18.4, 0.5, 23.4, WHITE, 0, 4.4)
  for (const [w, h] of [[4, 1.3], [1.3, 4]]) k.box(w, h, 0.6, '#ff3b4e', 0, 8.4 - h / 2, 8, { glow: true })
  k.box(0.3, 3, 0.3, STEEL, 0, 4.6, 8)
  k.box(4, 3, 0.2, '#ffd98a', 0, 0, 11.6, { glow: true })
  k.light(0, 8, 8, '#ff5566', 14)
}
const toiletBlock: Model = (k) => {
  k.box(14, 1, 8, '#d7d3e6')
  for (const z of [-2, 2]) for (let i = 0; i < 6; i++) { k.box(1.9, 2.8, 2, '#2f86c9', i * 2.2 - 5.5, 1, z); k.box(2, 0.3, 2.1, WHITE, i * 2.2 - 5.5, 3.8, z) }
  k.sign('WC', 3.4, 1.8, 0, 4.2, 3.2, '#0e7bd0')
}
const entrance: Model = (k) => {
  for (const s of [-1, 1]) { k.box(2.6, 11, 2.6, DARK, s * 8.4); k.box(0.4, 9.6, 0.2, PINK, s * 8.4, 0.7, 1.4, { glow: true }); k.ball(1.6, VIOLET, s * 8.4, 12.2, 0, 1, { glow: true }); k.light(s * 8.4, 12, 0, PINK, 13) }
  k.box(15, 3.4, 1.6, DARK, 0, 8)
  k.sign('NIBIRU', 11, 2.7, 0, 8.3, 0.95, PINK)
  for (const x of [-5.4, -1.8, 1.8, 5.4]) { k.box(0.6, 2, 2.4, STEEL, x); k.box(0.64, 0.3, 1.7, '#7ee2a8', x, 2, 0, { glow: true }) }
}
/** Tirolianele Lidl: turnuri, cablu și oameni care coboară. `at` e turnul de sus. */
const zipline = (dx: number, dz: number): Model => (k) => {
  truss(k, 0, 0, 24, 2.4)
  k.box(4.4, 0.5, 4.4, '#ffe500', 0, 20, 0)
  k.box(4.6, 0.3, 4.6, '#0050aa', 0, 24)
  truss(k, dx, dz, 9, 2)
  k.box(4, 0.4, 4, '#0050aa', dx, 6, dz)
  const length = Math.hypot(dx, dz, 14)
  const cable = new THREE.CylinderGeometry(0.1, 0.1, length, 4)
  cable.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, -14, dz).normalize()))
  k.geo(cable, WHITE, dx / 2, 15.8, dz / 2, { glow: true })
  for (const s of [0.16, 0.22]) k.rider([0, 22.4, 0], [dx, 8.4, dz], s, s > 0.2 ? PINK : '#ffe500')
  k.light(0, 24, 0, '#ffe500', 12)
}
const beachBasket: Model = (k) => {
  k.box(14, 0.2, 11, '#c4602c')
  for (const z of [-5.3, 5.3]) k.box(13.6, 0.06, 0.22, WHITE, 0, 0.2, z)
  for (const x of [-6.7, 0, 6.7]) k.box(0.22, 0.06, 10.6, WHITE, x, 0.2)
  k.geo(new THREE.RingGeometry(1.7, 1.95, 20).rotateX(-Math.PI / 2), WHITE, 0, 0.28, 0)
  for (const s of [-1, 1]) { k.cyl(0.16, 0.16, 4, STEEL, s * 7, 0, 0, 5); k.box(0.2, 1.6, 2.6, WHITE, s * 6.6, 3.6); k.geo(new THREE.TorusGeometry(0.5, 0.1, 4, 10).rotateX(Math.PI / 2), '#ff7a59', s * 6, 3.8, 0) }
}
/** Epava Evanghelia, ruptă în două. */
const wreck: Model = (k) => {
  const hull = (x: number, len: number, tilt: number, bow: number) => k.at(x, -1.6, 0, 0, 1, () => {
    k.box(len, 5, 7, '#6b3d2c', 0, 0, 0, { rz: tilt })
    k.cyl(3.5, 2, 5, '#5a3226', bow * len / 2, 0, 0, 3, { rz: tilt, ry: bow > 0 ? Math.PI / 2 : -Math.PI / 2 })
    k.box(len * 0.9, 0.5, 6, '#8a5a40', 0, 5, 0, { rz: tilt })
    k.box(len * 0.25, 4, 4, '#7a6a66', -bow * len * 0.15, 5.2, 0, { rz: tilt })
  })
  hull(-9.5, 15, 0.1, -1)
  hull(9, 13, -0.14, 1)
  k.cyl(0.2, 0.3, 9, '#4a3028', -12, 5, 0, 5, { rz: 0.2 })
}
const station: Model = (k) => {
  k.box(6, 1, 40, '#bdb7cc')
  k.box(7, 0.5, 30, '#5a4a86', 0, 5.4)
  for (const z of [-12, -4, 4, 12]) k.cyl(0.2, 0.2, 5, STEEL, 0, 1, z, 6)
  k.sign('GARA COSTINEȘTI', 14, 1.7, 3.7, 4.6, 0, '#0e4a8a', '#ffffff', Math.PI / 2)
  k.light(0, 4.6, 0, '#ffe0a3', 16)
}
const campingField: Model = (k) => {
  const colors = [PINK, '#b79bff', '#ffc6e0', '#8ea0ff', WHITE]
  for (let row = 0; row < 4; row++) {
    const z = row * 12 - 18
    for (let i = 0; i < 22; i++) k.cyl(0.01, 1.7, 2, colors[(i + row) % 5], i * 3 - 30 + (i > 10 ? 4 : 0), 0, z, 4, { ry: Math.PI / 4 })
    for (const x of [-36, 0.5, 39]) { k.cyl(0.1, 4.2, 4, '#e9dcc2', x, 1.6, z, 4); for (const s of [-1, 1]) k.cyl(0.12, 0.12, 2.4, WOOD, x + s * 2.4, 0, z, 4) }
    for (let i = 0; i < 6; i++) { k.cyl(0.12, 0.16, 3, DARK, i * 12 - 30, 0, z + 5, 4); k.light(i * 12 - 30, 3, z + 5, '#ffc861', 8) }
  }
  k.sign('CAMPING NIBIRU', 20, 3, 0, 4, 22, VIOLET)
}
const promoTruck: Model = (k) => {
  k.box(7, 3.4, 3, VIOLET, 0, 0.6)
  k.box(2, 2.6, 2.8, WHITE, 4.6, 0.6)
  k.box(5, 1.6, 0.2, '#ffd98a', -0.5, 1.6, 1.55, { glow: true })
  for (const x of [-2.4, 2.4, 4.8]) k.geo(new THREE.CylinderGeometry(0.6, 0.6, 3.2, 10).rotateX(Math.PI / 2), '#0b0f1c', x, 0.6, 0)
}

export const NIBIRU_MODELS = {
  arena, vip, centralStage, beerGarden, spaceTheater, foolHall, lidlStore, hypePlay, umbrellaRink, rides, museum, balloon, domes, hospital, toiletBlock, entrance,
  ziplineNorth: zipline(47, 56), ziplineSouth: zipline(28, 27), basket: beachBasket, wreck, station, campingField, promoTruck,
} satisfies Record<string, Model>

/** Remorca sau căsuța unui stand, cu numele lui pe firmă. Culoarea ține de categorie și de nume. */
const PALETTE: Record<string, Hex[]> = {
  mancare: ['#d9412f', '#e8862e', '#c2243f', '#2b2544', '#b5532a', '#e0a526'], cafea: ['#6b4a35', '#2f6b52', '#8a5a3a'], shopping: ['#a83279', '#5b3fa8', '#d94f8c', '#2b2544', '#3d66d8'],
  nightlife: ['#7a1f5c', '#1f4f8a', '#c8202f', '#2b2544'], entertainment: ['#7c3aed', '#ff4fa3', '#2f86c9'], activitati: ['#2f8f7a', '#3d66d8', '#7c3aed'], medical: ['#e8e6f0'], info: ['#0e6fb8'], intrari: ['#ff4fa3'],
}
export function drawStand(k: Kit, name: string, category: string) {
  const n = [...name].reduce((a, c) => a + c.charCodeAt(0), 0)
  const list = PALETTE[category] ?? PALETTE.info
  const c = list[n % list.length]
  const small = category === 'shopping'
  const [w, d, h] = small ? [6.4, 4.6, 4] : [7, 4.4, 4 + (n % 3) * 0.3]
  k.box(w, h, d, n % 4 ? c : WHITE)
  k.box(w - 1.4, 1.7, 0.25, '#ffe0a3', 0, 1.4, d / 2, { glow: true })
  k.box(w - 1, 0.3, 1, WOOD, 0, 1.1, d / 2 + 0.4)
  k.box(w + 0.5, 0.4, d + 0.5, n % 4 ? '#2b2544' : c, 0, h)
  if (n % 2) for (let i = 0; i < 4; i++) k.box(w / 4, 0.2, 1.7, i % 2 ? WHITE : c, -w / 2 + (i + 0.5) * (w / 4), h - 0.5, d / 2 + 0.7, { rx: 0.3 })
  k.sign(name, w, 1.7, 0, h + 0.4, d / 2 + 0.1, n % 4 ? c : '#2b2544')
  k.light(0, 2.4, d / 2 + 1, '#ffc861', 7)
}
