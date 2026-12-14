import {
  AdditiveBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  Object3D,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
  Vector3,
} from 'three';

/**
 * Small oil-lamp flames (the Menorah's seven lamps). All flames in the world
 * are drawn together in one call. Each flame is a camera-facing teardrop that
 * flickers on its own; flames that share a parent (one Menorah) share one
 * flickering light.
 */

const MAX = 128;

const vertex = /* glsl */ `
  attribute vec4 aFlame; // xyz = world position, w = size (0 = unlit)
  attribute float aSeed;
  uniform float uTime;
  varying vec2 vUv;
  varying float vSeed;
  varying float vLit;
  void main() {
    vec3 center = aFlame.xyz;
    float size = aFlame.w;
    vec3 toCam = cameraPosition - center;
    toCam.y = 0.0;
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam + vec3(1e-4, 0.0, 0.0)));
    float flick = 1.0 + 0.10 * sin(uTime * 13.0 + aSeed * 40.0) + 0.06 * sin(uTime * 23.0 + aSeed * 17.0);
    vec3 p = center + right * position.x * size * 0.75 + vec3(0.0, 1.0, 0.0) * (position.y + 0.5) * size * flick;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    vUv = uv;
    vSeed = aSeed;
    vLit = step(0.0001, size);
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  varying float vSeed;
  varying float vLit;
  void main() {
    if (vLit < 0.5) discard;
    float y = vUv.y;
    float sway = sin(uTime * 7.0 + vSeed * 30.0 + y * 3.0) * 0.06 * y * y;
    float x = (vUv.x - 0.5) * 2.0 - sway * 2.0;
    // Teardrop: round at the bottom, pointed at the top.
    float w = 0.62 * smoothstep(0.0, 0.28, y) * pow(max(0.0, 1.0 - y), 0.85);
    float body = 1.0 - smoothstep(w * 0.55, w + 0.02, abs(x));
    float core = (1.0 - smoothstep(w * 0.15, w * 0.5, abs(x))) * smoothstep(0.12, 0.3, y) * (1.0 - smoothstep(0.35, 0.65, y));
    float blue = (1.0 - smoothstep(0.08, 0.24, y)) * body;
    vec3 col = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.78, 0.35), smoothstep(0.85, 0.2, y));
    col = mix(col, vec3(1.0, 0.97, 0.85), core);
    col = mix(col, vec3(0.25, 0.4, 1.0), blue * 0.6);
    float halo = exp(-length(vec2(x * 0.8, (y - 0.35) * 1.6)) * 3.5) * 0.18;
    float a = clamp(body * mix(0.7, 1.0, core) + halo, 0.0, 1.0);
    if (a < 0.004) discard;
    gl_FragColor = vec4(col * uIntensity * a, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface FlameHandle {
  lit: boolean;
  readonly index: number;
}

interface Slot {
  anchor: Object3D;
  size: number;
  lit: boolean;
  group: Object3D;
}

interface LightGroup {
  light: PointLight;
  slots: Slot[];
  base: number;
  seed: number;
}

export class FlameField extends Mesh<InstancedBufferGeometry, ShaderMaterial> {
  private slots: Slot[] = [];
  private flameAttr: InstancedBufferAttribute;
  private groups = new Map<Object3D, LightGroup>();
  private time = 0;
  private tmp = new Vector3();
  private center = new Vector3();
  /** Flames grouped by their anchor's parent (one Menorah). */
  readonly byParent = new Map<Object3D, FlameHandle[]>();
  /** Brightness of the shared light for each lit flame, in candela. */
  lightPerFlame = 6;

  constructor() {
    const quad = new PlaneGeometry(1, 1);
    const geo = new InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const flameAttr = new InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    const seeds = new Float32Array(MAX).map(() => Math.random());
    geo.setAttribute('aFlame', flameAttr);
    geo.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
    geo.instanceCount = 0;
    super(
      geo,
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uIntensity: { value: 2.6 } },
      }),
    );
    this.flameAttr = flameAttr;
    this.frustumCulled = false;
    this.renderOrder = 3;
    this.userData.collision = 'none';
    this.raycast = () => {}; // never block clicks or interaction rays
  }

  /**
   * Put a flame on `anchor` (an empty Object3D at the wick, or any object).
   * Flames whose anchors share a parent share one light.
   * `size` is the flame height in amot (an oil lamp is about 0.15–0.25).
   */
  addFlame(anchor: Object3D, size = 0.22, lit = true): FlameHandle {
    if (this.slots.length >= MAX) throw new Error('Too many flames');
    const group = anchor.parent ?? anchor;
    const slot: Slot = { anchor, size, lit, group };
    const index = this.slots.length;
    this.slots.push(slot);
    this.geometry.instanceCount = this.slots.length;

    let g = this.groups.get(group);
    if (!g) {
      const light = new PointLight(0xffb060, 0, 30, 2);
      light.userData.collision = 'none';
      g = { light, slots: [], base: 0, seed: Math.random() * 100 };
      this.groups.set(group, g);
      this.add(light);
    }
    g.slots.push(slot);

    const handle: FlameHandle = {
      index,
      get lit() {
        return slot.lit;
      },
      set lit(v: boolean) {
        slot.lit = v;
      },
    };
    const list = this.byParent.get(group) ?? [];
    list.push(handle);
    this.byParent.set(group, list);
    return handle;
  }

  update(dt: number): void {
    this.time += dt;
    this.material.uniforms.uTime.value = this.time;
    const arr = this.flameAttr.array as Float32Array;
    this.slots.forEach((s, i) => {
      s.anchor.getWorldPosition(this.tmp);
      arr[i * 4] = this.tmp.x;
      arr[i * 4 + 1] = this.tmp.y;
      arr[i * 4 + 2] = this.tmp.z;
      arr[i * 4 + 3] = s.lit ? s.size : 0;
    });
    this.flameAttr.needsUpdate = true;
    // One light per Menorah, placed at the middle of its lit lamps.
    for (const g of this.groups.values()) {
      const lit = g.slots.filter((s) => s.lit);
      if (!lit.length) {
        g.light.intensity = 0;
        g.light.visible = false;
        continue;
      }
      g.light.visible = true;
      const c = this.center.set(0, 0, 0);
      for (const s of lit) c.add(s.anchor.getWorldPosition(this.tmp));
      c.divideScalar(lit.length);
      c.y += 0.4;
      // This mesh sits at the world origin, so world = local.
      g.light.position.copy(c);
      const t = this.time + g.seed;
      const flicker = 1 + 0.08 * Math.sin(t * 11) + 0.05 * Math.sin(t * 27.3) + 0.04 * Math.sin(t * 4.1);
      g.light.intensity = this.lightPerFlame * lit.length * flicker;
    }
  }
}
