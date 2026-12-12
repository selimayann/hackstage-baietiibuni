// Owner: Onete. Materialele hărții 3D. Un singur material mat pentru toată planeta: textura (iarbă, pavaj, lemn, frunze) se calculează
// în shader din poziția din lume și din atributul `kind`, deci nu descărcăm nicio imagine.
import * as THREE from 'three'

export const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = .5; float s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`

/** Același zgomot, dar citit dintr-o imagine mică făcută o dată la pornire: de câteva ori mai ieftin decât calculat la fiecare pixel. */
const CELLS = 64
let grain: THREE.DataTexture | undefined
export function grainTexture() {
  if (grain) return grain
  const size = 256
  const data = new Uint8Array(size * size)
  let seed = 7
  const grid = Array.from({ length: CELLS * CELLS }, () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  const at = (x: number, y: number) => grid[(y % CELLS) * CELLS + (x % CELLS)]
  const ease = (t: number) => t * t * (3 - 2 * t)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const [x, y] = [(i / size) * CELLS, (j / size) * CELLS]
    const [a, b, u, v] = [Math.floor(x), Math.floor(y), ease(x % 1), ease(y % 1)]
    data[j * size + i] = 255 * THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(a, b), at(a + 1, b), u), THREE.MathUtils.lerp(at(a, b + 1), at(a + 1, b + 1), u), v)
  }
  grain = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  grain.magFilter = THREE.LinearFilter
  grain.minFilter = THREE.LinearMipmapLinearFilter
  grain.generateMipmaps = true
  grain.needsUpdate = true
  return grain
}
export const GRAIN = `uniform sampler2D uGrain;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float grain(vec2 p, float shift) { return texture2D(uGrain, (p + shift * 7.31) / ${CELLS}.).r; }`

/** Luminile scenelor: cel mult 6, calculate simplu (distanță și unghi), ca să meargă și pe telefon. */
export interface LampUniforms { uLampAt: { value: THREE.Vector4[] }; uLampColor: { value: THREE.Color[] }; uLampPower: { value: number } }
export const MAX_LAMPS = 6
export const lampUniforms = (): LampUniforms => ({
  uLampAt: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, 0, 0, 0.001)) },
  uLampColor: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Color(0)) },
  uLampPower: { value: 1 },
})
export const LAMPS = `uniform vec4 uLampAt[${MAX_LAMPS}]; uniform vec3 uLampColor[${MAX_LAMPS}]; uniform float uLampPower;
vec3 lamps(vec3 w, vec3 n) { vec3 s = vec3(0.); for (int i = 0; i < ${MAX_LAMPS}; i++) { vec3 d = uLampAt[i].xyz - w; float l = length(d); float f = max(0., 1. - l / uLampAt[i].w); s += uLampColor[i] * f * f * (dot(n, d / l) * .6 + .4); } return s * uLampPower; }`

/** `uLit`: cât de aprinse sunt ferestrele caselor (noaptea 1, ziua 0). */
export function surfaceMaterial(lit: { value: number }, lamps: LampUniforms) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lamps, { uLit: lit, uGrain: { value: grainTexture() } })
    s.vertexShader = `attribute float kind; varying float vKind; varying vec3 vWorld; varying vec3 vFace;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 w4 = vec4(transformed, 1.); vec3 n4 = objectNormal;
      #ifdef USE_INSTANCING
        w4 = instanceMatrix * w4; n4 = mat3(instanceMatrix) * n4;
      #endif
      vWorld = (modelMatrix * w4).xyz; vFace = normalize(mat3(modelMatrix) * n4); vKind = kind;`)
    s.fragmentShader = `varying float vKind; varying vec3 vWorld; varying vec3 vFace; uniform float uLit;\n${GRAIN}\n${LAMPS}
      // linia dintre două plăci; de departe dispare, ca să nu sclipească
      float joint(float v, float w) { float d = abs(fract(v) - .5); float a = fwidth(v); return smoothstep(.5 - w - a, .5 - w + a, d) * (1. - smoothstep(.2, .7, a)); }
      ${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
      int kind = int(vKind + .5); vec3 w = vWorld; float windows = 0.;
      if (kind == 1) {
        float big = grain(w.xz * .09, 1.); float fine = grain(w.xz * 2.6, 3.); float blades = grain(w.xz * 9., 5.);
        diffuseColor.rgb *= .74 + big * .34 + fine * .16 + blades * .12; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, 1.12, .7), smoothstep(.55, .85, big) * .5);
      } else if (kind == 2) {
        vec2 q = w.xz * vec2(.62, 1.05); q.x += .5 * mod(floor(q.y), 2.);
        float tile = hash(vec3(floor(q), 2.)); diffuseColor.rgb *= .9 + tile * .13 * (1. - smoothstep(.3, 1., fwidth(q.x))) + grain(w.xz * .25, 8.) * .1 - .05;
        diffuseColor.rgb *= 1. - .3 * max(joint(q.x, .035), joint(q.y, .05));
      } else if (kind == 3) {
        vec2 q = vec2(w.x * .22, (w.z + w.y) * 1.5); q.x += hash(vec3(floor(q.y), 1., 4.));
        diffuseColor.rgb *= .84 + hash(vec3(floor(q.y), floor(q.x), 6.)) * .24 + (grain(vec2(w.x * 1.3 + w.y * 4., w.z * 14.), 0.) - .5) * .18; diffuseColor.rgb *= 1. - .45 * max(joint(q.y, .05), joint(q.x, .012));
      } else if (kind == 4) diffuseColor.rgb *= .86 + grain(w.xz * .35, 2.) * .18 + grain(w.xz * 7., 4.) * .14;
      else if (kind == 5) diffuseColor.rgb *= .88 + grain(w.xz * .3, 2.) * .14 + grain(vec2(w.x * 5., w.z * 2.), 1.) * .1;
      else if (kind == 6) { float n = grain(w.xy * 2.4 + w.z * 1.7, 0.); float f = grain(w.zy * 7. + w.x * 4.6, 3.); diffuseColor.rgb *= .5 + n * .55 + f * .45 + clamp(vFace.y, -.4, 1.) * .24; diffuseColor.rgb += vec3(.05, .045, 0.) * smoothstep(.6, .95, f); }
      else if (kind == 9 && abs(vFace.y) < .4) {
        vec2 q = vec2(abs(vFace.x) > abs(vFace.z) ? w.z : w.x, w.y) * vec2(.55, .5) + vec2(.2, .05);
        vec2 f = abs(fract(q) - .5); windows = step(f.x, .22) * step(f.y, .26) * step(.4, hash(vec3(floor(q), floor(w.x * .1))));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .16, .25), step(f.x, .22) * step(f.y, .26));
      }
      // umbra de la baza clădirilor și a copacilor
      if (kind == 0 || kind > 5) diffuseColor.rgb *= mix(.58, 1., smoothstep(-.2, 3.2, w.y));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1., .68, .3) * windows * uLit * 1.3;\n vec3 face = normalize(vFace) * (gl_FrontFacing ? 1. : -1.); totalEmissiveRadiance += diffuseColor.rgb * lamps(vWorld, face);\n // luciul: cerul oglindit pe muchii\n if (kind == 7 || kind == 8) { vec3 eye = normalize(cameraPosition - vWorld); float edge = pow(1. - clamp(dot(face, eye), 0., 1.), 3.); totalEmissiveRadiance += mix(vec3(.55, .7, .95), vec3(.3, .2, .55), uLit) * edge * .45 + diffuseColor.rgb * smoothstep(.2, 1., reflect(-eye, face).y) * .12; }')
  }
  return m
}

export const plainVertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'

/** Ecranele scenelor: trei animații care se schimbă între ele și, dacă are, numele artiștilor peste. */
export const screenFragment = `
varying vec2 vUv; uniform float uTime; uniform vec3 uA; uniform vec3 uB; uniform float uSeed; uniform float uRatio; uniform float uPower; uniform sampler2D uNames; uniform float uCount;
vec3 bars(vec2 u) { float c = floor(u.x * 30.); float h = .14 + .78 * abs(sin(c * 1.7 + uTime * 3.1) * sin(c * .55 - uTime * 1.7)); return mix(uA, uB, u.y) * step(u.y, h) * step(.18, fract(u.x * 30.)) * step(.22, fract(u.y * 18.)) * 1.7; }
vec3 rings(vec2 u) { vec2 p = (u - .5) * vec2(uRatio, 1.); float r = length(p); float a = atan(p.y, p.x); float l = pow(clamp(.5 + .5 * sin(r * 34. - uTime * 5. + sin(a * 6. + uTime) * 1.5), 0., 1.), 5.); return mix(uB, uA, .5 + .5 * sin(a * 3. + uTime)) * (l * 1.9 + .12) + vec3(1.) * smoothstep(.09, .0, r); }
vec3 waves(vec2 u) { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { float f = float(i); float y = .5 + .3 * sin(u.x * (4. + f * 2.) * min(uRatio, 2.) * .6 + uTime * (1.1 + f * .4) + f * 2.); c += mix(uA, uB, f / 3.) * .022 / (abs(u.y - y) + .012); } return c; }
void main() {
  float t = uTime / 6. + uSeed; float k = floor(t); float f = smoothstep(.86, 1., fract(t));
  float m = mod(k, 3.); float n = mod(k + 1., 3.);
  vec3 a = m < .5 ? rings(vUv) : m < 1.5 ? bars(vUv) : waves(vUv); vec3 b = n < .5 ? rings(vUv) : n < 1.5 ? bars(vUv) : waves(vUv);
  vec3 c = mix(a, b, f) + mix(uA, uB, vUv.y) * .1;
  if (uCount > 0.) {
    float s = uTime / 3.4; float row = mod(floor(s), uCount); float show = smoothstep(0., .1, fract(s)) * smoothstep(1., .9, fract(s));
    vec2 q = vec2(vUv.x, (vUv.y - .5) * 4. / uRatio + .5);
    if (q.y > 0. && q.y < 1.) { float ink = texture2D(uNames, vec2(q.x, 1. - (row + 1. - q.y) / uCount)).r * show; c = mix(c * mix(1., .25, show), vec3(2.1), ink); }
  }
  vec2 led = abs(fract(vUv * vec2(uRatio, 1.) * 46.) - .5); c *= 1. - .25 * smoothstep(.3, .5, max(led.x, led.y));
  gl_FragColor = vec4(c * uPower, 1.);
}`

/** Scoarța planetelor din muzeu: aceleași tipuri ca în galaxie (Planet.look). */
const LOOKS = ['swirl', 'bands', 'rock', 'ice', 'lava']
export function planetMaterial(p: { color: string; look: string; seed: number }, light: { value: number }) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(p.color) }, uLook: { value: Math.max(0, LOOKS.indexOf(p.look)) }, uSeed: { value: p.seed }, uLight: light },
    vertexShader: 'varying vec3 vAt; varying vec3 vN; varying vec3 vEye; void main() { vAt = normalize(position); vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * normal); vEye = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vAt; varying vec3 vN; varying vec3 vEye; uniform vec3 uColor; uniform float uLook; uniform float uSeed; uniform float uLight;\n${NOISE}
    void main() {
      vec3 p = vAt; vec3 s = vec3(uSeed); vec3 c = uColor; float hot = 0.;
      if (uLook < .5) { float warp = fbm(p * 2. + s); float n = fbm(vec3(p.x * 1.6, p.y * 4.5, p.z * 1.6) + warp * 2.4 + s); c = mix(c * .22, c * 1.15, smoothstep(.25, .62, n)); c = mix(c, vec3(1.), smoothstep(.6, .78, fbm(p * vec3(2., 6., 2.) - warp * 2. + s)) * .75); }
      else if (uLook < 1.5) { float w = fbm(p * 3. + s) * .22; float b = sin((p.y + w) * 19. + s.x) * .5 + .5; float b2 = noise(vec3(1., (p.y + w * .6) * 14., uSeed)); c = mix(c * .45, mix(c, vec3(1., .95, .85), .35), b * .65 + b2 * .4); float spot = length(vec2(atan(p.z, p.x) * .55 - .5, (p.y + .28) * 1.9)); c = mix(uColor * vec3(.85, .35, .25), c, smoothstep(.16, .26, spot)); }
      else if (uLook < 2.5) { float n = fbm(p * 3.4 + s); float cr = fbm(p * 8. + s); c *= .45 + n * 1.05; c *= .72 + smoothstep(.36, .52, cr) * .42; c = mix(c, c * 1.6, smoothstep(.6, .74, n) * .5); }
      else if (uLook < 3.5) { float n = fbm(vec3(p.x * 2., p.y * 5., p.z * 2.) + s); c = mix(c * vec3(.35, .6, .95), c, n * 1.3); c = mix(c, vec3(.96, .99, 1.), max(smoothstep(.56, .7, fbm(p * 5. + s)), smoothstep(.62, .84, abs(p.y) + n * .16))); }
      else { float n = fbm(p * 3.2 + s); c *= .12 + n * .35; hot = smoothstep(.06, .0, abs(n - .5)); }
      vec3 N = normalize(vN); float sun = clamp(dot(N, normalize(vec3(-.5, .72, .42))) * .62 + .5, 0., 1.);
      float rim = pow(1. - clamp(dot(N, normalize(vEye)), 0., 1.), 3.);
      vec3 col = c * (.2 + sun * 1.05) * uLight + uColor * rim * 1.15 + vec3(1., .42, .08) * hot * 2.4;
      gl_FragColor = vec4(col, 1.);
    }`,
  })
}
