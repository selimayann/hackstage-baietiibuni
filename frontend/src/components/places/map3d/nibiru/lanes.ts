// Owner: Onete. Aleile NIBIRU, în pixeli din planul oficial. Stau separat pentru că le folosesc și terenul, și așezarea standurilor:
// niciun stand nu ajunge pe o alee.
export type P = [number, number]

/** Marginea nisipului dinspre festival; de-a lungul ei merge faleza. */
export const FALEZA: P[] = [[1244, -60], [1262, 150], [1292, 320], [1322, 440], [1324, 560], [1282, 660], [1274, 900], [1290, 1000], [1306, 1080], [1300, 1150], [1272, 1200], [1256, 1340]]
/** Puncte și lățime în unități. Pe ele merg oamenii și rutele. Fiecare alee leagă două locuri; niciuna nu se termină în gol. */
export interface Lane { at: P[]; w: number; bare?: boolean }
/** Aleile de pe teren, aceleași și la NIBIRU, și la Beach, Please! */
export const SHARED_LANES: Lane[] = [
  // camping → promenadă, pe lângă parcul de distracții
  { at: [[430, 118], [430, 222], [390, 240], [322, 258], [286, 296], [264, 336]], w: 4 },
  // parcări → Poarta 1, peste calea ferată
  { at: [[-400, 326], [-200, 326], [-62, 326], [50, 318]], w: 4, bare: true },
  // trecerea peste linii → peronul autogării
  { at: [[14, 322], [8, 350], [6, 386]], w: 3.4 },
  // Poarta 1 → promenadă → Central Stage → Poarta 2
  { at: [[50, 318], [130, 318], [210, 320], [286, 322], [324, 331], [344, 354], [366, 386], [420, 416], [520, 420], [690, 421], [800, 425], [900, 440], [985, 468], [1050, 530], [1085, 620], [1088, 720], [1094, 826], [1097, 920], [1108, 990], [1160, 1050], [1215, 1085], [1215, 1150]], w: 7.4 },
  // Poarta 2 → faleză
  { at: [[1215, 1150], [1252, 1176], ...FALEZA.slice(0, -2).toReversed()], w: 4.4 },
  // strada centrală: promenadă → rondul mare → arenă
  { at: [[684, 418], [680, 520], [645, 592]], w: 6 }, { at: [[645, 592], [681, 655], [681, 740], [681, 826]], w: 5.6 },
  // berărie → parcul planetelor → arenă
  { at: [[340, 378], [349, 430], [343, 500], [338, 557]], w: 4.4 },
  { at: [[338, 557], [328, 640], [343, 715], [373, 770], [430, 840], [505, 878], [570, 884], [592, 862], [604, 826]], w: 4.4 },
  { at: [[604, 826], [590, 770], [588, 700], [594, 640], [645, 592]], w: 3.6 },
  { at: [[338, 557], [450, 561], [560, 564], [645, 592]], w: 4 },
  // latura de nord a arenei
  { at: [[604, 826], [760, 827], [900, 827], [1094, 826]], w: 5.6 },
  // arcul de sub Fashion Street, apoi pe lângă teatru
  { at: [[645, 592], [692, 630], [740, 642], [785, 646]], w: 4 }, { at: [[785, 646], [835, 638], [880, 612], [930, 588]], w: 4 },
  { at: [[930, 588], [980, 606], [990, 660], [992, 720], [1006, 772], [1030, 826]], w: 3.6 },
  // grădina
  { at: [[785, 646], [740, 733], [694, 826]], w: 3.2 }, { at: [[785, 646], [786, 690], [818, 726], [852, 746], [872, 826]], w: 3 }, { at: [[681, 735], [740, 733], [838, 738]], w: 3 },
  // Fashion Street, printre cele două rânduri de magazine
  { at: [[645, 592], [700, 560], [790, 559], [880, 560], [930, 588]], w: 3.2 },
  { at: [[680, 522], [732, 490], [830, 461], [900, 440]], w: 4 },
]
/** Aleile Muzeului Planetelor: sunt doar la NIBIRU. */
const MUSEUM_LANES: Lane[] = [
  // prin muzeu, printre planete, și în sus spre rondul mare
  { at: [[373, 770], [430, 767], [500, 768], [556, 779], [590, 770]], w: 3.6 },
  // Muzeul Planetelor: cercul din jurul planetei NIBIRU și drumurile de la o planetă la alta
  { at: Array.from({ length: 13 }, (_, i): P => [485 + 47 * Math.cos(i * 0.5236), 710 + 47 * Math.sin(i * 0.5236)]), w: 2.6 },
  { at: [[483, 664], [476, 610], [464, 562]], w: 2.6 }, { at: [[445, 686], [424, 664], [380, 650], [329, 642]], w: 2.6 }, { at: [[531, 700], [560, 696], [588, 700]], w: 2.6 },
  { at: [[332, 682], [278, 696], [226, 712], [202, 762], [184, 818], [178, 880], [204, 926], [264, 938], [320, 918], [336, 872], [338, 826], [373, 770]], w: 3 },
  { at: [[193, 790], [250, 804], [316, 796], [373, 770]], w: 2.6 }, { at: [[320, 918], [376, 928], [428, 908], [474, 866]], w: 2.6 },
  // spre balonul din parc
  { at: [[264, 938], [262, 958], [260, 984]], w: 2.4 },
]
export const LANES: Lane[] = [...SHARED_LANES, ...MUSEUM_LANES]
/** Rondurile: [x, y, raza în unități]. */
export const RINGS: [number, number, number][] = [[338, 557, 5], [373, 770, 7.4], [645, 592, 6.4], [740, 733, 4.4], [785, 646, 3.6], [930, 588, 4.2]]
