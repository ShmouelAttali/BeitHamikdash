import {
  LinearFilter, LinearMipmapLinearFilter, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, DoubleSide, Euler, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry,
  Quaternion, RepeatWrapping, SphereGeometry, SRGBColorSpace, TubeGeometry, CatmullRomCurve3, Vector2, Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
  { id: 'chelbenah', he: 'חלבנה', en: 'Chelbenah (galbanum)', maneh: 70, color: 0x35200f },
  { id: 'levonah', he: 'לבונה', en: 'Levonah (frankincense)', maneh: 70, color: 0xe9dcb8 },
  { id: 'mor', he: 'מור', en: 'Mor (myrrh)', maneh: 16, color: 0x4c2016 },
  { id: 'ketziah', he: 'קציעה', en: 'Ketziah (cassia)', maneh: 16, color: 0x8a5230 },
  { id: 'nerd', he: 'שיבולת נרד', en: 'Shibolet nerd (spikenard)', maneh: 16, color: 0x8d7444 },
  { id: 'karkom', he: 'כרכום', en: 'Karkom (saffron)', maneh: 16, color: 0xb52a10 },
  { id: 'kosht', he: 'קושט', en: 'Kosht (costus)', maneh: 12, color: 0xc6a67a },
  { id: 'kilufah', he: 'קילופה', en: 'Kilufah (aromatic bark)', maneh: 3, color: 0x9b6a3c },
  { id: 'kinamon', he: 'קינמון', en: 'Kinamon (cinnamon)', maneh: 9, color: 0xa65c2a },
];

const rand = (i: number, k: number) => {
  const v = Math.sin((i + 1) * k) * 43758.5453;
  return v - Math.floor(v);
};
/** A soft bump field, the same at the same place. */
const soft = (x: number, y: number, z: number, s: number) =>
  (Math.sin(x * 3.1 * s + 1.3 * z) + Math.sin(y * 2.7 * s + 2.1 * x + 0.7) + Math.sin(z * 3.7 * s + 1.7 * y + 2.4)) / 3;

/** Finely ground: grains of a few shades, not one smooth skin. `mixed`: of all these colours together. */
export function powder(colors: number[], repeat = 1.6, rough = 0.6): MeshStandardMaterial {
  const n = 96;
  const d = new Uint8Array(n * n * 4);
  const c = new Color();
  for (let i = 0; i < n * n; i++) {
    const v = Math.sin(i * 12.9898) * 43758.5453;
    const k = v - Math.floor(v);
    const w = Math.sin(i * 78.233) * 12543.123;
    c.setHex(colors[Math.floor((w - Math.floor(w)) * colors.length)], SRGBColorSpace).convertLinearToSRGB().multiplyScalar(1 - rough / 2 + rough * k);
    d.set([Math.min(255, c.r * 255), Math.min(255, c.g * 255), Math.min(255, c.b * 255), 255], i * 4);
  }
  const map = new DataTexture(d, n, n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(repeat * 2, repeat);
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.2, roughness: 1 });
}
const powders = new Map<string, MeshStandardMaterial>();
/** (one of each, shared by every heap of it) */
export const powderOf = (s: Spice): MeshStandardMaterial => {
  const has = powders.get(s.id);
  if (has) return has;
  const m = powder([s.color, new Color(s.color).lerp(new Color(0xd8b890), 0.25).getHex()]);
  powders.set(s.id, m);
  return m;
};
/** Powders poured on each other and not mixed yet: patches of each, with ragged edges. */
function patches(colors: number[]): MeshStandardMaterial {
  const n = 256;
  const d = new Uint8Array(n * n * 4);
  const rnd = (i: number, k: number) => {
    const v = Math.sin((i + 1) * k) * 43758.5453;
    return v - Math.floor(v);
  };
  const lumps = Array.from({ length: 66 }, (_, i) => ({ x: rnd(i, 12.9898), y: rnd(i, 78.233), c: new Color().setHex(colors[Math.floor(rnd(i, 41.37) * colors.length)], SRGBColorSpace).convertLinearToSRGB() }));
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) / n + (rnd(i, 3.137) - 0.5) * 0.05;
    const y = Math.floor(i / n) / n + (rnd(i, 7.713) - 0.5) * 0.05;
    let best = lumps[0];
    let least = 9;
    for (const l of lumps) {
      const dx = l.x - x;
      const dy = l.y - y;
      const q = dx * dx + dy * dy;
      if (q < least) [least, best] = [q, l];
    }
    const k = 205 + 50 * rnd(i, 5.931);
    d.set([Math.min(255, best.c.r * k), Math.min(255, best.c.g * k), Math.min(255, best.c.b * k), 255], i * 4);
  }
  const map = new DataTexture(d, n, n);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new MeshStandardMaterial({ map, roughness: 1 });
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
export const unmixed = (what: Spice[]): MeshStandardMaterial => {
  const key = what.map((s) => s.id).join();
  const has = powders.get(key);
  if (has) return has;
  const m = patches(what.flatMap((s) => Array<number>(Math.ceil(s.maneh / 6)).fill(s.color)));
  powders.set(key, m);
  return m;
};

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
  /** How far it stands out of the heap, of its own size. */
  lift?: number;
}
function piece(s: Spice): Piece {
  const mat = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o });
  switch (s.id) {
    case 'tzori': { // drops of resin, as they ran down the ketaf and hardened, clear as amber
      const g = bend(mergeVertices((() => { const x = bare(new SphereGeometry(0.5, 10, 7)); x.deleteAttribute('normal'); return x; })()), (v) => {
        const t = v.x + 0.5;
        const thin = 0.42 + 0.62 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62);
        v.y *= thin * 0.8;
        v.z *= thin * 0.92;
        v.multiplyScalar(1 + 0.12 * soft(v.x * 2, v.y * 2, v.z * 2, 1.4));
      });
      paint(g, (v, c) => void c.set(0xf0a030).lerp(new Color(0x9c4608), Math.max(0, Math.min(1, 0.5 - v.y * 1.6))));
      return { geo: g, mat: mat({ roughness: 0.14, emissive: 0x5a2602, emissiveIntensity: 0.42, envMapIntensity: 0.8 }), size: 0.15, many: 95, shade: 0.35, flat: 0.8, under: 0x7a3a0a };
    }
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
      return { geo: mergeGeometries(parts).rotateZ(-Math.PI / 2), mat: mat({ roughness: 0.62, envMapIntensity: 0.4, side: DoubleSide }), size: 0.23, many: 125, shade: 0.35, flat: 0.75, under: 0x351a0d, lift: 0.08 };
    }
    case 'chelbenah': // "like black honey" (Rambam 2:4): soft tears of gum run together, with a dull shine
      return {
        geo: paint(lump(2, 0.3, 3.1).scale(1.15, 0.66, 1), (v, c) => void c.set(0x8a5a1c).lerp(new Color(0x3a200a), Math.max(0, Math.min(1, 0.55 - v.y * 1.3)))),
        mat: mat({ roughness: 0.36, envMapIntensity: 0.1, emissive: 0x2a1404, emissiveIntensity: 0.5 }), size: 0.19, many: 72, shade: 0.45, flat: 1, under: 0x2a1608,
      };
    case 'levonah': // tears of pale resin, round and dusty
      return {
        geo: paint(lump(2, 0.42, 1.7, 1.2).scale(1.1, 0.85, 0.82), (v, c) => void c.set(0xfbe6ae).lerp(new Color(0xdca850), Math.max(0, Math.min(0.85, 0.3 + 0.9 * soft(v.x * 4, v.y * 4, v.z * 4, 1))))),
        mat: mat({ roughness: 0.5, emissive: 0x4a3a18, emissiveIntensity: 0.22 }), size: 0.13, many: 115, shade: 0.24, flat: 0, under: 0x9a814e,
      };
    case 'mor': // the Rambam: the blood of an animal of India, dried (1:3): dark red clots
      return {
        geo: paint(lump(1, 0.62, 5.3, 2), (v, c) => void c.set(0x98301e).lerp(new Color(0x3c100a), Math.max(0, Math.min(1, 0.5 + 1.2 * soft(v.x * 5, v.y * 5, v.z * 5, 1))))),
        mat: mat({ roughness: 0.6, envMapIntensity: 0.25 }), size: 0.08, many: 270, shade: 0.4, flat: 0, under: 0x260a07,
      };
    case 'ketziah': // thick bark, a little curled, grey outside and red-brown inside
      return { geo: roll((t) => [0.35 + t * 2.7, 0.2], 0.075, 7, 4, 0xb08254, 0xc0602e, 0.03), mat: mat({ side: DoubleSide }), size: 0.27, many: 62, shade: 0.35, flat: 0.85, under: 0x3c2012 };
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
        return paint(f, (v, c) => void c.set(0xb0180a).lerp(new Color(0xf0a020), Math.max(0, Math.min(1, -0.9 - v.x * 3.4))));
      }));
      return { geo: g, mat: mat({ side: DoubleSide, roughness: 0.7 }), size: 0.17, many: 190, shade: 0.3, flat: 0.8, under: 0x5a0e06 };
    }
    case 'kosht': { // a root cut in pieces: ribbed outside, pale where it was cut
      const g = bare(new CylinderGeometry(0.2, 0.26, 0.85, 10, 2));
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
        c.set(cut ? (out < 0.1 ? 0xc89c5c : 0xe6cc98) : 0xa8743e);
        if (!cut) c.multiplyScalar(0.72 + 0.45 * Math.abs(Math.sin(Math.atan2(v.z, v.y) * 3)));
      });
      return { geo: g, mat: mat({}), size: 0.17, many: 105, shade: 0.35, flat: 0.5, under: 0x5a3c1c };
    }
    case 'kilufah': // thin peelings, twisted as they dried
      return {
        geo: paint(bend(bare(new PlaneGeometry(1, 0.3, 9, 2)), (v) => {
          const a = v.x * 1.7;
          const [w, l] = [v.y + 0.02 * soft(v.x * 8, 1, 2, 1), v.x];
          v.set(l * 0.92, w * Math.sin(a) + 0.14 * Math.cos(l * 5), w * Math.cos(a) + 0.08 * Math.sin(l * 4));
        }), (v, c) => void c.set(0xd29858).multiplyScalar(0.75 + 0.5 * Math.abs(soft(v.x * 5, v.y * 9, v.z * 9, 1)))),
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

/**
 * A heap of one spice, `r` wide at its foot; as it comes, or ground. The pieces keep their size however much of it
 * there is: a smaller heap has fewer of them. `box`: it fills a bin so wide and deep, higher at the back.
 */
export class Heap extends Group {
  private body: Mesh;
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
    } else this.body = new Mesh(new SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), underOf(spice));
    const area = box ? box.w * box.d * 1.1 : Math.PI * r * r * 1.3;
    this.most = Math.max(24, Math.round(area * this.piece.many * 1.3));
    this.bits = new InstancedMesh(this.piece.geo, this.piece.mat, this.most);
    this.bits.frustumCulled = false;
    const c = new Color();
    for (let i = 0; i < this.most; i++) this.bits.setColorAt(i, c.setScalar(1 - this.piece.shade * this.rnd(i, 9.17)));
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
    this.bits.count = crush >= 1 ? 0 : n;
    for (let i = 0; i < this.bits.count; i++) {
      if (box) {
        _at.set((this.even(i, 0) - 0.5) * (box.w - p.size * 0.6), 0, (this.even(i, 1) - 0.5) * (box.d - p.size * 0.5));
        const y = this.level(_at.x, _at.z);
        _up.set((this.level(_at.x - 0.05, _at.z) - this.level(_at.x + 0.05, _at.z)) / 0.1, 1, (this.level(_at.x, _at.z - 0.05) - this.level(_at.x, _at.z + 0.05)) / 0.1).normalize();
        _at.y = y;
      } else {
        const a = this.even(i, 0) * Math.PI * 2;
        const out = Math.sqrt(this.even(i, 1)) * 0.97;
        const h = Math.sqrt(1 - out * out);
        _at.set(Math.cos(a) * out * R, h * H, Math.sin(a) * out * R);
        _up.set((Math.cos(a) * out) / R, h / H, (Math.sin(a) * out) / R).normalize();
      }
      _at.addScaledVector(_up, p.size * ((p.lift ?? 0.02) + 0.16 * this.rnd(i, 3.77) - 0.2 * crush));
      const wild = (1 - p.flat) * 3 + 0.35;
      _q.setFromUnitVectors(Y, _up).multiply(_t.setFromEuler(_e.set((this.rnd(i, 39.42) - 0.5) * wild * 1.6, this.rnd(i, 5.31) * 6.283, (this.rnd(i, 61.7) - 0.5) * wild * 1.2, 'YXZ')));
      this.bits.setMatrixAt(i, _m.compose(_at, _q, _s.setScalar(p.size * (0.7 + 0.55 * this.rnd(i, 23.14)) * (1 - 0.65 * crush))));
    }
    this.bits.instanceMatrix.needsUpdate = true;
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
