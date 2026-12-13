// Owner: Ayan. Desenează planetele ca sfere adevărate, în WebGL: suprafață din zgomot 3D (fără cusături),
// relief, lumină dintr-o direcție (în sistemul solar: dinspre soare), atmosferă, inel cu umbră, sateliți și
// soarele cu coroană. Tot desenul e calculat, fără nicio imagine.
// Un singur context WebGL pentru toată pagina: fiecare planetă e desenată pe rând în el și copiată pe
// canvasul ei 2D (browserul permite puține contexte WebGL pe pagină, iar noi avem peste zece planete).

export type OrbParams = {
  rgb: [number, number, number]
  /** 0 nori, 1 benzi, 2 stâncă, 3 gheață, 4 lavă */
  look: number
  ring: boolean
  /** 0 fără; 1 aripi de lumină (planeta principală); 2 centrul galaxiei: aripi, raze, unde de energie și scântei */
  aura: number
  moons: number
  seed: number
  sun: boolean
  /** de câte ori e canvasul mai lat decât sfera */
  k: number
  /** secunde pentru o rotație */
  spin: number
  /** direcția luminii (x dreapta, y sus, z spre privitor); se poate schimba la fiecare cadru */
  light: ArrayLike<number> | null
  off: boolean
  /** Doar pe telefon: cât din rezoluție se desenează (0,3–1). Pentru o planetă arătată micșorată (cele din
   *  lateralul selectorului), ca să nu calculăm pixeli care nu ajung pe ecran. Fără: 1. */
  res?: number
}

type Item = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; get: () => OrbParams; visible: boolean; n: number; css: number; last: number; onDraw?: () => void }

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
// uLook, uRing, uAura și uSun nu sunt uniforme: sunt scrise cu #define în programul fiecărui fel de planetă (vezi compile)
uniform float uTime, uSpin, uSeed, uMoons, uR, uDetail, uOct, uMax;
uniform vec3 uColor, uLight;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// uOct: 4–6 octave; pe o planetă mică ultimele două ar fi sub un pixel, deci nu le mai calculăm
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { if (float(i) >= uOct) break; s += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
float fbm3(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.07 + vec3(4.1, 2.3, 7.7); a *= 0.5; } return s; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// din spațiul privitorului în cel al planetei (axă înclinată + rotația în jurul ei)
vec3 toObj(vec3 v) { v.xy = rot(0.32) * v.xy; v.xz = rot(uSpin) * v.xz; return v; }

// uDetail: 0 pe o planetă mică (sistemul solar), 1 pe una mare. Detaliul fin apare doar unde are loc să se vadă.
float height(vec3 p) {
  vec3 q = p + vec3(uSeed * 0.37, uSeed * 0.11, uSeed * 0.23);
  if (uLook < 0.5) { // nori groși, cu furtuni
    float w = fbm3(q * 1.5 + vec3(0.0, uTime * 0.012, 0.0));
    float base = fbm(vec3(q.x * 1.3, q.y * 3.0, q.z * 1.3) + w * 1.9);
    return base + (fbm3(q * 7.0 + w * 2.0) - 0.45) * 0.1 * uDetail;
  }
  if (uLook < 1.5) { // benzi de gaz
    float w = fbm3(vec3(q.x * 2.0, q.y * 5.0, q.z * 2.0));
    float b = sin(p.y * 11.0 + w * 3.4 + uSeed) * 0.5 + 0.5;
    return mix(b, fbm3(vec3(q.x * 2.5, q.y * 20.0, q.z * 2.5)), 0.28 + 0.07 * uDetail);
  }
  if (uLook < 2.5) { // stâncă: munți, creste și câteva cratere
    float c = noise(q * 4.5);
    float h = fbm(q * 2.4) * 0.7 + (1.0 - abs(2.0 * fbm3(q * 4.5) - 1.0)) * 0.3;
    return h + (smoothstep(0.62, 0.68, c) * 0.05 - smoothstep(0.68, 0.74, c) * 0.14) * (0.4 + 0.6 * uDetail);
  }
  if (uLook < 3.5) { // gheață cu crăpături
    float c = 1.0 - abs(2.0 * fbm3(q * 4.5 + 7.0) - 1.0);
    return fbm(q * 2.0) - pow(c, 10.0) * 0.22;
  }
  return fbm(q * 2.6); // lavă
}

float ringAlpha(float r) {
  float a = smoothstep(1.3, 1.38, r) * smoothstep(2.2, 2.1, r);
  a *= 0.62 + 0.38 * sin(r * 41.0 + uSeed) * sin(r * 13.0 + 1.0);
  a *= 1.0 - 0.9 * smoothstep(0.035, 0.0, abs(r - 1.8));
  a *= 0.65 + 0.35 * noise(vec3(r * 32.0, uSeed, 0.0));
  return clamp(a, 0.0, 1.0) * 0.9;
}

void over(inout vec4 acc, vec3 c, float a) { acc = vec4(c * a, a) + acc * (1.0 - a); }

void main() {
  vec2 uv = (gl_FragCoord.xy / uRes * 2.0 - 1.0) / uR; // sfera are raza 1
  float d = length(uv);
  float px = 2.0 / (uRes.x * uR);
  float edge = 1.0 / uR;
  // dincolo de uMax nu se desenează nimic (nici atmosferă, nici inel, nici sateliți): pixelul rămâne gol
  if (d > uMax) { gl_FragColor = vec4(0.0); return; }

  if (uSun > 0.5) {
    vec4 acc = vec4(0.0);
    float ang = atan(uv.y, uv.x);
    float rays = fbm3(vec3(cos(ang) * 2.6, sin(ang) * 2.6, uTime * 0.12 + d * 0.7));
    float co = exp(-max(d - 1.0, 0.0) * 2.7) * (0.5 + 0.95 * rays) * smoothstep(edge, edge * 0.72, d);
    vec3 cc = mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.9, 0.62), exp(-max(d - 1.0, 0.0) * 5.0));
    acc = vec4(cc * co, clamp(co * 0.75, 0.0, 1.0));
    if (d < 1.0) {
      vec3 n = vec3(uv, sqrt(1.0 - d * d));
      vec3 p = n; p.xz = rot(uTime * 0.03) * p.xz;
      float g = fbm(p * 5.0 + vec3(0.0, uTime * 0.05, 0.0));
      float g2 = fbm3(p * 15.0 - vec3(uTime * 0.09));
      vec3 c = mix(vec3(1.0, 0.33, 0.02), vec3(1.0, 0.76, 0.22), smoothstep(0.3, 0.68, g));
      c = mix(c, vec3(1.0, 0.97, 0.82), smoothstep(0.5, 0.82, g * 0.6 + g2 * 0.4));
      c *= 0.5 + 0.75 * pow(n.z, 0.45);
      c += vec3(1.0, 0.45, 0.08) * pow(1.0 - n.z, 3.0) * 0.7;
      over(acc, c, smoothstep(1.0, 1.0 - 1.5 * px, d));
    }
    gl_FragColor = acc;
    return;
  }

  vec3 L = normalize(uLight);
  vec3 atm = mix(uColor, vec3(1.0), 0.35);
  vec4 back = vec4(0.0);
  vec4 front = vec4(0.0);

  // atmosfera din afara discului, mai puternică spre lumină
  if (d >= 1.0 - 2.0 * px) {
    float wide = uAura > 0.5 ? 0.5 : 0.3;
    float g = clamp(1.0 - (d - 1.0) / wide, 0.0, 1.0);
    g = g * g * g;
    float side = 0.22 + 0.78 * smoothstep(-0.7, 0.7, dot(uv / max(d, 0.001), L.xy));
    back = vec4(atm * g * side * 0.6, g * side * 0.45);
  }

  // aripile de lumină ale planetei principale
  if (uAura > 0.5) {
    vec2 a = rot(0.33) * uv;
    float ax = abs(a.x);
    float wing = exp(-abs(a.y) * (4.5 + 2.4 * ax)) * smoothstep(2.25, 0.9, ax);
    wing *= 0.55 + 0.75 * fbm3(vec3(a.x * 2.2 - uTime * 0.16 * sign(a.x), a.y * 7.0, uTime * 0.05));
    vec3 wc = mix(uColor, vec3(1.0, 0.92, 0.96), wing * wing);
    back.rgb += wc * wing * 0.85;
    back.a = clamp(back.a + wing * 0.6, 0.0, 1.0);
  }

  // centrul galaxiei: raze care se rotesc, unde de energie în planul orbitelor și scântei care le urmează
  if (uAura > 1.5) {
    float fade = smoothstep(edge, edge * 0.78, d);
    float ang = atan(uv.y, uv.x);
    float rays = fbm3(vec3(cos(ang) * 3.2, sin(ang) * 3.2, uTime * 0.14));
    rays = pow(rays, 2.2) * 2.6 * exp(-max(d - 1.0, 0.0) * 1.2) * fade;
    back.rgb += mix(uColor, vec3(1.0), 0.3) * rays * 0.6;
    back.a = clamp(back.a + rays * 0.35, 0.0, 1.0);
    vec2 e = vec2(uv.x, uv.y / 0.45);
    float re = length(e);
    float wave = pow(0.5 + 0.5 * sin(re * 7.0 - uTime * 1.5), 10.0) * exp(-max(re - 1.0, 0.0) * 0.85) * smoothstep(1.02, 1.25, re) * fade;
    float a2 = atan(e.y, e.x) / 6.2831853 + uTime * 0.02 / max(re, 0.5);
    vec2 g = vec2(re * 6.0, a2 * 60.0);
    vec2 f = fract(g) - 0.5;
    float hs = hash(vec3(floor(g), 5.0));
    float spark = step(0.86, hs) * smoothstep(0.22, 0.0, length(f)) * (0.4 + 0.6 * sin(uTime * 2.5 + hs * 50.0)) * smoothstep(1.1, 1.4, re) * exp(-max(re - 1.0, 0.0) * 0.45) * fade;
    vec3 ec = mix(uColor, vec3(1.0, 0.9, 0.97), 0.4) * (wave * 0.85 + spark * 1.7);
    float ea = clamp(wave * 0.5 + spark, 0.0, 1.0) * 0.6;
    if (uv.y < 0.0) { front.rgb += ec; front.a = clamp(front.a + ea, 0.0, 1.0); } // jumătatea dinspre privitor trece prin fața planetei
    else if (d > 1.0 - px) { back.rgb += ec; back.a = clamp(back.a + ea, 0.0, 1.0); }
  }

  // inelul: un plan înclinat prin centrul planetei
  vec3 Nr = vec3(0.0, cos(0.34), sin(0.34));
  Nr.xy = rot(-0.3) * Nr.xy;
  if (uRing > 0.5) {
    float z = -(Nr.x * uv.x + Nr.y * uv.y) / Nr.z;
    vec3 P = vec3(uv, z);
    float rr = length(P);
    float a = ringAlpha(rr);
    if (a > 0.003) {
      float b = dot(P, L);
      float sh = b < 0.0 ? smoothstep(0.0, 0.1, b * b - (rr * rr - 1.0)) : 0.0; // umbra planetei pe inel
      vec3 rc = mix(uColor, vec3(1.0, 0.96, 0.88), 0.45) * (0.5 + 0.5 * abs(dot(Nr, L))) * (1.0 - 0.82 * sh);
      if (z > 0.0) over(front, rc, a); else if (d > 1.0 - px) over(back, rc, a);
    }
  }

  // sateliții
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    if (fi < uMoons) {
      float a = uTime * (0.42 - fi * 0.11) + fi * 2.1 + uSeed;
      float R = 1.36 + fi * 0.22;
      vec3 mp = vec3(cos(a) * R, 0.0, sin(a) * R);
      mp.yz = rot(0.3 + fi * 0.1) * mp.yz;
      mp.xy = rot(-0.22 + fi * 0.27) * mp.xy;
      float mr = 0.1 - fi * 0.022;
      vec2 dm = (uv - mp.xy) / mr;
      float dd = length(dm);
      if (dd < 1.0) {
        vec3 mn = vec3(dm, sqrt(1.0 - dd * dd));
        float ml = smoothstep(-0.1, 0.9, dot(mn, L));
        float bq = dot(mp, L);
        float msh = bq < 0.0 ? smoothstep(0.0, 0.12, bq * bq - (dot(mp, mp) - 1.0)) : 0.0;
        vec3 mc = vec3(0.8, 0.78, 0.76) * (0.7 + 0.3 * noise(mn * 4.0 + fi * 9.0)) * (0.05 + 1.1 * ml * (1.0 - 0.9 * msh));
        float ma = smoothstep(1.0, 1.0 - 2.0 * px / mr, dd) * (1.0 - 0.9 * msh); // în umbra planetei, satelitul se pierde în întuneric
        if (mp.z > 0.0) over(front, mc, ma); else if (d > 1.0 - px) over(back, mc, ma);
      }
    }
  }

  vec4 acc = back;
  if (d < 1.0) {
    vec3 n = vec3(uv, sqrt(1.0 - d * d));
    vec3 p = toObj(n);
    vec3 Lo = toObj(L);
    vec3 Vo = toObj(vec3(0.0, 0.0, 1.0));
    float h = height(p);
    vec3 t1 = normalize(cross(p, vec3(0.0, 1.0, 0.001)));
    vec3 t2 = cross(p, t1);
    float e = 0.01;
    float h1 = height(normalize(p + t1 * e));
    float h2 = height(normalize(p + t2 * e));
    float bump = (uLook < 0.5 ? 0.035 : uLook < 1.5 ? 0.022 : uLook < 2.5 ? 0.2 : uLook < 3.5 ? 0.1 : 0.18) * (0.55 + 0.45 * uDetail);
    vec3 nb = normalize(p - bump * ((h1 - h) / e * t1 + (h2 - h) / e * t2));

    vec3 c = uColor;
    vec3 col;
    vec3 emi = vec3(0.0);
    float spec = 0.1;
    if (uLook < 0.5) {
      float v = smoothstep(0.3, 0.68, h);
      col = mix(c * 0.2 + vec3(0.02, 0.0, 0.04), c, smoothstep(0.0, 0.55, v));
      col = mix(col, mix(c, vec3(1.0), 0.5), smoothstep(0.62, 1.0, v));
      spec = 0.16;
    } else if (uLook < 1.5) {
      col = mix(c * 0.28 + vec3(0.04, 0.01, 0.0), c, smoothstep(0.18, 0.5, h));
      col = mix(col, mix(c, vec3(1.0, 0.95, 0.85), 0.68), smoothstep(0.52, 0.85, h));
      vec3 sp = normalize(vec3(cos(uSeed), -0.35, sin(uSeed)));
      float sd = length((p - sp) * vec3(1.0, 2.2, 1.0));
      col = mix(col, c * 0.55 + vec3(0.25, 0.05, 0.0), smoothstep(0.3, 0.12, sd)); // furtuna ovală
    } else if (uLook < 2.5) {
      col = mix(c * 0.14, c * 0.75, smoothstep(0.2, 0.5, h));
      col = mix(col, mix(c, vec3(0.9, 0.84, 0.78), 0.45), smoothstep(0.5, 0.85, h));
      spec = 0.03;
    } else if (uLook < 3.5) {
      col = mix(mix(c * 0.45, vec3(0.05, 0.2, 0.5), 0.4), mix(c, vec3(1.0), 0.75), smoothstep(0.3, 0.7, h));
      col = mix(col, vec3(0.97, 0.99, 1.0), smoothstep(0.55, 0.8, abs(p.y) + (h - 0.5) * 0.35)); // calotele
      spec = 0.65;
    } else {
      float crack = pow(1.0 - abs(2.0 * h - 1.0), 7.0);
      col = mix(vec3(0.06, 0.04, 0.04), c * 0.3, smoothstep(0.3, 0.8, h));
      emi = mix(c, vec3(1.0, 0.85, 0.4), crack) * crack * (1.1 + 0.3 * sin(uTime * 1.3 + h * 20.0));
      spec = 0.05;
    }

    float gdl = dot(p, Lo);
    float lit = smoothstep(-0.1, 0.9, dot(nb, Lo)) * smoothstep(-0.28, 0.25, gdl);
    if (uRing > 0.5) { // umbra inelului pe planetă
      float dn = dot(L, Nr);
      float t = -dot(n, Nr) / (abs(dn) < 0.001 ? 0.001 : dn);
      if (t > 0.0) lit *= 1.0 - 0.6 * ringAlpha(length(n + t * L));
    }
    col = col * (0.03 + 1.25 * lit) + emi;
    col += spec * pow(max(dot(nb, normalize(Lo + Vo)), 0.0), 42.0) * smoothstep(0.0, 0.2, gdl);
    col += atm * pow(1.0 - n.z, 2.5) * (0.1 + 0.8 * smoothstep(-0.3, 0.6, gdl)); // marginea atmosferei
    col = clamp(col, 0.0, 1.0);
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.25); // puțin contrast în plus
    over(acc, col, smoothstep(1.0, 1.0 - 1.5 * px, d));
  }
  acc = front + acc * (1.0 - front.a);
  gl_FragColor = acc;
}
`

const UNIFORMS = ['uRes', 'uTime', 'uSpin', 'uSeed', 'uMoons', 'uR', 'uDetail', 'uOct', 'uMax', 'uColor', 'uLight'] as const
const DEFAULT_LIGHT = [-0.55, 0.5, 0.67]

type Program = { prog: WebGLProgram; u: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null> }
let state: null | false | { cv: HTMLCanvasElement; gl: WebGLRenderingContext } = null
/** programele gata, pe fel de planetă; `null` = nu s-a putut compila, planeta rămâne sfera din CSS */
const programs = new Map<string, Program | null>()
let nextCompile = 0
const items = new Set<Item>()
let raf = 0
let timer = 0 // pe telefon, între două desene așteptăm cu un timer, nu cerem câte un cadru la fiecare împrospătare a ecranului
let due = 0 // când trebuia să vină desenul de acum; 0 după o pauză, când întârzierea nu spune nimic
let frame = 0
let slow = 0
let quality = 1 // scade pe un dispozitiv care nu ține pasul
let pace = 0 // ms între două desene ale aceleiași planete; crește dacă nici la rezoluția minimă nu ține pasul
let counter = 0
const reduceMotion = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
// telefon (inclusiv aplicația de Android): planetele se rotesc încet, deci 30 de cadre pe secundă arată la fel,
// iar desenul costă jumătate; pe desktop rămân 60
const mobile = typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || / WavezApp\//.test(navigator.userAgent))
const BASE_PACE = mobile ? 33 : 0
const IDLE_MS = 400 // cât de des ne uităm dacă a apărut ceva de desenat, cât timp nicio planetă nu e pe ecran

// Lățimea ferestrei și densitatea ecranului se țin minte: citite la fiecare cadru (innerWidth), obligă browserul să
// recalculeze stilurile pe loc. Galaxia deschisă se caută într-o colecție vie, nu cu querySelector la fiecare cadru.
let viewW = 0
let viewDpr = 1
const measure = () => { viewW = window.innerWidth; viewDpr = window.devicePixelRatio || 1 }
if (typeof window !== 'undefined') { measure(); window.addEventListener('resize', measure) }
const overlays = typeof document !== 'undefined' ? document.getElementsByClassName('gx-overlay') : null

/** Cere următorul desen peste `wait` ms. Fără așteptare: la următorul cadru. */
function schedule(wait: number) {
  if (raf || timer || !items.size || !state) return
  if (wait > 4) timer = window.setTimeout(() => { timer = 0; raf = requestAnimationFrame(tick) }, wait)
  else raf = requestAnimationFrame(tick)
}

/** A apărut ceva de desenat (o planetă nouă sau una care a intrat pe ecran): desenăm la următorul cadru. */
function wake() {
  if (timer) { clearTimeout(timer); timer = 0; due = 0 }
  schedule(0)
}

function init() {
  if (state !== null) return state
  state = false
  try {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 256
    const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    if (!gl) return state
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.disable(gl.BLEND)
    cv.addEventListener('webglcontextlost', () => { state = false; programs.clear(); cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0 })
    state = { cv, gl }
  } catch (err) {
    console.warn('Planetele se desenează simplu, fără WebGL:', err)
    state = false
  }
  return state
}

const kindOf = (o: OrbParams) => (o.sun ? 'sun' : `${o.look}|${o.ring ? 1 : 0}|${o.aura}`)

/**
 * Programul pentru un fel de planetă. Compilarea ține pagina pe loc, iar un singur program cu toate suprafețele,
 * soarele și aura dura peste 1,5 s. Cu #define, compilatorul scoate tot ce nu folosește planeta asta.
 * Sateliții rămân uniformă: planeta din față îi are, cele din lateral nu, și nu vrem să compilăm la glisare.
 */
function compile(gl: WebGLRenderingContext, o: OrbParams): Program | null {
  try {
    const f = (n: number) => n.toFixed(1)
    const defines = `#define uLook ${f(o.look)}\n#define uRing ${f(o.ring ? 1 : 0)}\n#define uAura ${f(o.aura)}\n#define uSun ${f(o.sun ? 1 : 0)}\n`
    const prog = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, defines + FRAG]] as const) {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader')
      gl.attachShader(prog, sh)
    }
    gl.bindAttribLocation(prog, 0, 'p')
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link')
    return { prog, u: Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(prog, n)])) as Program['u'] }
  } catch (err) {
    console.warn('Planeta se desenează simplu, fără WebGL:', err)
    return null
  }
}

/** Merge WebGL pe dispozitivul ăsta? Dacă nu, PlanetOrb desenează o sferă simplă din CSS. */
export function planetsSupported(): boolean {
  return typeof document !== 'undefined' && !!init()
}

/** Cât de departe de centru (în raze ale sferei) ajunge desenul; dincolo, shader-ul iese imediat. */
function reach(o: OrbParams): number {
  if (o.sun || o.aura > 1.5) return o.k
  if (o.aura > 0.5) return 2.3
  if (o.ring) return 2.22
  if (o.moons > 0) return 1.92
  return 1.32
}

function tick(now: number) {
  raf = 0
  const s = state
  if (!s || !items.size) return
  if (document.hidden) { due = 0; schedule(IDLE_MS); return }
  frame++
  // dacă două desene din trei vin cu peste 30 ms mai târziu decât le-am cerut, desenăm la o rezoluție mai mică, apoi mai rar
  if (due && now - due < 250) slow = now - due > 30 ? slow + 2 : Math.max(0, slow - 1)
  if (slow > 24) {
    if (quality > 0.5) quality = Math.max(0.5, quality * 0.8)
    else if (pace < 50) pace = Math.max(BASE_PACE, pace) + 8
    slow = 0
  }
  const still = reduceMotion?.matches ?? false
  const t = still ? 20 : now / 1000
  const dpr = Math.min(viewDpr, mobile ? 1.5 : 2)
  const cap = Math.round((viewW < 700 ? 900 : 1536) * quality)
  const interval = Math.max(BASE_PACE, pace)
  // galaxia deschisă pe tot ecranul acoperă pagina: planetele de dedesubt nu se mai desenează
  const top = overlays?.[0] ?? null
  const { gl, cv } = s
  let next = Infinity // peste câte ms îi vine rândul următoarei planete; Infinity = nu e nimic de desenat
  // cel mult o compilare odată, cu o pauză între ele ca pagina să răspundă: întâi planeta cea mai mare de pe ecran,
  // la urmă cele ascunse, ca să fie gata înainte să ajungi la ele prin glisare
  if (now >= nextCompile) {
    let pending: Item | null = null
    let best = -1
    for (const it of items) {
      if (top && !top.contains(it.canvas)) continue
      const o = it.get()
      const rank = it.visible && !o.off ? it.css : 0
      if (rank > best && !programs.has(kindOf(o))) { pending = it; best = rank }
    }
    if (pending) {
      const o = pending.get()
      programs.set(kindOf(o), compile(gl, o))
      nextCompile = performance.now() + 120
    }
  }
  for (const it of items) {
    if (!it.visible) continue
    const o = it.get()
    if (o.off) continue
    const css = it.css
    if (css < 2) continue
    if (top && !top.contains(it.canvas)) continue
    const program = programs.get(kindOf(o))
    // încă necompilat: se vede sfera din CSS și revenim după pauza dintre compilări; null = n-a putut fi compilat, rămâne sfera
    if (!program) { if (program === undefined) next = Math.min(next, 130); continue }
    const { u } = program
    const res = mobile ? Math.min(1, Math.max(0.3, o.res ?? 1)) : 1
    const small = css < 170 || res < 1 // pe telefon, și cele arătate micșorate (se rotesc încet, în penumbră)
    if (interval) {
      // cele mici, și mai rar; cele din lateralul selectorului, la fiecare al doilea desen al planetei din față,
      // ca trezirile să cadă în aceleași cadre
      const every = res < 1 ? interval * 2 : small ? interval * 1.5 : interval
      // 10 ms îngăduință: cadrul vine odată cu împrospătarea ecranului, deci puțin înainte sau după clipa cerută
      if (now - it.last < every - 10) { next = Math.min(next, it.last + every - now); continue }
      next = Math.min(next, every)
    } else {
      next = 0
      if (small && (frame + it.n) % 2) continue // cele mici se redesenează la fiecare al doilea cadru
    }
    it.last = now
    const size = Math.max(16, Math.min(cap, Math.round(css * dpr * quality * res)))
    if (it.canvas.width !== size) it.canvas.width = it.canvas.height = size
    if (cv.width < size) cv.width = cv.height = Math.min(1536, Math.ceil(size / 128) * 128)
    const detail = Math.min(1, Math.max(0, (size / o.k - 140) / 360)) // diametrul sferei: sub 140 px fără detaliu fin, peste 500 px tot
    gl.useProgram(program.prog)
    gl.viewport(0, 0, size, size)
    gl.uniform2f(u.uRes, size, size)
    gl.uniform1f(u.uTime, t % 3600)
    gl.uniform1f(u.uSpin, ((t / Math.max(4, o.spin)) * Math.PI * 2 + o.seed) % (Math.PI * 2))
    gl.uniform1f(u.uSeed, o.seed % 97)
    gl.uniform1f(u.uMoons, o.moons)
    gl.uniform1f(u.uR, 1 / o.k)
    gl.uniform1f(u.uDetail, detail)
    gl.uniform1f(u.uOct, 4 + Math.round(detail * 2))
    gl.uniform1f(u.uMax, reach(o))
    gl.uniform3f(u.uColor, o.rgb[0], o.rgb[1], o.rgb[2])
    const l = o.light ?? DEFAULT_LIGHT
    gl.uniform3f(u.uLight, l[0], l[1], l[2])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    it.ctx.clearRect(0, 0, size, size)
    it.ctx.drawImage(cv, 0, cv.height - size, size, size, 0, 0, size, size)
    it.onDraw?.()
    it.onDraw = undefined
  }
  // Pe desktop (fără ritm impus) cerem cadrul următor, ca înainte. Pe telefon ne trezim abia când îi vine rândul
  // unei planete: între timp firul principal nu mai are de pregătit câte un cadru la fiecare împrospătare a ecranului.
  // Fără nicio planetă pe ecran, bucla doarme și se uită rar; IntersectionObserver o trezește pe loc.
  if (next === Infinity) { due = 0; schedule(IDLE_MS); return }
  due = now + next
  schedule(Math.max(0, next - 8)) // ne trezim puțin mai devreme: cadrul propriu-zis vine la următoarea împrospătare
}

/** Leagă un canvas 2D de desenul unei planete; `onDraw` anunță primul desen. Întoarce funcția de dezlegare. */
export function mountPlanet(canvas: HTMLCanvasElement, get: () => OrbParams, onDraw?: () => void): () => void {
  const ctx = canvas.getContext('2d')
  if (!ctx || !init()) return () => {}
  const it: Item = { onDraw, canvas, ctx, get, visible: true, n: counter, css: canvas.clientWidth, last: performance.now() - ((counter++ * 17) % 50) } // desenele planetelor, decalate pe cadre diferite
  const io = new IntersectionObserver(([e]) => { it.visible = e.isIntersecting; if (it.visible) wake() }, { rootMargin: '80px' })
  io.observe(canvas)
  // mărimea vine de la ResizeObserver: citită la fiecare cadru (clientWidth), ar forța browserul să recalculeze stilurile
  const ro = new ResizeObserver(([e]) => { it.css = e.contentRect.width })
  ro.observe(canvas)
  items.add(it)
  wake()
  return () => { io.disconnect(); ro.disconnect(); items.delete(it) }
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [0.13, 0.83, 0.93]
  const n = parseInt(m[1], 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
