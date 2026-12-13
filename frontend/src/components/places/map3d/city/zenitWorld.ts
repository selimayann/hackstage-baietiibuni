// Owner: Onete. Terenul JUPITER: complexul sportiv și cartierul real, cu Arena Națională desenată de noi după fotografii publice.
import * as THREE from 'three'
import { seeded, type Kit } from '../kit'
import { SHIRTS } from '../nibiru/models'
import { fan, ringFaces } from './bowl'
import { AREAS, ARENA, GAPS, LANES, blocked, onArena, terrain } from './zenit'
import { cityWorld } from './world'

const GOLD = '#ffd08a'
const ORANGE = '#ff9a3d'
const loop = (r: number) => Array.from({ length: 72 }, (_, i) => onArena((i / 72) * Math.PI * 2, r))
const open = (a: number) => GAPS.some((g) => Math.abs(a - g) < 0.055)

/** În spatele scenei, inelul de jos al tribunei lipsește: acolo stau podiumul și aripile. */
const backstage = (a: number) => Math.abs(a - 4.71) < 0.98
/** Arena: două inele de tribune galbene, albastre și roșii și membrana prinsă de cabluri. Cubul cu ecrane e strâns sub acoperiș cât ține concertul. */
function arena(k: Kit, few: boolean) {
  const face = ringFaces(k, onArena, few ? 104 : 176, open)
  k.flat(loop(0.5), '#5d8f52', 0.45, 0, { kind: 'grass' }); k.flat(loop(0.44), '#6d6a7c', 0.52, 0, { kind: 'paving' })
  const ROWS = few ? 8 : 13
  const low = Math.round(ROWS * 0.45)
  const at = (i: number): [number, number] => [0.5 + i * (0.36 / ROWS) + (i > low ? 0.02 : 0), 1.8 + i * (12 / ROWS) + (i > low ? 1.8 : 0)]
  const SEATS = ['#e3a92e', '#e3a92e', '#d8592f', '#3d5f9e']
  const row = (a: number, i: number) => at(backstage(a) ? Math.max(i, low + 1) : i)
  face((a) => Array.from({ length: ROWS }, (_, i) => [row(a, i), [row(a, i + 1)[0], row(a, i)[1]] as [number, number], row(a, i + 1)]).flat(), (i, j) => (i % 11 === 0 ? '#cfcbd8' : Math.floor(j / 3) === low ? '#2b3150' : SEATS[(Math.floor(i / 11) + Math.floor(j / 9)) % 4]))
  face((a) => [[row(a, 0)[0], 0.4], row(a, 0)], () => '#2b3150')
  face(() => [[0.87, 15.6], [0.95, 15.6]], () => '#8b8798')
  const rand = seeded(44)
  for (let i = 0; i < (few ? 600 : 2100); i++) {
    const a = rand() * Math.PI * 2
    if (open(a) || Math.abs(a - 4.71) < 0.4) continue
    const n = Math.floor(rand() * ROWS)
    if (backstage(a) && n <= low + 1) continue
    const [r, y] = at(n)
    const [x, z] = onArena(a, r + 0.013)
    k.at(x, y, z, Math.atan2(ARENA.x - x, ARENA.z - z), 0.92, () => k.copy('fan', SHIRTS[Math.floor(rand() * SHIRTS.length)], fan))
  }
  // fațada: lamele înclinate, crem și bronz, cu inelul de lumină la jumătate
  const top = (a: number) => 21 + 1.1 * Math.cos(2 * a)
  face((a) => [[0.955, 0], [0.955, 4.4], [0.99, 4.6], [1.03, top(a) - 1]], (i, j) => (j === 0 ? (i % 4 ? '#37344a' : '#ffd9a0') : i % 2 ? '#efe6d6' : '#c99f63'), { kind: 'gloss' })
  face(() => [[0.962, 4.5], [0.99, 4.5]], () => ORANGE, { glow: true })
  face((a) => [[1.024, top(a) * 0.62], [1.026, top(a) * 0.62 + 0.45]], () => GOLD, { glow: true })
  // membrana acoperișului: pânze prinse de grinzi, cu marginea interioară sus
  face((a) => [[1.035, top(a) - 1.2], [1, top(a) + 0.4], [0.9, top(a) + 1.6], [0.81, top(a) + 0.6]], (i) => (i % 4 === 0 ? '#b98e54' : i % 2 ? '#fbf5ea' : '#efe4d0'))
  face((a) => [[0.808, top(a) + 0.1], [0.808, top(a) + 0.6]], () => GOLD, { glow: true })
  // cablurile; deasupra scenei lipsesc, acolo e planeta
  const [cx, cz] = [ARENA.x, ARENA.z + 8]
  const ring = (a: number): [number, number, number] => [cx + Math.cos(a) * 7, 27, cz + Math.sin(a) * 7]
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2
    if (Math.abs(a - 4.71) < 0.55) continue
    const [x, z] = onArena(a, 0.81)
    k.bar([x, top(a) + 0.4, z], ring(a), 0.09, '#cdd3e2', { kind: 'metal' })
    if (i % 2 === 0) k.light(x, top(a), z, i % 4 ? ORANGE : GOLD, 13)
  }
  k.geo(new THREE.TorusGeometry(7, 0.3, 8, 40).rotateX(Math.PI / 2), '#e3e6ee', cx, 27, cz, { kind: 'metal' })
  // pasajele prin tribune
  GAPS.forEach((a, i) => {
    const [[x, z], [p, q]] = [onArena(a, 1.02), onArena(a, 1.2)]
    k.at(x, 0, z, Math.atan2(p - x, q - z), 1, () => { for (const s of [-3.6, 3.6]) k.rbox(1, 8, 1.4, '#191424', s); k.rbox(8.4, 2.2, 1.6, '#191424', 0, 8, 0, 0.2); k.sign(i ? 'ACCES ARTIȘTI' : 'ACCES PUBLIC', 7.4, 1.6, 0, 8.3, 0.9, '#191424', GOLD) })
  })
  const [x, z] = onArena(4.71, 1.045)
  k.at(x, 0, z, Math.PI + ARENA.turn, 1, () => k.sign('ARENA NAȚIONALĂ', 30, 3.4, 0, 13, 0.4, '#191424', GOLD))
  const [sx, sz] = onArena(1.57, 1.045)
  k.at(sx, 0, sz, ARENA.turn, 1, () => k.sign('ARENA NAȚIONALĂ', 30, 3.4, 0, 13, 0.4, '#191424', GOLD))
}

export const zenitWorld = cityWorld({
  terrain, blocked,
  colors: { grass: '#6f9552', park: '#7ea45a', earth: '#55495c', path: '#ddd2bf', leaves: ['#5f9a4c', '#7db355', '#4b8746', '#9fb44e', '#c9a84a'], water: '#3f8fb0', walls: ['#e6d8c0', '#d9cdbd', '#efe4d2', '#cfd3da', '#e2c3a4', '#f0ddc8'], roofs: ['#a85a42', '#94503f', '#7f6a62'], plaza: '#cfc6b8', sport: '#6fa655' },
  trees: ['round'],
  plazas: [loop(1.16)],
  lanes: LANES, clear: [AREAS.court, loop(1.08)], wild: 620, dense: 60,
  view: { x: -18, z: 8, half: 172, turn: -0.1 },
  extra: (k, few) => {
    arena(k, few)
    // sori de lumină pe stâlpi, în Curtea Luminilor
    for (const [i, [x, z]] of ([[-126, 34], [-137, 52], [-112, 57], [-146, 42]] as const).entries()) {
      k.cyl(0.14, 0.2, 8, '#2b2544', x, 0, z, 6); k.ball(1.2, i % 2 ? ORANGE : GOLD, x, 8.6, z, 1, { glow: true }); k.light(x, 8.6, z, ORANGE, 26)
      for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2; k.bar([x + Math.cos(a) * 1.7, 8.6 + Math.sin(a) * 1.7, z], [x + Math.cos(a) * 2.6, 8.6 + Math.sin(a) * 2.6, z], 0.12, GOLD, { glow: true }) }
    }
  },
})
