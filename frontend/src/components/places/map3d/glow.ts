// Owner: Onete. Desenul final al hărții 3D: scena, strălucirea luminilor și tonurile.
// Scena se desenează o dată; strălucirea se face din copii mici ale ei (1/4, 1/8, 1/16, 1/32),
// iar la urmă totul se adună și se netezesc marginile. Costă de câteva ori mai puțin decât lanțul de filtre din three.js.
import * as THREE from 'three'

const vertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uTexel;\n${fragmentShader}`, uniforms: { uMap: { value: null }, uTexel: { value: new THREE.Vector2() }, ...uniforms }, depthTest: false, depthWrite: false, ...more })
const four = `vec3 at(vec2 d) { return clamp(texture2D(uMap, vUv + uTexel * d).rgb, vec3(0.), vec3(12.)); }
vec3 four() { return (at(vec2(-1., -1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1., 1.))) * .25; }`
/** Netezirea marginilor (FXAA): caută direcția muchiei din luminozitatea vecinilor și amestecă de-a lungul ei. Se lucrează pe culori comprimate, ca becurile să nu strice media. */
const SMOOTH = `float top(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 px(vec2 d) { vec3 c = clamp(texture2D(uMap, vUv + d * uTexel).rgb, vec3(0.), vec3(40.)); return c / (1. + top(c)); }
vec3 smoothed() {
  const vec3 eye = vec3(.299, .587, .114); vec3 c = px(vec2(0.));
  float m = dot(c, eye); float a = dot(px(vec2(-1., -1.)), eye); float b = dot(px(vec2(1., -1.)), eye); float d = dot(px(vec2(-1., 1.)), eye); float e = dot(px(vec2(1., 1.)), eye);
  float low = min(m, min(min(a, b), min(d, e))); float high = max(m, max(max(a, b), max(d, e)));
  if (high - low > max(.02, high * .08)) {
    vec2 dir = vec2((d + e) - (a + b), (a + d) - (b + e));
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + d + e) * .03, .008)), -8., 8.);
    vec3 near = .5 * (px(dir * -.1667) + px(dir * .1667)); vec3 wide = near * .5 + .25 * (px(dir * -.5) + px(dir * .5));
    float l = dot(wide, eye); c = l < low || l > high ? near : wide;
  }
  return c / max(1. - top(c), .02);
}`
const LEVELS = 4
const STRENGTH = 0.3

export class Glow {
  enabled = true
  private size = new THREE.Vector2(1, 1)
  // culori fără transparență, pe 32 de biți: jumătate din memoria pe care o mută placa video
  private main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat })
  private small = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false }))
  /** doar ce e mai luminos decât albul trece; limita oprește și pixelii invalizi */
  private bright = pass(`${four} void main() { vec3 c = four(); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1., 1.25, l), 1.); }`, {})
  private down = pass(`${four} void main() { gl_FragColor = vec4(four(), 1.); }`, {})
  private up = pass(`${four} void main() { gl_FragColor = vec4(four() * .5 + texture2D(uMap, vUv).rgb * .5, 1.); }`, {}, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })
  private final = pass(`${SMOOTH} uniform sampler2D uGlow; uniform float uStrength; void main() { gl_FragColor = vec4(smoothed() + texture2D(uGlow, vUv).rgb * uStrength, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`, { uGlow: { value: null }, uStrength: { value: 0 } })
  private quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2)))
  private flat = new THREE.Camera()

  constructor() {
    this.quad.frustumCulled = false
  }

  setSize(w: number, h: number) {
    this.size.set(w, h)
    this.main.setSize(w, h)
    this.small.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))))
  }

  /** Pregătește programele grafice din timp, fără să blocheze pagina. */
  async warm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.setRenderTarget(this.main)
    const ready = renderer.compileAsync(scene, camera)
    renderer.setRenderTarget(null)
    await ready
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    renderer.setRenderTarget(this.main)
    renderer.render(scene, camera)
    const { small } = this
    if (this.enabled) {
      const clear = renderer.autoClear
      this.draw(renderer, this.bright, this.main, small[0])
      for (let i = 1; i < LEVELS; i++) this.draw(renderer, this.down, small[i - 1], small[i])
      renderer.autoClear = false // la urcare, fiecare nivel se adună peste cel dinainte
      for (let i = LEVELS - 1; i > 0; i--) this.draw(renderer, this.up, small[i], small[i - 1])
      renderer.autoClear = clear
    }
    this.final.uniforms.uGlow.value = small[0].texture
    this.final.uniforms.uStrength.value = this.enabled ? STRENGTH : 0
    this.draw(renderer, this.final, this.main, null)
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null) {
    material.uniforms.uMap.value = from.texture
    material.uniforms.uTexel.value.set(1 / from.width, 1 / from.height)
    this.quad.material = material
    renderer.setRenderTarget(to)
    renderer.render(this.quad, this.flat)
  }

  dispose() {
    for (const x of [this.main, ...this.small, this.bright, this.down, this.up, this.final, this.quad.geometry]) x.dispose()
  }
}
