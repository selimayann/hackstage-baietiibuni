// Owner: Onete. Terenul NIBIRU: aleile, parcul, promenada, calea ferată, satul și plaja, după planul oficial. Coordonate în pixeli din plan.
import * as THREE from 'three'
import { seeded, type Hex, type Kit } from '../kit'
import { RADIUS } from '../models'
import type { Spot3D } from '../planets'
import { edgeX, inside, plateOutline, ribbon, rocks, S, tree, X, Z, type Walk, type World } from '../scenery'
import { EXHIBITS, OX, OY, PARKS } from './places'

type P = [number, number]
const plate = { half: 237, top: -158, bottom: 142, corner: 20 }
const wx = (px: number) => X(px - OX)
const wz = (py: number) => Z(py - OY)

const COAST: P[] = [[-60, 1352], [150, 1392], [290, 1396], [480, 1352], [650, 1328], [830, 1336], [1000, 1350], [1260, 1322]]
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
  [[-425, -60], [4, -60], [4, 1260], [-425, 1260]], [[78, 1180], [330, 1186], [640, 1168], [900, 1172], [1060, 1215], [1080, 1260], [78, 1260]],
]
/** Platformele de lemn de sub standuri. */
const DECKS: P[][] = [
  [[382, 372], [672, 352], [672, 384], [400, 390]], [[700, 350], [920, 350], [920, 386], [700, 386]], [[418, 440], [546, 440], [546, 470], [470, 468]],
  [[700, 570], [890, 566], [888, 616], [700, 612]], [[760, 500], [900, 486], [930, 520], [880, 552], [764, 550]], [[900, 478], [1000, 530], [1062, 610], [1066, 690], [1020, 760], [962, 740], [990, 650], [960, 560]],
  [[597, 640], [672, 640], [672, 808], [612, 808], [604, 720]],
]
/** Aleile: puncte, lățime în unități. Pe ele merg oamenii și rutele. */
const LANES: { at: P[]; w: number }[] = [
  { at: [[-400, 326], [-200, 326], [-62, 326], [50, 318]], w: 4 },
  { at: [[-74, 180], [-74, 326], [-74, 470]], w: 3.4 },
  { at: [[50, 318], [130, 318], [230, 340], [330, 352], [400, 402], [520, 414], [690, 418], [800, 424], [900, 440], [985, 468], [1050, 530], [1085, 620], [1088, 720], [1082, 826], [1072, 920], [1096, 1000], [1150, 1070], [1215, 1095]], w: 8 },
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
const STREET: P[] = [[1258, 300], [1292, 400], [1302, 500], [1268, 620], [1252, 760], [1262, 930], [1262, 1080], [1235, 1260]]
/** Șirurile de copaci de pe margini. */
const HEDGES: P[][] = [
  [[170, 272], [240, 256], [330, 236], [450, 236], [520, 282], [580, 330], [680, 336]], [[700, 336], [920, 338]], [[1060, 306], [1120, 312], [1230, 330], [1270, 400], [1286, 460]],
  [[1292, 560], [1230, 590], [1206, 660], [1208, 800], [1222, 900], [1212, 1000]], [[118, 400], [104, 560], [104, 760], [108, 960], [130, 1120], [220, 1160]],
  [[590, 1100], [596, 1040], [592, 940]], [[892, 1000], [890, 1080], [1000, 1096], [1100, 1120], [1170, 1150]], [[350, 420], [400, 424], [560, 432], [672, 436]], [[694, 626], [760, 632], [850, 622]],
  [[694, 812], [900, 812]], [[4, -30], [0, 260]], [[0, 380], [2, 900]], [[92, -30], [96, 240]],
]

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
  // plaja
  k.flat([...rows.map((z): P => [coast(z) - 17, z]), ...rows.toReversed().map((z): P => [coast(z), z])].filter(([x, z]) => inside(x, z, plate, -0.1)), '#f3d79c', 0.05, 0, { kind: 'sand' })

  const greens = GREENS.map((g) => smooth(g, true, 60).map((p) => new THREE.Vector2(THREE.MathUtils.clamp(p.x, -edgeX(p.y, plate), edgeX(p.y, plate)), THREE.MathUtils.clamp(p.y, plate.top + 0.5, plate.bottom - 0.5))))
  greens.forEach((g, i) => k.flat(g.map((p): P => [p.x, p.y]), i > 1 && i < 16 ? '#6fb85f' : '#5da653', 0.08 + i * 0.004, 0, { kind: 'grass' }))
  DECKS.forEach((d, i) => k.flat(smooth(d, true, 40).map((p): P => [p.x, p.y]), '#b98a5e', 0.2 + i * 0.006, 0, { kind: 'wood' }))

  const walks: Walk[] = LANES.map(({ at, w }, i) => {
    const line = smooth(at, false, Math.max(14, at.length * 7)).filter((p) => inside(p.x, p.y, plate, 1))
    k.flat(ribbon(line, w + 0.7), '#b79a6c', 0.28 + i * 0.008)
    k.flat(ribbon(line, w), '#f1e0be', 0.3 + i * 0.008, 0, { kind: 'paving' })
    return { line, length: line.slice(1).reduce((n, p, j) => n + p.distanceTo(line[j]), 0) }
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

  // strada de pe malul mării și calea ferată
  const street = smooth(STREET, false, 50).filter((p) => inside(p.x, p.y, plate, 1))
  k.flat(ribbon(street, 6), '#6d7088', 0.3, 0, { kind: 'asphalt' })
  const roads = ROADS.map((r) => smooth(r, false, 50).filter((p) => inside(p.x, p.y, plate, 0.6)))
  roads.forEach((r, i) => { k.flat(ribbon(r, 6.4), '#6d7088', 0.2 + i * 0.01, 0, { kind: 'asphalt' }); r.forEach((p, n) => { const q = r[n + 1]; if (q && n % 2) k.strip(0.22, 1.8, '#f6f3fa', p.x, 0.26, p.y, { ry: Math.atan2(q.x - p.x, q.y - p.y) }) }) })
  street.forEach((p, i) => { const n = street[i + 1]; if (n && i % 2) k.box(0.22, 0.04, 1.6, '#f6f3fa', p.x, 0.31, p.y, { ry: Math.atan2(n.x - p.x, n.y - p.y) }) })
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

  const near = (x: number, z: number, r: number) =>
    !inside(x, z, plate, r + 1) || x + r > coast(z) - 2 ||
    PARKS.some(([a, b]) => Math.abs(x - wx(a)) < 41 + r && Math.abs(z - wz(b)) < 34 + r) || spots.some((s) => s.model !== 'museum' && Math.hypot(X(s.x) - x, Z(s.y) - z) < (RADIUS[s.model] ?? 3.4) * (s.scale ?? 1) + r) ||
    walks.some((w, i) => w.line.some((p) => Math.hypot(p.x - x, p.y - z) < LANES[i].w / 2 + r + 0.6)) ||
    EXHIBITS.some(([a, b, size]) => Math.hypot(wx(a) - x, wz(b) - z) < size * 1.15 + r) || [street, ...roads].some((l) => l.some((p) => Math.hypot(p.x - x, p.y - z) < 4.6 + r)) || (x > wx(16) && x < wx(78))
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

  // satul, umbrelele de pe plajă și parcarea
  for (let i = 0; i < 220; i++) {
    const south = rand() > 0.4
    const [x, z] = south ? [wx(90 + rand() * 1130), wz(1176 + rand() * 60)] : [wx(1215 + rand() * 30 + (rand() > 0.5 ? 78 : 0)), wz(330 + rand() * 860)]
    if (x + 5 > coast(z) - 17 || !free(x, z, 4.2)) continue
    const [w, h, d] = [5 + rand() * 2, 3 + rand() * 3, 4.6 + rand() * 2]
    k.box(w, h, d, ['#f6efe2', '#e9dcd0', '#dfe6ee', '#f3d9c4'][i % 4], x, 0, z, { kind: 'house' })
    k.geo(roof(Math.max(w, d) * 0.8), ['#c25a3c', '#a8473a', '#8a5a6a'][i % 3], x, h + 1, z, { ry: Math.PI / 4 })
    k.box(0.7, 1.6, 0.7, '#b98a78', x + 1, h + 0.6, z - 0.8)
  }
  for (let z = plate.top + 10; z < plate.bottom - 8; z += 5.2) for (const off of [13, 8.6]) {
    if (rand() > 0.7) continue
    const x = coast(z) - off
    const c = ['#ff4fa3', '#f6f3fa', '#5ad8f2', '#ffc53d'][Math.floor(rand() * 4)]
    k.cyl(0.08, 0.08, 2.4, '#f6f3fa', x, 0, z, 4)
    k.cyl(0.05, 1.8, 0.8, c, x, 2.1, z, 14)
    k.box(2, 0.12, 0.9, c, x, 0.1, z + 1.5)
  }
  // bărci pe mare
  for (const [i, [x, y]] of [[1440, 300], [1500, 620], [1460, 820]].entries()) k.rider([wx(x), -0.9, wz(y - 70)], [wx(x + 20), -0.9, wz(y + 70)], 0.02 + i * 0.006, (b) => {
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
    if (spots.some((s) => Math.hypot(X(s.x) - x, Z(s.y) - z) < 3.2)) return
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
