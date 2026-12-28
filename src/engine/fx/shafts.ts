import {
  AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4,
  type Camera,
} from 'three';
import { AZARA, HEICHAL as H } from '../../world/measurements';
import type { Layout } from '../../world/temple';
import type { Stage } from '../stage';

/**
 * Morning light in the air of the Heichal: it comes in from the east through the opening of the
 * Ulam and the gate of the Heichal, and shows in the fine dust, and much more in the smoke of the
 * ketoret.
 *
 * Which way it comes and how far in it reaches follow from the sun and the openings (Middot 3:7,
 * 4:1). The sun itself only looks in once it stands above the east wall of the Azara (about 15
 * degrees high). Before that, as at the morning's ketoret, it is the bright sky over that wall that
 * shines in: the same way, but softer and weaker. By the afternoon the sun is in the west and
 * nothing comes in; neither does it through shut doors.
 *
 * Drawn as a row of see-through sheets facing the eye, each lit where the light passes through it.
 * What stands in the room hides the sheets behind it, so this needs no picture of the depths and
 * is the same on every quality level and in VR. Away from the Heichal, or with no light, nothing
 * is drawn. ASSUMPTION: how much dust and smoke hang in the air.
 */
const SHEETS = 22;
/** ... and on the lower quality levels (phones, VR). */
const FEW_SHEETS = 12;
/** Light scattered per amah on the way (as a share of white on the screen): in clear air, and added by the smoke of the ketoret. */
const DUST = 0.011;
const SMOKE = 0.015;
/** The strength of the bright sky, against the sun itself. */
const SKY = 0.6;
/** How far (amot) from the gate of the Heichal the eye still sees it. */
const SEEN_FROM = 60;
/** Seconds for the smoke of the ketoret to spread through the hall, and to thin out. */
const SPREADS = 7;
const THINS = 16;

let smokeLeft = 0;
/** The ketoret has gone up: its smoke hangs in the hall for this many seconds. */
export function smokeInHall(seconds: number): void {
  smokeLeft = seconds;
}

const vertexShader = /* glsl */ `
  attribute float aSheet;
  uniform float uSheets;
  uniform vec2 uReach; // the nearest and the farthest sheet, in front of the eye
  varying vec3 vPos;
  varying vec3 vWay; // from one sheet to the next, along the line of sight
  void main() {
    float step = (uReach.y - uReach.x) / uSheets;
    float scale = length(viewMatrix[0].xyz); // (in VR the view is in metres)
    float d = uReach.x + (aSheet + 0.5) * step;
    float z = -d * scale;
    vec4 mid = projectionMatrix * vec4(0.0, 0.0, z, 1.0);
    gl_Position = vec4(position.xy * 2.0 * mid.w, mid.z, mid.w);
    // the place on the sheet that this corner of the picture sees
    vec3 v = vec3((position.x * 2.0 * mid.w - mid.x) / projectionMatrix[0][0], (position.y * 2.0 * mid.w - mid.y) / projectionMatrix[1][1], z);
    vec3 way = (transpose(mat3(viewMatrix)) * v) / (scale * scale);
    vPos = cameraPosition + way;
    vWay = way * (step / d);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vWay;
  uniform vec4 uHall; // the hall and the Ulam: west, east, centre z, floor
  uniform vec4 uGate; // the gate of the Heichal: inner face, outer face, half width, height
  uniform vec4 uUlam; // the opening of the Ulam: the same
  uniform vec3 uWall; // the east wall of the Azara: x, top; the hall's half width
  uniform vec3 uToSun;
  uniform vec3 uColor;
  uniform float uSoft; // how fast the edges blur on the way in
  uniform float uSmoke;
  uniform float uTime;
  uniform float uExposure;

  float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float drift(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  /** Does the light that reaches p pass the plane at x inside an opening this wide and high? */
  float through(vec3 p, float x, float halfWidth, float height) {
    float far = max(0.0, x - p.x);
    vec3 a = p + uToSun * (far / uToSun.x);
    float s = 0.15 + uSoft * far;
    return smoothstep(-s, s, halfWidth - abs(a.z - uHall.z)) * smoothstep(-s, s, uHall.w + height - a.y);
  }
  /** How many sheets farther (0 to 1) the line of sight meets the plane at a distance d on this axis. */
  float ahead1(float d, float way) { return way * d > 0.0 ? clamp(d / way, 0.0, 1.0) : d == 0.0 ? 0.0 : 1.0; }
  void main() {
    // each point looks a little nearer or farther than its sheet, so the sheets don't show as steps
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 p = vPos + vWay * (n - 0.5) * 0.6;
    if (p.x < uHall.x || p.x > uHall.y || p.y < uHall.w || p.y > uHall.w + uUlam.w || abs(p.z - uHall.z) > uWall.z) discard;
    float light = through(p, uUlam.x, uUlam.z, uUlam.w) * through(p, uUlam.y, uUlam.z, uUlam.w);
    if (p.x < uGate.y) light *= through(p, uGate.x, uGate.z, uGate.w) * through(p, uGate.y, uGate.z, uGate.w);
    // over the top of the east wall of the Azara
    float far = uWall.x - p.x;
    float over = p.y + uToSun.y * (far / uToSun.x) - uWall.y;
    light *= smoothstep(-2.0 - 40.0 * uSoft, 2.0 + 40.0 * uSoft, over);
    if (light < 0.004) discard;
    // smoke hangs in slow, uneven drifts; the ketoret's gathers under the ceiling
    float uneven = drift(p * 0.33 + vec3(uTime * 0.05, -uTime * 0.09, uTime * 0.03));
    float air = ${DUST} * (0.75 + 0.5 * uneven) + ${SMOKE} * uSmoke * (0.25 + 1.5 * uneven);
    // the light comes in streaks that run its own way: what stands in the openings (the leaves, the
    // vine, the smoke outside) parts it. Uneven across the gate, the same all along the light.
    vec3 g = p + uToSun * ((uGate.x - p.x) / uToSun.x);
    float streaks = drift(vec3(g.z * 0.75, g.y * 0.55, 3.0 + uTime * 0.03)) * 0.65 + drift(vec3(g.z * 2.1, g.y * 1.4, 9.0 - uTime * 0.05)) * 0.35;
    light *= 0.15 + 1.9 * smoothstep(0.25, 0.8, streaks);
    // The last sheet before the floor or a wall fades with how near it is, or its edge would be
    // seen there as a line.
    vec3 q = vPos;
    float last = ahead1(uHall.w - q.y, vWay.y);
    last = min(last, ahead1(uHall.z + sign(vWay.z) * uWall.z - q.z, vWay.z));
    last = min(last, ahead1(uHall.x - q.x, vWay.x));
    if (q.x < uGate.x && vWay.x > 0.0) {
      vec3 e = q + vWay * ((uGate.x - q.x) / vWay.x);
      if (abs(e.z - uHall.z) > uGate.z || e.y > uHall.w + uGate.w) last = min(last, ahead1(uGate.x - q.x, vWay.x));
    }
    light *= last;
    vec3 look = normalize(vWay);
    float ahead = max(0.0, dot(look, uToSun)); // dust shines most when looking toward the light
    vec3 c = uColor * light * air * length(vWay) * (0.65 + 0.9 * ahead * ahead * ahead);
    #ifdef TONE_MAPPING
      // drawn straight to the screen (the lower levels, VR), over finished screen colours: there the
      // same light adds up to more, and to a stronger colour
      c *= uExposure * 0.6;
      c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), 0.45);
    #endif
    gl_FragColor = vec4(c, 1.0);
  }
`;

export class LightShafts extends Mesh<InstancedBufferGeometry, ShaderMaterial> {
  private open = 0;
  private smoke = 0;
  private readonly corners: Vector3[] = [];
  private readonly gate: Vector3;
  private readonly at = new Vector3();
  private readonly ahead = new Vector3();

  /** @param doorsOpen whether the great gate of the Heichal stands open */
  constructor(private stage: Stage, L: Layout, private doorsOpen: () => boolean) {
    const quad = new PlaneGeometry(1, 1);
    const geo = new InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('aSheet', new InstancedBufferAttribute(Float32Array.from({ length: SHEETS }, (_, i) => i), 1));
    geo.instanceCount = SHEETS;
    const fl = L.heichalFloor;
    const front = L.xUlamFront;
    const outer = L.hallEast + H.heichalWall;
    super(geo, new ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uReach: { value: [1, 50] },
        uSheets: { value: SHEETS },
        uHall: { value: new Vector4(L.hallWest, front, L.C, fl) },
        uGate: { value: new Vector4(L.hallEast, outer, H.heichalGate.width / 2, H.heichalGate.height) },
        uUlam: { value: new Vector4(front - H.ulamWall, front, H.ulamGate.width / 2, H.ulamGate.height) },
        uWall: { value: new Vector3(L.AE, L.azaraFloor + AZARA.wallHeight, L.innerHalf) },
        uToSun: { value: new Vector3(1, 0.3, 0) },
        uColor: { value: new Vector3() },
        uSoft: { value: 0 },
        uSmoke: { value: 0 },
        uTime: { value: 0 },
        uExposure: { value: 1 },
      },
    }));
    this.name = 'light-shafts';
    this.frustumCulled = false; // the sheets are placed before the eye, wherever it looks
    this.renderOrder = 3; // over the smoke, which it lights
    this.userData.collision = 'none';
    this.raycast = () => {};
    this.visible = false;
    this.gate = new Vector3(outer, fl + 5, L.C);
    for (const x of [L.hallWest, front]) for (const y of [fl, fl + H.ulamGate.height]) for (const z of [-1, 1]) this.corners.push(new Vector3(x, y, L.C + z * L.innerHalf));
    this.onBeforeRender = (r, _s, camera) => this.place(camera, r.toneMappingExposure);
  }

  /** Spread the sheets over the part of the hall in front of this eye. */
  private place(camera: Camera, exposure: number): void {
    const u = this.material.uniforms;
    this.at.setFromMatrixPosition(camera.matrixWorld);
    this.ahead.setFromMatrixColumn(camera.matrixWorld, 2).normalize().negate();
    let far = 0;
    let near = Infinity;
    for (const c of this.corners) {
      const d = (c.x - this.at.x) * this.ahead.x + (c.y - this.at.y) * this.ahead.y + (c.z - this.at.z) * this.ahead.z;
      far = Math.max(far, d);
      near = Math.min(near, d);
    }
    u.uReach.value[0] = Math.max(0.3, near);
    u.uReach.value[1] = Math.max(u.uReach.value[0] + 1, far);
    u.uExposure.value = exposure;
    this.material.uniformsNeedUpdate = true;
  }

  /** @param eye where the picture is seen from */
  update(dt: number, eye: Vector3): void {
    const s = this.stage;
    const d = s.sunDirection;
    const u = this.material.uniforms;
    this.open = MathUtils.damp(this.open, this.doorsOpen() ? 1 : 0, 1.5, dt);
    smokeLeft = Math.max(0, smokeLeft - dt);
    this.smoke = MathUtils.damp(this.smoke, smokeLeft > 0 ? 1 : 0, 3 / (smokeLeft > 0 ? SPREADS : THINS), dt);
    const elev = MathUtils.radToDeg(Math.asin(MathUtils.clamp(d.y, -1, 1)));
    // Below the top of the wall it is the sky just above it that shines in; the sun takes over as it rises
    const sun = MathUtils.smoothstep(elev, 12, 18);
    const from = Math.max(elev, 17);
    const level = Math.max(1e-3, Math.hypot(d.x, d.z));
    const cos = Math.cos(MathUtils.degToRad(from));
    // (the wide opening of the sky is centred nearer to straight ahead than the sun is)
    const across = (d.z / level) * MathUtils.lerp(0.6, 1, sun);
    u.uToSun.value.set(Math.sqrt(1 - across * across) * cos * Math.sign(d.x), Math.sin(MathUtils.degToRad(from)), across * cos);
    const east = MathUtils.smoothstep(d.x, 0.15, 0.4);
    const strength = s.daytime * east * this.open * MathUtils.lerp(SKY, 1, sun);
    this.visible = strength > 0.02 && eye.distanceTo(this.gate) < SEEN_FROM;
    if (!this.visible) return;
    this.geometry.instanceCount = u.uSheets.value = s.post && !s.renderer.xr.isPresenting ? SHEETS : FEW_SHEETS;
    u.uSoft.value = MathUtils.lerp(0.022, 0.008, sun);
    u.uSmoke.value = this.smoke;
    u.uTime.value += dt;
    const c = s.sun.color;
    const k = strength / s.exposure;
    u.uColor.value.set(c.r, MathUtils.lerp(c.g, 0.9, 0.3), MathUtils.lerp(c.b, 0.8, 0.3)).multiplyScalar(k);
  }
}
