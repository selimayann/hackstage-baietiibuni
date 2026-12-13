// Owner: Onete. Oamenii de pe hartă: corp cu brațe, coate și genunchi, haine și păr diferite. Toate mișcările se calculează pe placa video,
// iar corpul detaliat îl au doar cei mai apropiați de cameră; ceilalți au o variantă cu puține fețe, cu aceleași culori și aceeași mișcare.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Role } from './kit'
import { LAMPS, type LampUniforms } from './material'

/** Ce face un om. Numerele sunt citite de shader. */
export const MOOD = { walk: 0, dance: 1, cheer: 2, chat: 3, sit: 4, film: 5, singer: 10, dancer: 11, guitar: 12, dj: 13 } as const satisfies Record<Role | string, number>
export interface Person { matrix: THREE.Matrix4; color: THREE.ColorRepresentation; mood: number; /** la mers: unități pe secundă */ pace?: number }

// ---------- corpul

const BONE = { torso: 0, hips: 1, legL: 2, shinL: 3, legR: 4, shinR: 5, armL: 6, handL: 7, armR: 8, handR: 9, head: 10 }
/** Din ce paletă își ia culoarea o bucată; `fix` are culoarea ei. */
const SLOT = { fix: 0, shirt: 1, skin: 2, hair: 3, legs: 4, shin: 5, sleeve: 6, shoe: 7, cap: 8 }
/** Bucăți pe care le au doar unii oameni. */
const ONLY = { all: 0, long: 1, skirt: 2, cap: 3, phone: 4, mic: 5, guitar: 6, headset: 7, /** fără șapcă */ short: 8 }

class Body {
  parts: THREE.BufferGeometry[] = []
  add(g: THREE.BufferGeometry, bone: number, slot: number, only = ONLY.all, color = '#15131c') {
    const flat = g.index ? g.toNonIndexed() : g
    const n = flat.attributes.position.count
    const c = new THREE.Color(color)
    flat.deleteAttribute('uv')
    flat.setAttribute('part', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [bone, slot, only]).flat()), 3))
    flat.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => c.toArray()).flat()), 3))
    this.parts.push(flat)
  }
  build() { return mergeGeometries(this.parts) }
}

const limb = (r: number, from: number, to: number, x: number, sides: number) => new THREE.CapsuleGeometry(r, from - to, 1, sides, 1).translate(x, (from + to) / 2, 0)
const ball = (r: number, w: number, h: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z)

/** De aproape: ~700 de triunghiuri. `props`: recuzita artiștilor. */
function closeBody(props: boolean) {
  const b = new Body()
  const outline = [[0.245, 0.95], [0.232, 1.1], [0.235, 1.32], [0.29, 1.54], [0.27, 1.68], [0.1, 1.76]].map(([x, y]) => new THREE.Vector2(x, y))
  b.add(new THREE.LatheGeometry(outline, 8).scale(1, 1, 0.72), BONE.torso, SLOT.shirt)
  b.add(ball(0.22, 8, 5, 0, 0.985, 0, 0.98, 0.7, 0.66), BONE.hips, SLOT.legs)
  b.add(new THREE.CylinderGeometry(0.22, 0.37, 0.5, 8, 1, true).translate(0, 0.83, 0), BONE.hips, SLOT.shirt, ONLY.skirt)
  for (const [s, leg, shin, arm, hand] of [[1, BONE.legL, BONE.shinL, BONE.armL, BONE.handL], [-1, BONE.legR, BONE.shinR, BONE.armR, BONE.handR]]) {
    b.add(limb(0.106, 0.92, 0.54, s * 0.115, 6), leg, SLOT.legs)
    b.add(limb(0.088, 0.54, 0.14, s * 0.115, 6), shin, SLOT.shin)
    b.add(ball(0.105, 6, 4, s * 0.12, 0.07, 0.07, 0.9, 0.68, 1.75), shin, SLOT.shoe)
    b.add(limb(0.078, 1.62, 1.32, s * 0.335, 5), arm, SLOT.shirt)
    b.add(limb(0.06, 1.3, 1, s * 0.335, 5), hand, SLOT.sleeve)
    b.add(ball(0.078, 5, 4, s * 0.335, 0.93, 0.01, 0.8, 1.15, 1), hand, SLOT.skin)
    b.add(ball(0.034, 5, 3, s * 0.085, 2.04, 0.212, 1, 1.35, 0.6), BONE.head, SLOT.fix, ONLY.all, '#1a1420')
  }
  b.add(new THREE.CylinderGeometry(0.075, 0.09, 0.2, 6, 1, true).translate(0, 1.79, 0), BONE.head, SLOT.skin)
  b.add(ball(0.235, 10, 8, 0, 2.02, 0.01, 0.9, 1.06, 0.95), BONE.head, SLOT.skin)
  b.add(ball(0.03, 4, 3, 0, 1.985, 0.24), BONE.head, SLOT.skin)
  b.add(new THREE.TorusGeometry(0.055, 0.013, 3, 5, Math.PI).rotateZ(Math.PI).rotateX(0.35).translate(0, 1.935, 0.222), BONE.head, SLOT.fix, ONLY.all, '#a8434f')
  const cap = (r: number, to: number) => new THREE.SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, to).scale(0.95, 1.04, 1)
  // părul: creștet, ceafă și breton într-o parte
  b.add(cap(0.248, 1.6).rotateX(-0.62).translate(0, 2.06, -0.02), BONE.head, SLOT.hair)
  b.add(ball(0.13, 7, 4, 0.05, 2.215, 0.11, 1.45, 0.6, 0.95), BONE.head, SLOT.hair, ONLY.short)
  b.add(ball(0.2, 7, 4, 0, 2.2, -0.05, 1, 0.55, 1), BONE.head, SLOT.hair, ONLY.short)
  b.add(new THREE.CapsuleGeometry(0.17, 0.3, 2, 7, 1).scale(1.25, 1, 0.55).translate(0, 1.85, -0.16), BONE.head, SLOT.hair, ONLY.long)
  b.add(cap(0.29, 1.5).rotateX(-0.12).translate(0, 2.08, 0), BONE.head, SLOT.cap, ONLY.cap)
  b.add(ball(0.17, 8, 3, 0, 2.1, 0.24, 1, 0.14, 1), BONE.head, SLOT.cap, ONLY.cap)
  b.add(new THREE.BoxGeometry(0.12, 0.22, 0.03).translate(-0.335, 0.83, 0.06), BONE.handR, SLOT.fix, ONLY.phone, '#9fd8ff')
  if (props) {
    b.add(new THREE.CylinderGeometry(0.035, 0.03, 0.26, 6).rotateX(1.2).translate(0.335, 0.9, 0.1), BONE.handL, SLOT.fix, ONLY.mic)
    b.add(ball(0.065, 6, 4, 0.335, 0.94, 0.24), BONE.handL, SLOT.fix, ONLY.mic, '#8c8c99')
    b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.1, 10).rotateX(Math.PI / 2).scale(1.2, 0.95, 1).translate(-0.12, 1.12, 0.3), BONE.torso, SLOT.fix, ONLY.guitar, '#ff7a2a')
    b.add(new THREE.BoxGeometry(1, 0.07, 0.05).rotateZ(0.32).translate(0.5, 1.34, 0.33), BONE.torso, SLOT.fix, ONLY.guitar, '#4a2c1a')
    b.add(new THREE.TorusGeometry(0.28, 0.035, 5, 12, Math.PI).translate(0, 2.05, 0), BONE.head, SLOT.fix, ONLY.headset, '#ff4fa3')
    for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8).rotateZ(Math.PI / 2).translate(s * 0.25, 2.03, 0), BONE.head, SLOT.fix, ONLY.headset)
  }
  return b.build()
}

/** De departe: ~70 de triunghiuri, aceeași siluetă. */
function farBody() {
  const b = new Body()
  b.add(new THREE.CylinderGeometry(0.3, 0.21, 0.78, 6, 1, true).scale(1, 1, 0.7).translate(0, 1.36, 0), BONE.torso, SLOT.shirt)
  for (const [s, leg, arm] of [[1, BONE.legL, BONE.armL], [-1, BONE.legR, BONE.armR]]) {
    b.add(new THREE.CylinderGeometry(0.125, 0.09, 1, 4, 1, true).translate(s * 0.12, 0.5, 0), leg, SLOT.legs)
    b.add(new THREE.CylinderGeometry(0.085, 0.065, 0.72, 3, 1, true).translate(s * 0.335, 1.3, 0), arm, SLOT.sleeve)
  }
  b.add(new THREE.IcosahedronGeometry(0.26, 0).translate(0, 2.0, 0.03), BONE.head, SLOT.skin)
  b.add(new THREE.SphereGeometry(0.3, 6, 2, 0, Math.PI * 2, 0, 1.6).rotateX(-0.45).translate(0, 2.03, 0), BONE.head, SLOT.hair)
  return b.build()
}

// ---------- culorile și mișcarea

const palette = (list: string[]) => ({ value: list.map((c) => new THREE.Color(c)) })
const SKIN = palette(['#f6d3b5', '#efc09b', '#e9b58e', '#dda27a', '#b9784f', '#70482f'])
const HAIR = palette(['#1b1413', '#3a241a', '#5d3a22', '#4a2c1c', '#c99b55', '#7d3a20'])
const LEGS = palette(['#2c3f66', '#4a6796', '#1d1d28', '#5a5348', '#c8b698', '#e9e6df'])
const SHOES = palette(['#f4f4f6', '#1b1a22', '#d9483b', '#7a5236', '#f4f4f6', '#3b6fd6'])

const VERTEX = `
attribute vec3 part; attribute vec3 paint; attribute vec3 who; attribute vec3 tint;
uniform float uTime; uniform float uCold; uniform vec3 uSkin[6]; uniform vec3 uHair[6]; uniform vec3 uLegs[6]; uniform vec3 uShoes[6];
varying vec3 vWorld; varying vec3 vTint;
float dice(float k) { return fract(sin(who.x * 91.7 + k * 12.9898) * 43758.5453); }
void turnX(inout vec3 p, inout vec3 n, vec3 at, float a) { float c = cos(a), s = sin(a); mat2 m = mat2(c, s, -s, c); p.yz = m * (p.yz - at.yz) + at.yz; n.yz = m * n.yz; }
void turnZ(inout vec3 p, inout vec3 n, vec3 at, float a) { float c = cos(a), s = sin(a); mat2 m = mat2(c, s, -s, c); p.xy = m * (p.xy - at.xy) + at.xy; n.xy = m * n.xy; }
void turnY(inout vec3 p, inout vec3 n, float a) { float c = cos(a), s = sin(a); mat2 m = mat2(c, -s, s, c); p.xz = m * p.xz; n.xz = m * n.xz; }
void pose(inout vec3 p, inout vec3 n) {
  int bone = int(part.x + .5); int only = int(part.z + .5); float mood = who.y;
  bool her = dice(1.) > .5; bool hat = dice(2.) < mix(.14, .85, uCold); bool skirt = her && uCold < .5 && dice(3.) < .35;
  bool show = only == 0 || (only == 1 && her) || (only == 2 && skirt && mood < 3.5) || (only == 3 && hat && mood < 12.5) || (only == 8 && !(hat && mood < 12.5)) || (only == 4 && abs(mood - 5.) < .5) || (only == 5 && abs(mood - 10.) < .5) || (only == 6 && abs(mood - 12.) < .5) || (only == 7 && abs(mood - 13.) < .5);
  if (!show) { p = vec3(0., 1.2, 0.); return; }
  // s: partea corpului; thigh/knee/lift/out/elbow: unghiurile; drop: cât coboară corpul când se îndoaie genunchii
  float s = p.x > 0. ? 1. : -1.; if (bone == 2 || bone == 3 || bone == 6 || bone == 7) s = 1.; else if (bone > 3 && bone < 10) s = -1.;
  float t = uTime * (.92 + .16 * dice(4.)) + who.x * 60.; float beat = uTime * 6.3 + dice(5.) * 1.3;
  float thigh = 0., knee = 0., lift = 0., out_ = .1, elbow = -.25, drop = 0., hop = 0., lean = 0., tilt = 0., twist = 0., nod = 0., look = 0.;
  if (mood < .5) {
    // pasul are lungimea potrivită cu viteza, ca tălpile să nu alunece
    float f = uTime * who.z * 3.5 + who.x * 60.; float w = sin(f) * s;
    thigh = -w * .5; knee = .12 + max(0., cos(f) * s) * .85; lift = w * .5; elbow = -.3 - max(0., -w) * .4; hop = abs(cos(f)) * .05 - .03; twist = sin(f) * .1; look = sin(t * .5) * .35;
  } else if (mood < 1.5 || (mood > 10.5 && mood < 11.5)) {
    float big = mood > 10. ? 1.4 : 1.; float b = sin(beat); float bend = (.5 + .5 * b) * .42 * big;
    thigh = -bend; knee = bend * 2.; drop = (1. - cos(bend)) * .92; tilt = sin(beat * .5) * .13 * big; twist = sin(beat * .5 + 1.) * .3 * big; nod = b * .16;
    float up = dice(6.) > .5 ? 1. : 0.; lift = -.45 - up * 2.1 - sin(beat + s * .9) * .3 * big; out_ = mix(.35, -.32, up) + sin(beat * .5) * .15 * s; elbow = mix(-1.3, -.45, up) + sin(beat + s) * .28;
  } else if (mood < 2.5) {
    float j = max(0., sin(beat)); hop = j * .28; thigh = -.22 * (1. - j); knee = .44 * (1. - j); drop = (1. - j) * .022;
    lift = -2.75 + sin(beat + s * .5) * .25; out_ = -.2 + sin(beat * .5 + s) * .22; elbow = -.2 - .25 * j; nod = -.14;
  } else if (mood < 3.5) {
    float talk = smoothstep(.1, .6, sin(t * .6 + dice(7.) * 6.)); tilt = sin(t * .7) * .05; look = sin(t * .45) * .5; nod = sin(t * 2.1) * .06 * talk;
    if (s > 0.) { lift = mix(.04, -.55 + sin(t * 3.1) * .25, talk); elbow = mix(-.2, -1.3 + sin(t * 2.6) * .3, talk); } else { float hold = step(.55, dice(8.)); lift = -.35 * hold; elbow = -.2 - 1.5 * hold; }
    thigh = -.05 - .12 * max(0., s * sin(dice(9.) * 6.)); knee = -thigh * 1.6;
  } else if (mood < 4.5) {
    thigh = -2.15; knee = 1.75; drop = .84; lean = -.1 + sin(t * .8) * .04; lift = -.75; elbow = -.5 + sin(t * 1.3 + s) * .15; look = sin(t * .5) * .5; nod = sin(t * 1.1) * .08;
  } else if (mood < 5.5) {
    float bend = (.5 + .5 * sin(beat)) * .14; thigh = -bend; knee = bend * 2.; drop = (1. - cos(bend)) * .92; tilt = sin(beat * .5) * .05;
    if (s < 0.) { lift = -2.35; elbow = -.35; out_ = -.08; } else { lift = -.2; elbow = -1.3; } nod = -.12;
  } else if (mood < 10.5) {
    float b = sin(t * 2.); twist = sin(t * .9) * .4; tilt = b * .06; thigh = -.12 - .1 * b * s; knee = .2; nod = -.08;
    if (s > 0.) { lift = -1.05; elbow = -1.75; out_ = -.35; } else { lift = -1.5 - sin(t * 1.3) * 1.1; out_ = .3; elbow = -.35; }
  } else if (mood < 12.5) {
    float bend = (.5 + .5 * sin(beat)) * .2; thigh = -bend - (s > 0. ? .18 : 0.); knee = bend * 2. + .1; drop = (1. - cos(bend)) * .92; lean = .08 + sin(beat * .5) * .08; nod = sin(beat) * .22; twist = sin(t * .6) * .25;
    if (s > 0.) { lift = -.75; out_ = .45; elbow = -1.05; } else { lift = .15 + sin(beat * 2.) * .12; out_ = .18; elbow = -1.45; }
  } else {
    nod = .12 + sin(beat) * .14; tilt = sin(beat * .5) * .06; lean = .1;
    if (s > 0.) { lift = -.75; elbow = -.75 + sin(t * 3.) * .15; } else { float up = smoothstep(-.2, .4, sin(t * .5)); lift = mix(-.75, -2.7 + sin(beat) * .25, up); elbow = mix(-.75, -.3, up); }
  }
  if (bone > 1 && bone < 6) {
    if (bone == 3 || bone == 5) turnX(p, n, vec3(0., .54, 0.), knee);
    turnX(p, n, vec3(0., .98, 0.), thigh);
  } else {
    if (bone > 5 && bone < 10) { if (bone == 7 || bone == 9) turnX(p, n, vec3(0., 1.31, 0.), elbow); turnX(p, n, vec3(0., 1.63, 0.), lift); turnZ(p, n, vec3(s * .3, 1.63, 0.), out_ * s); }
    if (bone == 10) { turnX(p, n, vec3(0., 1.8, 0.), nod); turnY(p, n, look); }
    if (bone != 1) { turnX(p, n, vec3(0., 1., 0.), lean); turnZ(p, n, vec3(0., 1., 0.), tilt); turnY(p, n, twist); }
  }
  // puțin mai înalți, mai scunzi, mai plini
  p.xz *= .94 + .2 * dice(10.); p.y += hop - drop;
}
vec3 pick(vec3 list[6], float k) { return list[int(min(5., dice(k) * 6.))]; }
vec3 dress() {
  int slot = int(part.y + .5); float mood = who.y; bool bare = uCold < .5 && mood < 9. && dice(13.) > .6; bool skirt = dice(1.) > .5 && uCold < .5 && dice(3.) < .35 && mood < 3.5;
  if (slot == 1) return tint;
  if (slot == 2) return pick(uSkin, 11.);
  if (slot == 3) return pick(uHair, 12.);
  if (slot == 4) return skirt ? pick(uSkin, 11.) : pick(uLegs, 14.);
  if (slot == 5) return skirt || bare ? pick(uSkin, 11.) : pick(uLegs, 14.);
  if (slot == 6) return uCold > .5 || dice(15.) > .8 ? tint : pick(uSkin, 11.);
  if (slot == 7) return pick(uShoes, 16.);
  if (slot == 8) return pick(uShoes, 17.);
  return paint;
}`

export interface PeopleLook { material: THREE.Material; close: THREE.BufferGeometry; stage: THREE.BufferGeometry; far: THREE.BufferGeometry; shade: THREE.Material; dispose: () => void }
export function peopleLook(time: { value: number }, glow: LampUniforms, cold: boolean, reach: number): PeopleLook {
  const material = new THREE.MeshLambertMaterial({ emissive: '#1c1826' })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, glow, { uTime: time, uCold: { value: cold ? 1 : 0 }, uSkin: SKIN, uHair: HAIR, uLegs: LEGS, uShoes: SHOES })
    shader.vertexShader = `${VERTEX}\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 posed = position; pose(posed, objectNormal); vTint = dress();')
      .replace('#include <begin_vertex>', 'vec3 transformed = posed; vWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;')
    shader.fragmentShader = `varying vec3 vWorld; varying vec3 vTint;\n${LAMPS}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vTint;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * lamps(vWorld, vec3(0., 1., 0.)) * .6;')
  }
  // umbra moale de sub tălpi, doar la cei apropiați
  const shade = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uReach: { value: reach } },
    vertexShader: 'varying vec2 vAt; varying float vFade; uniform float uReach; void main() { vAt = position.xz; vec4 p = viewMatrix * instanceMatrix * vec4(position + vec3(0., .05, 0.), 1.); vFade = 1. - smoothstep(.5, .95, length(p.xyz) / uReach); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 vAt; varying float vFade; void main() { float d = length(vAt) * 1.8; gl_FragColor = vec4(0., 0., .02, max(0., 1. - d) * .6 * vFade); }',
  })
  const [close, stage, far] = [closeBody(false), closeBody(true), farBody()]
  return { material, shade, close, stage, far, dispose: () => [material, shade, close, stage, far].forEach((x) => x.dispose()) }
}

// ---------- grupurile

/** Aceeași formă, dar cu datele ei de instanță. */
function wrap(body: THREE.BufferGeometry, room: number) {
  const g = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'part', 'paint']) g.setAttribute(name, body.attributes[name])
  for (const name of ['who', 'tint']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(THREE.DynamicDrawUsage))
  return g
}

/** Un grup de oameni. `sort(cameră)` îi împarte în apropiați (corp detaliat) și depărtați. */
export class People {
  readonly group = new THREE.Group()
  private meshes: THREE.InstancedMesh[]
  private from = new THREE.Vector3(Infinity, 0, 0)
  private ahead = new THREE.Vector3()
  private who: Float32Array
  private tint: Float32Array
  private list: Person[]
  private reach: number
  private most: number
  constructor(look: PeopleLook, list: Person[], reach: number, most: number, stage = false) {
    this.list = list
    this.reach = stage ? Infinity : reach
    this.most = stage ? list.length : Math.min(most, list.length)
    this.who = new Float32Array(list.flatMap((p, i) => [(i * 0.61803 + 0.137 + (stage ? Math.abs(p.matrix.elements[12] * 0.37 + p.matrix.elements[14] * 0.73) : 0)) % 1, p.mood, p.pace ?? 0]))
    const c = new THREE.Color()
    this.tint = new Float32Array(list.flatMap((p) => c.set(p.color).toArray()))
    const close = new THREE.InstancedMesh(wrap(stage ? look.stage : look.close, this.most), look.material, this.most)
    const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), look.shade, this.most)
    shade.instanceMatrix = close.instanceMatrix
    this.meshes = [close, shade]
    if (!stage) this.meshes.push(new THREE.InstancedMesh(wrap(look.far, list.length), look.material, list.length))
    for (const m of this.meshes) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m) }
    if (stage) this.sort(new THREE.PerspectiveCamera(), true)
  }
  /** `always`: oamenii s-au mutat; altfel se reface doar când camera a ajuns în alt loc. */
  sort(camera: THREE.Camera, always = false) {
    const eye = camera.position
    const dir = camera.getWorldDirection(new THREE.Vector3())
    if (!always && eye.distanceToSquared(this.from) < 9 && dir.dot(this.ahead) > 0.995) return
    this.from.copy(eye)
    this.ahead.copy(dir)
    const { list, reach, most } = this
    const near: [number, number][] = []
    list.forEach((p, i) => {
      const e = p.matrix.elements
      const [x, y, z] = [e[12] - eye.x, e[13] - eye.y, e[14] - eye.z]
      const d = Math.hypot(x, y, z)
      // cei din spatele camerei nu ocupă locurile celor detaliați
      if (d < reach && (reach === Infinity || x * dir.x + y * dir.y + z * dir.z > d * 0.6)) near.push([d, i])
    })
    if (near.length > most) near.sort((a, b) => a[0] - b[0]).length = most
    const close = new Set(near.map(([, i]) => i))
    const [detailed, shade, rest] = this.meshes
    let a = 0
    let b = 0
    list.forEach((_, i) => (close.has(i) ? this.put(detailed, a++, i) : this.put(rest, b++, i)))
    detailed.count = shade.count = a
    if (rest) rest.count = b
    for (const m of [detailed, rest]) if (m) for (const x of [m.instanceMatrix, m.geometry.attributes.who, m.geometry.attributes.tint]) x.needsUpdate = true
  }
  private put(mesh: THREE.InstancedMesh, at: number, i: number) {
    this.list[i].matrix.toArray(mesh.instanceMatrix.array, at * 16)
    const { who, tint } = mesh.geometry.attributes
    for (let k = 0; k < 3; k++) { who.array[at * 3 + k] = this.who[i * 3 + k]; tint.array[at * 3 + k] = this.tint[i * 3 + k] }
  }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.dispose() } }
}
