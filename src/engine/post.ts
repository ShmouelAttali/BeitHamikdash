import {
  DepthTexture, HalfFloatType, LinearFilter, NoBlending, PerspectiveCamera, RedFormat, RGBAFormat, Scene, ShaderMaterial,
  UnsignedByteType, Vector2, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { worldExposure } from './fx/particles';

/**
 * What happens to the picture after the world is drawn (on the higher quality levels):
 *
 * 1. soft shade where surfaces meet (ambient occlusion): corners, under ledges, round feet;
 * 2. a glow around what is really bright: fire, lamps, the sun on gold (bloom);
 * 3. a light colour grade.
 *
 * The world is drawn once, into a picture that keeps its full brightness range together with
 * the depth of every pixel. The shade is worked out from that depth alone, so nothing is drawn
 * twice. In VR, and on the lower levels, none of this runs (see Stage.render).
 */
export interface PostSettings {
  /** depth samples per pixel for the shade (at half the resolution) */
  aoSamples: number;
}

const BLOOM_LEVELS = 5;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const DEPTH = /* glsl */ `
  uniform highp sampler2D tDepth;
  uniform vec2 uNearFar;
  /** distance in front of the camera, in amot */
  float viewZ(vec2 uv) {
    float d = textureLod(tDepth, uv, 0.0).x;
    return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x));
  }
`;

const aoShader = /* glsl */ `
  varying vec2 vUv;
  ${DEPTH}
  uniform vec2 uTan; // half the view's width and height at distance 1
  uniform vec2 uTexel; // one full-size pixel
  vec3 viewPos(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
  void main() {
    vec3 p = viewPos(vUv);
    float dist = -p.z;
    // far away the depth is too coarse, and corners are too small to see
    float fade = 1.0 - smoothstep(140.0, 320.0, dist);
    if (fade <= 0.0) { gl_FragColor = vec4(1.0); return; }
    // the surface's direction, from the nearer neighbour on each side (so edges stay clean)
    vec3 l = p - viewPos(vUv - vec2(uTexel.x, 0.0)), r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p;
    vec3 d = p - viewPos(vUv - vec2(0.0, uTexel.y)), u = viewPos(vUv + vec2(0.0, uTexel.y)) - p;
    vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
    // the pattern of samples turns from pixel to pixel in a 4x4 block; the blur evens it out
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
    float turn = (cell.x * 4.0 + mod(cell.y * 7.0 + cell.x * 5.0, 16.0)) / 16.0;
    float shade = 0.0;
    for (int i = 0; i < SAMPLES; i++) {
      // every other sample looks close by (feet, ledges), the others further (corners of walls)
      float reach = (i % 2 == 0) ? 1.3 : 7.0;
      float k = (float(i) + 0.5 + turn * 0.5) / float(SAMPLES);
      float a = (float(i) * 2.39996 + turn * 6.28318);
      vec2 off = vec2(cos(a), sin(a)) * sqrt(k) * min(reach / dist, 0.35) / uTan;
      vec3 v = viewPos(vUv + off * 0.5) - p;
      float len = length(v) + 1e-4;
      float facing = max(0.0, dot(v, n) / len - 0.1 - dist * 0.0006);
      shade += facing * (1.0 - smoothstep(reach * 0.35, reach, len));
    }
    float ao = 1.0 - clamp(shade / float(SAMPLES) * 3.6, 0.0, 0.88);
    gl_FragColor = vec4(vec3(mix(1.0, ao, fade)), 1.0);
  }
`;

const blurShader = /* glsl */ `
  varying vec2 vUv;
  ${DEPTH}
  uniform sampler2D tAo;
  uniform vec2 uStep;
  void main() {
    float z = viewZ(vUv);
    float sum = 0.0, weight = 0.0;
    for (int i = -3; i <= 3; i++) {
      vec2 uv = vUv + uStep * float(i);
      float w = exp(-abs(viewZ(uv) - z) * 14.0 / (z * 0.06 + 1.0)) * (1.0 - abs(float(i)) * 0.18) + 1e-5;
      sum += texture2D(tAo, uv).r * w;
      weight += w;
    }
    gl_FragColor = vec4(vec3(sum / weight), 1.0);
  }
`;

/** Half size, soft; the first step also keeps only what is brighter than white. */
const downShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tMap;
  uniform vec2 uTexel;
  uniform float uExposure; // 0 = not the first step
  vec3 get(vec2 o) {
    vec3 c = min(texture2D(tMap, vUv + o * uTexel).rgb, vec3(200.0));
    if (uExposure > 0.0) {
      c *= uExposure;
      float b = max(c.r, max(c.g, c.b));
      c *= smoothstep(1.0, 2.2, b);
      c /= 1.0 + max(c.r, max(c.g, c.b)) * 0.12; // single glittering pixels don't flash
    }
    return c;
  }
  void main() {
    vec3 c = get(vec2(0.0)) * 4.0;
    c += get(vec2(-1.0, -1.0)) + get(vec2(1.0, -1.0)) + get(vec2(-1.0, 1.0)) + get(vec2(1.0, 1.0));
    gl_FragColor = vec4(c / 8.0, 1.0);
  }
`;

const upShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tMap; // the smaller, softer level
  uniform sampler2D tBase; // this level
  uniform vec2 uTexel;
  void main() {
    vec3 c = texture2D(tMap, vUv).rgb * 4.0;
    for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) c += texture2D(tMap, vUv + vec2(x, y) * uTexel).rgb * 2.0;
    c += texture2D(tMap, vUv + vec2(uTexel.x, 0.0) * 1.5).rgb + texture2D(tMap, vUv - vec2(uTexel.x, 0.0) * 1.5).rgb;
    c += texture2D(tMap, vUv + vec2(0.0, uTexel.y) * 1.5).rgb + texture2D(tMap, vUv - vec2(0.0, uTexel.y) * 1.5).rgb;
    gl_FragColor = vec4(texture2D(tBase, vUv).rgb + c / 16.0 * 0.85, 1.0);
  }
`;

const finalShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tAo;
  uniform sampler2D tBloom;
  uniform float uExposure;
  uniform float uAo;
  uniform float uBloom;
  void main() {
    vec3 c = texture2D(tColor, vUv).rgb;
    // corners lose sky light, not sunlight: the brighter the surface, the less it is shaded
    // (and fire, which has no depth of its own, not at all)
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)) * uExposure;
    float ao = mix(1.0, texture2D(tAo, vUv).r, uAo * (1.0 - 0.35 * smoothstep(0.3, 0.9, lum)) * (1.0 - smoothstep(1.1, 2.0, lum)));
    c *= mix(vec3(ao), vec3(1.0), vec3(0.12, 0.04, 0.0) * (1.0 - ao)); // light in corners has bounced off warm stone
    c += texture2D(tBloom, vUv).rgb * uBloom / uExposure;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // the grade, on the finished picture: a little more contrast and colour, darker toward the edges
    vec3 g = gl_FragColor.rgb;
    g = mix(g, g * g * (3.0 - 2.0 * g), 0.16);
    float grey = dot(g, vec3(0.299, 0.587, 0.114));
    g = mix(vec3(grey), g, 1.08);
    g *= mix(vec3(0.985, 0.995, 1.02), vec3(1.015, 1.0, 0.975), smoothstep(0.15, 0.75, grey));
    vec2 e = vUv - 0.5;
    g *= 1.0 - dot(e, e) * 0.28;
    // a grain finer than one step of brightness, against bands in the sky
    g += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    gl_FragColor = vec4(g, 1.0);
  }
`;

const pass = (fragmentShader: string, uniforms: Record<string, unknown>, defines?: Record<string, number>) =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    ...(defines ? { defines } : {}),
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  });

export class PostEffects {
  /** The world is drawn here. */
  readonly target: WebGLRenderTarget;
  /** Strength of the shade in corners and of the glow (0 = off). */
  ao = 1;
  bloom = 0.22;
  private readonly aoTargets: WebGLRenderTarget[];
  private readonly down: WebGLRenderTarget[] = [];
  private readonly up: WebGLRenderTarget[] = [];
  private readonly quad = new FullScreenQuad();
  private readonly size = new Vector2();
  private readonly aoMat: ShaderMaterial;
  private readonly blurMat = pass(blurShader, { tDepth: null, uNearFar: new Vector2(), tAo: null, uStep: new Vector2() });
  private readonly downMat = pass(downShader, { tMap: null, uTexel: new Vector2(), uExposure: 0 });
  private readonly upMat = pass(upShader, { tMap: null, tBase: null, uTexel: new Vector2() });
  private readonly finalMat = pass(finalShader, { tColor: null, tAo: null, tBloom: null, uExposure: 1, uAo: 1, uBloom: 0 });

  /** The device can draw into pictures with the full brightness range. */
  static supported(renderer: WebGLRenderer): boolean {
    return renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  }

  constructor(private renderer: WebGLRenderer, o: PostSettings) {
    this.target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, samples: 4, depthTexture: new DepthTexture(1, 1) });
    const half = () => new WebGLRenderTarget(1, 1, { type: UnsignedByteType, format: RedFormat, depthBuffer: false });
    this.aoTargets = [half(), half()];
    const light = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    for (let i = 0; i < BLOOM_LEVELS; i++) this.down.push(light());
    for (let i = 0; i < BLOOM_LEVELS - 1; i++) this.up.push(light());
    this.aoMat = pass(aoShader, { tDepth: null, uNearFar: new Vector2(), uTan: new Vector2(), uTexel: new Vector2() }, { SAMPLES: o.aoSamples });
    this.finalMat.toneMapped = true; // the renderer's own exposure and tone mapping
  }

  /** Follow the size of the canvas. */
  resize(): void {
    const { x: w, y: h } = this.renderer.getDrawingBufferSize(this.size);
    if (this.target.width === w && this.target.height === h) return;
    this.target.setSize(w, h);
    const part = (n: number, k: number) => Math.max(1, Math.round(n / k));
    for (const t of this.aoTargets) t.setSize(part(w, 2), part(h, 2));
    this.down.forEach((t, i) => t.setSize(part(w, 2 << i), part(h, 2 << i)));
    this.up.forEach((t, i) => t.setSize(part(w, 2 << i), part(h, 2 << i)));
  }

  render(scene: Scene, camera: PerspectiveCamera): void {
    const r = this.renderer;
    this.resize();
    const exposure = (worldExposure.value = r.toneMappingExposure);
    r.setRenderTarget(this.target);
    r.render(scene, camera);

    if (this.ao > 0) {
      const depth = this.target.depthTexture;
      const [a, b] = this.aoTargets;
      const u = this.aoMat.uniforms;
      u.tDepth.value = depth;
      u.uNearFar.value.set(camera.near, camera.far);
      u.uTan.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
      u.uTexel.value.set(1 / this.target.width, 1 / this.target.height);
      this.draw(this.aoMat, a);
      const v = this.blurMat.uniforms;
      v.tDepth.value = depth;
      v.uNearFar.value.copy(u.uNearFar.value);
      v.tAo.value = a.texture;
      v.uStep.value.set(1 / a.width, 0);
      this.draw(this.blurMat, b);
      v.tAo.value = b.texture;
      v.uStep.value.set(0, 1 / a.height);
      this.draw(this.blurMat, a);
    }
    if (this.bloom > 0) {
      const u = this.downMat.uniforms;
      let from = this.target;
      this.down.forEach((to, i) => {
        u.tMap.value = from.texture;
        u.uTexel.value.set(1 / from.width, 1 / from.height);
        u.uExposure.value = i === 0 ? exposure : 0;
        this.draw(this.downMat, to);
        from = to;
      });
      const v = this.upMat.uniforms;
      for (let i = BLOOM_LEVELS - 2; i >= 0; i--) {
        v.tMap.value = from.texture;
        v.tBase.value = this.down[i].texture;
        v.uTexel.value.set(1 / from.width, 1 / from.height);
        this.draw(this.upMat, this.up[i]);
        from = this.up[i];
      }
    }
    const f = this.finalMat.uniforms;
    f.tColor.value = this.target.texture;
    f.tAo.value = this.aoTargets[0].texture;
    f.tBloom.value = this.up[0].texture;
    f.uExposure.value = exposure;
    f.uAo.value = this.ao;
    f.uBloom.value = this.bloom;
    this.draw(this.finalMat, null);
  }

  private draw(mat: ShaderMaterial, to: WebGLRenderTarget | null): void {
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }

  dispose(): void {
    this.target.depthTexture?.dispose();
    for (const t of [this.target, ...this.aoTargets, ...this.down, ...this.up]) t.dispose();
    for (const m of [this.aoMat, this.blurMat, this.downMat, this.upMat, this.finalMat]) m.dispose();
    this.quad.dispose();
  }
}
