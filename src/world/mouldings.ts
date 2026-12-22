import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, ShapeUtils, Vector2, type Material, type Object3D } from 'three';
import { clonePbr, marbleTexture } from './textures';
import { weatherStone } from './stoneShader';

/**
 * Carved stone trim: cornices, copings, ledges and the frames round the gates.
 *
 * A trim is a profile (its cross-section) carried along a wall. A profile is a list of points
 * [out, up]: how far the stone stands out from the wall, and how high above the trim's foot.
 * Trims are for the eye only: they have no colliders, and stand out half an amah or so.
 *
 * ASSUMPTION: the shapes of the profiles, after the stonework found from that time in Jerusalem.
 */
export type Profile = [number, number][];
type Facing = '+x' | '-x' | '+z' | '-z';

/** The coping of a wall, reaching back over its top. 1.4 high. */
export const COPING: Profile = [[0, 0], [0.12, 0], [0.12, 0.25], [0.3, 0.45], [0.42, 0.7], [0.6, 0.8], [0.6, 1.3], [0.5, 1.4], [-2.6, 1.4]];
/** The same, reaching out over a row of pilasters. */
export const DEEP_COPING: Profile = COPING.map(([d, h]) => [d > 0 ? d + 0.6 : d, h]);
/** The great cornice under the Heichal's parapet. 2 high. */
export const CORNICE: Profile = [[0, 0], [0.15, 0], [0.15, 0.3], [0.3, 0.45], [0.3, 0.85], [0.75, 0.95], [0.75, 1.3], [0.9, 1.45], [1.05, 1.8], [1.05, 2], [0, 2]];
/** A plain band along a wall. 0.7 high. */
export const BAND: Profile = [[0, 0], [0.25, 0.15], [0.25, 0.45], [0, 0.7]];

/** Corner points, in and up, of a frame's cross-section: [out from the wall, away from the opening]. */
const FRAME: Profile = [[0, 0.3], [0.2, 0.3], [0.2, 0.7], [0.3, 0.74], [0.3, 1.15], [0.38, 1.2], [0.46, 1.32], [0.46, 1.5], [0, 1.5]];

class Strip {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];

  /** A flat face with corners in order round it; it is turned to face `n`. */
  face(p: number[][], uv: number[][], n: number[]): void {
    const first = this.pos.length / 3;
    p.forEach((q, i) => {
      this.pos.push(...q);
      this.nor.push(...n);
      this.uv.push(...uv[i]);
    });
    for (let i = 1; i + 1 < p.length; i++) this.tri(first, first + i, first + i + 1, n);
  }

  /** Triangles between points already added by `points`. */
  tri(a: number, b: number, c: number, n: number[]): void {
    const at = (i: number, k: number) => this.pos[i * 3 + k];
    const u = [0, 1, 2].map((k) => at(b, k) - at(a, k));
    const v = [0, 1, 2].map((k) => at(c, k) - at(a, k));
    const d = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
    this.idx.push(...(d >= 0 ? [a, b, c] : [a, c, b]));
  }

  points(p: number[][], uv: number[][], n: number[]): number {
    const first = this.pos.length / 3;
    p.forEach((q, i) => {
      this.pos.push(...q);
      this.nor.push(...n);
      this.uv.push(...uv[i]);
    });
    return first;
  }

  mesh(mat: Material): Mesh {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setIndex(this.idx);
    const m = new Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

const axes = (facing: Facing) => {
  const out = facing[0] === '+' ? 1 : -1;
  const alongX = facing[1] === 'z';
  // (along the wall, up, out from the wall) to world, given where the wall's face is
  const at = (face: number) => (a: number, y: number, d: number) => (alongX ? [a, y, face + out * d] : [face + out * d, y, a]);
  const dir = (a: number, y: number, d: number) => (alongX ? [a, y, out * d] : [out * d, y, a]);
  return { at, dir };
};

export interface TrimOptions {
  /** corners: 1 = runs on round an outer corner, -1 = meets an inner corner, 0 = cut square */
  start?: number;
  end?: number;
  /** what part of the texture's height the trim shows, in place of its true height */
  v?: [number, number];
}

/** A trim along a wall, from `a0` to `a1`, on the wall face at `face`, with its foot at `y`. */
export function trim(facing: Facing, face: number, a0: number, a1: number, y: number, profile: Profile, mat: Material, tile: number, o: TrimOptions = {}): Mesh {
  const { at, dir } = axes(facing);
  const P = at(face);
  const { start = 0, end = 0, v } = o;
  const s = new Strip();
  const height = Math.max(...profile.map((p) => p[1]));
  const vOf = (up: number) => (v ? v[0] + (v[1] - v[0]) * (up / height) : (y + up) / tile);
  let slide = 0; // level parts have no height of their own: the texture moves on with their depth
  for (let i = 0; i + 1 < profile.length; i++) {
    const [d0, h0] = profile[i];
    const [d1, h1] = profile[i + 1];
    const len = Math.hypot(d1 - d0, h1 - h0);
    const n = dir(0, (d0 - d1) / len, (h1 - h0) / len);
    const flat = Math.abs(h1 - h0) < 1e-6;
    const e = (a: number, k: number, d: number, sign: number) => a + sign * k * d;
    const xs = [e(a0, start, d0, -1), e(a1, end, d0, 1), e(a1, end, d1, 1), e(a0, start, d1, -1)];
    const extra = flat && !v ? (d1 - d0) / tile : 0;
    const v0 = vOf(h0) + slide;
    const v1 = vOf(h1) + slide + extra;
    s.face([P(xs[0], y + h0, d0), P(xs[1], y + h0, d0), P(xs[2], y + h1, d1), P(xs[3], y + h1, d1)],
      [[xs[0] / tile, v0], [xs[1] / tile, v0], [xs[2] / tile, v1], [xs[3] / tile, v1]], n);
    slide += extra;
  }
  // close the ends that are cut square
  const tris = ShapeUtils.triangulateShape(profile.map(([d, h]) => new Vector2(d, h)), []);
  for (const [a, k, sign] of [[a0, start, -1], [a1, end, 1]]) {
    if (k) continue;
    const n = dir(sign, 0, 0);
    const first = s.points(profile.map(([d, h]) => P(a, y + h, d)), profile.map(([d, h]) => [(a + d) / tile, vOf(h)]), n);
    for (const t of tris) s.tri(first + t[0], first + t[1], first + t[2], n);
  }
  return s.mesh(mat);
}

/** A trim round all four sides of a rectangle: on its outside, or (inside = true) on the inner faces of a court. */
export function trimRing(x0: number, x1: number, z0: number, z1: number, y: number, profile: Profile, mat: Material, tile: number, inside = false): Mesh[] {
  const k = inside ? -1 : 1;
  const o = { start: k, end: k };
  const f = (outer: Facing, inner: Facing) => (inside ? inner : outer);
  return [
    trim(f('-z', '+z'), z0, x0, x1, y, profile, mat, tile, o),
    trim(f('+z', '-z'), z1, x0, x1, y, profile, mat, tile, o),
    trim(f('-x', '+x'), x0, z0, z1, y, profile, mat, tile, o),
    trim(f('+x', '-x'), x1, z0, z1, y, profile, mat, tile, o),
  ];
}

export interface FrameOptions {
  /** scale of the frame's thickness (1 = 1.5 amot wide) */
  size?: number;
  /** only the two side posts, cut square at the top */
  posts?: boolean;
  /** a small cornice over the lintel, on two brackets */
  hood?: boolean;
}

/**
 * The stone frame round a gate's opening, on one face of the wall: "all the gates there had
 * lintels" (Middot 2:3). `at` is the middle of the opening along the wall.
 */
export function gateFrame(facing: Facing, face: number, at: number, y: number, width: number, height: number, mat: Material, o: FrameOptions = {}): Object3D[] {
  const { at: place, dir } = axes(facing);
  const P = place(face);
  const { size = 1, posts = false, hood = true } = o;
  const TILE = 12;
  const s = new Strip();
  const prof = FRAME.map(([d, r]) => [d * size, r * size]);
  const w = width / 2;
  for (let i = 0; i + 1 < prof.length; i++) {
    const [d0, r0] = prof[i];
    const [d1, r1] = prof[i + 1];
    const len = Math.hypot(d1 - d0, r1 - r0);
    const nd = (r1 - r0) / len;
    const nr = (d0 - d1) / len;
    const top = (r: number) => y + height + (posts ? 0 : r);
    const u = (r: number, d: number) => (r + d) / TILE;
    for (const k of [-1, 1]) {
      s.face([P(at + k * (w + r0), y, d0), P(at + k * (w + r0), top(r0), d0), P(at + k * (w + r1), top(r1), d1), P(at + k * (w + r1), y, d1)],
        [[u(r0, d0), y / TILE], [u(r0, d0), top(r0) / TILE], [u(r1, d1), top(r1) / TILE], [u(r1, d1), y / TILE]], dir(k * nr, 0, nd));
    }
    if (!posts) {
      const a = [at - w - r0, at + w + r0, at + w + r1, at - w - r1];
      s.face([P(a[0], top(r0), d0), P(a[1], top(r0), d0), P(a[2], top(r1), d1), P(a[3], top(r1), d1)],
        [[a[0] / TILE, u(r0, d0)], [a[1] / TILE, u(r0, d0)], [a[2] / TILE, u(r1, d1)], [a[3] / TILE, u(r1, d1)]], dir(0, nr, nd));
    }
  }
  const R = 1.5 * size;
  if (posts) {
    for (const k of [-1, 1]) {
      const n = [0, 1, 0];
      const first = s.points(prof.map(([d, r]) => P(at + k * (w + r), y + height, d)), prof.map(([d, r]) => [r / TILE, d / TILE]), n);
      for (const t of ShapeUtils.triangulateShape(prof.map(([d, r]) => new Vector2(d, r)), [])) s.tri(first + t[0], first + t[1], first + t[2], n);
    }
  }
  const out: Object3D[] = [s.mesh(mat)];
  if (hood && !posts) {
    const y0 = y + height + R;
    const half = w + R + 0.25;
    // a plain frieze, then the cornice
    out.push(trim(facing, face, at - half, at + half, y0, [[0, 0], [0.3, 0], [0.3, 0.6], [0.45, 0.7], [0.8, 0.85], [0.95, 1.1], [0.95, 1.3], [0, 1.45]], mat, TILE));
    // the brackets, on either side of the lintel: thick above, thin below
    for (const k of [-1, 1]) {
      const c = at + k * (w + R + 0.05);
      out.push(trim(facing, face, c - 0.3, c + 0.3, y0 - 1.7, [[0, 0], [0.2, 0.05], [0.3, 0.3], [0.25, 0.6], [0.4, 1.0], [0.7, 1.35], [0.75, 1.75], [0, 1.75]], mat, TILE));
    }
  }
  return out;
}

let dressed: MeshStandardMaterial | null = null;
/** Smooth, finely dressed limestone, for the trim round the gates and along the walls. */
export function dressedStone(): MeshStandardMaterial {
  if (!dressed) {
    const t = clonePbr(marbleTexture());
    dressed = new MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughness: 0.75, color: 0xe9dcc3 });
    weatherStone(dressed, { patches: 0.6, streaks: 0.1 });
  }
  return dressed;
}
