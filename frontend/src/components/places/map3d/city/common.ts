// Owner: Onete. Ce au toate festivalurile din orașe: poarta, cortul de merch și lucrurile mici din piețe și parcuri, în culorile planetei.
import * as THREE from 'three'
import type { Model } from '../models'
import { guest, SHIRTS } from '../nibiru/models'
import type { PlanetTheme } from '../planets'

const GOLD = '#ffe0a0'
const DARK = '#191424'
const STEEL = '#8a8fa8'
const sphere = ({ color, look, ring = false }: NonNullable<PlanetTheme['globe']>) => ({ color, look, ring })

/** Intrarea: arce de lumină cu planeta festivalului deasupra și turnichete dedesubt. */
const ringGate: Model = (k, { accent, accent2, globe }) => {
  for (const s of [-1, 1]) { k.rbox(2.2, 6, 2.6, DARK, s * 9, 0, 0, 0.3); k.box(0.2, 5, 1.6, accent, s * 7.85, 0.5, 0, { glow: true }) }
  for (const [r, t, c, glow] of [[9.4, 0.55, '#e6cf8f', false], [10.6, 0.22, accent, true], [8.4, 0.22, accent2, true]] as const) k.geo(new THREE.TorusGeometry(r, t, 8, 48, Math.PI), c, 0, 3.4, 0, { glow, kind: glow ? undefined : 'metal' })
  k.planet(2.4, 0, 17.4, 0, { ...sphere(globe!), moons: 0, seed: 6 })
  k.rbox(13, 2.6, 1.2, DARK, 0, 8.2, 0, 0.2); k.sign(`${globe!.name} FESTIVAL`, 12.4, 2, 0, 8.5, 0.68, DARK, GOLD)
  for (let i = 0; i < 5; i++) { const x = i * 3.2 - 6.4; k.rbox(0.7, 1.7, 1.8, STEEL, x, 0, 0, 0.1, { kind: 'metal' }); k.box(0.4, 0.14, 1.2, '#3ddc84', x, 1.7, 0, { glow: true }); if (i < 4) k.at(x + 1.6, 0.1, 3 + (i % 3) * 1.8, Math.PI, 1, () => k.copy('guest', SHIRTS[i % 5], guest)) }
  k.light(0, 9, 1, accent, 26)
}

/** Cortul de merch, cu planeta festivalului pe acoperiș. */
const merchTent: Model = (k, { accent, accent2, globe, roof }) => {
  k.rbox(13, 0.4, 9, '#8a5a3a', 0, 0, 0, 0.1, { kind: 'wood' })
  k.rbox(12, 5, 5.4, '#2c2238', 0, 0.4, -1.4, 0.2); k.box(10.6, 2.2, 0.12, GOLD, 0, 2, 1.34, { glow: true })
  for (let i = 0; i < 6; i++) k.box(1.1, 1.4, 0.2, [accent2, '#f6f3fa', accent][i % 3], i * 1.8 - 4.5, 2.4, 1.5)
  for (let i = 0; i < 8; i++) k.box(1.62, 0.2, 4, i % 2 ? '#f6f3fa' : accent2, i * 1.62 - 5.67, 5, 2.4, { rx: 0.22 })
  k.rbox(13, 0.6, 7, roof, 0, 5.6, -1.6, 0.2); k.sign('MERCH OFICIAL', 9, 1.6, 0, 6.2, 1.9, DARK, GOLD)
  k.planet(1.5, 0, 10, -1.4, { ...sphere(globe!), moons: 0, seed: 6 })
  for (const x of [-3.6, 0.4, 3.2]) k.at(x, 0.4, 4.4, Math.PI, 1, () => k.copy('guest', SHIRTS[Math.round(x + 4) % 5], guest))
  k.light(0, 4, 3, GOLD, 16)
}
export const COMMON_MODELS = { ringGate, merchTent }
