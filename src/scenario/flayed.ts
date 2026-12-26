import { BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D, type SkinnedMesh } from 'three';

/**
 * A lamb being flayed: the hide comes off from its hind legs (where it hangs) down to its head. What is
 * bare is smooth flesh, dull red with a pale sheet of fat over it, not wool painted red. Its hide, off it,
 * is a sheepskin: wool on one side and pale skin on the other.
 */

const FLESH = /* glsl */ `
float fh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float fn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x),mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x),mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ return fn(p)*0.55 + fn(p*2.1)*0.3 + fn(p*4.3)*0.15; }
`;

interface Flaying {
  cut: { value: number };
  apply(on: boolean): void;
}
const done = new WeakMap<Object3D, Flaying[]>();

/** The mesh's vertices pulled smooth: the tufts of the wool are gone, and the body under them is a little thinner. */
function smoothed(g: BufferGeometry): { pos: Float32Array; nor: Float32Array } {
  const p = g.attributes.position;
  const n = p.count;
  const id = new Int32Array(n);
  const weld = new Map<string, number>();
  const at: number[] = [];
  g.computeBoundingBox();
  const grid = g.boundingBox!.getSize(new Vector3()).length() * 1e-4;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(p.getX(i) / grid)},${Math.round(p.getY(i) / grid)},${Math.round(p.getZ(i) / grid)}`;
    let w = weld.get(k);
    if (w === undefined) {
      weld.set(k, (w = at.length / 3));
      at.push(p.getX(i), p.getY(i), p.getZ(i));
    }
    id[i] = w;
  }
  const near: Set<number>[] = Array.from({ length: at.length / 3 }, () => new Set());
  const tris = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]];
    near[a].add(b).add(c);
    near[b].add(a).add(c);
    near[c].add(a).add(b);
  }
  let now = Float32Array.from(at);
  for (let round = 0; round < 10; round++) {
    const next = now.slice();
    near.forEach((set, i) => {
      if (!set.size) return;
      for (let a = 0; a < 3; a++) {
        let s = 0;
        for (const j of set) s += now[j * 3 + a];
        next[i * 3 + a] = now[i * 3 + a] * 0.45 + (s / set.size) * 0.55;
      }
    });
    now = next;
  }
  const w = new BufferGeometry();
  w.setAttribute('position', new BufferAttribute(now, 3));
  w.setIndex(tris.map((t) => id[t]));
  w.computeVertexNormals();
  const wn = w.attributes.normal;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos.set([now[id[i] * 3], now[id[i] * 3 + 1], now[id[i] * 3 + 2]], i * 3);
    nor.set([wn.getX(id[i]), wn.getY(id[i]), wn.getZ(id[i])], i * 3);
  }
  w.dispose();
  return { pos, nor };
}

function prepare(root: Object3D): Flaying[] {
  const was = done.get(root);
  if (was) return was;
  const list: Flaying[] = [];
  const v = new Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isMesh || !m.geometry.attributes.normal) return;
    const wool = m.material as MeshStandardMaterial;
    if (Array.isArray(m.material) || !wool.isMeshStandardMaterial) return;
    const geo = m.geometry;
    const bare = geo.clone();
    const { pos, nor } = smoothed(geo);
    bare.setAttribute('aBare', new BufferAttribute(pos, 3));
    bare.setAttribute('aBareN', new BufferAttribute(nor, 3));
    // how far along its body each point is: 0 at the rump, 1 at the nose (it faces its own +X)
    const n = geo.attributes.position.count;
    const x = new Float32Array(n);
    const body = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (m.isSkinnedMesh) m.getVertexPosition(i, v);
      else v.fromBufferAttribute(geo.attributes.position, i);
      root.worldToLocal(m.localToWorld(v));
      x[i] = v.x;
      v.toArray(body, i * 3);
    }
    let lo = Infinity;
    let hi = -Infinity;
    for (const k of x) {
      lo = Math.min(lo, k);
      hi = Math.max(hi, k);
    }
    bare.setAttribute('aAlong', new BufferAttribute(x.map((k) => (k - lo) / (hi - lo)), 1));
    bare.setAttribute('aBody', new BufferAttribute(body, 3));
    const cut = { value: 0 };
    const flesh = wool.clone();
    flesh.side = DoubleSide;
    flesh.onBeforeCompile = (s) => {
      s.uniforms.uCut = cut;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aBare; attribute vec3 aBareN; attribute float aAlong; attribute vec3 aBody; uniform float uCut; varying float vBare; varying vec3 vBody;')
        .replace('#include <beginnormal_vertex>', 'float bare = smoothstep(-0.02, 0.0, uCut - aAlong); vBare = uCut - aAlong; vBody = aBody;\nvec3 objectNormal = normalize(mix(normal, aBareN, bare));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif')
        .replace('#include <begin_vertex>', 'vec3 transformed = mix(position, aBare, bare);');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vBare; varying vec3 vBody;\n${FLESH}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float isBare = smoothstep(-0.004, 0.004, vBare + (fn(vBody * 14.0) - 0.5) * 0.03);
          vec3 q = vBody * vec3(3.0, 6.0, 6.0);
          float grain = fn(vec3(vBody.x * 7.0, vBody.y * 46.0, vBody.z * 46.0));
          float fat = smoothstep(0.42, 0.66, fb(q + 3.0) + 0.16 * smoothstep(0.75, 1.25, vBody.y));
          vec3 meat = mix(vec3(0.17, 0.035, 0.03), vec3(0.27, 0.075, 0.06), grain);
          meat = mix(meat, vec3(0.50, 0.36, 0.27), fat * 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, meat, isBare);`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.62, isBare);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - isBare;')
        .replace('#include <normal_fragment_maps>', 'vec3 plainNormal = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, plainNormal, isBare));');
    };
    flesh.customProgramCacheKey = () => 'flayed';
    list.push({
      cut,
      apply: (on) => {
        m.geometry = on ? bare : geo;
        m.material = on ? flesh : wool;
      },
    });
  });
  done.set(root, list);
  return list;
}

/** Take the hide off as far as `k`: 0 all its wool, 1 all of it flayed. The animal should stand at rest the first time. */
export function flayTo(root: Object3D, k: number): void {
  for (const f of prepare(root)) {
    f.cut.value = k >= 1 ? 1.1 : k;
    f.apply(k > 0);
  }
}

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}

/** The hide, whole, hung over a pole (along its own X, at its origin): the wool outside. */
export function hideModel(): Group {
  const NX = 70;
  const NY = 110;
  const g = new Group();
  const make = (inside: boolean) => {
    const pos: number[] = [];
    const idx: number[] = [];
    const col: number[] = [];
    const c = new Color();
    for (let j = 0; j <= NY; j++) {
      const v = j / NY - 0.5; // along the animal: over the pole and down both sides
      // the outline: a body, with the four legs' skins standing out from it
      const legs = Math.exp(-(((Math.abs(v) - 0.33) / 0.07) ** 2)) * 0.24;
      const half = 0.4 * (1 - 0.35 * (Math.abs(v) * 2) ** 4) + legs;
      for (let i = 0; i <= NX; i++) {
        const u = (i / NX) * 2 - 1;
        const s = v * 1.9; // its length, by the way it goes
        const R = 0.075;
        const a = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, s / R));
        const down = Math.max(0, Math.abs(s) - (R * Math.PI) / 2);
        const fold = Math.sin(u * 7 + v * 3) * 0.045 * Math.min(1, down * 2.2);
        const lump = noise(i * 0.42, j * 0.42) * 0.6 + noise(i * 0.95 + 9, j * 0.95) * 0.4;
        const tuft = inside ? 0 : 0.012 + 0.07 * lump;
        const r = R + tuft;
        const out = Math.sin(a) * r + Math.sign(s) * (fold + down * 0.1);
        pos.push(u * half, Math.cos(a) * r - down, out);
        const shade = 0.66 + 0.4 * lump;
        c.set(inside ? 0xcfae97 : 0xe4dccb).multiplyScalar(inside ? 1 : shade);
        col.push(c.r, c.g, c.b);
        if (i < NX && j < NY) {
          const k = j * (NX + 1) + i;
          idx.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2);
        }
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: inside ? 0.7 : 1, side: DoubleSide }));
    m.castShadow = m.receiveShadow = true;
    m.userData.collision = 'none';
    return m;
  };
  g.add(make(false), make(true));
  return g;
}
