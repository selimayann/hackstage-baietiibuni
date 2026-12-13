// Owner: Onete. Terenul MERCUR: centrul vechi al Sibiului, cu turnurile și „ochii” din acoperișuri desenate de noi.
import * as THREE from 'three'
import type { Hex, Kit } from '../kit'
import { AREAS, LANES, blocked, terrain } from './mercur'
import { points, type V } from './terrain'
import { cityWorld, inset } from './world'

const CREAM = '#f3e6cc'
const WHITE = '#fbf6ea'
const TILE = '#a6492f'
const GREEN = '#5f9a84'
const DARK = '#1d1a26'
const WARM = '#ffd08a'

/** Acoperiș în două ape, cu timpanele din zid, de-a lungul lui x. */
function gable(k: Kit, w: number, d: number, h: number, x: number, y: number, z: number, color: Hex, wall: Hex) {
  const shape = (r: number, up: number) => new THREE.Shape([new THREE.Vector2(-r, 0), new THREE.Vector2(r, 0), new THREE.Vector2(0, up)])
  k.geo(new THREE.ExtrudeGeometry(shape(d / 2 + 0.6, h), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2), color, x, y, z)
  for (const s of [-1, 1]) k.geo(new THREE.ExtrudeGeometry(shape(d / 2, h - 0.4), { depth: 0.5, bevelEnabled: false }).translate(0, 0, s * (w / 2 + 0.1) - 0.25).rotateY(Math.PI / 2), wall, x, y, z)
}
const spire = (k: Kit, r: number, h: number, x: number, y: number, z: number, c: Hex, seg = 8) => { k.cyl(0.04, r, h, c, x, y, z, seg); k.ball(0.3, WARM, x, y + h, z, 0, { glow: true }) }
const glass = (k: Kit, x: number, y: number, z: number, w: number, h: number, ry = 0) => k.at(x, y, z, ry, 1, () => { k.box(w, h - w / 2, 0.12, WARM, 0, 0, 0, { glow: true }); k.geo(new THREE.CircleGeometry(w / 2, 8, 0, Math.PI), WARM, 0, h - w / 2, 0.07, { glow: true }) })

/** Turnul Sfatului: patru etaje care se îngustează, ceas și coif, cu trecerea pe dedesubt. */
function councilTower(k: Kit) {
  k.at(25.4, 0, -82, -0.515, 1, () => {
    for (const s of [-1, 1]) k.box(4, 6, 10, CREAM, s * 4.6, 0, 0)
    for (const s of [-1, 1]) k.geo(new THREE.TorusGeometry(2.6, 0.35, 6, 18, Math.PI), WHITE, 0, 3.2, s * 5.1)
    k.box(13.2, 6, 10, CREAM, 0, 5.6, 0); k.box(13.8, 0.6, 10.6, WHITE, 0, 11.6, 0)
    k.box(9.4, 8, 8.6, CREAM, 0, 12, 0); k.box(10, 0.6, 9.2, WHITE, 0, 20, 0)
    k.box(8, 7.4, 7.6, WHITE, 0, 20.4, 0); k.box(8.8, 0.6, 8.4, CREAM, 0, 27.8, 0)
    for (let i = 0; i < 4; i++) k.at(0, 0, 0, (i * Math.PI) / 2, 1, () => {
      const f = i % 2 ? 4.06 : 3.86
      k.geo(new THREE.CylinderGeometry(1.8, 1.8, 0.2, 24).rotateX(Math.PI / 2), '#fff3d4', 0, 24.6, f, { glow: true }); k.box(0.2, 1.3, 0.1, DARK, 0, 24.6, f + 0.16); k.box(0.9, 0.2, 0.1, DARK, 0.4, 24.5, f + 0.16)
      for (const x of [-2.4, 2.4]) glass(k, x, 14.4, i % 2 ? 4.75 : 4.35, 1.1, 3.2)
      for (const x of [-3.6, 0, 3.6]) glass(k, x, 7.6, i % 2 ? 6.65 : 5.05, 1.1, 2.6)
    })
    k.geo(new THREE.CylinderGeometry(2.6, 6.2, 4, 4).rotateY(Math.PI / 4), TILE, 0, 30.4, 0); k.cyl(2.1, 2.1, 2.6, WHITE, 0, 32.2, 0, 8); spire(k, 2.8, 6.6, 0, 34.8, 0, TILE)
    k.light(0, 24.6, 5, WARM, 26); k.light(0, 4, 0, WARM, 16)
  })
}
/** Biserica din Piața Mare: zid alb, acoperiș de țiglă și turnul cu coif verde. */
function church(k: Kit) {
  k.at(-28.2, 0, -27.5, 0.617, 1, () => {
    k.box(41, 14, 21, WHITE, 0, 0, 0); gable(k, 41, 21, 10, 0, 14, 0, TILE, WHITE); k.box(41.6, 0.6, 21.6, CREAM, 0, 13.6, 0)
    for (let i = 0; i < 7; i++) { const x = i * 5.6 - 16.8; for (const s of [-1, 1]) glass(k, x, 4.4, s * 10.58, 2, 6.6, s > 0 ? 0 : Math.PI); k.box(0.6, 13.6, 0.4, CREAM, x + 2.8, 0, 10.7) }
    k.box(9, 25, 9, WHITE, -24, 0, 2); k.box(9.8, 0.7, 9.8, CREAM, -24, 15, 2); k.box(9.8, 0.7, 9.8, CREAM, -24, 25, 2)
    for (let i = 0; i < 4; i++) k.at(-24, 0, 2, (i * Math.PI) / 2, 1, () => { glass(k, 0, 18, 4.56, 2.2, 4.8); k.geo(new THREE.CircleGeometry(1.2, 16), '#fff3d4', 0, 12.6, 4.56, { glow: true }) })
    k.geo(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(4.6, 4, 4.6), GREEN, -24, 25.6, 2, { kind: 'metal' }); k.cyl(1.5, 1.7, 2.4, WHITE, -24, 29.2, 2, 8); spire(k, 2, 5.4, -24, 31.6, 2, GREEN)
    k.light(-24, 20, 8, WARM, 24)
  })
}
/** Catedrala: navă înaltă cu țigle în romburi și turnul cu patru turnulețe. */
function cathedral(k: Kit) {
  const z = -98
  const wall = '#dcc7a0'
  k.box(52, 17, 24, wall, -115, 0, z); gable(k, 52, 24, 15, -115, 17, z, TILE, wall)
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { glass(k, i * 7 - 136, 5, z + s * 12.1, 2.2, 8.4, s > 0 ? 0 : Math.PI); k.box(1.2, 15, 2, '#cbb48c', i * 7 - 132.5, 0, z + s * 12.6) }
  for (let i = 0; i < 4; i++) k.at(i * 12 - 132, 0, z + 12, 0, 1, () => { gable(k, 8, 9, 8, 0, 17, -3.6, i % 2 ? '#8f3f2c' : TILE, wall); k.geo(new THREE.CylinderGeometry(0.1, 5.4, 9, 4).rotateY(Math.PI / 4), i % 2 ? '#8f3f2c' : TILE, 0, 21.5, -3) })
  k.cyl(11, 11, 15, wall, -89, 0, z, 8); spire(k, 11.6, 13, -89, 15, z, TILE)
  k.box(15, 43, 15, wall, -144, 0, z); for (const y of [17, 27, 36]) k.box(15.8, 0.7, 15.8, WHITE, -144, y, z); k.box(16.4, 1, 16.4, WHITE, -144, 43, z)
  for (let i = 0; i < 4; i++) k.at(-144, 0, z, (i * Math.PI) / 2, 1, () => { for (const x of [-3, 3]) { glass(k, x, 29, 7.6, 1.8, 5); glass(k, x, 19.4, 7.6, 1.6, 4.6) } k.geo(new THREE.CylinderGeometry(2.6, 2.6, 0.2, 24).rotateX(Math.PI / 2), '#fff3d4', 0, 39.4, 7.6, { glow: true }); k.box(3, 3, 3, wall, 6.4, 44, 6.4); spire(k, 2.4, 6, 6.4, 47, 6.4, TILE, 4) })
  k.geo(new THREE.CylinderGeometry(0.2, 9.4, 18, 4).rotateY(Math.PI / 4), TILE, -144, 53, z); k.ball(0.6, WARM, -144, 62.4, z, 1, { glow: true }); k.light(-144, 40, z + 10, WARM, 40); k.light(-144, 22, z + 10, '#ffb27a', 30)
}
/** Palatul Brukenthal: baroc galben-cald, cu curte interioară și portal. */
function palace(k: Kit) {
  k.at(-100, 0, 42.1, 2.307, 1, () => {
    const wall = '#e9c98e'
    const [w, d, h] = [32, 60, 15]
    for (const [a, b, x, z, along] of [[w, 14, 0, d / 2 - 7, true], [w, 14, 0, 7 - d / 2, true], [9, d - 28, w / 2 - 4.5, 0, false], [9, d - 28, 4.5 - w / 2, 0, false]] as const) { k.box(a, h, b, wall, x, 0, z, { kind: 'house' }); if (along) k.at(x, 0, z, 0, 1, () => gable(k, a, b, 7, 0, h, 0, TILE, wall)); else k.at(x, 0, z, Math.PI / 2, 1, () => gable(k, b, a, 5, 0, h, 0, TILE, wall)) }
    const z = d / 2 + 0.1
    k.box(w + 0.6, 0.7, 0.8, WHITE, 0, h, z); k.box(w + 0.4, 0.4, 0.6, WHITE, 0, 5, z)
    for (let i = 0; i < 9; i++) k.box(0.7, h, 0.5, WHITE, i * 3.9 - 15.6, 0, z)
    k.geo(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-7, 0), new THREE.Vector2(7, 0), new THREE.Vector2(0, 4.4)]), { depth: 1, bevelEnabled: false }), WHITE, 0, h + 0.5, z - 0.6); k.ball(0.8, WARM, 0, h + 2.2, z + 0.4, 1, { glow: true })
    k.rbox(5.4, 7, 0.8, WHITE, 0, 0, z, 0.2); glass(k, 0, 0, z + 0.45, 3.4, 5.8)
    for (const x of [-12, -6, 6, 12]) k.light(x, 4, z + 2, '#ffb27a', 15)
  })
}
/** Ochii Sibiului: lucarne cu pleoape, pe acoperișurile caselor din piețe. */
function eyes(k: Kit) {
  const eye = (q: Kit) => {
    q.geo(new THREE.CylinderGeometry(1.5, 1.5, 1.9, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).scale(1.25, 0.62, 1), '#ffffff', 0, 0, -0.3)
    q.geo(new THREE.CircleGeometry(1.25, 14, 0, Math.PI).scale(1.2, 0.56, 1), '#15131c', 0, 0.05, 0.72)
    q.box(1.1, 0.42, 0.1, WARM, 0, 0.1, 0.74, { glow: true })
  }
  for (const b of terrain.tiled ?? []) {
    const p = points(b, 2)
    const [h, slope] = [b[0] / 10, b[1] / 10]
    const line = inset(p, slope * 0.42)
    const up = h + (slope * 0.42 + 0.5) * 0.8 - 0.35 // panta din build.py
    const area = p.reduce((n, [x, z], i) => { const [a, c] = p[(i + 1) % p.length]; return n + x * c - a * z }, 0)
    line.forEach((q, i) => {
      const r = line[(i + 1) % line.length]
      const [dx, dz] = [r[0] - q[0], r[1] - q[1]]
      const long = Math.hypot(dx, dz)
      if (long < 7 || slope < 2.4) return
      const n = Math.min(4, Math.floor(long / 5.5))
      const s = Math.sign(area)
      for (let j = 0; j < n; j++) { const f = (j + 0.5) / n; k.at(q[0] + dx * f, up, q[1] + dz * f, Math.atan2(dz * s, -dx * s), 0.8, () => k.copy('eye', '#9a4530', eye)) }
    })
  }
}
/** Podul Minciunilor: balustradă de fier cu flori, peste strada Ocnei. */
function bridge(k: Kit) {
  const [a, b]: V[] = [[-19, -103], [-1, -112]]
  k.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, 0.46, 1, () => {
    k.box(19, 0.5, 6, '#b9ab98', 0, 0.1, 0, { kind: 'paving' })
    for (const s of [-1, 1]) {
      for (const x of [-9.4, 9.4]) { k.rbox(1, 2.6, 1, '#d8ccb8', x, 0, s * 3.2, 0.1); k.ball(0.4, WARM, x, 3, s * 3.2, 1, { glow: true }); k.light(x, 3, s * 3.2, WARM, 12) }
      k.bar([-9, 2, s * 3.2], [9, 2, s * 3.2], 0.14, '#2a3a36'); k.bar([-9, 0.5, s * 3.2], [9, 0.5, s * 3.2], 0.1, '#2a3a36')
      for (let i = 0; i < 9; i++) { k.geo(new THREE.TorusGeometry(0.7, 0.07, 5, 14), '#2a3a36', i * 2 - 8, 1.25, s * 3.2); if (i % 2) for (let j = 0; j < 4; j++) k.ball(0.26, ['#ff5a7a', '#ffd45a', '#ffffff', '#ff8fb0'][j], i * 2 - 8.6 + j * 0.4, 2.2, s * 3.3, 0) }
    }
  })
}

export const mercurWorld = cityWorld({
  terrain, blocked,
  colors: { grass: '#b5aa98', park: '#86a860', earth: '#5d4a44', path: '#e2d6c0', leaves: ['#8fb65a', '#a8c468', '#76a24e', '#f2b8c8'], water: '#5aa3c0', walls: ['#f2d6a0', '#e8b890', '#f4ead6', '#c9d6c0', '#e6c8b8', '#f0dcb8', '#b8ccd6', '#ecc29a'], roofs: ['#a8492e', '#b85a38', '#94402a', '#a0522f'], plaza: '#cfc2ae' },
  trees: ['round'],
  plazas: [], lanes: LANES, clear: [AREAS.main, AREAS.huet], wild: 60,
  view: { x: -6, z: 4, half: 112, turn: 0.42 },
  extra: (k) => {
    councilTower(k); church(k); cathedral(k); palace(k); eyes(k); bridge(k)
    // luminițe pe sfori, de la un capăt la altul al pieței
    for (const [a, b] of [[[-62, 18], [-40, 2]], [[-50, 34], [-22, 12]], [[-38, 52], [44, -14]], [[-24, 70], [56, 14]]] as [V, V][]) {
      const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)
      for (const [x, z] of [a, b]) { k.cyl(0.14, 0.2, 10.4, '#3a3446', x, 0, z, 6); k.ball(0.4, WARM, x, 10.6, z, 0, { glow: true }) }
      const p = (f: number): [number, number, number] => [a[0] + (b[0] - a[0]) * f, 10.2 - Math.sin(f * Math.PI) * 2.4, a[1] + (b[1] - a[1]) * f]
      for (let i = 0; i < n; i++) { k.bar(p(i / n), p((i + 1) / n), 0.05, '#3a3446'); const [x, y, z] = p((i + 0.5) / n); k.ball(0.32, '#ffe0a0', x, y - 0.35, z, 0, { glow: true }); if (i % 2) k.light(x, y - 0.35, z, '#ffd08a', 8) }
    }
  },
})
