// Owner: Onete. Terenul 3D al fiecărei planete, încărcat doar când omul îi deschide harta.
import type { World } from './scenery'

const LOADERS: Record<string, () => Promise<World>> = {
  valuri: () => import('./nibiru/world').then((m) => m.nibiruWorld),
  'beach-please': () => import('./beach/world').then((m) => m.beachWorld),
  zenit: () => import('./city/zenitWorld').then((m) => m.zenitWorld),
  brumar: () => import('./city/clujWorld').then((m) => m.clujWorld),
  crivat: () => import('./city/crivatWorld').then((m) => m.crivatWorld),
  amurg: () => import('./city/amurgWorld').then((m) => m.amurgWorld),
  uranus: () => import('./city/uranusWorld').then((m) => m.uranusWorld),
  mercur: () => import('./city/mercurWorld').then((m) => m.mercurWorld),
  terra: () => import('./city/terraWorld').then((m) => m.terraWorld),
  venus: () => import('./city/venusWorld').then((m) => m.venusWorld),
}
export const loadWorld = (planet: string) => LOADERS[planet]()
