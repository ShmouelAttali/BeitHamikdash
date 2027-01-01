import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';

/**
 * GPU particles: every particle's motion is a pure function of time, computed
 * in the vertex shader, so thousands of particles cost one draw call and no
 * per-frame CPU work. Used for the Mizbeach fire, embers and the smoke column.
 */
export interface ParticleOptions {
  count: number;
  /** Half-size of the box particles are born in (local units). */
  emitter: Vector3;
  life: number; // seconds
  rise: number; // upward speed, amot/s
  accel: number; // upward acceleration (fire speeds up, smoke slows: negative)
  /** How much the column narrows (<1) or widens (>1) by the end of life. */
  converge: number;
  turbulence: number; // sideways wobble, amot
  size: [number, number]; // start / end size, amot
  colors: [Color, Color, Color]; // young, middle, old
  opacity: [number, number, number]; // young, middle, old
  intensity: number; // multiplies colours (HDR for fire)
  additive: boolean;
  /** 0 = round soft puffs, 1 = wispy flame tongues. */
  wisp: number;
}

/** The exposure the picture will get, shared by all fire and smoke (set by post.ts). */
export const worldExposure = { value: 0.4 };

const vertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime, uLife, uRise, uAccel, uConverge, uTurb, uScale;
  uniform vec3 uEmit;
  uniform vec2 uSize;
  varying vec2 vUv;
  varying float vAge;
  varying float vSeed;

  vec3 hash3(float n) {
    return fract(sin(vec3(n, n + 1.7, n + 3.1)) * vec3(43758.5453, 22578.1459, 19642.3490));
  }

  void main() {
    float life = uLife * mix(0.55, 1.0, aSeed.w);
    float t0 = uTime + aSeed.x * life * 7.0;
    float cycle = floor(t0 / life);
    float t = t0 - cycle * life;
    float a = t / life;
    vec3 r = hash3(aSeed.y * 91.7 + cycle * 17.13);
    vec3 p = (r * 2.0 - 1.0) * uEmit;
    p.xz *= mix(1.0, uConverge, a);
    p.y += uRise * t + 0.5 * uAccel * t * t;
    float w = uTime * (0.7 + aSeed.z) + aSeed.y * 40.0;
    p.x += sin(w + p.y * 0.35) * uTurb * a;
    p.z += cos(w * 0.8 + p.y * 0.3) * uTurb * a;
    float size = mix(uSize.x, uSize.y, a) * (0.7 + 0.6 * aSeed.z) * uScale;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float ang = aSeed.y * 6.283 + uTime * (aSeed.z - 0.5) * 0.6;
    vec2 c = position.xy;
    c = vec2(c.x * cos(ang) - c.y * sin(ang), c.x * sin(ang) + c.y * cos(ang));
    mv.xy += c * size;
    gl_Position = projectionMatrix * mv;
    vUv = uv;
    vAge = a;
    vSeed = aSeed.y;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uC0, uC1, uC2;
  uniform vec3 uOp;
  uniform float uIntensity, uWisp, uTime, uFire, uEyes;
  varying vec2 vUv;
  varying float vAge;
  varying float vSeed;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  void main() {
    vec2 q = vUv - 0.5;
    float d = length(q) * 2.0;
    float n = noise(q * 4.0 + vSeed * 13.0 + vec2(0.0, -uTime * 0.8)) * 0.6
            + noise(q * 9.0 + vSeed * 7.0) * 0.4;
    float shape = smoothstep(1.0, 0.15, d + (n - 0.5) * mix(0.4, 1.1, uWisp));
    float m = smoothstep(0.0, 0.5, vAge);
    vec3 col = mix(mix(uC0, uC1, m), uC2, smoothstep(0.5, 1.0, vAge));
    float op = vAge < 0.5 ? mix(uOp.x, uOp.y, vAge * 2.0) : mix(uOp.y, uOp.z, (vAge - 0.5) * 2.0);
    float fadeIn = smoothstep(0.0, 0.06, vAge);
    float alpha = shape * op * fadeIn;
    if (alpha < 0.003) discard;
    col *= uIntensity;
    #ifndef TONE_MAPPING
      // Drawn into the effects' picture (post.ts), the layers add up as light rather than as
      // finished screen colours: fire needs more of it, and smoke covers more than it should.
      // At night the picture is exposed much longer; without less light here fire turns plain
      // white and smoke glows by itself.
      float night = clamp(0.4 / uEyes, 0.0, 1.0);
      if (uFire > 0.5) col *= vec3(2.0, 1.55, 1.3) * night;
      else { col *= vec3(0.8, 0.77, 0.72) * sqrt(night) * mix(0.6, 1.0, night); alpha = pow(alpha, 1.3); }
    #endif
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class GpuParticles extends Mesh<InstancedBufferGeometry, ShaderMaterial> {
  constructor(o: ParticleOptions) {
    const quad = new PlaneGeometry(1, 1);
    const geo = new InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const seeds = new Float32Array(o.count * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    geo.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
    geo.instanceCount = o.count;
    const mat = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: o.additive ? AdditiveBlending : NormalBlending,
      uniforms: {
        uTime: { value: Math.random() * 100 },
        uLife: { value: o.life },
        uRise: { value: o.rise },
        uAccel: { value: o.accel },
        uConverge: { value: o.converge },
        uTurb: { value: o.turbulence },
        uEmit: { value: o.emitter.clone() },
        uSize: { value: o.size },
        uScale: { value: 1 },
        uC0: { value: o.colors[0] },
        uC1: { value: o.colors[1] },
        uC2: { value: o.colors[2] },
        uOp: { value: new Vector3(...o.opacity) },
        uIntensity: { value: o.intensity },
        uWisp: { value: o.wisp },
        uEyes: worldExposure,
        uFire: { value: o.additive ? 1 : 0 },
      },
    });
    super(geo, mat);
    this.frustumCulled = false; // particles move far from the quad's own bounds
    this.renderOrder = o.additive ? 2 : 1;
    this.userData.collision = 'none';
    this.raycast = () => {}; // never block clicks or interaction rays
  }

  update(dt: number): void {
    this.material.uniforms.uTime.value += dt;
  }

  /** Scale the whole effect (e.g. a bigger fire). */
  set strength(v: number) {
    this.material.uniforms.uScale.value = v;
  }
}

export function fireParticles(width: number, depth: number, height: number): GpuParticles {
  const area = Math.max(1, width * depth);
  return new GpuParticles({
    count: Math.min(900, Math.round(160 + area * 28)),
    emitter: new Vector3(width / 2, 0.15, depth / 2),
    life: 0.9 * Math.sqrt(height / 2.5),
    rise: height * 0.9,
    accel: height * 0.8,
    converge: 0.35,
    turbulence: 0.25,
    size: [Math.min(2.2, 0.7 + width * 0.12), 0.35],
    colors: [new Color(1.0, 0.62, 0.25), new Color(1.0, 0.32, 0.06), new Color(0.5, 0.08, 0.02)],
    opacity: [0.42, 0.32, 0.0],
    intensity: 1.15,
    additive: true,
    wisp: 1,
  });
}

export function emberParticles(width: number, depth: number, height: number): GpuParticles {
  return new GpuParticles({
    count: 70,
    emitter: new Vector3(width / 2, 0.3, depth / 2),
    life: 3,
    rise: height * 1.2,
    accel: -0.3,
    converge: 1.3,
    turbulence: 1.4,
    size: [0.09, 0.04],
    colors: [new Color(1, 0.8, 0.4), new Color(1, 0.5, 0.15), new Color(0.8, 0.2, 0.05)],
    opacity: [1, 0.9, 0],
    intensity: 8,
    additive: true,
    wisp: 0,
  });
}

/**
 * The smoke of the Mizbeach rose straight up like a pillar; the wind did not
 * scatter it (Pirkei Avot 5:5). So: a tall, steady column with almost no drift.
 * `thin`: a delicate wisp (ketoret); 'cloud': the thick cloud of ketoret that fills the Heichal; otherwise
 * the smoke of wood, which the sky is seen through and which melts away at its top.
 */
export function smokeParticles(width: number, depth: number, height: number, kind: boolean | 'cloud' = false): GpuParticles {
  const thin = kind === true;
  const wood = kind === false;
  const life = thin ? 9 : 14;
  return new GpuParticles({
    count: thin ? 120 : 220,
    emitter: new Vector3(width / 2, thin ? 0.05 : 0.5, depth / 2),
    life,
    rise: (height / life) * 1.25,
    accel: -((height / life) * 0.5) / life,
    converge: wood ? 3 : 1.6, // (evenly to all sides: it never leans)
    turbulence: thin ? 0.25 : 0.8,
    size: thin ? [0.25, 2.2] : [Math.max(1.5, width * 1.2), wood ? Math.max(width * 3, height * 0.14) : Math.max(6, width * 4)],
    colors: thin
      ? [new Color(0.9, 0.88, 0.85), new Color(0.95, 0.94, 0.92), new Color(1, 1, 1)]
      : [new Color(0.42, 0.39, 0.36), new Color(0.7, 0.66, 0.61), new Color(0.84, 0.81, 0.77)],
    opacity: thin ? [0.35, 0.15, 0.0] : wood ? [0.34, 0.11, 0.0] : [0.32, 0.22, 0.0],
    intensity: thin ? 1.6 : 1.3,
    additive: false,
    wisp: wood ? 0.7 : 0.2,
  });
}
