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

/** Scoarța planetelor din muzeu: aceleași formule și aceeași sămânță ca în galaxia din aplicație (galaxy/planetGL.ts),
 * ca o planetă să arate la fel pe hartă și pe Acasă. */
const LOOKS = ['swirl', 'bands', 'rock', 'ice', 'lava']
export function planetMaterial(p: { color: string; look: string; seed: number }, light: { value: number }) {
  return new THREE.ShaderMaterial({
    // culoarea rămâne cea din date (sRGB); trecerea în spațiu liniar se face la final
    uniforms: { uColor: { value: new THREE.Color().setStyle(p.color, THREE.LinearSRGBColorSpace) }, uLook: { value: Math.max(0, LOOKS.indexOf(p.look)) }, uSeed: { value: p.seed }, uLight: light },
    vertexShader: 'varying vec3 vAt; varying vec3 vN; varying vec3 vEye; void main() { vAt = normalize(position); vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * normal); vEye = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vAt; varying vec3 vN; varying vec3 vEye; uniform vec3 uColor; uniform float uLook; uniform float uSeed; uniform float uLight;
    float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= .5; } return s; }
    float fbm3(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.07 + vec3(4.1, 2.3, 7.7); a *= .5; } return s; }
    float height(vec3 p) {
      vec3 q = p + uSeed * vec3(.37, .11, .23);
      if (uLook < .5) { float w = fbm3(q * 1.5); return fbm(vec3(q.x * 1.3, q.y * 3., q.z * 1.3) + w * 1.9) + (fbm3(q * 7. + w * 2.) - .45) * .06; }
      if (uLook < 1.5) { float w = fbm3(vec3(q.x * 2., q.y * 5., q.z * 2.)); return mix(sin(p.y * 11. + w * 3.4 + uSeed) * .5 + .5, fbm3(vec3(q.x * 2.5, q.y * 20., q.z * 2.5)), .32); }
      if (uLook < 2.5) { float c = noise(q * 4.5); return fbm(q * 2.4) * .7 + (1. - abs(2. * fbm3(q * 4.5) - 1.)) * .3 + (smoothstep(.62, .68, c) * .05 - smoothstep(.68, .74, c) * .14) * .8; }
      if (uLook < 3.5) { float c = 1. - abs(2. * fbm3(q * 4.5 + 7.) - 1.); return fbm(q * 2.) - pow(c, 10.) * .22; }
      return fbm(q * 2.6);
    }
    void main() {
      vec3 p = normalize(vAt); vec3 c = uColor; vec3 col; float h = height(p); float hot = 0.;
      if (uLook < .5) { float v = smoothstep(.3, .68, h); col = mix(c * .2 + vec3(.02, 0., .04), c, smoothstep(0., .55, v)); col = mix(col, mix(c, vec3(1.), .5), smoothstep(.62, 1., v)); }
      else if (uLook < 1.5) {
        col = mix(c * .28 + vec3(.04, .01, 0.), c, smoothstep(.18, .5, h)); col = mix(col, mix(c, vec3(1., .95, .85), .68), smoothstep(.52, .85, h));
        float sd = length((p - normalize(vec3(cos(uSeed), -.35, sin(uSeed)))) * vec3(1., 2.2, 1.)); col = mix(col, c * .55 + vec3(.25, .05, 0.), smoothstep(.3, .12, sd));
      } else if (uLook < 2.5) { col = mix(c * .14, c * .75, smoothstep(.2, .5, h)); col = mix(col, mix(c, vec3(.9, .84, .78), .45), smoothstep(.5, .85, h)); }
      else if (uLook < 3.5) { col = mix(mix(c * .45, vec3(.05, .2, .5), .4), mix(c, vec3(1.), .75), smoothstep(.3, .7, h)); col = mix(col, vec3(.97, .99, 1.), smoothstep(.55, .8, abs(p.y) + (h - .5) * .35)); }
      else { hot = pow(1. - abs(2. * h - 1.), 7.); col = mix(vec3(.06, .04, .04), c * .3, smoothstep(.3, .8, h)) + mix(c, vec3(1., .85, .4), hot) * hot; }
      vec3 N = normalize(vN); vec3 L = normalize(vec3(-.5, .72, .42));
      float lit = .3 + .85 * smoothstep(-.35, .85, dot(N, L));
      float rim = pow(1. - clamp(dot(N, normalize(vEye)), 0., 1.), 2.5);
      col = clamp(col * lit + mix(c, vec3(1.), .35) * rim * .45, 0., 1.);
      gl_FragColor = vec4(pow(col, vec3(2.)) * uLight, 1.);
    }`,
  })
}
