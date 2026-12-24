import {
  BufferAttribute,
  Color,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Object3D,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GpuParticles } from '../engine/fx/particles';
import type { Experience } from '../engine/experience';

/**
 * Ash, charcoal and embers that look like the real thing: soft grey-white ash
 * with darker streaks, black lumps of charcoal, and a few coals still glowing.
 * Terumat hadeshen was taken from the inner, burnt-through coals (Tamid 1:4).
 */

/** Simple value noise, enough for ash. */
function noise(x: number, z: number): number {
  const s = Math.sin(x * 1.7 + z * 3.1) * 0.5 + Math.sin(x * 4.3 - z * 2.2) * 0.3 + Math.sin(x * 9.1 + z * 7.7) * 0.2;
  return s;
}

/** Smooth noise with no direction to it (-1..1): the sines above show as ripples on a slope in low light. */
function softNoise(x: number, z: number): number {
  const hash = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const i = Math.floor(x);
  const j = Math.floor(z);
  const fx = (x - i) * (x - i) * (3 - 2 * (x - i));
  const fz = (z - j) * (z - j) * (3 - 2 * (z - j));
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * fx;
  const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * fx;
  return a + (b - a) * fz;
}

const ashColor = (x: number, z: number, c: Color, rnd: number) => {
  const n = noise(x * 1.3, z * 1.3) * 0.5 + 0.5;
  // light grey to near white, with dark speckles of char
  const v = rnd < 0.1 ? 0.12 + rnd : 0.36 + n * 0.26 + (rnd - 0.5) * 0.1;
  c.setRGB(v * 1.02, v, v * 0.96);
};

/**
 * A soft bed of ash spread on a surface: radius rx × rz, thickest in the middle.
 * `lift` raises it so it sits just on top of the floor.
 */
export function ashBed(rx: number, rz: number, height = 0.18): Mesh {
  const geo = new PlaneGeometry(2 * rx, 2 * rz, 64, 64);
  geo.rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x / rx, z / rz);
    // ragged edge: ash thins out unevenly
    const edge = 1 - 0.18 * (noise(x * 2.1, z * 2.1) * 0.5 + 0.5);
    const k = Math.max(0, 1 - r / edge);
    const h = k > 0 ? height * Math.pow(k, 0.6) * (0.7 + 0.3 * (noise(x * 3.3, z * 2.9) * 0.5 + 0.5)) : -0.03;
    p.setY(i, h);
    ashColor(x, z, c, Math.random());
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const m = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, color: 0xf2e6d6, roughness: 1, envMapIntensity: 0.25 }));
  m.receiveShadow = true;
  m.userData.collision = 'none';
  return m;
}

/** A heap of ash with a ragged, uneven surface. */
export function ashHeap(radius: number, height: number): Mesh {
  const sphere = new SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  sphere.deleteAttribute('uv');
  sphere.deleteAttribute('normal');
  // weld the seam so the heap has smooth normals all the way round
  const geo = mergeVertices(sphere);
  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const c = new Color();
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // gentle lumps only (no random jitter, so the sphere's seam stays closed): ash is soft and powdery
    const n = 1 + 0.045 * noise(v.x * 6, v.z * 6) + 0.02 * noise(v.x * 17, v.z * 15);
    // slump: flatter top, wider skirt
    p.setXYZ(i, v.x * n, Math.pow(v.y, 1.3) * n, v.z * n);
    ashColor(v.x * 4, v.z * 4, c, Math.random());
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const m = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, color: 0xf2e6d6, roughness: 1, envMapIntensity: 0.25 }));
  m.scale.set(radius, height, radius);
  m.castShadow = m.receiveShadow = true;
  m.userData.collision = 'none';
  return m;
}

/**
 * A panful of ash poured out on the floor: one low mound that thins to dust and fades into the
 * stone, with small bits of charcoal and a few live coals lying on its surface.
 */
export function ashMound(radius: number, height: number, coals = 16, embers = 6): Group {
  /** The height of the ash, and how much of the floor it covers (0..1), at a point. */
  const at = (x: number, z: number): { h: number; cover: number } => {
    const u = x / radius;
    const w = z / radius;
    // poured, not moulded: the outline and the slopes are uneven
    const r = Math.hypot(u, w) * (1 + 0.2 * softNoise(u * 2.2 + 2, w * 2.2) + 0.08 * softNoise(u * 6, w * 6 + 5));
    const k = Math.max(0, 1 - r);
    const lumps = 1 + 0.22 * softNoise(u * 4, w * 4 + 1) + 0.07 * softNoise(u * 11, w * 11);
    const mound = k * k * (3 - 2 * k);
    return { h: 0.012 + height * mound * lumps, cover: Math.min(1, k * 7) };
  };
  const geo = new PlaneGeometry(2.4 * radius, 2.4 * radius, 110, 110);
  geo.rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const { h, cover } = at(x, z);
    p.setY(i, h);
    // wide soft patches and a fine grain, with a rare dark speck
    const n = softNoise((x / radius) * 5 + 9, (z / radius) * 5);
    // paler toward the top, so the mound keeps its shape in the flat light before dawn
    const v = (0.36 + 0.27 * Math.min(1, h / height) + 0.08 * n + (Math.random() - 0.5) * 0.1) * (Math.random() < 0.025 ? 0.55 : 1);
    // the thin rim is broken up like dust, not cut off
    const a = cover * (cover < 1 ? 0.7 + 0.3 * Math.random() : 1);
    colors.set([v * 1.05, v * 0.96, v * 0.82, a], i * 4);
  }
  geo.setAttribute('color', new BufferAttribute(colors, 4));
  geo.computeVertexNormals();
  const ash = new Mesh(
    geo,
    new MeshStandardMaterial({ vertexColors: true, transparent: true, color: 0xfff0dc, emissive: 0x2a1a10, emissiveIntensity: 0.4, roughness: 1, envMapIntensity: 0.25 }),
  );
  ash.receiveShadow = true;
  const bits = charcoal(radius * 0.7, radius * 0.7, coals, embers, radius * 0.045, undefined, (x, z) => at(x, z).h);
  const g = new Group();
  g.add(ash, bits);
  g.traverse((o) => (o.userData.collision = 'none'));
  return g;
}

const charMat = new MeshStandardMaterial({ color: 0x17130f, roughness: 0.85 });
const emberMat = new MeshStandardMaterial({ color: 0x2a1208, emissive: 0xff5a10, emissiveIntensity: 2.4, roughness: 0.9 });

/**
 * Lumps of charcoal scattered on an ash bed, some still glowing.
 * `glowSide` (a direction in the bed's local x/z) puts more embers on that side, e.g. toward the fire.
 * `surface` gives the height they lie at, for a heap that is not flat.
 */
export function charcoal(rx: number, rz: number, count: number, embers: number, size = 0.09, glowSide?: [number, number], surface?: (x: number, z: number) => number): Group {
  const g = new Group();
  const geo = new DodecahedronGeometry(1, 0);
  const place = (mesh: InstancedMesh, n: number, side?: [number, number]) => {
    const m = new Matrix4();
    const q = new Quaternion();
    const s = new Vector3();
    const t = new Vector3();
    for (let i = 0; i < n; i++) {
      let x: number;
      let z: number;
      do {
        x = (Math.random() * 2 - 1) * rx;
        z = (Math.random() * 2 - 1) * rz;
      } while (Math.hypot(x / rx, z / rz) > 0.9 || (side && x * side[0] + z * side[1] < 0 && Math.random() < 0.8));
      const k = size * (0.5 + Math.random());
      s.set(k * (0.8 + Math.random() * 0.6), k * 0.6, k);
      q.setFromAxisAngle(new Vector3(Math.random(), Math.random(), Math.random()).normalize(), Math.random() * Math.PI);
      t.set(x, k * 0.3 + (surface?.(x, z) ?? 0), z);
      mesh.setMatrixAt(i, m.compose(t, q, s));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  const coal = new InstancedMesh(geo, charMat, count);
  place(coal, count);
  const glow = new InstancedMesh(geo, emberMat, Math.max(1, embers));
  place(glow, embers, glowSide);
  if (!embers) glow.visible = false;
  coal.castShadow = true;
  g.add(coal, glow);
  g.traverse((o) => (o.userData.collision = 'none'));
  return g;
}

/** A puff of ash dust, for when ash is scooped, raked or set down. Removes itself. */
export function ashPuff(life: Experience, at: Vector3, size = 1, ms = 1400, parent?: Object3D): void {
  const puff = new GpuParticles({
    count: 70,
    emitter: new Vector3(0.5 * size, 0.1, 0.5 * size),
    life: 1.6,
    rise: 0.9 * size,
    accel: -0.3,
    converge: 0,
    turbulence: 0.35 * size,
    size: [0.25 * size, 1.1 * size],
    colors: [new Color(0.55, 0.53, 0.5), new Color(0.7, 0.68, 0.66), new Color(0.8, 0.79, 0.78)],
    opacity: [0.55, 0.3, 0],
    intensity: 1,
    additive: false,
    wisp: 0.1,
  });
  puff.position.copy(at);
  (parent ?? life.scene).add(puff);
  const stop = life.addUpdatable(puff);
  const op = puff.material.uniforms.uOp.value as Vector3;
  const start = performance.now();
  const fade = window.setInterval(() => {
    // stop emitting: fade the whole puff out over its last half
    const t = (performance.now() - start) / ms;
    const k = Math.max(0, 1 - Math.max(0, t - 0.5) * 2);
    op.set(0.55 * k, 0.3 * k, 0);
    if (t >= 1) {
      window.clearInterval(fade);
      stop();
      puff.removeFromParent();
      puff.geometry.dispose();
      puff.material.dispose();
    }
  }, 50);
}
