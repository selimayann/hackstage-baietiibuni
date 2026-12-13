// Owner: Onete. Aleile Beach, Please!, în pixelii planului NIBIRU: e același teren, dar parcul din vest e acum câmpul Main Stage.
// Planul oficial al festivalului (beach-please.ro/camping) e rotit cu vreo 20°; trecerea: x' = 1.389x + 0.683y − 1164.6, y' = −0.5536x + 1.3935y + 144.2.
import { SHARED_LANES, type Lane } from '../nibiru/lanes'

export const BEACH_LANES: Lane[] = [
  ...SHARED_LANES,
  // rondul mare → aleea barurilor
  { at: [[373, 770], [430, 752], [500, 724], [560, 692], [592, 668]], w: 3.6 },
  // rondul mare → pasarela Main Stage
  { at: [[373, 770], [377, 790], [380, 808]], w: 4, bare: true },
  // rondul mare → platforma VIP
  { at: [[373, 770], [338, 764], [300, 752], [272, 742]], w: 3 },
  // rondul mic → spital
  { at: [[338, 557], [300, 566], [256, 558], [214, 556]], w: 3 },
]
