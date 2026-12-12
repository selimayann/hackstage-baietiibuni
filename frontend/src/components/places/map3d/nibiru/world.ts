// Owner: Onete. Terenul NIBIRU: aleile, parcul, promenada, calea ferată, satul și plaja, după planul oficial. Coordonate în pixeli din plan.
import * as THREE from 'three'
import { seeded, type Hex, type Kit } from '../kit'
import { RADIUS } from '../models'
import type { Spot3D } from '../planets'
import { edgeX, inside, plateOutline, ribbon, rocks, S, tree, X, Z, type Walk, type World } from '../scenery'
import { guest, SHIRTS, sitter } from './models'
import { EXHIBITS, OX, OY, PARKS } from './places'

type P = [number, number]
const plate = { half: 237, top: -158, bottom: 162, corner: 20 }
const wx = (px: number) => X(px - OX)
const wz = (py: number) => Z(py - OY)

const COAST: P[] = [[-60, 1408], [150, 1436], [290, 1444], [480, 1440], [650, 1424], [830, 1428], [1000, 1420], [1340, 1402]]
/** Linia mării, în unități 3D, la un z dat. */
const coast = (z: number) => {
  const y = z / S + 320 + OY
  const i = Math.min(COAST.length - 2, Math.max(0, COAST.findIndex((c) => c[0] > y) - 1))
  const [[y0, x0], [y1, x1]] = [COAST[i], COAST[i + 1]]
  const t = THREE.MathUtils.smoothstep(y, y0, y1)
  return wx(x0 + (x1 - x0) * t) + Math.sin(z / 9) * 0.7
}

const smooth = (points: P[], closed: boolean, n: number) => new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(wx(x), 0, wz(y))), closed, 'centripetal').getSpacedPoints(n).map((p) => new THREE.Vector2(p.x, p.z))

/** Iarba: câmpul de nord, parcul planetelor, peluzele dintre alei și fâșiile de pe margini. */
const GREENS: P[][] = [
  [[98, -60], [1330, -60], [1362, 120], [1352, 262], [1250, 292], [1000, 292], [760, 296], [600, 268], [470, 218], [330, 206], [220, 228], [130, 262], [98, 240]],
  [[112, 660], [205, 655], [215, 575], [322, 585], [332, 655], [350, 730], [420, 815], [520, 885], [592, 915], [592, 1040], [520, 1105], [340, 1140], [190, 1140], [130, 1080], [108, 860]],
  [[358, 575], [440, 572], [560, 578], [592, 600], [588, 640], [500, 692], [392, 742], [358, 700], [346, 640]],
  [[400, 772], [520, 722], [594, 678], [596, 780], [594, 895], [520, 878], [440, 830]],
  [[395, 432], [430, 448], [560, 552], [360, 545], [352, 500]],
  [[694, 636], [775, 654], [728, 722], [694, 726]], [[694, 744], [728, 746], [742, 752], [700, 806], [694, 806]],
  [[800, 662], [846, 722], [760, 724]], [[762, 746], [846, 748], [896, 808], [714, 808]],
  [[806, 640], [866, 618], [852, 670], [858, 716]],
  [[706, 528], [748, 490], [840, 464], [900, 462], [880, 474], [770, 498], [735, 540]],
  [[694, 438], [780, 436], [700, 502]], [[985, 388], [1072, 400], [1010, 438]], [[1102, 506], [1166, 502], [1150, 575], [1118, 545]],
  [[1096, 590], [1120, 584], [1114, 668], [1096, 640]], [[1136, 610], [1180, 600], [1186, 800], [1176, 1030], [1140, 1030], [1126, 860]],
  [[694, 826], [722, 826], [724, 890], [694, 920]], [[808, 826], [892, 828], [890, 1046], [872, 1060], [872, 905], [808, 892]],
  [[545, 1050], [600, 1060], [880, 1070], [1040, 1078], [1160, 1150], [1080, 1172], [880, 1120], [600, 1112]],
  [[124, 370], [198, 372], [190, 400], [128, 520], [116, 600]],
  [[-425, -60], [4, -60], [4, 1340], [-425, 1340]], [[78, 1176], [330, 1182], [640, 1180], [900, 1180], [1190, 1186], [1250, 1230], [1250, 1340], [78, 1340]],
]
/** Platformele de lemn de sub standuri. */
const DECKS: P[][] = [
  [[382, 372], [672, 352], [672, 384], [400, 390]], [[700, 350], [920, 350], [920, 386], [700, 386]], [[418, 440], [546, 440], [546, 470], [470, 468]],
  [[700, 570], [890, 566], [888, 616], [700, 612]], [[760, 500], [900, 486], [930, 520], [880, 552], [764, 550]], [[900, 478], [1000, 530], [1062, 610], [1066, 690], [1020, 760], [962, 740], [990, 650], [960, 560]],
  [[597, 640], [672, 640], [672, 808], [612, 808], [604, 720]],
]
/** Marginea nisipului dinspre festival; de-a lungul ei merge faleza de lemn. */
const FALEZA: P[] = [[1244, -60], [1262, 150], [1292, 320], [1322, 440], [1324, 560], [1282, 660], [1274, 900], [1284, 1060], [1262, 1180], [1250, 1330]]
/** Aleile: puncte, lățime în unități. Pe ele merg oamenii și rutele. */
const LANES: { at: P[]; w: number }[] = [
  { at: [[430, 120], [430, 200], [430, 290]], w: 5 },
  { at: [[-400, 326], [-200, 326], [-62, 326], [50, 318]], w: 4 },
  { at: [[-74, 180], [-74, 326], [-74, 470]], w: 3.4 },
  { at: [[50, 318], [130, 318], [230, 340], [330, 352], [400, 402], [520, 414], [690, 418], [800, 424], [900, 440], [985, 468], [1050, 530], [1085, 620], [1088, 720], [1082, 826], [1072, 920], [1096, 1000], [1160, 1050], [1215, 1085], [1215, 1150]], w: 8 },
  { at: [[1215, 1150], [1240, 1180], ...FALEZA.slice(0, -2).toReversed()], w: 4.4 },
  { at: [[684, 330], [684, 418], [680, 520], [645, 592], [683, 655], [683, 740], [683, 822]], w: 6 },
  { at: [[330, 352], [342, 430], [328, 500], [338, 557]], w: 5 },
  { at: [[338, 557], [330, 640], [345, 720], [373, 770], [430, 840], [520, 895], [612, 920], [612, 822]], w: 5.4 },
  { at: [[373, 770], [430, 744], [520, 706], [590, 656], [645, 592]], w: 4.6 },
  { at: [[338, 557], [450, 560], [560, 564], [645, 592]], w: 4.6 },
  { at: [[400, 402], [500, 488], [578, 552], [645, 592]], w: 4.6 },
  { at: [[612, 822], [760, 818], [900, 820], [1082, 826]], w: 7 },
  { at: [[645, 592], [715, 622], [785, 644], [870, 608], [930, 590], [985, 640], [970, 720], [1010, 780], [1082, 826]], w: 4.4 },
  { at: [[785, 644], [740, 733], [690, 818]], w: 3.8 }, { at: [[785, 644], [850, 736], [910, 820]], w: 3.8 }, { at: [[683, 735], [740, 733], [850, 736]], w: 3.6 },
  { at: [[645, 592], [700, 558], [790, 560], [870, 560], [930, 590]], w: 3.4 },
  { at: [[680, 520], [730, 478], [830, 452], [900, 440]], w: 4.4 },
  { at: [[760, 818], [748, 870], [743, 930]], w: 9 },
  { at: [[900, 820], [925, 880], [1010, 900], [1072, 920]], w: 5 },
]
/** Drumul din parcări și autogară, peste calea ferată. */
const ROADS: P[][] = [[[-425, 305], [-250, 305], [-60, 305], [10, 310], [128, 318]], [[-62, -60], [-62, 120], [-62, 305], [-62, 480], [-62, 700]]]
/** Strada Henri Coandă, cu pensiunile ei: sunt reale, imediat la sud de festival. */
const COANDA: P[] = [[84, 1212], [400, 1204], [800, 1208], [1240, 1216]]
/** Gardul festivalului: două bucăți, între Poarta 1 (vest) și Poarta 2 (sud-est). */
const FENCE: P[][] = [
  [[128, 236], [240, 232], [330, 226], [412, 226]],
  [[448, 226], [540, 268], [610, 316], [930, 320], [1060, 292], [1170, 288], [1282, 322], [1306, 430], [1306, 566], [1262, 640], [1250, 760], [1252, 930], [1272, 1030], [1290, 1096]],
  [[1140, 1096], [1150, 1166], [1040, 1172], [880, 1172], [600, 1172], [420, 1172], [210, 1172], [116, 1150], [94, 1040], [90, 800], [90, 560], [104, 420], [128, 400]],
]
/** Șirurile de copaci de pe margini. */
const HEDGES: P[][] = [
  [[170, 272], [240, 256], [330, 236], [450, 236], [520, 282], [580, 330], [680, 336]], [[700, 336], [920, 338]], [[1060, 306], [1120, 306], [1230, 316], [1290, 400]],
  [[1290, 590], [1236, 620], [1216, 700], [1222, 800], [1226, 900], [1226, 1000]], [[118, 400], [104, 560], [104, 760], [108, 960], [130, 1120], [220, 1160]],
  [[590, 1100], [596, 1040], [592, 940]], [[892, 1000], [890, 1080], [1000, 1096], [1100, 1120], [1170, 1150]], [[350, 420], [400, 424], [560, 432], [672, 436]], [[694, 626], [760, 632], [850, 622]],
  [[694, 812], [900, 812]], [[4, -30], [0, 260]], [[0, 380], [2, 900]], [[92, -30], [96, 240]],
]

const LAVENDER = { color: '#9a7be0', tall: 1 }
const WHEAT = { color: '#e0bd62', tall: 0.8 }
const SUN = { color: '#5f9a44', tall: 1.5, head: true }
const VINE = { color: '#4f8f4a', tall: 1.1 }
type Crop = { color: Hex; tall: number; head?: boolean }
const FIELDS: { at: P[]; plants: Crop[] }[] = [
  { at: [[730, 2], [1190, 2], [1190, 250], [730, 250]], plants: [LAVENDER, SUN, LAVENDER] },
  { at: [[-400, 650], [-88, 650], [-88, 1290], [-400, 1290]], plants: [WHEAT, VINE, LAVENDER, WHEAT, SUN] },
]
const sunflower = (k: Kit) => { k.cyl(0.07, 0.07, 1, '#4f8f3a', 0, 0, 0, 4); k.geo(new THREE.CircleGeometry(0.62, 8), '#ffc928', 0, 1.2, 0.1, { rx: -0.5 }); k.geo(new THREE.CircleGeometry(0.28, 6), '#5a3a1c', 0, 1.22, 0.14, { rx: -0.5 }) }
const fencePanel = (k: Kit) => { k.box(0.18, 2.6, 0.18, '#2b2544', -2); k.box(3.9, 1.7, 0.06, '#ffffff', 0, 0.3); for (const y of [0.2, 2.1, 2.5]) k.box(4, 0.08, 0.1, '#3a3350', 0, y) }
const tuft = (k: Kit) => k.as('grass', () => { for (let i = 0; i < 4; i++) { const g = new THREE.BufferGeometry(); const a = i * 1.7; const [x, z] = [Math.cos(a) * 0.3, Math.sin(a) * 0.3]; g.setAttribute('position', new THREE.Float32BufferAttribute([x - 0.12, 0, z, x + 0.12, 0, z, x * 1.9, 0.75 + (i % 2) * 0.3, z * 1.9], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); k.geo(g, '#ffffff') } })
const flowers = (k: Kit) => k.as('grass', () => { for (let i = 0; i < 7; i++) { const a = i * 2.4; const r = 0.2 + i * 0.13; k.geo(new THREE.OctahedronGeometry(0.22), '#ffffff', Math.cos(a) * r, 0.3 + (i % 3) * 0.12, Math.sin(a) * r) } })
const bush = (k: Kit) => k.as('leaf', () => { for (const [x, z, r] of [[0, 0, 1], [0.9, 0.3, 0.7], [-0.8, -0.2, 0.75]]) k.geo(new THREE.IcosahedronGeometry(r, 1), '#ffffff', x, r * 0.6, z) })
const bench = (k: Kit) => k.as('wood', () => { k.box(2.8, 0.14, 0.8, '#ffffff', 0, 0.6); k.box(2.8, 0.7, 0.12, '#ffffff', 0, 0.8, -0.42, { rx: -0.2 }); for (const x of [-1.1, 1.1]) k.box(0.16, 0.6, 0.7, '#4a4460', x) })
const blanket = (k: Kit) => { k.box(3.2, 0.06, 2.6, '#ffffff', 0, 0.1); for (const x of [-1, 0, 1]) k.box(0.3, 0.07, 2.6, '#f6f3fa', x, 0.1); k.box(0.8, 0.5, 0.6, '#b98a5e', 1, 0.15, -0.7); k.cyl(0.12, 0.12, 0.5, '#7ee2a8', 0.2, 0.15, -0.6, 6) }
const parasol = (k: Kit) => { k.cyl(0.08, 0.08, 2.9, '#f6f3fa', 0, 0, 0, 6); k.geo(new THREE.ConeGeometry(2, 0.95, 12, 1, true), '#ffffff', 0, 2.9, 0); k.geo(new THREE.CylinderGeometry(2, 2, 0.28, 12, 1, true), '#f2ecdd', 0, 2.3, 0) }
const thatch = (k: Kit) => { k.cyl(0.11, 0.13, 2.8, '#8a5a34', 0, 0, 0, 6); k.as('leaf', () => { k.geo(new THREE.ConeGeometry(2.1, 1.2, 12, 1, true), '#e6c27c', 0, 2.9, 0); k.geo(new THREE.ConeGeometry(1.2, 0.8, 10, 1, true), '#d0a75c', 0, 3.4, 0) }) }
const lounger = (k: Kit) => { k.box(0.85, 0.12, 1.5, '#ffffff', 0, 0.42, 0.35); k.box(0.85, 0.12, 0.9, '#ffffff', 0, 0.62, -0.75, { rx: 0.55 }); for (const z of [-0.5, 0.95]) k.box(0.8, 0.42, 0.08, '#b98a5e', 0, 0, z) }
const sunbather = (k: Kit) => { k.box(0.5, 0.22, 0.95, '#ffffff', 0, 0.56, -0.1); k.box(0.42, 0.18, 0.9, '#e8b890', 0, 0.56, 0.75); k.ball(0.24, '#e8b890', 0, 0.98, -0.85, 0) }
const swimmer = (k: Kit) => { k.geo(new THREE.TorusGeometry(0.75, 0.26, 6, 14).rotateX(Math.PI / 2), '#ffffff', 0, 0.2, 0); k.cyl(0.3, 0.3, 0.6, '#e8b890', 0, 0.1, 0, 6); k.ball(0.28, '#e8b890', 0, 0.95, 0, 0) }

/** Acoperiș în patru ape. */
const roof = (r: number) => { const g = new THREE.ConeGeometry(r, 2.2, 4).toNonIndexed(); g.deleteAttribute('normal'); return g }

const within = (x: number, z: number, poly: THREE.Vector2[]) => {
  let on = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]]
    if (a.y > z !== b.y > z && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) on = !on
  }
  return on
}

function ground(k: Kit, spots: Spot3D[], few: boolean): Walk[] {
  const rand = seeded(11)
  const rows = Array.from({ length: 91 }, (_, i) => plate.top + (i / 90) * (plate.bottom - plate.top))
  const land = (inset: number): P[] => [...rows.map((z): P => [-edgeX(z, plate), z]), ...rows.toReversed().map((z): P => [Math.min(coast(z) - inset, edgeX(z, plate)), z])]
  k.flat(plateOutline(plate), '#6b5a70', -7, 4)
  rocks(k, plate, '#6b5a70')
  k.as('paving', () => k.flat(land(0), '#e2cfae', -3, 3))
  // plaja: nisipul de la faleză până la mare, cu fâșia udă de la mal
  const inner = smooth(FALEZA, false, 80)
  const sand = (from: (z: number) => number, to: (z: number) => number, color: Hex, y: number) => k.flat([...rows.map((z): P => [from(z), z]), ...rows.toReversed().map((z): P => [to(z), z])].filter(([x, z]) => inside(x, z, plate, -0.1)), color, y, 0, { kind: 'sand' })
  const shore = (z: number) => inner.reduce((a, p) => (Math.abs(p.y - z) < Math.abs(a.y - z) ? p : a)).x
  sand(shore, coast, '#f6dda6', 0.1)
  sand((z) => coast(z) - 3.4, coast, '#cfae78', 0.14)

  const greens = GREENS.map((g) => smooth(g, true, 60).map((p) => new THREE.Vector2(THREE.MathUtils.clamp(p.x, -edgeX(p.y, plate), edgeX(p.y, plate)), THREE.MathUtils.clamp(p.y, plate.top + 0.5, plate.bottom - 0.5))))
  greens.forEach((g, i) => k.flat(g.map((p): P => [p.x, p.y]), i > 1 && i < 16 ? '#6fb85f' : '#5da653', 0.08 + i * 0.004, 0, { kind: 'grass' }))
  DECKS.forEach((d, i) => k.flat(smooth(d, true, 40).map((p): P => [p.x, p.y]), '#b98a5e', 0.2 + i * 0.006, 0, { kind: 'wood' }))

  const walks: Walk[] = LANES.map(({ at, w }, i) => {
    const line = smooth(at, false, Math.max(14, at.length * 7)).filter((p) => inside(p.x, p.y, plate, 1))
    k.flat(ribbon(line, w + 0.7), '#b79a6c', 0.28 + i * 0.008)
    k.flat(ribbon(line, w), '#f1e0be', 0.3 + i * 0.008, 0, { kind: 'paving' })
    return { line, width: w, length: line.slice(1).reduce((n, p, j) => n + p.distanceTo(line[j]), 0) }
  })
  for (const [x, y, r] of [[338, 557, 5], [373, 770, 7.4], [645, 592, 6.4], [740, 733, 4.4], [785, 644, 3.6], [930, 587, 4.2]]) {
    k.disc(r, '#f1e0be', wx(x), 0.46, wz(y), { kind: 'paving' })
    k.cyl(r * 0.56, r * 0.56, 0.7, '#e8dcc4', wx(x), 0.3, wz(y), 32)
    k.disc(r * 0.5, '#6fb85f', wx(x), 1.02, wz(y), { kind: 'grass' })
    k.at(wx(x), 0.4, wz(y), 1, r / 5.5, () => tree(k, 'round', '#3f9a58', rand))
  }
  // piața arenei, cu spirala din planul oficial
  k.disc(17.5, '#e8cf9f', wx(745), 0.5, wz(900), { kind: 'paving' })
  for (const a of [0, 2.1, 4.2]) k.geo(new THREE.RingGeometry(6, 14.5, 30, 1, a, 1.5).rotateX(-Math.PI / 2), '#f8ecd2', wx(745), 0.53, wz(900))

  // drumurile și calea ferată
  const roads = [...ROADS, COANDA].map((r) => smooth(r, false, 50).filter((p) => inside(p.x, p.y, plate, 0.6)))
  roads.forEach((r, i) => { k.flat(ribbon(r, 6.4), '#6d7088', 0.2 + i * 0.01, 0, { kind: 'asphalt' }); r.forEach((p, n) => { const q = r[n + 1]; if (q && n % 2) k.strip(0.22, 1.8, '#f6f3fa', p.x, 0.26, p.y, { ry: Math.atan2(q.x - p.x, q.y - p.y) }) }) })
  for (const x of [32, 62]) {
    const [len, mid] = [plate.bottom - plate.top - 3, (plate.bottom + plate.top) / 2]
    k.box(4, 0.35, len, '#8d8496', wx(x), 0, mid)
    for (const s of [-0.9, 0.9]) k.box(0.22, 0.3, len, '#d5d2de', wx(x) + s, 0.5, mid)
    for (let z = plate.top + 3; z < plate.bottom - 2; z += 2.4) k.box(2.9, 0.2, 0.6, '#6a4b3a', wx(x), 0.35, z)
  }
  // trenul, care vine și pleacă din gară
  k.rider([wx(62), 0.8, wz(230)], [wx(62), 0.8, wz(960)], 0.045, (t) => {
    for (let i = 0; i < 4; i++) {
      const z = i * 15.4 - 23
      t.rbox(3.2, 3.4, 14.8, i === 0 || i === 3 ? '#7c3aed' : '#f6f3fa', 0, 0.3, z, 0.6, { kind: 'gloss' })
      t.rbox(3.26, 1, 13, '#22304f', 0, 1.9, z, 0.2, { kind: 'gloss' })
      t.box(3.28, 0.3, 14, '#ff4fa3', 0, 1.1, z)
      t.box(2.4, 0.3, 14, '#39405e', 0, 0, z)
    }
    for (const x of [-0.9, 0.9]) t.ball(0.26, '#fff1d0', x, 1.4, 30.5, 0, { glow: true })
  }, true)
  k.box(16, 0.5, 10, '#6d7088', wx(47), 0.3, wz(314), { kind: 'asphalt' }) // trecerea peste linii

  // gardul, din panouri de 4 unități cu pânză
  const fence = FENCE.flatMap((f) => { const line = smooth(f, false, Math.round(new THREE.CatmullRomCurve3(f.map(([x, y]) => new THREE.Vector3(wx(x), 0, wz(y)))).getLength() / 4)); line.forEach((p, i) => {
    const q = line[i + 1]
    if (q) k.at((p.x + q.x) / 2, 0.1, (p.y + q.y) / 2, -Math.atan2(q.y - p.y, q.x - p.x), p.distanceTo(q) / 4, () => k.copy('fence', i % 4 ? '#4b2f78' : '#ff4fa3', fencePanel))
  }); return line })

  // câmpurile din jur: rânduri de lavandă, floarea-soarelui și grâu, cum sunt și pe teren
  const fields = FIELDS.map(({ at }) => at.map(([x, y]) => new THREE.Vector2(wx(x), wz(y))))
  FIELDS.forEach(({ at: [[x0, y0], [x1], [, y1]], plants }) => {
    const [a, b, c, d] = [Math.max(wx(x0), -plate.half + 4), wx(x1), wz(y0), Math.min(wz(y1), plate.bottom - 4)]
    k.box(b - a, 0.12, d - c, '#7a5a3c', (a + b) / 2, 0.1, (c + d) / 2, { kind: 'sand' })
    for (let z = c + 1.2, i = 0; z < d - 0.8; z += few ? 3.4 : 2.3, i++) {
      const plant = plants[Math.floor(i / 5) % plants.length]
      const [from, to] = [Math.max(a, -edgeX(z, plate) + 2), Math.min(b, edgeX(z, plate) - 2)]
      k.geo(new THREE.CylinderGeometry(0.72, 0.95, to - from, few ? 5 : 7, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, plant.tall, 1), plant.color, (from + to) / 2, 0.15, z, { kind: 'leaf' })
      if (plant.head) for (let x = from + 1; x < to; x += few ? 5 : 2.6) k.at(x + rand(), plant.tall * 0.9, z, rand() * 0.6, 1, () => k.copy('sunflower', '#ffffff', sunflower))
    }
  })

  const near = (x: number, z: number, r: number) =>
    !inside(x, z, plate, r + 1) || x + r > coast(z) - 2 ||
    x > shore(z) - 3.5 || fence.some((p) => Math.hypot(p.x - x, p.y - z) < 1 + r) || Math.hypot(wx(430) - x, (wz(118) - z) * 2.4) < 66 || fields.some((f) => within(x, z, f)) || PARKS.some(([a, b]) => Math.abs(x - wx(a)) < 41 + r && Math.abs(z - wz(b)) < 34 + r) || spots.some((s) => s.model !== 'museum' && Math.hypot(X(s.x) - x, Z(s.y) - z) < (RADIUS[s.model] ?? 3.4) * (s.scale ?? 1) + r) ||
    walks.some((w, i) => w.line.some((p) => Math.hypot(p.x - x, p.y - z) < LANES[i].w / 2 + r + 0.6)) ||
    EXHIBITS.some(([a, b, size]) => Math.hypot(wx(a) - x, wz(b) - z) < size * 1.15 + r) || roads.some((l) => l.some((p) => Math.hypot(p.x - x, p.y - z) < 4.6 + r)) || (x > wx(16) && x < wx(78))
  const used: [number, number, number][] = []
  const free = (x: number, z: number, r: number) => !near(x, z, r) && used.every(([a, b, c]) => Math.hypot(a - x, b - z) > c + r) && !!used.push([x, z, r])
  const colors = ['#3f9a58', '#57b26a', '#2f8050', '#7fbf5c', '#8a9a3f']
  const plant = (x: number, z: number, size: number) => k.at(x, 0, z, rand() * 6, size, () => tree(k, rand() > 0.22 ? 'round' : 'pine', colors[Math.floor(rand() * colors.length)], rand))

  for (const h of HEDGES) {
    const line = smooth(h, false, Math.round(h.length * (few ? 7 : 11)))
    for (const p of line) { const [x, z] = [p.x + (rand() - 0.5) * 3, p.y + (rand() - 0.5) * 3]; if (free(x, z, 1.1)) plant(x, z, 0.7 + rand() * 0.4) }
  }
  for (let i = 0, n = 0; i < 4000 && n < (few ? 150 : 300); i++) {
    const [x, z] = [(rand() - 0.5) * 2 * plate.half, plate.top + rand() * (plate.bottom - plate.top)]
    if (greens.some((g) => within(x, z, g)) && free(x, z, 1.5)) { n++; plant(x, z, 0.65 + rand() * 0.5) }
  }
  // palmierii arenei
  for (const [x, y] of [[682, 900], [672, 940], [676, 985], [690, 1012], [806, 900], [812, 940], [810, 985], [798, 1012], [712, 868], [776, 868], [600, 985], [884, 985]]) k.at(wx(x), 0.2, wz(y), rand() * 6, 1.25, () => tree(k, 'palm', '#3f9a58', rand))

  // pensiunile de pe Strada Henri Coandă
  for (let i = 0; i < 12; i++) {
    const [x, z] = [wx(130 + i * 92), wz(1262 + (i % 2) * 8)]
    const [w, d, h] = [10 + rand() * 2, 7.6, 6 + (i % 3) * 2]
    k.rbox(w, h, d, ['#f6efe2', '#f3d9c4', '#dfe6ee', '#fbe7b8'][i % 4], x, 0, z, 0.25, { kind: 'house' })
    k.geo(roof(w * 0.76).scale(1, 1.2, 0.78), ['#c25a3c', '#a8473a', '#8a4a5a'][i % 3], x, h + 1.3, z, { ry: Math.PI / 4 })
    for (let y = 2.6; y < h - 1; y += 2) { k.box(w * 0.8, 0.14, 1.1, '#f6f3fa', x, y, z - d / 2 - 0.5); k.box(w * 0.8, 0.6, 0.08, '#cfd3e2', x, y + 0.1, z - d / 2 - 1) }
    k.box(1.4, 2, 0.1, '#8a5a34', x, 0, z - d / 2 - 0.05)
    if (i % 3 === 1) { k.rbox(6, 0.3, 4, '#f6f3fa', x + 9.6, 0.1, z + 2, 0.1); k.box(5.2, 0.1, 3.2, '#5ad8f2', x + 9.6, 0.4, z + 2, { kind: 'gloss' }) }
  }

  // ---------- plaja: sectoare cu umbrele aliniate, loc de volei, salvamar, ponton
  const busy = (z: number) => [[760, 13], [905, 12], [600, 7], [430, 4.5], [1065, 4.5], [215, 4.5]].some(([y, r]) => Math.abs(z - wz(y)) < r)
  const sectors = ['#ff4fa3', '', '#f6f3fa', '#5ad8f2', '', '#ffc53d']
  for (let z = plate.top + 9; z < plate.bottom - 10; z += few ? 6.6 : 5) {
    const color = sectors[Math.floor((z - plate.top) / 34) % sectors.length]
    const room = coast(z) - 5.5 - (shore(z) + 4)
    for (let n = 0; n < Math.floor(room / 5) && !busy(z); n++) {
      const x = coast(z) - 6.5 - n * 5
      k.at(x, 0.1, z, 0, 1, () => (color ? k.copy('parasol', color, parasol) : k.copy('thatch', '#ffffff', thatch)))
      for (const s of [-1.25, 1.25]) k.at(x + 0.6, 0.1, z + s, Math.PI / 2, 1, () => { k.copy('lounger', color || '#fff6e4', lounger); if (rand() < (few ? 0.25 : 0.4)) k.copy('sunbather', ['#ff4fa3', '#2f5bd6', '#ffd84a', '#7c3aed'][Math.floor(rand() * 4)], sunbather) })
    }
  }
  const beach = (y: number, off: number) => [coast(wz(y)) - off, wz(y)] as const
  { // volei
    const [x, z] = beach(905, 11.5)
    k.box(9, 0.08, 17, '#fbe8bd', x, 0.14, z, { kind: 'sand' })
    for (const s of [-1, 1]) { k.box(0.2, 0.05, 17, '#2f5bd6', x + s * 4.5, 0.22, z); k.box(9, 0.05, 0.2, '#2f5bd6', x, 0.22, z + s * 8.5); k.cyl(0.12, 0.12, 3.4, '#ffc53d', x + s * 5.2, 0, z, 8) }
    for (const y of [1.9, 2.4, 2.9]) k.box(10.4, 0.06, 0.06, '#f6f3fa', x, y, z)
    for (let i = 0; i < 8; i++) k.at(x + ((i * 5) % 7) - 3, 0.15, z + (i < 4 ? -1 : 1) * (2.4 + (i % 3) * 2), i < 4 ? 0 : Math.PI, 1, () => k.copy('guest', SHIRTS[i % 5], guest))
    k.ball(0.35, '#ffd84a', x + 1, 4.2, z - 0.6, 1)
  }
  for (const y of [430, 1065, 215]) { // foișorul salvamarului
    const [x, z] = beach(y, 7)
    k.at(x, 0.1, z, Math.PI / 2, 1, () => { for (const a of [-1.3, 1.3]) for (const b of [-1.3, 1.3]) k.bar([a * 1.3, 0, b * 1.3], [a, 3, b], 0.14, '#f6f3fa'); k.rbox(3.6, 0.3, 3.6, '#f6f3fa', 0, 3, 0, 0.08); k.rbox(2.8, 2.2, 2.6, '#ff3b4e', 0, 3.3, -0.3, 0.15); k.geo(new THREE.ConeGeometry(2.8, 1.2, 4).rotateY(Math.PI / 4), '#f6f3fa', 0, 6.1, -0.2); k.bar([0, 0, 3.6], [0, 3, 1.8], 0.3, '#f6f3fa'); k.cyl(0.05, 0.05, 3, '#f6f3fa', 1.7, 5.4, 1.2, 6); k.box(0.05, 0.9, 1.4, '#7ee2a8', 1.7, 7.4, 1.9) })
  }
  { // pontonul, cu hidrobiciclete și plăci SUP
    const z = wz(600)
    const x0 = coast(z) - 7
    k.box(24, 0.4, 3.4, '#c99a66', x0 + 12, 0.5, z, { kind: 'wood' }); k.box(8, 0.4, 10, '#c99a66', x0 + 26, 0.5, z, { kind: 'wood' })
    for (let i = 0; i < 6; i++) for (const s of [-1.5, 1.5]) { k.cyl(0.18, 0.18, 4, '#8a5a34', x0 + i * 4.4, -2, z + s, 6); if (i % 2) { k.ball(0.22, '#ffd98a', x0 + i * 4.4, 2.3, z + s, 0, { glow: true }); k.light(x0 + i * 4.4, 2.3, z + s, '#ffc861', 6) } }
    for (let i = 0; i < 4; i++) k.at(x0 + 15 + i * 4, -0.8, z + (i % 2 ? 7.4 : -7.4), 0.3 * i, 1, () => { for (const s of [-0.8, 0.8]) k.rbox(0.7, 0.7, 3.6, ['#ffd84a', '#ff4fa3', '#5ad8f2', '#7ee2a8'][i], s, 0, 0, 0.3, { kind: 'gloss' }); k.rbox(1.9, 0.5, 1.6, '#f6f3fa', 0, 0.7, 0, 0.15) })
    for (let i = 0; i < 6; i++) k.geo(new THREE.SphereGeometry(1, 10, 6).scale(0.5, 0.12, 2), ['#ff7a59', '#f6f3fa', '#5ad8f2'][i % 3], x0 - 2 - i * 1.3, 0.35, z - 4.6)
  }
  for (let i = 0; i < (few ? 16 : 34); i++) { const z = plate.top + 14 + rand() * (plate.bottom - plate.top - 28); k.at(coast(z) + 2.5 + rand() * 9, -0.9, z, rand() * 6, 1, () => k.copy('swimmer', ['#ff4fa3', '#ffd84a', '#f6f3fa', '#5ad8f2'][i % 4], swimmer)) }
  for (let z = plate.top + 8; z < plate.bottom - 8; z += 7) k.ball(0.42, '#ff5a3c', Math.min(coast(z) + 15, edgeX(z, plate) - 2), -0.6, z, 0)

  // ---------- viața din iarbă: flori, tufe, bănci, pături de picnic
  const petals = ['#ff6fae', '#ffd84a', '#f6f3fa', '#b79bff', '#ff8a5a']
  const meadow = (x: number, z: number) => greens.findIndex((g) => within(x, z, g))
  for (let i = 0, n = 0; i < 9000 && n < (few ? 420 : 1500); i++) {
    const [x, z] = [(rand() - 0.5) * 2 * plate.half, plate.top + rand() * (plate.bottom - plate.top)]
    if (meadow(x, z) < 0 || near(x, z, 0.3)) continue
    n++
    // florile cresc în pâlcuri
    const patch = Math.sin(x * 0.11 + 2) * Math.cos(z * 0.13) + Math.sin(x * 0.05 - z * 0.07)
    if (patch > 0.75) k.at(x, 0.15, z, rand() * 6, 0.9 + rand() * 0.6, () => k.copy('flowers', petals[Math.floor(Math.abs(Math.sin(x * 0.04) * 3 + z * 0.02)) % 5], flowers))
    else k.at(x, 0.12, z, rand() * 6, 0.9 + rand(), () => k.copy('tuft', rand() > 0.5 ? '#7cc45e' : '#4f9a48', tuft))
  }
  for (let i = 0, n = 0; i < 3000 && n < (few ? 60 : 150); i++) {
    const [x, z] = [(rand() - 0.5) * 2 * plate.half, plate.top + rand() * (plate.bottom - plate.top)]
    if (meadow(x, z) < 0 || !free(x, z, 1.6)) continue
    n++
    k.at(x, 0, z, rand() * 6, 0.6 + rand() * 0.5, () => k.copy('bush', colors[Math.floor(rand() * 4)], bush))
  }
  for (let i = 0, n = 0; i < 3000 && n < (few ? 18 : 38); i++) { // picnic în parc
    const [x, z] = [wx(115 + rand() * 480), wz(600 + rand() * 540)]
    if (meadow(x, z) < 0 || !free(x, z, 2.6)) continue
    n++
    k.at(x, 0.1, z, rand() * 6, 1, () => { k.copy('blanket', ['#ff4fa3', '#5ad8f2', '#ffc53d', '#c8202f'][n % 4], blanket); for (const [a, b, t] of [[-0.9, 0.5, 2.4], [0.7, 0.8, -2.6]]) k.at(a, 0.1, b, t, 1, () => k.copy('sitter', SHIRTS[(n + (a > 0 ? 1 : 0)) % 5], sitter)) })
  }

  // bărci pe mare
  for (const [i, [x, y]] of [[1500, 300], [1522, 480], [1496, 800]].entries()) k.rider([wx(x), -0.9, wz(y - 70)], [wx(x + 20), -0.9, wz(y + 70)], 0.02 + i * 0.006, (b) => {
    b.geo(new THREE.SphereGeometry(2, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.55, 0.5, 1.6), '#f6f3fa', 0, 1, 0, { kind: 'gloss' })
    b.box(1.6, 0.12, 4.6, '#b98a5e', 0, 1, 0, { kind: 'wood' })
    b.cyl(0.08, 0.08, 7.5, '#d9d5e4', 0, 1, 0.3, 8)
    for (const [w, c] of [[2.9, '#f6f3fa'], [-2, ['#ff4fa3', '#5ad8f2', '#ffc53d'][i]]] as const) b.geo(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, 6.4)])).rotateY(-Math.PI / 2), c, 0, 1.7, 0.3)
    b.ball(0.2, '#fff1d0', 0, 8.6, 0.3, 0, { glow: true })
  }, true)
  // beculețe pe marginea aleilor
  walks.forEach((w, i) => w.line.forEach((p, n) => {
    const next = w.line[n + 1]
    if (!next || n % 5 !== 2) return
    const side = new THREE.Vector2(p.y - next.y, next.x - p.x).normalize().multiplyScalar((LANES[i].w / 2 + 0.9) * (n % 2 ? 1 : -1))
    const [x, z] = [p.x + side.x, p.y + side.y]
    if (spots.some((s) => Math.hypot(X(s.x) - x, Z(s.y) - z) < (s.model === 'entrance' ? 17 : 3.2))) return
    if (n % 3 === 0 && i !== 3) k.at(x - side.x * 0.1 + (next.x - p.x) * 0.5, 0.2, z - side.y * 0.1 + (next.y - p.y) * 0.5, Math.atan2(-side.x, -side.y), 1, () => k.copy('bench', '#b98a5e', bench))
    const c: Hex = n % 2 ? '#ff6fae' : '#ffe1a3'
    k.cyl(0.08, 0.13, 3.4, '#2b2544', x, 0, z, 8)
    k.ball(0.34, c, x, 3.7, z, 0, { glow: true })
    k.light(x, 3.6, z, c, 7)
  }))
  return walks
}

/** Marea, pe latura de est. */
function water(): THREE.BufferGeometry {
  const [nx, nz] = [12, 96]
  const at: number[] = []
  const index: number[] = []
  for (let j = -1; j <= nz + 1; j++) for (let i = 0; i <= nx + 1; i++) {
    const z = THREE.MathUtils.clamp(plate.top + (THREE.MathUtils.clamp(j, 0, nz) / nz) * (plate.bottom - plate.top), plate.top + 0.05, plate.bottom - 0.05)
    const end = edgeX(z, plate) - 0.05
    const from = Math.min(end - 0.1, coast(z) - 2)
    at.push(from + (Math.min(i, nx) / nx) * (end - from), j < 0 || j > nz || i > nx ? -5 : -0.95, z)
    if (j <= nz && i <= nx) { const a = (j + 1) * (nx + 2) + i; index.push(a, a + nx + 2, a + 1, a + 1, a + nx + 2, a + nx + 3) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

export const nibiruWorld: World = { plate, ground, water: { color: '#1d7fb8', geometry: water }, dry: (x, z) => inside(x, z, plate, 2) && x < coast(z) - 1.5, view: { x: wx(715), z: wz(600), half: 186 } }
