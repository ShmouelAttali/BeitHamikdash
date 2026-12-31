import {
  LinearFilter, LinearMipmapLinearFilter, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DataTexture, DoubleSide, Euler, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry,
  Quaternion, RepeatWrapping, SphereGeometry, SRGBColorSpace, TubeGeometry, CatmullRomCurve3, Vector2, Vector3,
} from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The spices of the ketoret as they come, whole, and ground (the room: avtinas.ts).
 *
 * How each looks follows the Rambam's own names for them (Klei HaMikdash 1:3, 2:4); others identify some of them
 * otherwise. The tziporen is the clove, the dried bud of a tree, as the name is used today. (Others: the nail-like
 * cover of a sea snail's shell; to Rashi, Shemot 30:34, a root, smooth and shining like a fingernail.)
 */
export interface Spice {
  id: string;
  he: string;
  en: string;
  maneh: number;
  color: number;
}
/** In the order of the baraita. */
export const SPICES: Spice[] = [
  { id: 'tzori', he: 'צרי', en: 'Tzori (balsam)', maneh: 70, color: 0xc07a24 },
  { id: 'tziporen', he: 'ציפורן', en: 'Tziporen (clove)', maneh: 70, color: 0x6a4a38 },
  { id: 'chelbenah', he: 'חלבנה', en: 'Chelbenah (galbanum)', maneh: 70, color: 0x5e3c1a },
  { id: 'levonah', he: 'לבונה', en: 'Levonah (frankincense)', maneh: 70, color: 0xdabd80 },
  { id: 'mor', he: 'מור', en: 'Mor (myrrh)', maneh: 16, color: 0x7a452c },
  { id: 'ketziah', he: 'קציעה', en: 'Ketziah (cassia)', maneh: 16, color: 0x86502f },
  { id: 'nerd', he: 'שיבולת נרד', en: 'Shibolet nerd (spikenard)', maneh: 16, color: 0x8d7444 },
  { id: 'karkom', he: 'כרכום', en: 'Karkom (saffron)', maneh: 16, color: 0xb8561e },
  { id: 'kosht', he: 'קושט', en: 'Kosht (costus)', maneh: 12, color: 0xb9a07a },
  { id: 'kilufah', he: 'קילופה', en: 'Kilufah (aromatic bark)', maneh: 3, color: 0x9b6a3c },
  { id: 'kinamon', he: 'קינמון', en: 'Kinamon (cinnamon)', maneh: 9, color: 0xb06a30 },
];

const rand = (i: number, k: number) => {
  const v = Math.sin((i + 1) * k) * 43758.5453;
  return v - Math.floor(v);
};
/** A soft bump field, the same at the same place. */
const soft = (x: number, y: number, z: number, s: number) =>
  (Math.sin(x * 3.1 * s + 1.3 * z) + Math.sin(y * 2.7 * s + 2.1 * x + 0.7) + Math.sin(z * 3.7 * s + 1.7 * y + 2.4)) / 3;

/** Smooth noise that goes on over the edges of a tile `n` cells wide, 0..1. */
function tiled(x: number, y: number, n: number, seed: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t));
  const at = (a: number, b: number) => rand((((a % n) + n) % n) + (((b % n) + n) % n) * n + seed * 131, 12.9898);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
/** Ground: fine grains of a few shades, lying in soft clumps, not one smooth skin. `rough`: how much the shades differ. */
export function powder(colors: number[], repeat = 1.6, rough = 0.6): MeshStandardMaterial {
  const n = 192;
  const d = new Uint8Array(n * n * 4);
  const h = new Uint8Array(n * n * 4);
  const all = colors.map((c) => new Color().setHex(c, SRGBColorSpace).convertLinearToSRGB());
  for (let i = 0; i < n * n; i++) {
    const [x, y] = [(i % n) / n, Math.floor(i / n) / n];
    const clump = 0.6 * tiled(x * 9, y * 9, 9, 1) + 0.4 * tiled(x * 26, y * 26, 26, 2);
    const grain = 0.55 * tiled(x * 96, y * 96, 96, 3) + 0.45 * rand(i, 12.9898);
    const c = all[Math.min(all.length - 1, Math.floor((0.55 * tiled(x * 60, y * 60, 60, 4) + 0.45 * rand(i, 78.233)) * all.length))];
    const k = 1 + rough * (0.45 * (clump - 0.5) + 0.75 * (grain - 0.5));
    d.set([Math.min(255, c.r * k * 255), Math.min(255, c.g * k * 255), Math.min(255, c.b * k * 255), 255], i * 4);
    h.fill(255 * (0.62 * clump + 0.38 * grain), i * 4, i * 4 + 4);
  }
  const tile = (data: Uint8Array) => {
    const map = new DataTexture(data, n, n);
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(repeat * 2, repeat);
    map.magFilter = LinearFilter;
    map.minFilter = LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  };
  const map = tile(d);
  map.colorSpace = SRGBColorSpace;
  return new MeshStandardMaterial({ map, bumpMap: tile(h), bumpScale: 2.2, roughness: 1, envMapIntensity: 0.5 });
}
const powders = new Map<string, MeshStandardMaterial>();
/** (one of each, shared by every heap of it) */
export const powderOf = (s: Spice): MeshStandardMaterial => {
  const has = powders.get(s.id);
  if (has) return has;
  const c = new Color(s.color);
  const m = powder([c.clone().multiplyScalar(0.72).getHex(), s.color, s.color, c.clone().lerp(new Color(0xe0c49a), 0.3).getHex()], 1.2, 0.5);
  powders.set(s.id, m);
  return m;
};
/** Powders poured on each other and not mixed yet: each lies in heaps of its own, the last over the first. */
export interface Piles {
  mat: MeshStandardMaterial;
  /** How high they lie at (u, v) of the picture, 0..1. */
  high(u: number, v: number): number;
}
function pilesOf(what: Spice[]): Piles {
  const n = 256;
  const d = new Uint8Array(n * n * 4);
  const b = new Uint8Array(n * n * 4);
  const h = new Float32Array(n * n);
  const all = what.flatMap((s, k) =>
    Array.from({ length: s.maneh > 60 ? 4 : s.maneh > 11 ? 2 : 1 }, (_, i) => {
      // (spread evenly over the basin, wherever that one was poured)
      const q = k * 5 + i * 3 + 1;
      const [a, out] = [q * 2.39996 + 0.5 * rand(q, 41.37), 0.44 * Math.sqrt((q * 0.618034) % 1)];
      return { x: 0.5 + out * Math.cos(a), y: 0.5 + out * Math.sin(a), r: 0.31 * Math.cbrt(s.maneh / 70), up: 0.012 * k, c: new Color().setHex(s.color, SRGBColorSpace).convertLinearToSRGB() };
    }),
  );
  for (let i = 0; i < n * n; i++) {
    const [x, y] = [(i % n) / n, Math.floor(i / n) / n];
    // the edge of each runs out unevenly, and its grains roll on over its neighbour
    const wx = x + 0.075 * (tiled(x * 7, y * 7, 7, 5) - 0.5) + 0.03 * (tiled(x * 24, y * 24, 24, 6) - 0.5);
    const wy = y + 0.075 * (tiled(x * 7, y * 7, 7, 7) - 0.5) + 0.03 * (tiled(x * 24, y * 24, 24, 8) - 0.5);
    let best = all[0];
    let top = -9;
    let real = -9;
    all.forEach((l, k) => {
      const q = l.r - Math.hypot(l.x - wx, l.y - wy) + l.up;
      real = Math.max(real, q);
      const e = q + 0.05 * (rand(i, 3.137 + k) ** 3);
      if (e > top) [top, best] = [e, l];
    });
    h[i] = Math.max(0, Math.min(1, 0.25 + real * 2.6));
    const clump = tiled(x * 30, y * 30, 30, 2);
    const grain = rand(i, 5.931);
    const k = 255 * (0.8 + 0.14 * clump + 0.22 * grain);
    d.set([Math.min(255, best.c.r * k), Math.min(255, best.c.g * k), Math.min(255, best.c.b * k), 255], i * 4);
    b.fill(255 * (0.55 * h[i] + 0.25 * clump + 0.2 * grain), i * 4, i * 4 + 4);
  }
  const face = (data: Uint8Array) => {
    const map = new DataTexture(data, n, n);
    map.magFilter = LinearFilter;
    map.minFilter = LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  };
  const map = face(d);
  map.colorSpace = SRGBColorSpace;
  return {
    mat: new MeshStandardMaterial({ map, bumpMap: face(b), bumpScale: 1.8, roughness: 1, envMapIntensity: 0.5 }),
    high: (u, v) => h[Math.min(n - 1, Math.max(0, Math.round(v * n))) * n + Math.min(n - 1, Math.max(0, Math.round(u * n)))],
  };
}
/**
 * About how much that is today, for a sense of the size. The maneh is a hundred dinar, by the Rambam's dinar about
 * 425 grams; other opinions differ.
 */
export const today = (maneh: number): { he: string; en: string } => {
  const kg = maneh * 0.425;
  if (kg < 1) return { he: `כ-${Math.round(kg * 20) * 50} גרם`, en: `about ${Math.round(kg * 20) * 50} g` };
  const n = kg < 10 ? Math.round(kg * 10) / 10 : Math.round(kg);
  return { he: `כ-${n} ק"ג`, en: `about ${n} kg` };
};
/** The ketoret when all is mixed: one brown, of all of them. */
export const mixedPowder = (): MeshStandardMaterial => {
  const has = powders.get('ketoret');
  if (has) return has;
  const m = powder([0x7a4a2a, 0x6e4226, 0x865632]);
  powders.set('ketoret', m);
  return m;
};
/** These, ground, poured on each other and not mixed yet. */
export const unmixed = (what: Spice[]): Piles => {
  const key = what.map((s) => s.id).join();
  const has = piled.get(key);
  if (has) return has;
  const m = pilesOf(what);
  piled.set(key, m);
  return m;
};
const piled = new Map<string, Piles>();

// ---------- one piece of each, about 1 long ----------
/** Every vertex its own colour: `at` gives it from the place of the vertex. */
function paint(g: BufferGeometry, at: (v: Vector3, c: Color) => void): BufferGeometry {
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const v = new Vector3();
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    at(v.fromBufferAttribute(p, i), c);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}
function bend(g: BufferGeometry, f: (v: Vector3) => void): BufferGeometry {
  const p = g.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    f(v.fromBufferAttribute(p, i));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
const bare = (g: BufferGeometry) => {
  g.deleteAttribute('uv');
  return g;
};
/** An uneven round lump: `d` how fine, `big` how uneven. */
function lump(d: number, big: number, n: number, s = 1): BufferGeometry {
  const g0 = bare(new IcosahedronGeometry(0.5, d));
  g0.deleteAttribute('normal');
  return bend(mergeVertices(g0), (v) => void v.multiplyScalar(1 + big * soft(v.x * 2 + n, v.y * 2 - n, v.z * 2 + 2 * n, s)));
}
/** A broken lump: flat where it broke, `cuts` times, and round elsewhere. */
function shard(d: number, big: number, n: number, cuts: number, deep = 0.3): BufferGeometry {
  const g = lump(d, big, n, 1.1);
  const planes = Array.from({ length: cuts }, (_, i) => {
    const [z, a] = [1 - (2 * (i + 0.5)) / cuts + 0.3 * (rand(i + n * 7, 3.3) - 0.5), i * 2.39996 + n];
    const w = Math.sqrt(Math.max(0, 1 - z * z));
    return { to: new Vector3(w * Math.cos(a), z, w * Math.sin(a)).normalize(), at: deep + 0.16 * rand(i + n * 7, 7.9) };
  });
  bend(g, (v) => {
    for (const p of planes) {
      const over = v.dot(p.to) - p.at;
      if (over > 0) v.addScaledVector(p.to, -over);
    }
  });
  return toCreasedNormals(g, 0.5);
}
/**
 * Resin: the light goes into it, so it is lighter where it is thin at its edges, and deep in its middle; and it is
 * dusty, from its own crumbs. (No glass to look through: too heavy for so many.)
 */
function resin(m: MeshStandardMaterial, glow: number, dust: number, much: number): MeshStandardMaterial {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = { value: new Color(glow) };
    s.uniforms.uDust = { value: new Color(dust) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIn; uniform vec3 uGlow; uniform vec3 uDust;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bloom = 0.5 + 0.25 * sin(vIn.x * 11.0 + 2.0 * sin(vIn.y * 9.0)) + 0.25 * sin(vIn.z * 13.0 + 2.0 * sin(vIn.x * 7.0));
        bloom = ${much.toFixed(2)} * smoothstep(0.35, 0.85, bloom);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDust, bloom);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, bloom);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float thin = 1.0 - abs(dot(normalize(vViewPosition), normal));
        totalEmissiveRadiance *= 0.35 + 0.65 * (1.0 - bloom);
        totalEmissiveRadiance += uGlow * thin * thin * (1.0 - 0.6 * bloom);`);
  };
  m.customProgramCacheKey = () => `resin-${much}`;
  return m;
}
/** A strip of bark: rolled along its length by the line `turn(t)` (t 0..1 across), with a thickness. */
function roll(turn: (t: number) => [number, number], thick: number, across: number, along: number, outer: number, inner: number, wild = 0.04): BufferGeometry {
  const make = (off: number, color: number, flip: boolean) => {
    const g = bare(new PlaneGeometry(1, 1, along, across));
    bend(g, (v) => {
      const t = v.y + 0.5;
      const [a, r] = turn(t);
      const e = r + off + wild * soft(v.x * 5, t * 6, 1, 1);
      const ragged = Math.abs(v.x) > 0.49 ? 0.06 * soft(t * 9, v.x, 3, 1) : 0;
      v.set(v.x + ragged, Math.sin(a) * e, Math.cos(a) * e);
    });
    if (flip) {
      const ix = g.index!;
      for (let i = 0; i < ix.count; i += 3) {
        const q = ix.getX(i);
        ix.setX(i, ix.getX(i + 1));
        ix.setX(i + 1, q);
      }
      g.computeVertexNormals();
    }
    return paint(g, (v, c) => void c.set(color).multiplyScalar(0.82 + 0.3 * Math.abs(soft(v.x * 2, v.y * 9, v.z * 9, 2))));
  };
  return mergeGeometries([make(thick / 2, outer, false), make(-thick / 2, inner, true)]);
}
/** A thin stalk along the points, thicker or thinner along it. */
function stalk(pts: [number, number, number][], r: (t: number) => number, seg = 6, sides = 5): BufferGeometry {
  const curve = new CatmullRomCurve3(pts.map((q) => new Vector3(...q)));
  const g = bare(new TubeGeometry(curve, seg, 1, sides, false));
  const p = g.attributes.position;
  const v = new Vector3();
  for (let i = 0; i <= seg; i++) {
    const mid = curve.getPointAt(i / seg);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(p, k).sub(mid).multiplyScalar(r(i / seg)).add(mid);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

interface Piece {
  geo: BufferGeometry;
  mat: MeshStandardMaterial;
  /** How long, in amot; how many lie on a square amah of the heap; how much each differs in shade. */
  size: number;
  many: number;
  shade: number;
  /** It lies along the heap (else it lies any way). */
  flat: number;
  under: number;
  /** How much longer or wider one is than another. */
  odd?: number;
  /** How far it stands out of the heap, of its own size. */
  lift?: number;
}
function piece(s: Spice): Piece {
  const mat = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o });
  switch (s.id) {
    case 'tzori': // resin as it ran down the ketaf and hardened: broken drops, clear as amber
      return {
        geo: paint(shard(1, 0.3, 2.3, 5, 0.26).scale(1.15, 0.8, 0.9), (v, c) => void c.set(0xe08a22).lerp(new Color(0x8a3e08), Math.max(0, Math.min(1, 0.4 - v.y * 1.3)))),
        mat: resin(mat({ roughness: 0.2, emissive: 0x4a2204, emissiveIntensity: 0.4, envMapIntensity: 0.7 }), 0xa85a12, 0xe2b87a, 0.45), size: 0.15, many: 105, shade: 0.4, flat: 0.3, under: 0x7a3a0a, odd: 0.35,
      };
    case 'tziporen': { // a clove: a dry bud like a nail, a thin stem that widens, four points like a crown and a round head
      const stem = bare(new CylinderGeometry(0.1, 0.05, 0.72, 7, 3, true));
      bend(stem, (v) => {
        const a = Math.atan2(v.z, v.x);
        const k = 1 + 0.1 * Math.cos(a * 4) + 0.14 * soft(v.x * 6, v.y * 9, v.z * 6, 1);
        v.set(v.x * k + 0.05 * v.y * v.y * 4, v.y - 0.14, v.z * k); // a little bent, and wrinkled as it dried
      });
      paint(stem, (v, c) => void c.set(0xb0683e).lerp(new Color(0x6e3a20), Math.max(0, Math.min(1, 0.5 + soft(v.x * 14, v.y * 9, v.z * 14, 1)))));
      const parts: BufferGeometry[] = [stem];
      for (let i = 0; i < 4; i++) {
        const leaf = bare(new CylinderGeometry(0.004, 0.062, 0.19, 4, 1, true)).scale(1, 1, 0.6);
        leaf.translate(0, 0.095, 0).rotateZ(-0.95).translate(0.065, 0.2, 0).rotateY((i * Math.PI) / 2 + 0.4);
        parts.push(paint(leaf, (v, c) => void c.set(0x9c5830).lerp(new Color(0xd08a50), Math.max(0, Math.min(1, (Math.hypot(v.x, v.z) - 0.08) * 7)))));
      }
      const head = bare(new SphereGeometry(0.115, 8, 6));
      bend(head, (v) => void v.multiplyScalar(1 + 0.07 * Math.cos(Math.atan2(v.z, v.x) * 4)).add(_at.set(0, 0.31, 0)));
      parts.push(paint(head, (v, c) => void c.set(0xf0b468).lerp(new Color(0xc07a3c), Math.max(0, Math.min(1, 0.45 + soft(v.x * 16, v.y * 12, v.z * 16, 1))))));
      return { geo: mergeGeometries(parts).rotateZ(-Math.PI / 2), mat: mat({ roughness: 0.62, envMapIntensity: 0.4, side: DoubleSide }), size: 0.23, many: 125, shade: 0.35, flat: 0.75, under: 0x4a2817, lift: 0.08 };
    }
    case 'chelbenah': { // "like black honey" (Rambam 2:4): sticky lumps, each of a few drops run together
      const g = mergeGeometries([[0, 0, 0, 0.8], [0.3, 0.05, 0.16, 0.55], [-0.26, -0.04, 0.24, 0.5], [0.05, 0.1, -0.3, 0.46]].map(([x, y, z, k], i) => lump(1, 0.5, 3.1 + i * 1.7, 1.5).scale(k * 1.2, k * 0.6, k * 1.05).translate(x, y, z)));
      paint(g, (v, c) => void c.set(0x9a5e1c).lerp(new Color(0x40230a), Math.max(0, Math.min(1, 0.5 - v.y * 1.1 + 0.5 * soft(v.x * 5, v.y * 5, v.z * 5, 1)))));
      return { geo: g, mat: resin(mat({ roughness: 0.4, envMapIntensity: 0.25, emissive: 0x2a1404, emissiveIntensity: 0.5 }), 0x8a4a10, 0xa87c46, 0.3), size: 0.24, many: 56, shade: 0.4, flat: 0.7, under: 0x2a1608, odd: 0.25 };
    }
    case 'levonah': // tears of pale resin, milky and dusty, some of them broken
      return {
        geo: paint(shard(2, 0.24, 1.7, 5, 0.27).scale(1.25, 0.9, 0.9), (v, c) => void c.set(0xf0cf86).lerp(new Color(0xc48c38), Math.max(0, Math.min(0.9, 0.35 + 0.8 * soft(v.x * 4, v.y * 4, v.z * 4, 1))))),
        mat: resin(mat({ roughness: 0.42, emissive: 0x3a2a10, emissiveIntensity: 0.25, envMapIntensity: 0.6 }), 0x7a5214, 0xf0dfb4, 0.42), size: 0.125, many: 125, shade: 0.24, flat: 0, under: 0x9a814e, odd: 0.4,
      };
    case 'mor': // the Rambam: the blood of an animal of India, dried (1:3): dark red clots
      return {
        geo: paint(shard(1, 0.4, 5.3, 4, 0.28), (v, c) => void c.set(0xc4603c).lerp(new Color(0x78301c), Math.max(0, Math.min(1, 0.5 + 1.2 * soft(v.x * 5, v.y * 5, v.z * 5, 1))))),
        mat: resin(mat({ roughness: 0.45, envMapIntensity: 0.4 }), 0x54180c, 0xb88468, 0.4), size: 0.085, many: 270, shade: 0.35, flat: 0, under: 0x4a1a10, odd: 0.35,
      };
    case 'ketziah': // thick bark, a little curled, grey outside and red-brown inside
      return { geo: roll((t) => [0.35 + t * 2.7, 0.2], 0.075, 7, 4, 0xa67c50, 0xb0562c, 0.035), mat: mat({ side: DoubleSide }), size: 0.27, many: 62, shade: 0.35, flat: 0.85, under: 0x3c2012 };
    case 'nerd': { // the spike of nard: a root in a coat of fibres, like an ear of grain
      const parts: BufferGeometry[] = [stalk([[-0.5, 0, 0], [0, 0.02, 0], [0.35, 0, 0]], (t) => 0.05 + 0.09 * Math.sin(Math.PI * Math.min(1, t + 0.12)), 5, 5)];
      paint(parts[0], (_, c) => void c.set(0x94703e));
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4;
        const x = -0.42 + (i / 10) * 0.55;
        const [y, z] = [Math.cos(a), Math.sin(a)];
        const f = stalk([[x, y * 0.09, z * 0.09], [x + 0.17, y * 0.16, z * 0.16], [x + 0.42, y * 0.13, z * 0.13 + 0.02]], (t) => 0.022 * (1 - t * 0.75), 2, 3);
        parts.push(paint(f, (v, c) => void c.set(i % 3 ? 0xd2aa68 : 0xa07c48).multiplyScalar(0.85 + 0.4 * Math.max(0, v.x))));
      }
      return { geo: mergeGeometries(parts), mat: mat({ side: DoubleSide, roughness: 1 }), size: 0.29, many: 75, shade: 0.3, flat: 0.9, under: 0x5e4226 };
    }
    case 'karkom': { // the threads of the crocus: deep red, open at one end, yellow at the other
      const g = mergeGeometries([0, 1, 2].map((i) => {
        const b = (i - 1) * 0.16;
        const f = stalk([[-0.5, 0, 0], [-0.15, 0.03, b * 0.5], [0.15, 0.09 - 0.05 * i, b * 1.3], [0.5, 0.03 + 0.05 * i, b * 2]], (t) => 0.013 + 0.03 * t ** 2.4, 4, 3);
        return paint(f, (v, c) => void c.set(0xcc2a10).lerp(new Color(0xf0a020), Math.max(0, Math.min(1, -0.9 - v.x * 3.4))));
      }));
      return { geo: g, mat: mat({ side: DoubleSide, roughness: 0.7 }), size: 0.17, many: 190, shade: 0.3, flat: 0.8, under: 0x7a1a0a };
    }
    case 'kosht': { // a root cut in pieces: ribbed outside, pale where it was cut
      const g = bare(new CylinderGeometry(0.27, 0.33, 0.62, 10, 2));
      bend(g, (v) => {
        const a = Math.atan2(v.z, v.x);
        const r = Math.hypot(v.x, v.z);
        const k = r > 0.1 ? 1 + 0.12 * Math.sin(a * 6) + 0.1 * soft(v.x * 4, v.y * 5, v.z * 4, 1) : 1;
        v.x *= k;
        v.z *= k;
        v.x += 0.1 * v.y * v.y;
      }).rotateZ(Math.PI / 2);
      const side = g.attributes.normal;
      let k = 0;
      paint(g, (v, c) => {
        const cut = Math.abs(side.getX(k++)) > 0.7; // (each cut has corners of its own)
        const out = Math.hypot(v.y, v.z);
        c.set(cut ? (out < 0.1 ? 0xd8b87e : 0xf0dfb4) : 0xb08a58);
        if (!cut) c.multiplyScalar(0.72 + 0.45 * Math.abs(Math.sin(Math.atan2(v.z, v.y) * 3)));
      });
      return { geo: g, mat: mat({}), size: 0.17, many: 105, shade: 0.35, flat: 0.5, under: 0x5a3c1c };
    }
    case 'kilufah': // thin peelings, twisted as they dried
      return {
        geo: paint(bend(bare(new PlaneGeometry(1, 0.42, 9, 2)), (v) => {
          const a = v.x * 1.7;
          const [w, l] = [v.y + 0.02 * soft(v.x * 8, 1, 2, 1), v.x];
          v.set(l * 0.92, w * Math.sin(a) + 0.14 * Math.cos(l * 5), w * Math.cos(a) + 0.08 * Math.sin(l * 4));
        }), (v, c) => void c.set(0xc98a3c).multiplyScalar(0.75 + 0.5 * Math.abs(soft(v.x * 5, v.y * 9, v.z * 9, 1)))),
        mat: mat({ side: DoubleSide }), size: 0.2, many: 150, shade: 0.4, flat: 0.7, under: 0x4e2f16,
      };
    default: // the inner bark, rolled up from both its edges into a quill
      return { geo: roll((t) => { const u = Math.abs(t - 0.5) * 2; return [(t < 0.5 ? -1 : 1) * u * 5.6 + Math.PI, 0.15 - 0.075 * u]; }, 0.022, 14, 2, 0xc47a40, 0x98542a, 0.012), mat: mat({ side: DoubleSide, roughness: 0.8 }), size: 0.32, many: 60, shade: 0.25, flat: 0.95, under: 0x4a2410 };
  }
}
const pieces = new Map<string, Piece>();
export const pieceOf = (s: Spice): Piece => pieces.get(s.id) ?? pieces.set(s.id, piece(s)).get(s.id)!;
const unders = new Map<string, MeshStandardMaterial>();
/** What is seen between the pieces: more of them, in the dark. */
const underOf = (s: Spice): MeshStandardMaterial => {
  const has = unders.get(s.id);
  if (has) return has;
  const u = pieceOf(s).under;
  const m = powder([u, new Color(u).multiplyScalar(0.55).getHex()], 1, 0.5);
  unders.set(s.id, m);
  return m;
};
/** The tziporen before it is rubbed and soaked: dark and dull. */
const dulled = new Map<string, MeshStandardMaterial>();
const dullOf = (s: Spice): MeshStandardMaterial => {
  const has = dulled.get(s.id);
  if (has) return has;
  const m = pieceOf(s).mat.clone();
  m.color.setHex(0x7d6a5c);
  m.roughness = 0.62;
  dulled.set(s.id, m);
  return m;
};

const Y = new Vector3(0, 1, 0);
const [_at, _up, _q, _t, _e, _m, _s] = [new Vector3(), new Vector3(), new Quaternion(), new Quaternion(), new Euler(), new Matrix4(), new Vector3()];

let dome: BufferGeometry | null = null;
const domed = () => (dome ??= new SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2));
const heaps = new Map<number, BufferGeometry>();
/** Powder as it was poured: a low cone, round at its top, with runs and clumps down its sides. A few of them, each other. */
const poured = (seed: number): BufferGeometry => {
  const n = seed % 5;
  const has = heaps.get(n);
  if (has) return has;
  const g = new SphereGeometry(1, 56, 22, 0, Math.PI * 2, 0, Math.PI / 2);
  bend(g, (v) => {
    const out = Math.min(1, Math.hypot(v.x, v.z));
    const a = Math.atan2(v.z, v.x);
    const [x, z] = [v.x + n * 3.1, v.z - n * 1.7];
    const slope = 1 - (Math.sqrt(out * out + 0.03) - 0.173) / 0.842;
    const runs = 0.05 * Math.sin(a * 7 + n + 2 * soft(x, 0, z, 1)) * out * out * (1 - out) * 5;
    const clumps = 0.1 * soft(x * 2.2, 1, z * 2.2, 1) + 0.055 * soft(x * 6, 2, z * 6, 1.3) + 0.03 * soft(x * 13, 3, z * 13, 1.7);
    v.y = Math.max(0, slope * 0.96 + (runs + clumps) * Math.min(1, (1 - out) * 6));
    const wide = 1 + 0.025 * (Math.sin(a * 3 + n) + Math.sin(a * 7 + 2 * n)) * out;
    v.x *= wide;
    v.z *= wide;
  });
  // (its grains the same size everywhere: laid on it from above; a powder's picture is twice as fine across)
  const [p, uv] = [g.attributes.position, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * 0.5, p.getZ(i));
  heaps.set(n, g);
  return g;
};

/**
 * A heap of one spice, `r` wide at its foot; as it comes, or ground. The pieces keep their size however much of it
 * there is: a smaller heap has fewer of them. `box`: it fills a bin so wide and deep, higher at the back.
 */
export class Heap extends Group {
  private body: Mesh;
  private whole?: BufferGeometry;
  /** The inside of the bowl it lies in, how wide: it makes them lie flatter. */
  private lip = 0;
  /** How wide the vessel is inside at the height `y` (both in the vessel's own measures): nothing goes through its side. */
  private within: ((y: number) => number) | null = null;
  private bits: InstancedMesh;
  private piece: Piece;
  private most: number;
  private k = 1;
  private g = 0;
  private high: number;
  private now: { R: number; H: number };
  constructor(readonly spice: Spice, readonly r: number, private seed = 1, private box?: { w: number; d: number; rise: number }) {
    super();
    this.piece = pieceOf(spice);
    this.high = r * 0.48;
    this.now = { R: r, H: this.high };
    if (box) {
      const g = new PlaneGeometry(box.w, box.d, 14, 10).rotateX(-Math.PI / 2);
      bend(g, (v) => void (v.y = this.level(v.x, v.z)));
      this.body = new Mesh(g, underOf(spice));
    } else this.body = new Mesh(this.whole = domed(), underOf(spice));
    const area = box ? box.w * box.d * 1.1 : Math.PI * r * r * 1.3;
    this.most = Math.max(r < 0.4 ? 48 : 24, Math.round(area * this.piece.many * 1.3));
    this.bits = new InstancedMesh(this.piece.geo, this.piece.mat, this.most);
    this.bits.frustumCulled = false;
    const c = new Color(); // (in the crates, in the shade of the store, a little lighter)
    for (let i = 0; i < this.most; i++) this.bits.setColorAt(i, c.setScalar((box ? 1.4 : 1) * (1 - this.piece.shade * this.rnd(i, 9.17))));
    this.add(this.body, this.bits);
    this.traverse((x) => {
      x.userData.collision = 'none';
      x.castShadow = x.receiveShadow = true;
    });
    this.bits.castShadow = !box;
    this.lay();
  }
  /** From far off its pieces aren't told apart. */
  detail(on: boolean): void {
    this.bits.visible = on;
  }
  private rnd(i: number, k: number): number {
    return rand(i + this.seed * 37, k);
  }
  /** Spread evenly, however many there are, and still not in rows. */
  private even(i: number, n: 0 | 1): number {
    return (this.seed * 0.37 + (i + 1) * (n ? 0.5698402909980532 : 0.7548776662466927) + 0.05 * this.rnd(i, n ? 7.7 : 3.3)) % 1;
  }
  /** The height of what lies in the bin. */
  private level(x: number, z: number): number {
    const b = this.box!;
    return b.rise * (z / b.d) + 0.06 * soft(x * 2 + this.seed, 0, z * 2, 1.2) + 0.09 * (1 - (2 * x / b.w) ** 2);
  }
  private lay(): void {
    const { box, piece: p } = this;
    const { R, H } = this.now;
    if (!box) this.body.scale.set(R * 0.97, Math.max(0.001, H * 0.93), R * 0.97);
    const crush = Math.min(1, this.g * 1.15);
    const n = Math.round(this.most * (box ? 1 : Math.min(1, (R / this.r) ** 2)) * (1 - crush * 0.75));
    this.bits.count = crush >= 1 ? 0 : Math.min(this.most, Math.round(this.lip ? n * 1.35 : n));
    for (let i = 0; i < this.bits.count; i++) {
      if (box) {
        _at.set((this.even(i, 0) - 0.5) * (box.w - p.size * 1.25), 0, (this.even(i, 1) - 0.5) * (box.d - p.size * 1.25));
        const y = this.level(_at.x, _at.z);
        _up.set((this.level(_at.x - 0.05, _at.z) - this.level(_at.x + 0.05, _at.z)) / 0.1, 1, (this.level(_at.x, _at.z - 0.05) - this.level(_at.x, _at.z + 0.05)) / 0.1).normalize();
        _at.y = y;
      } else {
        const a = this.even(i, 0) * Math.PI * 2;
        const out = Math.sqrt(this.even(i, 1)) * 0.97;
        const h = Math.sqrt(1 - out * out);
        _at.set(Math.cos(a) * out * R, h * H, Math.sin(a) * out * R);
        const lie = this.lip ? 0.4 : 1; // (in a bowl they lie flatter, not on end at its side)
        _up.set((lie * Math.cos(a) * out) / R, h / H + (this.lip ? 0.5 / H : 0), (lie * Math.sin(a) * out) / R).normalize();
      }
      _at.addScaledVector(_up, p.size * ((p.lift ?? 0.02) + 0.16 * this.rnd(i, 3.77) - 0.2 * crush));
      const wild = (1 - p.flat) * 3 + 0.35;
      const size = p.size * (this.lip ? Math.min(1, 0.55 + 0.9 * this.lip) : 1) * (0.7 + 0.55 * this.rnd(i, 23.14)) * (1 - 0.65 * crush);
      _q.setFromUnitVectors(Y, _up).multiply(_t.setFromEuler(_e.set((this.rnd(i, 39.42) - 0.5) * wild * 1.6, this.rnd(i, 5.31) * 6.283, (this.rnd(i, 61.7) - 0.5) * wild * 1.2, 'YXZ')));
      if (this.within) {
        // both its ends stay inside the vessel, at the height where each of them is
        _up.set(1, 0, 0).applyQuaternion(_q).multiplyScalar(size * 0.54);
        const { x: px, y: py, z: pz } = this.position;
        for (let turn = 0; turn < 3; turn++) for (const e of [1, -1]) {
          const [x, z] = [_at.x + e * _up.x + px, _at.z + e * _up.z + pz];
          const far = Math.hypot(x, z);
          const wide = Math.max(0.01, this.within(_at.y + e * _up.y + py - size * 0.12) - size * 0.14);
          if (far > wide) {
            _at.x -= x * (1 - wide / far);
            _at.z -= z * (1 - wide / far);
          }
        }
      }
      const odd = p.odd ?? 0;
      _s.set(1 + odd * (this.rnd(i, 17.3) - 0.5), 1 + odd * (this.rnd(i, 29.9) - 0.5), 1 + odd * (this.rnd(i, 47.1) - 0.5)).multiplyScalar(size);
      this.bits.setMatrixAt(i, _m.compose(_at, _q, _s));
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }
  /** It lies in a vessel (its parent), `lip` wide at the top and `within(y)` at each height. */
  inVessel(lip: number, within: (y: number) => number): void {
    this.lip = lip;
    this.within = within;
    this.lay();
  }
  /** It has moved in its vessel. */
  settle(): void {
    if (this.visible) this.lay();
  }
  /** How much of it there is, 0..1, and how wide and high it then lies (else the same heap, smaller). */
  amount(k: number, R = this.r * Math.cbrt(Math.max(0.001, k)), H = this.high * Math.cbrt(Math.max(0.001, k))): void {
    this.visible = k > 0.001;
    k = Math.max(0.001, k);
    if (k === this.k) return;
    this.k = k;
    this.now = { R, H };
    if (this.visible) this.lay();
  }
  /** The same of it, but so wide and high (ground, it lies lower). */
  spread(R: number, H: number): void {
    this.now = { R, H };
    this.lay();
  }
  /** How full its bin is. */
  store(k: number): void {
    this.visible = k > 0.02;
    this.position.y = -0.5 * (1 - k);
  }
  /** How far it is ground, 0 (as it comes) .. 1 (powder): the pieces are broken, sink into the powder and are gone. */
  ground(k: number): void {
    this.body.material = k > 0.1 ? powderOf(this.spice) : underOf(this.spice);
    if (this.whole) this.body.geometry = k > 0.1 ? poured(this.seed) : this.whole;
    if (k === this.g) return;
    this.g = k;
    this.lay();
  }
  /** How much powder lies on its pieces, 0..1. */
  dust(k: number): void {
    if (k <= 0) return void (this.powdered && ((this.bits.material = this.powdered.was), (this.powdered = null)));
    if (!this.powdered) {
      const was = this.bits.material as MeshStandardMaterial;
      this.powdered = { was, mat: was.clone() };
      this.bits.material = this.powdered.mat;
    }
    const { was, mat: m } = this.powdered;
    m.color.copy(was.color);
    m.color.lerp(new Color(2.6, 2.7, 2.6), k * 0.8);
    m.roughness = was.roughness + (1 - was.roughness) * k;
  }
  private powdered: { was: MeshStandardMaterial; mat: MeshStandardMaterial } | null = null;
  /** The tziporen when it has been rubbed and soaked: bright. */
  clean(on: boolean): void {
    if (this.spice.id === 'tziporen') this.bits.material = on ? this.piece.mat : dullOf(this.spice);
  }
}

/** An open bowl, `r` at the rim. */
const bowlLine = (r: number, h: number, t: number): [number, number][] => [[0, 0], [r * 0.55, 0], [r * 0.6, h * 0.08], [r * 0.9, h * 0.5], [r, h], [r + t, h + t], [r - t, h], [r * 0.87, h * 0.5], [r * 0.5, h * 0.14], [0, h * 0.12]];
export const bowl = (r: number, h: number, t = 0.03, n = 40) => new LatheGeometry(bowlLine(r, h, t).map(([a, b]) => new Vector2(a, b)), n);
/** How wide it is inside at the height `y` (0..1 of its height). */
const inside = (y: number) => (y < 0.14 ? 0.5 : y < 0.5 ? 0.5 + ((y - 0.14) / 0.36) * 0.37 : 0.87 + ((y - 0.5) / 0.5) * 0.1);

/** A bowl with a spice in it: with less, it stands lower in the bowl. */
export class Vessel extends Group {
  readonly heap: Heap;
  readonly h: number;
  constructor(spice: Spice, readonly r: number, metal: MeshStandardMaterial, seed = 1, deep = 0.72, private high = 0.8, private mound = 0.32) {
    super();
    this.h = r * deep;
    const b = new Mesh(bowl(r, this.h, 0.022), metal);
    b.userData.collision = 'none';
    b.castShadow = b.receiveShadow = true;
    this.heap = new Heap(spice, r * 0.95, seed);
    this.heap.inVessel(r * 0.97, (y) => r * (y >= this.h ? 0.965 : inside(Math.max(0, y / this.h)) * 0.985));
    this.add(b, this.heap);
    this.fill(1);
  }
  fill(k: number): void {
    const f = Math.cbrt(Math.max(0, k));
    const y = 0.13 + (this.high - 0.13) * f;
    this.heap.position.y = this.h * y;
    this.heap.position.x = this.heap.position.z = 0;
    this.heap.amount(k, inside(y) * this.r * 0.93, this.r * this.mound * (0.3 + 0.7 * f));
  }
  /** It is being poured out over its edge at `side`: what is left has run together there. */
  pour(k: number, side: Vector3): void {
    const f = Math.cbrt(Math.max(0, k));
    const all = inside(this.high) * this.r * 0.93;
    this.heap.position.set(0, this.h * this.high, 0).addScaledVector(side, all * (1 - f));
    this.heap.amount(k, Math.max(0.01, all * f), this.r * this.mound * f);
  }
}

/** Cloth of coarse goat hair, woven. */
let weave: MeshStandardMaterial | null = null;
const sacking = (): MeshStandardMaterial => {
  if (weave) return weave;
  const N = 128;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const k = c.getContext('2d')!;
  const img = k.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [u, v] = [Math.floor(x / 4), Math.floor(y / 4)];
    const over = (u + v) % 2;
    const [a, b] = over ? [x % 4, y % 4] : [y % 4, x % 4];
    const thread = 0.72 + 0.28 * Math.sin(((a + 0.5) / 4) * Math.PI) - 0.12 * Math.abs(b - 1.5) / 1.5;
    const own = 0.86 + 0.28 * rand((over ? u : v + 40) * 3.1, over ? 2.3 : 5.9);
    const i = (y * N + x) * 4;
    img.data[i] = 214 * thread * own;
    img.data[i + 1] = 184 * thread * own;
    img.data[i + 2] = 140 * thread * own;
    img.data[i + 3] = 255;
  }
  k.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return (weave = new MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.2, roughness: 1, side: DoubleSide }));
};

/**
 * An open sack, its mouth rolled down, with a spice in it. `r` at its belly and `h` high when it is full: as large as
 * its weight (70 maneh, about 30 kg, are some 60 litres). As it empties it sinks together.
 */
export class Sack extends Group {
  readonly heap: Heap;
  private cloth: Mesh;
  private k = -1;
  private static U = 44;
  private static V = 26;
  /** How wide its mouth is. */
  readonly mouth: number;
  constructor(readonly spice: Spice, readonly r: number, readonly h: number, private seed = 1) {
    super();
    this.mouth = r * 0.74;
    this.cloth = new Mesh(new PlaneGeometry(1, 1, Sack.U, Sack.V), sacking());
    this.heap = new Heap(spice, r * 0.8, seed);
    this.heap.inVessel(this.mouth, (y) => (y > this.high ? this.mouth * 0.93 : this.mouth * 0.87));
    this.add(this.cloth, this.heap);
    this.traverse((x) => {
      x.userData.collision = 'none';
      x.castShadow = x.receiveShadow = true;
    });
    this.fill(1);
  }
  /** How high it stands now. */
  get high(): number {
    return this.h * (0.34 + 0.66 * Math.max(0, this.k));
  }
  /** How full it is, 0..1; `side`: it is being poured out, and what is left has run together there. */
  fill(k: number, side?: Vector3): void {
    if (k === this.k && !side) return;
    this.k = k;
    const { U, V } = Sack;
    const H = this.high;
    const slack = 1 - k;
    const p = this.cloth.geometry.attributes.position as BufferAttribute;
    const uv = this.cloth.geometry.attributes.uv as BufferAttribute;
    const cuff = Math.min(0.13, this.h * 0.14);
    for (let j = 0; j <= V; j++) {
      const v = j / V;
      for (let i = 0; i <= U; i++) {
        const a = (i / U) * Math.PI * 2;
        const q = j * (U + 1) + i;
        let R: number;
        let y: number;
        if (v < 0.12) {
          // its bottom
          R = this.r * 0.8 * (v / 0.12);
          y = 0.015;
        } else if (v < 0.8) {
          const t = (v - 0.12) / 0.68;
          R = this.r * (0.8 + 0.23 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.86) - 0.06 * t ** 3);
          y = 0.015 + (H - 0.015) * t;
          // folds: more of them as it sinks together
          R *= 1 + (0.012 + 0.05 * slack) * Math.sin(t * 21 + 1.5 * Math.sin(a * 2 + this.seed)) * Math.sin(t * Math.PI) + (0.012 + 0.03 * slack) * Math.sin(a * 5 + this.seed + t * 3) * t;
          if (t > 0.94) R = this.r * 0.77 + (R - this.r * 0.77) * (1 - (t - 0.94) / 0.06);
        } else {
          // the rolled mouth: over, down outside, and in under itself
          const b = ((v - 0.8) / 0.2) * Math.PI * 1.7;
          const [w, up] = [0.035 + 0.02 * this.r, cuff * 0.42];
          R = this.r * 0.77 + w * (1 - Math.cos(b)) * 0.9;
          y = H + up * Math.sin(b) - (b > Math.PI * 0.5 ? cuff * 0.35 * Math.min(1, (b - Math.PI * 0.5) / 2) : 0) + 0.008 * Math.sin(a * 6 + this.seed);
        }
        p.setXYZ(q, Math.cos(a) * R, y, Math.sin(a) * R);
        uv.setXY(q, (i / U) * Math.round(9 * this.r / 0.42), v * 3.4);
      }
    }
    p.needsUpdate = uv.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
    this.cloth.geometry.computeBoundingSphere();
    this.cloth.geometry.boundingBox = null;
    const left = Math.cbrt(Math.max(0, k));
    this.heap.position.set(0, H - 0.05 - 0.16 * slack, 0);
    if (side) this.heap.position.addScaledVector(side, this.mouth * 0.9 * (1 - left));
    const wide = this.mouth * 0.9 * (side ? left : 1);
    this.heap.amount(k, Math.max(0.01, wide), this.r * 0.2 * left);
    this.heap.settle();
  }
}
