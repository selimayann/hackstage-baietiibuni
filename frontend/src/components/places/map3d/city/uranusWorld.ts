// Owner: Onete. Terenul URANUS: cetatea în formă de stea, cu zidurile de cărămidă și orașul real din jur.
import * as THREE from 'three'
import { seeded, type Hex, type Kit } from '../kit'
import { points, type V } from './terrain'
import { AREAS, GATES, LANES, blocked, terrain } from './uranus'
import { cityWorld, inset, skirt } from './world'

const BRICK = '#a5583e'
const STONE = '#d9c7a8'
const TEAL = '#5eead4'
const DARK = '#14222e'
const H = 7.4
const contour = points(terrain.outlines!.walls).filter((p, i, all) => !i || Math.hypot(p[0] - all[0][0], p[1] - all[0][1]) > 0.5)

/** Zidul: față de cărămidă înclinată, brâu de piatră, drum de strajă cu iarbă și taluz spre interior. Se întrerupe la porți. */
function walls(k: Kit) {
  const cut = (line: V[]) => line.flatMap((p, i): V[] => { const [a, b] = [contour[i], contour[(i + 1) % contour.length]]; const q = line[(i + 1) % line.length]; const n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 2.4)); return Array.from({ length: n }, (_, j) => [p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n]) })
  const [foot, face, lip, walk, bank] = [inset(contour, -0.9), contour, inset(contour, 0.8), inset(contour, 4.2), inset(contour, 8)].map(cut)
  const keep = (i: number) => { const [a, b] = [face[i], face[(i + 1) % face.length]]; return GATES.every(([x, z]) => Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z) > 4.4) }
  skirt(k, foot, -0.1, face, H - 1.2, BRICK, keep)
  skirt(k, face, H - 1.2, inset(face, -0.35), H - 0.9, STONE, keep); skirt(k, inset(face, -0.35), H - 0.9, inset(face, -0.35), H - 0.3, STONE, keep)
  skirt(k, inset(face, -0.35), H - 0.3, lip, H + 0.9, BRICK, keep); skirt(k, lip, H + 0.9, lip, H - 0.2, '#8f4a34', keep)
  skirt(k, lip, H - 0.2, walk, H - 0.2, '#7f9f56', keep, 'grass'); skirt(k, walk, H - 0.2, bank, 0.1, '#86a85c', keep, 'grass')
  face.forEach((p, i) => { if (keep(i) && i % 4 === 0) { k.light(p[0], 1.4, p[1], i % 8 ? '#ffb46a' : TEAL, 15); k.ball(0.26, i % 8 ? '#ffd08a' : TEAL, foot[i][0], 0.4, foot[i][1], 0, { glow: true }) } if (keep(i) && i % 11 === 5) { k.cyl(0.08, 0.12, 6, DARK, lip[i][0], H, lip[i][1], 5); k.box(2.6, 1.5, 0.1, [TEAL, '#8b7bff', '#f6f3fa'][i % 3], lip[i][0] + 1.35, H + 4.2, lip[i][1]) } })
  // capetele zidului, la porți
  GATES.forEach(([x, z], n) => {
    const near = face.map((p, i) => ({ p, i })).filter(({ i }) => keep(i) !== keep((i + face.length - 1) % face.length)).map(({ i }) => i).filter((i) => Math.hypot(face[i][0] - x, face[i][1] - z) < 8)
    const [a, b] = [face[near[0]], face[near[1] ?? near[0]]]
    const ry = -Math.atan2(b[1] - a[1], b[0] - a[0])
    k.at(x, 0, z, ry, 1, () => {
      for (const s of [-1, 1]) { k.box(2.4, H + 3, 8, BRICK, s * 4.6, 0, 0); k.box(2.9, 0.6, 8.6, STONE, s * 4.6, H + 3, 0); for (let i = 0; i < 4; i++) k.box(0.9, 1, 0.9, STONE, s * 4.6, H + 3.6, i * 2.3 - 3.4) }
      k.box(8, 3, 8, BRICK, 0, H, 0); k.box(8.2, 0.6, 8.6, STONE, 0, H + 3, 0)
      for (const s of [-1, 1]) { k.geo(new THREE.TorusGeometry(3.3, 0.4, 6, 20, Math.PI), STONE, 0, H - 3.2, s * 4.1); k.geo(new THREE.TorusGeometry(2.9, 0.12, 6, 20, Math.PI), TEAL, 0, H - 3.2, s * 4.25, { glow: true }) }
      if (!n) for (const s of [-1, 1]) k.sign('CETATEA ORADEA', 9.6, 1.7, 0, H + 0.6, s * 4.2, DARK, '#e0fffa')
      k.light(0, 5, 0, '#ffb46a', 26)
    })
  })
}
/** Biserica din aripa de est: turn alb cu coif verde. */
function church(k: Kit) {
  k.at(50, 0, -1, -0.28, 1, () => {
    k.box(8, 21, 8, '#f4ead6', 0, 0, -9, { kind: 'house' }); k.box(9, 0.7, 9, '#ffffff', 0, 21, -9); k.box(6.4, 5, 6.4, '#f4ead6', 0, 21.6, -9)
    for (let i = 0; i < 4; i++) k.at(0, 0, -9, (i * Math.PI) / 2, 1, () => k.box(1.8, 3, 0.1, '#ffd08a', 0, 22.4, 3.26, { glow: true }))
    k.geo(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(3.8, 3.4, 3.8), '#4f8a78', 0, 26.6, -9, { kind: 'metal' }); k.cyl(0.1, 1, 4.4, '#4f8a78', 0, 29.6, -9, 8, { kind: 'metal' }); k.ball(0.4, '#ffe0a0', 0, 34, -9, 0, { glow: true })
    k.light(0, 24, -5, '#ffd08a', 24)
  })
}
/** Arena cavalerilor: gard, corturi în dungi și ținte. */
function tourney(k: Kit) {
  k.disc(13, '#c9ae7e', 72, 0.22, -82, { kind: 'sand' })
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; k.cyl(0.14, 0.18, 1.7, '#7a5236', 72 + Math.cos(a) * 13, 0, -82 + Math.sin(a) * 13, 5); const b = ((i + 1) / 26) * Math.PI * 2; if (i % 13) k.bar([72 + Math.cos(a) * 13, 1.3, -82 + Math.sin(a) * 13], [72 + Math.cos(b) * 13, 1.3, -82 + Math.sin(b) * 13], 0.09, '#9a6a3c') }
  ;([[64, -90, '#8b7bff'], [80, -90, TEAL], [84, -78, '#ff8a5a']] as [number, number, Hex][]).forEach(([x, z, c]) => { k.cyl(2.5, 2.7, 2.8, '#f6f3fa', x, 0, z, 10); k.cyl(0.05, 3.1, 2.8, c, x, 2.8, z, 10); k.cyl(0.05, 0.05, 1.6, DARK, x, 5.4, z, 4); k.box(1.2, 0.6, 0.06, c, x + 0.6, 6.4, z) })
  for (const [x, z] of [[66, -76], [70, -74], [74, -74]]) { k.geo(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 18).rotateX(Math.PI / 2), '#f6f3fa', x, 1.8, z); k.geo(new THREE.CylinderGeometry(0.6, 0.6, 0.36, 18).rotateX(Math.PI / 2), '#e8324a', x, 1.8, z); k.bar([x, 0, z - 0.8], [x, 2.4, z], 0.1, '#7a5236') }
  k.light(72, 5, -82, '#ffc27a', 30)
}

export const uranusWorld = cityWorld({
  terrain, blocked,
  colors: { grass: '#87a158', park: '#6f9a4c', earth: '#4c4a52', path: '#dfcfb2', leaves: ['#5f9a44', '#7aae4e', '#4a8040', '#93b254'], water: '#4f9ab0', walls: ['#f2d9a0', '#ecc88a', '#f4ead6', '#e6c4a0', '#dfd6cc', '#f0d0b0'], roofs: ['#b4532a', '#a0462c', '#c2683c', '#93402a'], plaza: '#d6c6aa' },
  trees: ['round'],
  plazas: [[[2, -30], [34, -30], [47, 10], [14, 31], [-12, 10]]],
  lanes: LANES, clear: [AREAS.main, AREAS.yard, [[58, -96], [86, -96], [86, -69], [58, -69]]], wild: 420,
  view: { x: 24, z: 2, half: 152, turn: -0.28 },
  extra: (k) => {
    walls(k); church(k); tourney(k)
    // ghirlande în curtea palatului
    const rand = seeded(4)
    const hub: [number, number, number] = [16, 13, -6]
    k.cyl(0.16, 0.24, 13, DARK, hub[0], 0, hub[2], 6)
    for (const [x, z] of [[2, -29], [18, -30], [34, -29], [40, -8], [44, 8], [-11, 8], [-4, -12]]) for (let i = 0; i < 9; i++) { const p = (f: number): [number, number, number] => [hub[0] + (x - hub[0]) * f, 13 - 4 * f - Math.sin(f * Math.PI) * 1.6, hub[2] + (z - hub[2]) * f]; k.bar(p(i / 9), p((i + 1) / 9), 0.04, DARK); const [a, b, c] = p((i + 0.5) / 9); k.ball(0.26, rand() > 0.5 ? '#ffe0a0' : TEAL, a, b - 0.3, c, 0, { glow: true }); if (i % 3 === 0) k.light(a, b, c, '#ffe0a0', 7) }
  },
})
