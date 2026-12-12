// Owner: Onete. Terenul SATURN: orașul real din cluj.json, toamna, cu stadionul, sala și luminile festivalului.
import { seeded } from '../kit'
import { AREAS, HALL, LANES, LEAF, blocked, terrain } from './cluj'
import { clujArena, clujHall, fountain, onArena, planter, swan } from './clujModels'
import type { V } from './terrain'
import { cityWorld } from './world'

const LEAVES = ['#e2762c', '#f0a132', '#c94f2a', '#d9b23c', '#8f9a3c', '#b5432a']
const around = (r: number) => Array.from({ length: 60 }, (_, i) => onArena((i / 60) * Math.PI * 2, r))
/** Felinare colorate, pe sfori, de-a lungul promenadei lacului. */
const LANTERNS: V[][] = [[[60, 8], [100, 3.6]], [[100, 3.6], [166, -2.6]], [[60, 56.5], [116, 45]], [[116, 45], [172, 33]]]

export const clujWorld = cityWorld({
  terrain, blocked,
  colors: { grass: '#8ea659', park: '#9db45f', earth: '#5d4433', path: '#e6d6b8', leaves: LEAVES, water: '#2f7f9a', walls: ['#f3e2c4', '#ead0b4', '#f6f1e6', '#d9dde4', '#f0c9a0', '#e8d9d0'], roofs: ['#b4532a', '#a0462c', '#8a4a3a', '#c2683c'] },
  trees: ['round', 'round', 'round', 'round', 'bare'],
  plazas: [around(1.13), [[-166, 46], [-150, 40], [-136, 44], [-100, 70], [-92, 92], [-112, 102], [-132, 112], [-142, 84]], [[-5, 50], [8, 43], [14, 52], [-4, 64], [-22, 66], [-24, 58]]],
  lanes: LANES,
  clear: [AREAS.leaf, around(1.06)],
  wild: 150,
  view: { x: -22, z: 4, half: 168, turn: 0.12 },
  brand: undefined,
  extra: (k, few) => {
    clujArena(k, few)
    k.at(HALL.at[0], 0, HALL.at[1], HALL.ry, 1, () => clujHall(k))
    k.at(125, 0.1, -15, 0, 0.95, () => fountain(k))
    const rand = seeded(9)
    for (const [a, b] of LANTERNS) {
      const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)
      for (let i = 0; i < n; i++) {
        const [p, q] = [i / n, (i + 1) / n].map((f): [number, number, number] => [a[0] + (b[0] - a[0]) * f, 6, a[1] + (b[1] - a[1]) * f + (a[1] > 30 ? -2.4 : 2.4)])
        k.cyl(0.1, 0.16, 6.2, '#3a2c34', p[0], 0, p[2], 6)
        for (let j = 0; j < 4; j++) {
          const f = (j + 0.5) / 4
          const [x, y, z] = [p[0] + (q[0] - p[0]) * f, 5.7 - Math.sin(f * Math.PI) * 1.1, p[2] + (q[2] - p[2]) * f]
          k.ball(0.5, ['#ffb13d', '#ff6f3d', '#ffe0a0', '#e84a5a'][(i + j) % 4], x, y - 0.6, z, 0, { glow: true })
          if (j % 2) k.light(x, y - 0.6, z, '#ffa04a', 8)
        }
        for (let j = 0; j < 4; j++) { const s = (f: number): [number, number, number] => [p[0] + (q[0] - p[0]) * f, 6 - Math.sin(f * Math.PI) * 1.1, p[2] + (q[2] - p[2]) * f]; k.bar(s(j / 4), s((j + 1) / 4), 0.05, '#3a2c34') }
      }
    }
    // lebedele de pe lac
    ;([[[92, 24], [126, 12]], [[96, 38], [128, 30]], [[158, 8], [170, 18]], [[108, 32], [100, 20]]] as V[][]).forEach(([a, b], i) => k.rider([a[0], -0.7, a[1]], [b[0], -0.7, b[1]], 0.03 + i * 0.006, swan, true))
    for (const [x, z] of [[-146, 62], [-138, 68], [-120, 60], [-106, 92], [-12, 50], [-2, 56]]) k.at(x, 0.1, z, 0, 1, () => planter(k, LEAVES[Math.floor(rand() * 4)], rand))
    k.lamp(LEAF.at[0] - 20, 12, LEAF.at[1] + 12, '#ff9a4a', 0.8, 40)
  },
})
