// Owner: Onete. Beach, Please! pe terenul de la Costinești: câmpul Main Stage în locul muzeului și câmpul cu heliportul.
import { costinesti, NIBIRU_SITE, type Site } from '../nibiru/world'
import { X, Z } from '../scenery'
import { OX, OY } from '../nibiru/places'
import { BEACH_LANES } from './lanes'
import { neonFloat, stageFloor } from './models'
import { ACTS, MAIN } from './places'

const [lavender, crops] = NIBIRU_SITE.fields
const site: Site = {
  lanes: BEACH_LANES,
  fields: [lavender, { ...crops, at: crops.at.map(([x, y]) => [x, y < 700 ? 850 : y]) }],
  blocks: [...NIBIRU_SITE.blocks, [170, 700, 600, 1120], [116, 650, 280, 900], [176, 372, 318, 506], [-260, 670, -120, 806]],
  exhibits: [],
  picnic: [350, 590, 230, 120],
  brand: { logo: 'beach-please', keep: ['hype-play', 'the-fool'], acts: ACTS, stands: ['#12101c', '#a81bb8', '#1f9e3c', '#7a1fc8', '#d21fd6', '#2b2544', '#49b95a'] },
  extra: (k, at) => {
    k.at(X(MAIN.x - OX), 0, Z(MAIN.y - OY), MAIN.ry, 0.9, () => stageFloor(k))
    // gonflabilele roz de pe gazonul de lângă intrare
    for (const [p, s, turn] of [[[404, 452], 1, 0.4], [[470, 478], 0.8, 2], [[450, 520], 0.9, -0.8]] as const) { const [x, z] = at([...p]); k.at(x, 0, z, turn, s, () => neonFloat(k)) }
  },
}
export const beachWorld = costinesti(site, { x: X(560 - OX), z: Z(790 - OY), half: 165, turn: 2.75 })
