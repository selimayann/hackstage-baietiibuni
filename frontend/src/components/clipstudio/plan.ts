// Owner: Ayan. Studioul de clipuri: planul editului. Din clip, poze, sunet și o sămânță iese lista de cadre,
// cu durate, mișcări, treceri și bătăi. Aceeași sămânță dă același plan; o sămânță nouă dă alt edit.
//
// Cum e gândit, ca un edit de TikTok:
// - sunetul e o singură bucată continuă din clipul fanului (partea cea mai tare), nu se taie odată cu imaginea;
// - tăieturile cad pe momentele tari din acel sunet. Fără sunet de măsurat (doar poze), pe o grilă de 120–128 de bătăi pe minut;
// - trecerile mai grele se pun pe bătăile mai puternice, iar cele 3D apar mai des decât cele plate;
// - cadrele video pot porni încet și accelera spre tăietură, iar un moment tare din edit e „înghețat”.
import type { Peak } from './audio'
import { clamp, makeRng, type Rng } from './rng'

/**
 * Trecerile. Toate sunt desenate de noi, în timp real (stage.ts și shaders.ts).
 * `d3` = făcută din obiecte 3D adevărate (cameră cu perspectivă, lumini, adâncime); restul sunt efecte pe imagine.
 * `heavy` = potrivită pentru o bătaie puternică.
 */
export const TRANSITIONS = {
  shatter: { dur: 0.8, heavy: true, d3: true }, // imaginea se sparge în cioburi care zboară pe lângă cameră
  cube: { dur: 0.7, heavy: true, d3: true }, // cub rotit, cu camera care se trage înapoi și revine
  gallery: { dur: 0.85, heavy: true, d3: true }, // zbor printr-un tunel cu pozele și cadrele fanului
  orbit: { dur: 0.7, heavy: true, d3: true }, // camera se întoarce brusc spre cadrul următor, într-un mic decor
  voxel: { dur: 0.8, heavy: true, d3: true }, // imaginea se desface în cuburi care se adună la loc
  flip: { dur: 0.65, heavy: false, d3: true }, // carte groasă întoarsă, cu muchie lucioasă
  fold: { dur: 0.75, heavy: false, d3: true }, // imaginea se împăturește ca o hârtie
  peel: { dur: 0.75, heavy: false, d3: true }, // pagină care se rulează
  portal: { dur: 0.7, heavy: false, d3: true }, // sferă de sticlă prin care se vede cadrul următor
  glitch: { dur: 0.36, heavy: true, d3: false }, // culori despărțite, benzi sărite, linii de scanare
  flash: { dur: 0.4, heavy: true, d3: false }, // alb cu strălucire care se stinge
  zoom: { dur: 0.42, heavy: true, d3: false }, // zbor prin imagine, cu neclaritate radială
  burn: { dur: 0.5, heavy: false, d3: false }, // peliculă arsă
  liquid: { dur: 0.45, heavy: false, d3: false }, // întindere lichidă
} as const
export type TransitionKind = keyof typeof TRANSITIONS
export const TRANSITION_KINDS = Object.keys(TRANSITIONS) as TransitionKind[]

export interface TransitionSpec {
  kind: TransitionKind
  /** secunda din edit pe care cade tăietura (mijlocul trecerii) */
  at: number
  dur: number
  /** cât de puternică e bătaia de sub tăietură față de celelalte, 0..1 */
  energy: number
  /** 0 = spre stânga, 1 = spre dreapta, 2 = în sus, 3 = în jos */
  dir: 0 | 1 | 2 | 3
  /** un număr 0..1 pentru variații (sensul rotirii, forma zgomotului) */
  seed: number
}

/** Mișcarea din cadru: mărire, deplasare (-1..1) și rotire (radiani), de la început la sfârșit. */
export interface Motion {
  s0: number
  s1: number
  x0: number
  x1: number
  y0: number
  y1: number
  r0: number
  r1: number
}

/** Cum intră o poză: împinsă în adâncime, apropiere bruscă, alunecare, ecran împărțit sau „polaroid” care cade. */
export const PHOTO_STYLES = ['push', 'punch', 'slide', 'split', 'polaroid'] as const
export type PhotoStyle = (typeof PHOTO_STYLES)[number]

interface SegBase {
  /** secunda din edit la care cadrul începe să se vadă (începutul trecerii spre el) */
  start: number
  dur: number
  motion: Motion
  dir: 0 | 1 | 2 | 3
  seed: number
}
export interface VideoSeg extends SegBase {
  kind: 'video'
  /** secunda din clipul fanului de la care pornește imaginea */
  src: number
  /** care din cele două playere de imagine îl redă */
  slot: 0 | 1
  /** pornește încet și accelerează spre tăietură */
  ramp: boolean
  /** cât timp imaginea stă pe loc (momentul înghețat) */
  freeze: { at: number; dur: number } | null
}
export interface PhotoSeg extends SegBase {
  kind: 'photo'
  index: number
  style: PhotoStyle
}
export type Seg = VideoSeg | PhotoSeg

export interface Beat {
  t: number
  /** 0..1 */
  e: number
}

export interface EditPlan {
  seed: number
  segments: Seg[]
  /** transitions[i] e trecerea dintre cadrul i și cadrul i + 1 */
  transitions: TransitionSpec[]
  total: number
  /** bătăile dintre tăieturi: pe fiecare, camera „bate” scurt */
  beats: Beat[]
  /** distanța obișnuită dintre două bătăi, în secunde */
  beatInterval: number
  /** tempoul grilei, când nu avem sunet de măsurat; altfel null */
  bpm: number | null
  /** tăieturile sunt puse pe momentele tari din sunetul clipului */
  onBeat: boolean
  /** de unde pornește sunetul în clipul fanului; null dacă editul e doar din poze */
  audioStart: number | null
  /** nuanța de culoare a editului: 0 = turcoaz și portocaliu, 1 = magenta, 2 = auriu */
  grade: 0 | 1 | 2
  /** momentul înghețat al editului */
  freeze: { at: number; dur: number } | null
}

export const MIN_TOTAL = 12
export const MAX_TOTAL = 20
/** titlul de la început are nevoie de primul cadru întreg */
export const INTRO_SECONDS = 2.2
export const OUTRO_SECONDS = 1.4
const LAST_MIN = 2
const FREEZE_SECONDS = 0.42
export const RAMP_SLOW = 0.7
export const RAMP_FAST = 2.3

/** Viteza de redare a unui cadru video la secunda `t` din edit. 0 = imaginea stă (momentul înghețat). */
export function rateAt(seg: VideoSeg, t: number): number {
  if (seg.freeze && t >= seg.freeze.at && t < seg.freeze.at + seg.freeze.dur) return 0
  if (!seg.ramp) return 1
  const k = clamp(((t - seg.start) / seg.dur - 0.5) / 0.5)
  return RAMP_SLOW + (RAMP_FAST - RAMP_SLOW) * k * k * k
}

/** Câte secunde din clip consumă un cadru video, cu tot cu accelerare și înghețare. */
export function sourceSpan(seg: VideoSeg): number {
  const steps = 40
  let sum = 0
  for (let i = 0; i < steps; i++) sum += rateAt(seg, seg.start + ((i + 0.5) / steps) * seg.dur)
  return (sum / steps) * seg.dur
}

function motionFor(rng: Rng, photo: boolean): Motion {
  const zoomIn = rng.chance(0.65)
  const near = photo ? rng.range(1.22, 1.4) : rng.range(1.1, 1.22)
  const far = photo ? rng.range(1.04, 1.1) : rng.range(1.0, 1.04)
  const x0 = rng.range(-0.8, 0.8)
  const y0 = rng.range(-0.6, 0.6)
  const tilt = (photo ? 0.06 : 0.02) * (rng.chance(0.5) ? 1 : -1)
  return {
    s0: zoomIn ? far : near,
    s1: zoomIn ? near : far,
    x0,
    x1: clamp(x0 + rng.range(-0.9, 0.9), -1, 1),
    y0,
    y1: clamp(y0 + rng.range(-0.7, 0.7), -1, 1),
    r0: tilt * rng.range(0.4, 1),
    r1: -tilt * rng.range(0.2, 1),
  }
}

/** Alege la întâmplare, cu ponderi. */
function weighted<T>(rng: Rng, items: readonly T[], weight: (item: T) => number): T {
  const w = items.map((it) => Math.max(0, weight(it)))
  const sum = w.reduce((a, b) => a + b, 0)
  if (sum <= 0) return rng.pick(items)
  let r = rng.next() * sum
  for (let i = 0; i < items.length; i++) {
    r -= w[i]
    if (r <= 0) return items[i]
  }
  return items[items.length - 1]
}

export interface PlanInput {
  seed: number
  /** durata clipului fanului, în secunde; null dacă editul e doar din poze */
  videoDuration: number | null
  photoCount: number
  /** momentele tari din sunetul clipului (audio.ts); null dacă nu au putut fi măsurate */
  peaks: Peak[] | null
}

export function buildPlan({ seed, videoDuration, photoCount, peaks }: PlanInput): EditPlan | null {
  const D = videoDuration && videoDuration > 0.3 ? videoDuration : 0
  const P = Math.max(0, Math.min(8, photoCount))
  if (!D && !P) return null
  const rng = makeRng(seed)
  const target = rng.range(14, 17.5)
  const grade = rng.int(0, 2) as 0 | 1 | 2

  // ---------- 1. sunetul și bătăile lui, pe axa editului
  const real = D > 0 && !!peaks && peaks.length >= 6
  let audioStart: number | null = D ? 0 : null
  let bpm: number | null = null
  const marks: Beat[] = []
  if (real && peaks) {
    // bucata cea mai tare din clip: încercăm fiecare loc de pornire și păstrăm unul dintre cele mai bune trei
    const room = D - (MAX_TOTAL + 0.3)
    if (room > 0.5) {
      const scored: { at: number; score: number }[] = []
      for (let at = 0; at <= room; at += 0.5) {
        let score = 0
        for (const p of peaks) if (p.time >= at && p.time < at + target) score += p.energy
        scored.push({ at, score })
      }
      scored.sort((a, b) => b.score - a.score)
      audioStart = rng.pick(scored.slice(0, 3)).at
    }
    // dacă clipul e mai scurt decât editul, sunetul o ia de la capăt: și bătăile se repetă
    const first = audioStart ?? 0
    for (let lap = 0; lap < 80; lap++) {
      const shift = lap * D - first
      if (shift > MAX_TOTAL + 1) break
      for (const p of peaks) {
        const t = p.time + shift
        if (t > 0.2 && t < MAX_TOTAL + 1) marks.push({ t, e: p.energy })
      }
    }
  } else {
    // fără sunet de măsurat: o grilă de tempo, cu prima bătaie din patru mai puternică
    bpm = rng.int(120, 128)
    const step = 60 / bpm
    for (let k = 1; k * step < MAX_TOTAL + 1; k++) marks.push({ t: k * step, e: k % 4 === 0 ? 1 : k % 2 === 0 ? 0.7 : 0.45 })
    if (D) audioStart = rng.range(0, Math.max(0, D - (MAX_TOTAL + 0.3)))
  }
  marks.sort((a, b) => a.t - b.t)
  const strong = marks.filter((m) => m.e >= 0.5).map((m) => m.t)
  const gaps = strong.slice(1).map((t, i) => t - strong[i]).filter((g) => g > 0.2).sort((a, b) => a - b)
  const beatInterval = bpm ? 60 / bpm : clamp(gaps[Math.floor(gaps.length / 2)] ?? 0.48, 0.3, 0.7)

  // ---------- 2. ordinea cadrelor: `null` = din clip, număr = poza cu acel index
  const vMax = D ? Math.max(0.5, Math.min(3, D - 0.9)) : 0
  const vMin = Math.min(1.6, vMax * 0.8)
  const items: (number | null)[] = []
  let cycle: number[] = []
  const nextPhoto = () => {
    if (!cycle.length) {
      cycle = rng.shuffle(Array.from({ length: P }, (_, i) => i))
      if (items.length && cycle.length > 1 && cycle[cycle.length - 1] === items[items.length - 1]) cycle.reverse()
    }
    return cycle.pop() as number
  }
  if (D) {
    const nv = clamp(Math.round((target - 2.65 - P * (P >= 6 ? 1.2 : 1.55)) / ((vMin + vMax) / 2 || 1)) + 1, 3, 9)
    // pozele intră după cadrele video, împărțite cât mai egal; editul începe mereu cu clipul
    const order = rng.shuffle(Array.from({ length: nv }, (_, i) => i))
    const after: number[][] = Array.from({ length: nv }, () => [])
    rng.shuffle(Array.from({ length: P }, (_, i) => i)).forEach((photo, i) => after[order[i % nv]].push(photo))
    for (let v = 0; v < nv; v++) {
      items.push(null)
      items.push(...after[v])
    }
  } else {
    for (let i = 0; i < Math.max(P, 7); i++) items.push(nextPhoto())
  }
  const range = (i: number): [number, number] => {
    const video = items[i] === null
    if (i === 0) {
      // primul cadru ține titlul: îl vrem mai lung, cât permite clipul
      const lo = video ? Math.min(INTRO_SECONDS, vMax) : INTRO_SECONDS
      return [lo, video ? Math.max(lo, Math.min(3.1, vMax)) : 3.1]
    }
    // cu multe poze lângă clip, fiecare stă mai puțin, ca editul să nu treacă de 20 de secunde
    return video ? [vMin, vMax] : !D ? [1.4, 2.1] : P >= 6 ? [0.95, 1.45] : [1.2, 1.9]
  }

  // ---------- 3. tăieturile: fiecare cade pe cea mai bună bătaie din fereastra permisă
  const cuts: Beat[] = []
  let c = 0
  for (let i = 0; i < 40; i++) {
    if (i === items.length - 1) {
      if (c + LAST_MIN >= MIN_TOTAL + 0.2 || i >= 30) break
      items.push(D ? null : nextPhoto()) // prea scurt: mai adăugăm un cadru
    }
    let [lo, hi] = range(i)
    let restMin = LAST_MIN
    for (let j = i + 1; j < items.length - 1; j++) restMin += range(j)[0]
    hi = Math.min(hi, MAX_TOTAL - 0.4 - c - restMin)
    lo = Math.min(lo, Math.max(0.5, hi))
    hi = Math.max(lo, hi)
    let inside = marks.filter((m) => m.t >= c + lo && m.t <= c + hi && m.e >= 0.2).sort((a, b) => b.e - a.e).slice(0, 3)
    // fereastra s-a strâns și nu mai prinde nicio bătaie: mai bine un cadru mai scurt decât o tăietură pe lângă ritm
    if (!inside.length) inside = marks.filter((m) => m.t >= c + 0.7 && m.t <= c + hi).slice(-1)
    const cut = inside.length ? weighted(rng, inside, (m) => m.e * m.e) : { t: c + rng.range(lo, hi), e: 0.3 }
    cuts.push({ t: cut.t, e: cut.e })
    c = cut.t
  }
  const lastLen = clamp(rng.range(LAST_MIN, 2.6), Math.max(LAST_MIN, MIN_TOTAL - c), Math.max(LAST_MIN, MAX_TOTAL - c))
  const total = c + lastLen
  const lengths = items.map((_, i) => (i < cuts.length ? cuts[i].t : total) - (i > 0 ? cuts[i - 1].t : 0))

  // ---------- 4. trecerile: cele grele pe bătăile puternice, cele 3D mai des, niciuna de două ori la rând
  const byEnergy = cuts.map((cut, i) => ({ i, e: cut.e })).sort((a, b) => a.e - b.e)
  const rank = new Array<number>(cuts.length).fill(0.5)
  byEnergy.forEach((entry, pos) => {
    rank[entry.i] = cuts.length > 1 ? pos / (cuts.length - 1) : 0.5
  })
  const used = new Set<TransitionKind>()
  let lastKind: TransitionKind | null = null
  const transitions: TransitionSpec[] = cuts.map((cut, i) => {
    const kind = weighted(rng, TRANSITION_KINDS, (k) => {
      if (k === lastKind) return 0
      const info = TRANSITIONS[k]
      const beat = info.heavy ? 0.2 + rank[i] * 1.6 : 1.5 - rank[i] * 1.3
      return beat * (info.d3 ? 2.4 : 1) * (used.has(k) ? 0.12 : 1)
    })
    used.add(kind)
    lastKind = kind
    return {
      kind,
      at: cut.t,
      dur: Math.max(0.2, Math.min(TRANSITIONS[kind].dur, 0.7 * Math.min(lengths[i], lengths[i + 1]))),
      energy: rank[i],
      dir: rng.int(0, 3) as 0 | 1 | 2 | 3,
      seed: rng.next(),
    }
  })

  // ---------- 5. cadrele pe axa timpului
  let styles: PhotoStyle[] = []
  let lastStyle: PhotoStyle | null = null
  let videoCount = 0
  const segments: Seg[] = items.map((item, i) => {
    const start = i > 0 ? transitions[i - 1].at - transitions[i - 1].dur / 2 : 0
    const end = i < transitions.length ? transitions[i].at + transitions[i].dur / 2 : total
    const base = { start, dur: end - start, dir: rng.int(0, 3) as 0 | 1 | 2 | 3, seed: rng.next() }
    if (item === null) {
      return { kind: 'video', ...base, motion: motionFor(rng, false), src: 0, slot: (videoCount++ % 2) as 0 | 1, ramp: false, freeze: null }
    }
    if (!styles.length) {
      styles = rng.shuffle(PHOTO_STYLES)
      if (styles[styles.length - 1] === lastStyle) styles.reverse()
    }
    let style = styles.pop() as PhotoStyle
    // sub titlu vrem o poză liniștită, iar „polaroidul” are nevoie de timp ca să cadă și să umple ecranul
    if (i === 0) style = 'push'
    else if (style === 'polaroid' && lengths[i] < 1.5) style = 'punch'
    lastStyle = style
    return { kind: 'photo', ...base, motion: motionFor(rng, true), index: item, style }
  })

  // ---------- 6. bătăile dintre tăieturi (camera „bate”) și momentul înghețat
  const beats: Beat[] = []
  for (const m of [...marks].sort((a, b) => b.e - a.e)) {
    if (m.e < 0.45 || m.t < 0.35 || m.t > total - OUTRO_SECONDS - 0.1) continue
    if (transitions.some((tr) => Math.abs(tr.at - m.t) < tr.dur / 2 + 0.08) || beats.some((b) => Math.abs(b.t - m.t) < 0.3)) continue
    beats.push(m)
  }
  let freeze: EditPlan['freeze'] = null
  const calm = (s: Seg) => s.kind === 'video' || s.style === 'push' || s.style === 'punch' || s.style === 'slide'
  for (const wantVideo of [true, false]) {
    if (freeze) break
    for (const b of beats) {
      const i = segments.findIndex((s, k) => {
        const from = s.start + (k > 0 ? transitions[k - 1].dur : 0) + 0.3
        const to = s.start + s.dur - (k < transitions.length ? transitions[k].dur : OUTRO_SECONDS) - FREEZE_SECONDS - 0.25
        return b.t >= from && b.t <= to
      })
      const seg = segments[i]
      if (!seg || b.t < INTRO_SECONDS || !calm(seg) || (wantVideo && seg.kind !== 'video')) continue
      freeze = { at: b.t, dur: FREEZE_SECONDS }
      if (seg.kind === 'video') seg.freeze = freeze
      break
    }
  }
  const hold = freeze
  const pulse = (hold ? beats.filter((b) => b.t < hold.at - 0.1 || b.t > hold.at + hold.dur + 0.15) : beats).sort((a, b) => a.t - b.t)

  // ---------- 7. de unde pornește imaginea fiecărui cadru video
  const videos = segments.filter((s): s is VideoSeg => s.kind === 'video')
  videos.forEach((s, i) => {
    // pornit încet, accelerat spre tăietură: doar dacă e loc în clip și cadrul e destul de lung
    s.ramp = D >= 6 && s.dur >= 1.8 && i < videos.length - 1 && rng.chance(0.65)
    if (s.ramp && sourceSpan(s) > D - 0.2) s.ramp = false
    const span = sourceSpan(s)
    const room = Math.max(0, D - span - 0.08)
    const lo = (i * room) / videos.length
    const hi = ((i + 1) * room) / videos.length
    // în bucata lui de clip, preferăm locul cu cel mai tare moment (acolo se întâmplă ceva pe scenă)
    const loud = real && peaks ? peaks.filter((p) => p.time - span * 0.4 >= lo && p.time - span * 0.4 <= hi).sort((a, b) => b.energy - a.energy)[0] : null
    s.src = clamp(loud ? loud.time - span * 0.4 : lo + rng.range(0.1, 0.9) * (hi - lo), 0, room)
  })

  return { seed, segments, transitions, total, beats: pulse, beatInterval, bpm, onBeat: real, audioStart, grade, freeze }
}

/** Numele scurt al variantei, ca omul să vadă că fiecare edit e altul. */
export const variantName = (seed: number) => (seed >>> 0).toString(36).toUpperCase().slice(-4).padStart(4, '0')
