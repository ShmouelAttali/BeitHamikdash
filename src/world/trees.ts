import { Color, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { model } from './models';

/**
 * Olive groves on the hills around Har HaBayit, thickest on Har HaZeitim to the east.
 * Uses the generated olive tree (public/models/olive.glb); without it, no trees are added.
 * The trees of each area are one InstancedMesh, so the groves are a few draw calls and those out
 * of sight (or out of the sun's shadow box) cost nothing.
 */
export function plantOlives(parent: Object3D, height: (x: number, z: number) => number, half: number, keep: (x: number, z: number) => boolean = () => true): void {
  const tree = model('olive');
  if (!tree) return;
  tree.updateMatrixWorld(true);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spots: Matrix4[] = [];
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  for (let tries = 0; spots.length < 160 && tries < 8000; tries++) {
    // two thirds on the eastern slope (Har HaZeitim), the rest in a ring around; denser near
    const east = rand() < 0.66;
    const r = rand() * rand(); // more trees close in
    const x = east ? half + 40 + r * 700 : (rand() * 2 - 1) * (half + 40 + r * 500);
    const z = east ? (rand() * 2 - 1) * 450 : (rand() * 2 - 1) * (half + 40 + r * 500);
    if (Math.abs(x) < half + 35 && Math.abs(z) < half + 35) continue; // keep clear of the walls
    if (!keep(x, z)) continue; // and out of the city
    const s = 1 + rand() * 0.6;
    q.setFromAxisAngle(up, rand() * Math.PI * 2);
    spots.push(new Matrix4().compose(new Vector3(x, height(x, z) - 0.2, z), q, new Vector3(s, s, s)));
  }
  const holder = new Object3D();
  holder.name = 'olive-groves';
  tree.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    // the leaves came out bluish and pale: warm them toward olive green
    const mat = (m.material as MeshStandardMaterial).clone();
    mat.color.setRGB(0.95, 1.0, 0.62);
    const areas = new Map<string, Matrix4[]>();
    for (const s of spots) {
      const key = `${Math.floor(s.elements[12] / 200)},${Math.floor(s.elements[14] / 200)}`;
      if (!areas.has(key)) areas.set(key, []);
      areas.get(key)!.push(s);
    }
    for (const list of areas.values()) {
      const inst = new InstancedMesh(m.geometry, mat, list.length);
      list.forEach((s, i) => inst.setMatrixAt(i, new Matrix4().multiplyMatrices(s, m.matrixWorld)));
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
      holder.add(inst);
    }
  });
  parent.add(holder);
}

/**
 * Orchards and scrub farther out: small round trees of a few triangles, for the eye from afar
 * (the generated olive tree has thousands of triangles). They stand in rows along the hills'
 * terraces and thicken toward the valleys. ASSUMPTION: where they grow.
 */
export function plantOrchards(parent: Object3D, height: (x: number, z: number) => number, half: number, keep: (x: number, z: number) => boolean, count: number): void {
  let seed = 77;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // a crown of three uneven balls on a short trunk
  const lump = (r: number, x: number, y: number, z: number, shade: number) => {
    const g = new IcosahedronGeometry(r, 1);
    const p = g.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      // (the same point always moves the same way, so the ball stays closed)
      const k = 1 + 0.16 * Math.sin(p.getX(i) * 5.1 + p.getY(i) * 7.3 + p.getZ(i) * 3.7);
      const low = 0.55 + 0.45 * ((p.getY(i) / r + 1) / 2); // darker below
      p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k * 0.85 + y, p.getZ(i) * k + z);
      col.set([low * shade, low * shade, low * shade], i * 3);
    }
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const trunk = new CylinderGeometry(0.35, 0.5, 3, 5, 1, true).toNonIndexed();
  trunk.translate(0, 1.2, 0);
  trunk.deleteAttribute('uv');
  trunk.setAttribute('color', new Float32BufferAttribute(new Float32Array(trunk.getAttribute('position').count * 3).fill(0.45), 3));
  const near = mergeGeometries([trunk, lump(2.7, -0.5, 4.4, -0.2, 1), lump(2, 1.7, 3.8, 0.8, 0.92)])!;
  const far = lump(3, 0, 3.8, 0, 0.95);
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  // tufts of leaves: light and dark spots, and a rough surface, instead of smooth balls
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLeaf;
        float leafHash(vec3 p) { p = fract(p * 0.1031 + 0.17); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float leafNoise(vec3 p) {
          vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          vec2 o = vec2(0.0, 1.0);
          return mix(mix(mix(leafHash(i), leafHash(i + o.yxx), f.x), mix(leafHash(i + o.xyx), leafHash(i + o.yyx), f.x), f.y),
            mix(mix(leafHash(i + o.xxy), leafHash(i + o.yxy), f.x), mix(leafHash(i + o.xyy), leafHash(i + o.yyy), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float tuft = leafNoise(vLeaf * 2.2) * 0.6 + leafNoise(vLeaf * 6.0) * 0.4;
        diffuseColor.rgb *= mix(0.45, 1.5, smoothstep(0.25, 0.75, tuft));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + 1.1 * (vec3(leafNoise(vLeaf * 3.0), leafNoise(vLeaf * 3.0 + 40.0), leafNoise(vLeaf * 3.0 + 80.0)) - 0.5));`);
  };
  mat.customProgramCacheKey = () => 'orchard';
  const byArea = new Map<string, { m: Matrix4; c: Color }[]>();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  let n = 0;
  for (let tries = 0; n < count && tries < count * 4; tries++) {
    // a small orchard: a few rows along the slope
    const a = rand() * Math.PI * 2;
    const r = half + 130 + rand() ** 1.5 * 1900;
    const [ox, oz] = [Math.cos(a) * r, Math.sin(a) * r];
    const dx = height(ox + 10, oz) - height(ox - 10, oz);
    const dz = height(ox, oz + 10) - height(ox, oz - 10);
    const along = Math.atan2(dx, -dz); // the direction in which the ground stays level
    const [co, si] = [Math.cos(along), Math.sin(along)];
    const rows = 1 + Math.floor(rand() * 4);
    const len = 3 + Math.floor(rand() * 9);
    const olive = rand() < 0.65;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < len && n < count; j++) {
        if (rand() < 0.2) continue;
        const u = (j - len / 2) * 11 + (rand() - 0.5) * 4;
        const v = i * 13 + (rand() - 0.5) * 3;
        const x = ox + u * co - v * si;
        const z = oz + u * si + v * co;
        if (Math.max(Math.abs(x), Math.abs(z)) < half + 90 || !keep(x, z)) continue;
        const s = 0.75 + rand() * 0.7;
        q.setFromAxisAngle(up, rand() * 6.28);
        const k = 0.85 + rand() * 0.3;
        const c = olive ? new Color().setRGB(0.27 * k, 0.31 * k, 0.17 * k) : new Color().setRGB(0.17 * k, 0.24 * k, 0.09 * k);
        const key = `${Math.floor(x / 900)},${Math.floor(z / 900)}`;
        if (!byArea.has(key)) byArea.set(key, []);
        byArea.get(key)!.push({ m: new Matrix4().compose(new Vector3(x, height(x, z) - 0.3, z), q, new Vector3(s, s * (0.9 + rand() * 0.25), s)), c });
        n++;
      }
    }
  }
  for (const [key, list] of byArea) {
    const [ax, az] = key.split(',').map((k) => Math.abs(Number(k) + 0.5));
    const inst = new InstancedMesh(Math.max(ax, az) > 1 ? far : near, mat, list.length);
    list.forEach((t, i) => {
      inst.setMatrixAt(i, t.m);
      inst.setColorAt(i, t.c);
    });
    inst.name = 'orchards';
    inst.computeBoundingSphere();
    parent.add(inst);
  }
}
