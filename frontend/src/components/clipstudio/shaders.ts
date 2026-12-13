// Owner: Ayan. Studioul de clipuri: shaderele scrise de noi pentru montaj (GLSL, rulate prin three.js).
// - FRAME: așază un clip sau o poză pe verticală (cu fundal neclar pentru ce e filmat pe lat) și stilurile pozelor;
// - MIX: trecerile făcute direct pe imagine (cele 3D sunt obiecte adevărate, în stage.ts);
// - materialele obiectelor 3D: fața luminată, cioburile, pagina care se rulează, cuburile, particulele, razele;
// - FINISH: ultima trecere peste fiecare cadru (culoare, vignetă, granulație, aberație cromatică la margini).
// Nimic nu e copiat din alte proiecte: sunt formule obișnuite de grafică, scrise aici.

const HELPERS = /* glsl */ `
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
mat2 rot2(float a) { float c = cos(a); float s = sin(a); return mat2(c, -s, s, c); }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float outBack(float t) { float u = t - 1.0; return 1.0 + 2.70158 * u * u * u + 1.70158 * u * u; }
float outExpo(float t) { return t >= 1.0 ? 1.0 : 1.0 - exp2(-10.0 * t); }
vec3 rotAxis(vec3 v, vec3 axis, float a) { float c = cos(a); float s = sin(a); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c); }
`

/** Pentru trecerile pe ecran întreg: un triunghi care acoperă tot. */
export const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

// ------------------------------------------------ un cadru (clip sau poză) așezat pe verticală

export const FRAME_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform float uSrcAspect; uniform float uOutAspect; uniform float uLandscape;
uniform int uStyle;      // 0 împins în adâncime, 1 apropiere bruscă, 2 alunecare, 3 ecran împărțit, 4 polaroid
uniform float uT;        // secunde de când se vede cadrul
uniform float uQ;        // 0..1 din durata lui
uniform vec2 uZoom; uniform vec2 uPanA; uniform vec2 uPanB; uniform vec2 uRot;
uniform float uSeed; uniform vec2 uDir; uniform float uLod;
varying vec2 vUv;
${HELPERS}
vec2 coverUv(vec2 q) { return uSrcAspect > uOutAspect ? vec2(q.x / uSrcAspect, q.y) : vec2(q.x / uOutAspect, q.y * uSrcAspect / uOutAspect); }
vec2 mirror(vec2 u) { return 1.0 - abs(mod(u, 2.0) - 1.0); }
vec3 tex(vec2 c) { return texture2D(tSrc, mirror(c + 0.5)).rgb; }
vec3 blurry(vec2 c) {
  vec3 s = textureLod(tSrc, mirror(c + 0.5), uLod).rgb * 2.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; s += textureLod(tSrc, mirror(c + 0.5 + vec2(cos(a), sin(a)) * 0.035), uLod).rgb; }
  return s / 10.0;
}
// imaginea întreagă pentru punctul q (centrat; y între -0.5 și 0.5, x între ±aspect/2)
vec3 frame(vec2 q, float zoom, vec2 pan, float ang) {
  if (uLandscape < 0.5) {
    zoom *= 1.0 + abs(ang) * 1.3;                          // rotit puțin: mărim cât să nu se vadă marginea
    vec2 c = coverUv(rot2(ang) * q / zoom);
    c *= 1.0 + 0.1 * (zoom - 1.0) * dot(c, c) * 4.0;     // puțină curbură: dă senzația de adâncime când mărim
    vec2 room = max(vec2(0.0), vec2(0.5) - abs(coverUv(vec2(uOutAspect * 0.5, 0.5))) / zoom);
    return tex(c + pan * room);
  }
  // filmat pe lat: întreg pe mijloc, peste o copie a lui mărită, neclară și mai lentă (paralaxă)
  vec2 bc = coverUv(rot2(ang * 0.5) * q / (1.2 + (zoom - 1.0) * 0.4));
  vec3 bg = blurry(bc + pan * 0.03) * 0.5;
  float fh = min(1.6 * uOutAspect / uSrcAspect, 0.62) * zoom;
  vec2 f = rot2(ang) * q;
  vec2 c = vec2(f.x / (fh * uSrcAspect), (f.y - pan.y * 0.02) / fh);
  c.x += pan.x * max(0.0, 0.5 - uOutAspect / (2.0 * fh * uSrcAspect));
  vec2 d = abs(c) - 0.5;
  float outside = max(d.x * fh * uSrcAspect, d.y * fh);
  bg *= 1.0 - (1.0 - smoothstep(0.0, 0.07, outside)) * 0.55;
  return mix(bg, tex(c), 1.0 - smoothstep(-0.0012, 0.0012, outside));
}
void main() {
  vec2 q = (vUv - 0.5) * vec2(uOutAspect, 1.0);
  float e = uQ * uQ * (3.0 - 2.0 * uQ);
  float zoom = mix(uZoom.x, uZoom.y, e);
  vec2 pan = mix(uPanA, uPanB, e);
  float ang = mix(uRot.x, uRot.y, e);
  vec3 col;
  if (uStyle == 1) {
    // apropiere bruscă: pornește mărit, trece puțin de țintă și se așază; neclaritate radială cât se mișcă
    float k = exp(-uT * 8.0);
    float z = zoom * (1.0 + 0.85 * k * cos(uT * 13.0));
    col = vec3(0.0);
    for (int i = 0; i < 8; i++) col += frame(q * (1.0 - k * 0.3 * float(i) / 7.0), z, pan, ang + k * 0.2);
    col /= 8.0;
  } else if (uStyle == 2) {
    // alunecare: intră dintr-o parte cu urmă de mișcare, depășește și revine
    float k = exp(-uT * 7.0);
    float off = k * cos(uT * 10.0) * 0.8;
    col = vec3(0.0);
    for (int i = 0; i < 8; i++) col += frame(q + uDir * (off + k * 0.25 * (float(i) / 7.0 - 0.5)), zoom, pan, ang);
    col /= 8.0;
  } else if (uStyle == 3) {
    // ecran împărțit: aceeași poză pe trei benzi, la trei mărimi, intrând din părți opuse
    float b = floor(vUv.y * 3.0);
    float fy = fract(vUv.y * 3.0);
    float side = mod(b, 2.0) < 0.5 ? 1.0 : -1.0;
    float k = exp(-max(uT - b * 0.07, 0.0) * 8.0);
    float slide = side * k * cos(uT * 9.0) * uOutAspect * 1.3;
    float bz = (b < 0.5 ? 2.1 : b < 1.5 ? 1.0 : 1.5) * zoom;
    vec2 lq = vec2(q.x + slide + side * uQ * 0.03, (fy - 0.5) / 3.0);
    col = frame(lq, bz, pan + vec2(0.0, (b - 1.0) * 0.6), 0.0);
    col *= smoothstep(0.0, 0.012, fy) * (1.0 - smoothstep(0.988, 1.0, fy));
  } else if (uStyle == 4) {
    // polaroid: o fotografie cu ramă albă cade peste fundalul neclar, apoi umple ecranul
    vec3 bg = (uLandscape > 0.5 ? frame(q, 1.3, pan, 0.0) : blurry(coverUv(q / 1.25))) * 0.42;
    float k = exp(-uT * 6.0);
    float y = 1.3 * k * abs(cos(uT * 7.0));
    float tilt = (uSeed - 0.5) * 0.3 + k * 0.35;
    vec2 c = rot2(-tilt) * (q - vec2(0.0, y)) / 0.78;
    vec2 halfCard = vec2(uOutAspect * 0.5, uOutAspect * 0.62);
    vec2 dc = abs(c) - halfCard;
    float outCard = max(dc.x, dc.y);
    vec2 wc = c - vec2(0.0, 0.035);
    vec2 halfWin = halfCard - vec2(0.03, 0.07);
    vec2 dw = abs(wc) - halfWin;
    vec3 photo = frame(wc * (uOutAspect * 0.5 / halfWin.x), 1.0, pan, 0.0);
    vec3 card = mix(vec3(0.84, 0.83, 0.8), photo, 1.0 - smoothstep(-0.0015, 0.0015, max(dw.x, dw.y)));
    bg *= 1.0 - (1.0 - smoothstep(0.0, 0.09, outCard)) * 0.6;
    col = mix(bg, card, 1.0 - smoothstep(-0.0015, 0.0015, outCard));
    float fill = smoothstep(0.52, 0.86, uQ);
    col = mix(col, frame(q, mix(0.72, zoom, fill * fill * (3.0 - 2.0 * fill)), pan, ang), fill);
  } else {
    col = frame(q, zoom, pan, ang);
  }
  gl_FragColor = vec4(col, 1.0);
}
`

// ------------------------------------------------ trecerile făcute pe imagine

const mix = (body: string) => /* glsl */ `
uniform sampler2D tA; uniform sampler2D tB;
uniform float uP; uniform vec2 uDir; uniform float uAspect; uniform float uSeed; uniform float uTime; uniform vec2 uRes;
varying vec2 vUv;
${HELPERS}
vec3 A(vec2 uv) { return texture2D(tA, uv).rgb; }
vec3 B(vec2 uv) { return texture2D(tB, uv).rgb; }
${body}
void main() { gl_FragColor = vec4(run(vUv, clamp(uP, 0.0, 1.0)), 1.0); }
`

export const MIX_FRAG = {
  // zbor prin imagine, cu neclaritate radială
  zoom: mix(/* glsl */ `
vec3 run(vec2 uv, float p) {
  vec2 c = uv - 0.5;
  float za = 1.0 + 7.0 * pow(p, 2.0);
  float zb = mix(0.3, 1.0, outBack(p));
  float m = smoothstep(0.42, 0.56, p);
  float blur = sin(p * 3.14159) * 0.32;
  vec3 col = vec3(0.0);
  for (int i = 0; i < 14; i++) {
    float s = 1.0 + blur * (float(i) + hash(uv * uRes + float(i))) / 14.0;
    col += mix(A(c / (za * s) + 0.5), B(c / (zb * s) + 0.5), m);
  }
  return col / 14.0 + vec3(0.2) * blur * (1.0 - abs(p - 0.5) * 2.0);
}`),
  // culori despărțite, benzi sărite, linii de scanare
  glitch: mix(/* glsl */ `
vec3 run(vec2 uv, float p) {
  float k = sin(p * 3.14159);
  float t = floor(uTime * 30.0);
  float rows = mix(6.0, 28.0, hash(vec2(t, 3.0)));
  float sl = floor(uv.y * rows);
  float off = (hash(vec2(sl, t)) - 0.5) * step(0.5, hash(vec2(sl * 1.7, t))) * 0.6 * k;
  float bn = step(0.84, hash(floor(uv * vec2(5.0, 9.0)) + t * 1.3)) * k;
  vec2 u = uv + vec2(off + bn * 0.12, -bn * 0.05);
  float m = step(0.5 + (hash(vec2(sl, t + 7.0)) - 0.5) * 0.7 * k, p);
  vec2 sp = vec2(0.035 * k + bn * 0.03, 0.0);
  vec3 a = vec3(A(u + sp).r, A(u).g, A(u - sp).b);
  vec3 b = vec3(B(u + sp).r, B(u).g, B(u - sp).b);
  vec3 col = mix(a, b, m);
  col *= 1.0 - 0.22 * k * step(0.5, fract(uv.y * uRes.y / 6.0));
  col += (hash(uv * uRes + t) - 0.5) * 0.22 * k;
  return mix(col, 1.0 - col, step(0.93, hash(vec2(t, 9.0))) * k);
}`),
  // alb cu strălucire care se stinge
  flash: mix(/* glsl */ `
vec3 pic(vec2 uv, float p) { return p < 0.4 ? A(uv) : B(uv); }
vec3 run(vec2 uv, float p) {
  float e = p < 0.4 ? pow(p / 0.4, 2.2) : pow(1.0 - (p - 0.4) / 0.6, 2.4);
  vec2 c = (uv - 0.5) / (1.0 + 0.12 * e) + 0.5;
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5236;
    vec2 d = vec2(cos(a), sin(a) * uAspect);
    glow += max(pic(c + d * 0.03, p) - 0.35, 0.0) + max(pic(c + d * 0.075, p) - 0.35, 0.0) * 0.6;
  }
  return pic(c, p) * (1.0 + 1.2 * e) + glow / 12.0 * 4.0 * e + vec3(1.0, 0.97, 0.9) * e * e * 0.6;
}`),
  // peliculă arsă: un zgomot portocaliu și magenta mănâncă imaginea
  burn: mix(/* glsl */ `
vec3 run(vec2 uv, float p) {
  vec2 q = uv * vec2(uAspect, 1.0);
  float n = fbm(q * 3.2 + uSeed * 40.0) * 0.75 + 0.25 * (dot(uv - 0.5, uDir) + 0.5);
  float d = n - mix(-0.12, 1.02, p);
  vec3 a = A(uv);
  a = mix(a, a * vec3(0.25, 0.1, 0.05), 1.0 - smoothstep(0.0, 0.16, d));
  vec3 col = d > 0.0 ? a : B(uv);
  vec3 fire = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.12, 0.5), fbm(q * 2.0 + 7.0 + uSeed * 9.0));
  col += fire * exp(-abs(d) * 26.0) * 1.15 + vec3(1.0, 0.9, 0.7) * exp(-abs(d) * 90.0) * 0.7;
  float leak = fbm(q * 1.1 + vec2(p * 1.6, uSeed * 5.0));
  return col + mix(vec3(1.0, 0.5, 0.12), vec3(1.0, 0.2, 0.55), leak) * leak * leak * sin(p * 3.14159) * 0.6;
}`),
  // întindere lichidă: imaginea se scurge pe verticală și se strânge la loc pe cea nouă
  liquid: mix(/* glsl */ `
vec3 run(vec2 uv, float p) {
  vec2 c = uv - 0.5;
  float k = sin(p * 3.14159);
  float ea = pow(clamp(p * 2.0, 0.0, 1.0), 2.0);
  float eb = outBack(clamp(p * 2.0 - 1.0, 0.0, 1.0));
  float wave = (sin(c.y * 10.0 + uTime * 16.0) * 0.07 + sin(c.y * 27.0 - uTime * 11.0) * 0.025) * k;
  vec2 ua = vec2(c.x * (1.0 + 0.6 * ea) + wave, c.y * mix(1.0, 0.04, ea)) + 0.5;
  vec2 ub = vec2(c.x * (1.6 - 0.6 * eb) + wave, c.y * mix(0.04, 1.0, eb)) + 0.5;
  return mix(A(ua), B(ub), smoothstep(0.42, 0.58, p)) * (1.0 + 0.35 * k);
}`),
  // sferă de sticlă: intră dintr-o parte, prin ea se vede cadrul următor, apoi crește până umple ecranul
  portal: mix(/* glsl */ `
vec3 run(vec2 uv, float p) {
  vec2 q = (uv - 0.5) * vec2(uAspect, 1.0);
  float e1 = outBack(clamp(p / 0.55, 0.0, 1.0));
  float e2 = pow(clamp((p - 0.42) / 0.58, 0.0, 1.0), 2.4);
  vec2 center = mix(-uDir * vec2(uAspect * 0.5 + 0.3, 0.8), vec2(0.0), e1);
  float R = mix(0.14, 0.23, e1) + e2 * 1.35;
  vec2 d = (q - center) / R;
  float r = length(d);
  float calm = 1.0 - e2;
  vec3 a = A(uv);
  if (r >= 1.0) {
    // umbra sferei pe imaginea veche
    float sh = 1.0 - smoothstep(1.0, 1.35, length((q - center - vec2(0.02, -0.03)) / R));
    return a * (1.0 - 0.45 * sh * calm);
  }
  float z = sqrt(1.0 - r * r);
  vec3 n = vec3(d, z);
  vec2 bend = -n.xy * (1.0 - z) * 0.32 * calm;
  vec2 disp = n.xy * 0.014 * calm;
  vec3 col = vec3(B(uv + bend + disp).r, B(uv + bend).g, B(uv + bend - disp).b);
  float fres = pow(1.0 - z, 3.0) * calm;
  col = mix(col, A(uv - n.xy * 0.2) * 0.6 + 0.35, fres * 0.8);
  vec3 light = normalize(vec3(-0.45, 0.6, 0.66));
  col += vec3(1.0) * pow(max(dot(n, light), 0.0), 60.0) * calm * 1.4;
  col += vec3(0.8, 1.0, 1.0) * smoothstep(0.93, 1.0, r) * calm * 0.5;
  return col;
}`),
} as const
export type MixKind = keyof typeof MIX_FRAG

// ------------------------------------------------ materialele obiectelor 3D

/** O față cu imaginea pe ea, luminată de lumina scenei (difuz + luciu). Cu `uLit` = 0 arată imaginea exact cum e. */
export const FACE_VERT = /* glsl */ `
uniform vec4 uUvRect;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main() {
  vUv = uUvRect.xy + uv * uUvRect.zw;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const FACE_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float uLit; uniform vec3 uLight; uniform float uOpacity; uniform float uDim; uniform float uFade;
uniform float uSweep; uniform float uSweepAmt;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main() {
  vec3 tex = texture2D(map, vUv).rgb;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uLight - vW);
  vec3 V = normalize(cameraPosition - vW);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 140.0);
  vec3 col = tex * mix(1.0, 0.42 + 0.7 * diff, uLit) * uDim + vec3(1.0, 0.97, 0.92) * spec * uLit * 0.35;
  // o dungă de lumină care trece peste imagine
  float sd = vUv.x * 0.6 + vUv.y * 0.8 - uSweep;
  col += vec3(1.0, 0.98, 0.9) * exp(-sd * sd * 90.0) * uSweepAmt;
  // (cu antialiasing, valorile de la marginea unei fețe pot ieși puțin din 0..1: le ținem în frâu, altfel iese NaN)
  float near = clamp(1.0 - vUv.y, 0.0, 1.0);
  gl_FragColor = vec4(clamp(col, 0.0, 4.0), uOpacity * mix(1.0, near * near * 0.5, uFade));
}
`

/** Cioburile: fiecare triunghi se rotește în jurul centrului lui și zboară spre cameră. */
export const SHARD_VERT = /* glsl */ `
attribute vec3 aCenter; attribute vec4 aRand; attribute vec3 aBary;
uniform float uP; uniform vec2 uImpact;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vT; varying vec3 vBary;
${HELPERS}
void main() {
  vUv = uv; vBary = aBary;
  float delay = distance(aCenter.xy, uImpact) * 0.3 + aRand.x * 0.1;
  float t = clamp((uP - delay) / 0.55, 0.0, 1.0);
  float tt = t * t;
  vec3 axis = normalize(aRand.yzw * 2.0 - 1.0 + 0.001);
  float ang = tt * (3.0 + aRand.x * 7.0);
  vec3 local = rotAxis(position - aCenter, axis, ang);
  vec2 away = aCenter.xy - uImpact;
  vec3 pos = aCenter + local + vec3(away * (0.6 + aRand.y) * 1.4, 0.0) * tt + vec3(0.0, -0.35 * tt * t, (1.0 + aRand.z * 1.8) * 1.5 * tt);
  vT = t;
  vec4 w = modelMatrix * vec4(pos, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * rotAxis(vec3(0.0, 0.0, 1.0), axis, ang));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const SHARD_FRAG = /* glsl */ `
uniform sampler2D map; uniform vec3 uLight; uniform vec3 uTint;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vT; varying vec3 vBary;
void main() {
  vec3 tex = texture2D(map, vUv).rgb;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uLight - vW);
  vec3 V = normalize(cameraPosition - vW);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 60.0);
  float k = smoothstep(0.0, 0.15, vT);
  vec3 col = tex * mix(1.0, 0.4 + 0.75 * diff, k) + spec * k * 0.9;
  if (!gl_FrontFacing) col = mix(col, uTint * 0.4, 0.6);
  // muchiile cioburilor prind lumină, ca sticla
  float edge = 1.0 - smoothstep(0.0, 0.04, min(vBary.x, min(vBary.y, vBary.z)));
  col += edge * k * vec3(0.9, 1.0, 1.0) * 0.8;
  gl_FragColor = vec4(clamp(col, 0.0, 4.0), 1.0 - smoothstep(0.75, 1.0, vT));
}
`

/** Pagina care se rulează în jurul unui cilindru. */
export const PEEL_VERT = /* glsl */ `
uniform float uP; uniform vec2 uCurlDir; uniform float uRadius; uniform float uExtent;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vCurl;
void main() {
  vUv = uv;
  float s = dot(position.xy, uCurlDir);
  float s0 = mix(uExtent + 0.02, -uExtent - 3.14159 * uRadius - 0.25, uP);
  vec3 pos = position;
  vec3 n = vec3(0.0, 0.0, 1.0);
  float over = s - s0;
  vCurl = 0.0;
  if (over > 0.0) {
    float theta = over / uRadius;
    float ns;
    if (theta < 3.14159) {
      ns = s0 + uRadius * sin(theta);
      pos.z = uRadius * (1.0 - cos(theta));
      n = vec3(-uCurlDir * sin(theta), cos(theta));
    } else {
      ns = s0 - (over - 3.14159 * uRadius);
      pos.z = 2.0 * uRadius;
      n = vec3(0.0, 0.0, -1.0);
    }
    pos.xy += uCurlDir * (ns - s);
    vCurl = 1.0;
  }
  vN = normalize(mat3(modelMatrix) * n);
  vec4 w = modelMatrix * vec4(pos, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const PEEL_FRAG = /* glsl */ `
uniform sampler2D map; uniform vec3 uLight;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vCurl;
void main() {
  vec3 tex = texture2D(map, vUv).rgb;
  vec3 N = normalize(vN);
  bool back = !gl_FrontFacing;
  if (back) N = -N;
  vec3 L = normalize(uLight - vW);
  vec3 V = normalize(cameraPosition - vW);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 30.0);
  vec3 col = tex * mix(1.0, 0.35 + 0.8 * diff, vCurl) + spec * vCurl * 0.6;
  // spatele paginii: hârtie deschisă, prin care se ghicește imaginea
  if (back) col = mix(vec3(0.52, 0.5, 0.56) * (0.4 + 0.6 * diff), tex * 0.8, 0.45) + spec * 0.3;
  gl_FragColor = vec4(clamp(col, 0.0, 4.0), 1.0);
}
`

/** Cuburile: la început și la sfârșit stau lipite și refac imaginea; la mijloc se împrăștie și se rotesc. */
export const VOXEL_VERT = /* glsl */ `
attribute vec2 aCell; attribute vec4 aRand;
uniform float uP; uniform float uCell; uniform vec2 uGrid; uniform float uTime; uniform vec2 uWave;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vT;
${HELPERS}
void main() {
  float delay = (dot(aCell / uGrid, uWave) + 0.5) * 0.3 + aRand.x * 0.15;
  float t = clamp((uP - delay) / 0.55, 0.0, 1.0);
  float k = sin(t * 3.14159);
  float e = t * t * (3.0 - 2.0 * t);
  vec3 axis = normalize(aRand.yzw * 2.0 - 1.0 + 0.001);
  float ang = e * 6.28318 * (1.0 + floor(aRand.x * 2.0));
  float size = uCell * (1.0 - 0.3 * k);
  vec3 middle = vec3(0.0, 0.0, -0.5 * size);
  vec3 local = rotAxis(vec3(position.xy, position.z - 0.5) * size - middle, axis, ang) + middle;
  vec3 scatter = vec3((aRand.y - 0.5) * 1.3, (aRand.z - 0.5) * 1.7, 0.25 + aRand.w * 1.2) * k;
  scatter += 0.06 * k * vec3(sin(uTime * 5.0 + aRand.x * 40.0), cos(uTime * 4.0 + aRand.y * 40.0), sin(uTime * 6.0 + aRand.z * 40.0));
  vUv = (aCell + position.xy * uCell) / uGrid + 0.5;
  vT = t;
  vec4 w = modelMatrix * vec4(vec3(aCell, 0.0) + local + scatter, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * rotAxis(normal, axis, ang));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const VOXEL_FRAG = /* glsl */ `
uniform sampler2D tA; uniform sampler2D tB; uniform vec3 uLight;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vT;
void main() {
  vec3 tex = mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, smoothstep(0.4, 0.6, vT));
  vec3 N = normalize(vN);
  vec3 L = normalize(uLight - vW);
  vec3 V = normalize(cameraPosition - vW);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 32.0);
  float k = min(1.0, sin(vT * 3.14159) * 3.0);
  gl_FragColor = vec4(clamp(tex * mix(1.0, 0.35 + 0.8 * diff, k) + spec * k * 0.6, 0.0, 4.0), 1.0);
}
`

/** Particulele care plutesc în fața imaginii, în culorile aplicației. */
export const DUST_VERT = /* glsl */ `
attribute vec4 aRand; attribute vec3 aColor;
uniform float uTime; uniform float uScale;
varying vec3 vColor; varying float vAlpha;
void main() {
  vColor = aColor;
  vec3 pos = position;
  pos.y = mod(position.y + 0.9 + uTime * (0.02 + aRand.y * 0.05), 1.8) - 0.9;
  pos.x += sin(uTime * (0.3 + aRand.z) + aRand.w * 6.283) * 0.03;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (2.0 + aRand.x * 7.0) * uScale / max(0.2, -mv.z);
  vAlpha = (0.25 + 0.45 * aRand.z) * smoothstep(0.15, 0.5, -mv.z);
}
`
export const DUST_FRAG = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(vColor * (1.0 - smoothstep(0.08, 0.5, d)) * vAlpha, 1.0);
}
`

/** O culoare plină (muchia lucioasă a cărții). */
export const SOLID_FRAG = /* glsl */ `
uniform vec3 uColor;
void main() { gl_FragColor = vec4(uColor, 1.0); }
`

/** O rază de lumină din decor. */
export const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAmt;
varying vec2 vUv;
void main() {
  float across = clamp(1.0 - abs(vUv.x - 0.5) * 2.0, 0.0, 1.0);
  float up = clamp(vUv.y, 0.0, 1.0);
  gl_FragColor = vec4(uColor * across * across * up * sqrt(up) * uAmt, 1.0);
}
`
export const PLAIN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

/** Literele titlului: mai multe straturi suprapuse în adâncime, ca textul să pară gros. `aShade` = 1 pe stratul din față. */
export const TEXT_VERT = /* glsl */ `
attribute float aShade;
varying vec2 vUv; varying float vShade;
void main() { vUv = uv; vShade = aShade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
export const TEXT_FRAG = /* glsl */ `
uniform sampler2D map; uniform vec3 uFront; uniform vec3 uSide; uniform float uOpacity; uniform float uGlow;
varying vec2 vUv; varying float vShade;
void main() {
  float a = texture2D(map, vUv).a;
  vec3 col = vShade > 0.99 ? uFront * uGlow : uSide * (0.3 + 0.7 * vShade);
  gl_FragColor = vec4(col, a * uOpacity);
}
`

/** Umbra de sub titlu (un degrade spre negru) și vălul de la final. */
export const SHADE_FRAG = /* glsl */ `
uniform float uAmt; uniform float uFlat;
varying vec2 vUv;
void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uAmt * mix((1.0 - smoothstep(0.0, 0.62, vUv.y)) * 0.85, 0.8, uFlat)); }
`

/** Fundalul decorului: aproape negru, cu o lumină difuză în culorile aplicației și o podea care abia se ghicește. */
export const SET_FRAG = /* glsl */ `
uniform vec3 uColorA; uniform vec3 uColorB; uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 c = vUv - 0.5;
  float glowA = exp(-dot(c - vec2(-0.18, 0.12), c - vec2(-0.18, 0.12)) * 9.0);
  float glowB = exp(-dot(c - vec2(0.2, -0.05), c - vec2(0.2, -0.05)) * 7.0);
  vec3 col = vec3(0.012, 0.012, 0.02) + uColorA * glowA * 0.22 + uColorB * glowB * 0.16;
  col *= 0.85 + 0.15 * sin(uTime * 0.8);
  gl_FragColor = vec4(col, 1.0);
}
`

// ------------------------------------------------ ultima trecere peste fiecare cadru

export const FINISH_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tOverlay: { value: null },
    uOverlay: { value: 0 },
    uTime: { value: 0 },
    uRes: { value: [1080, 1920] },
    uGrade: { value: 0 },
    uDim: { value: 0 },
    uStreak: { value: [0, 0] },
    uZoomBlur: { value: 0 },
    uFlash: { value: 0 },
    uFreeze: { value: -1 },
    uCA: { value: 0 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform sampler2D tOverlay;
uniform float uOverlay; uniform float uTime; uniform vec2 uRes; uniform int uGrade; uniform float uDim;
uniform vec2 uStreak; uniform float uZoomBlur; uniform float uFlash; uniform float uFreeze; uniform float uCA;
varying vec2 vUv;
${HELPERS}
vec3 pick(vec2 uv, vec2 ca) { return vec3(texture2D(tDiffuse, uv + ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - ca).b); }
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  // aberație cromatică, mai ales la margini
  vec2 ca = c * (0.004 + uCA) * (0.3 + r2 * 4.0);
  vec3 col;
  if (length(uStreak) + abs(uZoomBlur) > 0.0005) {
    // urmă de mișcare când camera se mișcă repede
    col = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float f = (float(i) + hash(vUv * uRes + float(i))) / 8.0 - 0.5;
      col += pick(vUv + uStreak * f + c * uZoomBlur * f, ca);
    }
    col /= 8.0;
  } else {
    col = pick(vUv, ca);
  }
  col = clamp(col, 0.0, 1.6);
  if (uFreeze >= 0.0) {
    // momentul înghețat: un bliț scurt, contrast mai mare și o ramă albă, ca o fotografie
    col += vec3(1.0) * exp(-uFreeze * 16.0) * 0.4;
    col = mix(col, vec3(luma(col)), 0.25);
    col = (col - 0.5) * 1.18 + 0.5;
    vec2 b = abs(c) - (0.5 - vec2(0.03, 0.03 * uRes.x / uRes.y));
    float frameLine = smoothstep(0.0, 0.002, max(b.x, b.y)) * (1.0 - smoothstep(0.006, 0.008, max(b.x, b.y)));
    col = mix(col, vec3(1.0), frameLine * smoothstep(0.0, 0.08, uFreeze));
  }
  col = clamp(col, 0.0, 1.0);
  // culoare: contrast și saturație ușor ridicate, apoi nuanța editului în umbre și în lumini
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.42);
  float l = luma(col);
  col = mix(vec3(l), col, 1.2);
  vec3 shadow = uGrade == 0 ? vec3(-0.02, 0.035, 0.06) : uGrade == 1 ? vec3(0.05, -0.01, 0.07) : vec3(0.0, 0.02, 0.06);
  vec3 light = uGrade == 0 ? vec3(0.07, 0.03, -0.04) : uGrade == 1 ? vec3(0.07, 0.0, 0.04) : vec3(0.08, 0.05, -0.03);
  col += shadow * (1.0 - l) * (1.0 - l) + light * l * l;
  col += uFlash;
  col *= 1.0 - 0.5 * smoothstep(0.3, 0.95, length(c * vec2(0.9, 1.0)) * 1.3);
  col *= 1.0 - uDim;
  vec4 ov = texture2D(tOverlay, vUv) * uOverlay;
  col = col * (1.0 - ov.a) + ov.rgb;
  col += (hash(vUv * uRes + fract(uTime) * 91.7) - 0.5) * 0.05 * (1.0 - 0.5 * l);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`,
}
