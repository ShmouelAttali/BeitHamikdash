import {
  BufferGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, Mesh,
  BufferAttribute, DoubleSide, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, SRGBColorSpace, Vector3, CatmullRomCurve3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * A tor (turtle-dove, Streptopelia turtur), brought for the bird korbanot (Vayikra 1:14). About
 * 0.6 amah from beak to tail, facing +X, the origin in the middle of its body. ASSUMPTION: the tor
 * of the Torah is this turtle-dove, and the colours are those of the bird today.
 */

/** How far its feet are below its origin. */
export const DOVE_FEET = 0.133;

/** A ring of the body: its middle (x, y, z), and half its height and width. */
type Ring = [x: number, y: number, z: number, h: number, w: number];

/** The rings made many and smooth, each with its lean (radians from upright). */
function smooth(rings: Ring[], along: number): { c: Vector3; h: number; w: number; lean: number }[] {
  const mid = new CatmullRomCurve3(rings.map(([x, y, z]) => new Vector3(x, y, z)), false, 'centripetal');
  const size = new CatmullRomCurve3(rings.map(([, , , h, w]) => new Vector3(h, w, 0)), false, 'catmullrom', 0.5);
  return Array.from({ length: along + 1 }, (_, i) => {
    const u = i / along;
    const t = mid.getTangent(u);
    const s = size.getPoint(u);
    // a ring stands across the curve, but never lies too flat: where the neck turns into the head
    // the rings would cross, and fold the throat
    const lean = Math.max(-0.4, Math.min(0.4, Math.atan2(t.x < 0 ? -t.y : t.y, Math.abs(t.x))));
    return { c: mid.getPoint(u), h: Math.max(s.x, 0.0005), w: Math.max(s.y, 0.0005), lean };
  });
}

/** A smooth skin over rings set along a curve; u runs along it, v around it (0 = the top, 0.25 = +Z). */
function skin(rings: Ring[], along: number, around: number): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const t = new Vector3();
  const s = new Vector3();
  smooth(rings, along).forEach(({ c, h, w, lean }, i) => {
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const up = Math.cos(a) * h;
      pos.push(c.x - Math.sin(lean) * up, c.y + Math.cos(lean) * up, c.z + Math.sin(a) * w);
      uv.push(i / along, j / around);
      if (i < along && j < around) {
        const k = i * (around + 1) + j;
        idx.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // no seam in the light along the top, where the skin closes
  const nor = g.getAttribute('normal');
  for (let i = 0; i <= along; i++) {
    const a = i * (around + 1);
    const b = a + around;
    t.fromBufferAttribute(nor, a).add(s.fromBufferAttribute(nor, b)).normalize();
    nor.setXYZ(a, t.x, t.y, t.z);
    nor.setXYZ(b, t.x, t.y, t.z);
  }
  return g;
}

/** From the root of the tail to the root of the beak. */
const BODY: Ring[] = [
  [-0.21, 0.012, 0, 0.012, 0.022], [-0.16, 0.002, 0, 0.042, 0.048], [-0.08, -0.008, 0, 0.076, 0.072],
  [0.01, 0, 0, 0.094, 0.084], [0.085, 0.03, 0, 0.086, 0.078], [0.132, 0.078, 0, 0.069, 0.058],
  [0.16, 0.125, 0, 0.05, 0.041], [0.18, 0.16, 0, 0.043, 0.038], [0.204, 0.179, 0, 0.038, 0.035],
  [0.228, 0.181, 0, 0.025, 0.023], [0.244, 0.176, 0, 0.01, 0.01],
];
/** A folded wing (the +Z one), from the shoulder to the tips of the long feathers over the tail. */
const WING: Ring[] = [
  [0.122, 0.05, 0.058, 0.01, 0.004], [0.095, 0.05, 0.066, 0.045, 0.012], [0.04, 0.044, 0.074, 0.066, 0.015],
  [-0.04, 0.035, 0.071, 0.063, 0.015], [-0.12, 0.028, 0.045, 0.045, 0.012], [-0.2, 0.022, 0.024, 0.026, 0.007],
  [-0.27, 0.017, 0.014, 0.01, 0.004], [-0.295, 0.015, 0.012, 0.001, 0.001],
];

/** The +Z wing, laid on the body: over its side and a little onto its back, coming away only at the long tips. */
function wingOnBody(along: number, around: number): BufferGeometry {
  const g = skin(WING, along, around);
  const p = g.getAttribute('position');
  const body = smooth(BODY, 64);
  /** How wide the body is at (x, y). */
  const side = (x: number, y: number): number => {
    const at = body.map(({ c, h, w, lean }) => ({
      past: (x - c.x) * Math.cos(lean) + (y - c.y) * Math.sin(lean),
      up: ((y - c.y) * Math.cos(lean) - (x - c.x) * Math.sin(lean)) / h,
      w,
    }));
    const k = at.findIndex((r) => r.past < 0);
    if (k < 1) return 0;
    const [a, b] = [at[k - 1], at[k]];
    const f = a.past / (a.past - b.past);
    const up = Math.max(-0.98, Math.min(0.98, a.up + (b.up - a.up) * f));
    return (a.w + (b.w - a.w) * f) * Math.sqrt(1 - up * up);
  };
  for (let i = 0; i <= along; i++) {
    const row = i * (around + 1);
    const mid = p.getZ(row); // v = 0 is on the wing's own middle plane
    for (let j = 0; j <= around; j++) {
      const x = p.getX(row + j);
      const away = Math.max(0, Math.min(1, (-0.12 - x) / 0.09)); // 1 = clear of the body
      const z = p.getZ(row + j);
      p.setZ(row + j, (side(x, p.getY(row + j)) + 0.003 + (z - mid) * 0.8) * (1 - away) + z * away);
    }
  }
  g.computeVertexNormals();
  return g;
}

type Draw = (g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void;
function painted(w: number, h: number, draw: Draw): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  let s = 7;
  draw(c.getContext('2d')!, w, h, () => ((s = (s * 16807) % 2147483647) / 2147483647));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  t.flipY = false; // the canvas's top is v = 0
  return t;
}

/** Small soft feathers all over, each a faint darker edge. */
const plumage = (g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, n: number) => {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(60,40,35,0.10)' : 'rgba(255,245,238,0.13)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, 5 + rnd() * 4, Math.PI * 0.6, Math.PI * 1.4);
    g.stroke();
  }
};

const drawBody: Draw = (g, w, h, rnd) => {
  // around: the back (v 0 and 1) brown-grey, the sides pink, the belly (v 0.5) pale
  const sides = (stops: [number, string][]) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    for (const [v, c] of stops) {
      f.addColorStop(v / 2, c);
      f.addColorStop(1 - v / 2, c);
    }
    return f;
  };
  g.fillStyle = sides([[0, '#8b7a70'], [0.35, '#a08a80'], [0.62, '#cdb3aa'], [0.85, '#efe6df'], [1, '#f4eee8']]);
  g.fillRect(0, 0, w, h);
  // over it, from the breast forward, the pink of the breast and then the blue-grey head
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const l = layer.getContext('2d')!;
  l.fillStyle = sides([[0, '#95898a'], [0.4, '#b79a98'], [0.7, '#cfa9a3'], [1, '#d9b9b2']]);
  l.fillRect(0, 0, w, h);
  l.globalCompositeOperation = 'destination-in';
  const m = l.createLinearGradient(w * 0.3, 0, w * 0.52, 0);
  m.addColorStop(0, 'rgba(0,0,0,0)');
  m.addColorStop(1, 'rgba(0,0,0,1)');
  l.fillStyle = m;
  l.fillRect(0, 0, w, h);
  g.drawImage(layer, 0, 0);
  const head = g.createLinearGradient(w * 0.62, 0, w * 0.8, 0);
  head.addColorStop(0, 'rgba(150,156,170,0)');
  head.addColorStop(1, 'rgba(150,156,170,0.85)');
  g.fillStyle = head;
  g.fillRect(0, 0, w, h);
  plumage(g, w, h, rnd, 2600);
  // the patch of black and white stripes on each side of the neck
  for (const v of [0.23, 0.77]) {
    g.save();
    g.beginPath();
    g.ellipse(w * 0.63, h * v, w * 0.034, h * 0.085, 0, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#e8ebf0';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#17161a';
    g.lineWidth = w * 0.0105;
    for (let k = -2; k <= 2; k++) {
      g.beginPath();
      g.moveTo(w * (0.63 + k * 0.0165 - 0.006), h * (v - 0.1));
      g.quadraticCurveTo(w * (0.63 + k * 0.0165 + 0.008), h * v, w * (0.63 + k * 0.0165 - 0.006), h * (v + 0.1));
      g.stroke();
    }
    g.restore();
  }
};

/** The wing: rows of dark feathers with wide rust-coloured edges, then the long dark flight feathers. */
const drawWing: Draw = (g, w, h, rnd) => {
  g.fillStyle = '#4a4240';
  g.fillRect(0, 0, w, h);
  // the flight feathers, lying along the wing toward the tip
  for (let k = 0; k < 16; k++) {
    const y = (k / 16) * h;
    g.fillStyle = k % 2 ? '#453e3d' : '#554b48';
    g.fillRect(w * 0.45, y, w * 0.55, h / 16);
    g.fillStyle = 'rgba(205,178,155,0.75)';
    g.fillRect(w * 0.45, y, w * 0.55, 2.5);
  }
  // the coverts, laid from the back forward so that each row covers the roots of the one behind it
  const rows = 11;
  for (let r = rows - 1; r >= 0; r--) {
    const x = w * (0.02 + r * 0.056);
    const len = w * (0.075 + r * 0.004);
    const n = 20 - Math.floor(r * 0.5);
    const wide = h / n;
    for (let k = -1; k <= n; k++) {
      const y = (k + (r % 2 ? 0.5 : 0) + (rnd() - 0.5) * 0.15) * wide;
      const tip = x + len * (0.95 + rnd() * 0.12);
      const leaf = (inset: number, colour: string) => {
        g.fillStyle = colour;
        g.beginPath();
        g.moveTo(x - len * 0.6, y - wide * 0.62 + inset);
        g.lineTo(tip - len * 0.45, y - wide * 0.62 + inset);
        g.quadraticCurveTo(tip - inset * 1.6, y - wide * 0.45 + inset, tip - inset * 1.6, y);
        g.quadraticCurveTo(tip - inset * 1.6, y + wide * 0.45 - inset, tip - len * 0.45, y + wide * 0.62 - inset);
        g.lineTo(x - len * 0.6, y + wide * 0.62 - inset);
        g.fill();
      };
      leaf(0, ['#b9835a', '#c08a60', '#ad7a54'][Math.floor(rnd() * 3)]);
      leaf(wide * 0.2, r < 2 ? '#7d6257' : '#463b37');
    }
  }
};

/** The same faces, seen from their other side. */
function turned(g: BufferGeometry): BufferGeometry {
  const i = g.index!;
  for (let k = 0; k < i.count; k += 3) {
    const a = i.getX(k);
    i.setX(k, i.getX(k + 1));
    i.setX(k + 1, a);
  }
  g.computeVertexNormals();
  return g;
}

/** The body's skin: how many rings along it, and points around each. */
const ALONG = 64;
const AROUND = 40;

let parts: { geo: BufferGeometry; mat: MeshStandardMaterial }[] | null = null;
function build(): { geo: BufferGeometry; mat: MeshStandardMaterial }[] {
  const plain = (color: number, roughness = 0.8) => new MeshStandardMaterial({ color, roughness });
  const both = (make: (s: 1 | -1) => BufferGeometry[]) => mergeGeometries([...make(1), ...make(-1)]);

  const wings = both((s) => {
    // its rings run from the shoulder back, against the body's, so its faces look inward; the
    // other wing is this one mirrored, which turns them out by itself
    const w = wingOnBody(48, 28);
    if (s > 0) return [turned(w)];
    w.scale(1, 1, -1).computeVertexNormals();
    return [w];
  });

  // the tail: long narrow feathers, a little fanned, the outer ones tipped with white
  const long: BufferGeometry[] = [];
  const tips: BufferGeometry[] = [];
  for (let k = -4; k <= 4; k++) {
    const fan = k * 0.045;
    const len = 0.17 - Math.abs(k) * 0.006;
    const put = (g: BufferGeometry, from: number) =>
      g.translate(-from, 0, 0).rotateY(fan).rotateZ(0.06).translate(-0.17, 0.012 - Math.abs(k) * 0.0022, k * 0.0035);
    long.push(put(new SphereGeometry(1, 12, 6).scale(len / 2, 0.0025, 0.0125), len / 2));
    if (k !== 0) tips.push(put(new SphereGeometry(1, 10, 6).scale(0.017, 0.003, 0.0118), len - 0.014));
  }

  const beak = new ConeGeometry(0.0085, 0.042, 10).rotateZ(-Math.PI / 2 - 0.16).scale(1, 1, 0.8).translate(0.259, 0.1715, 0);
  const cere = new SphereGeometry(0.0075, 10, 8).scale(1.3, 0.7, 1).translate(0.246, 0.18, 0);

  const eye = (r: number, out: number) => both((s) => [new SphereGeometry(r, 14, 10).scale(1, 1, 0.5).rotateY(s * 0.3).translate(0.21, 0.188, s * out)]);

  // short red legs, folded under it, the toes spread
  const legs = both((s) => {
    const z = s * 0.034;
    const all = [new CylinderGeometry(0.0055, 0.005, 0.05, 8).translate(0.0, -0.105, z)];
    for (const [a, len] of [[-0.45, 0.042], [0, 0.05], [0.45, 0.042], [Math.PI, 0.028]]) {
      all.push(new CylinderGeometry(0.0028, 0.005, len, 6).rotateZ(-Math.PI / 2).translate(len / 2, 0, 0).rotateY(a).translate(0, -0.128, z));
    }
    return all;
  });

  // (posableDove below knows these by their order)
  return [
    { geo: skin(BODY, ALONG, AROUND), mat: new MeshStandardMaterial({ map: painted(1024, 512, drawBody), roughness: 0.9 }) },
    { geo: wings, mat: new MeshStandardMaterial({ map: painted(1024, 512, drawWing), roughness: 0.85 }) },
    { geo: mergeGeometries(long), mat: plain(0x57504f) },
    { geo: mergeGeometries(tips), mat: plain(0xefebe6) },
    { geo: mergeGeometries([beak, cere]), mat: plain(0x4b4346, 0.5) },
    { geo: eye(0.0078, 0.0322), mat: plain(0x9c4a45, 0.7) },
    { geo: eye(0.0058, 0.0338), mat: plain(0xe08a2c, 0.25) },
    { geo: eye(0.0035, 0.0357), mat: plain(0x0b0909, 0.1) },
    { geo: legs, mat: plain(0x8f4340, 0.6) },
  ];
}

/** The live doves there are, for their voice (dove-voice.ts). */
export const doves = new Set<Object3D>();

export function doveModel(): Group {
  parts ??= build(); // the shapes and pictures are shared by all the birds
  const g = new Group();
  g.name = 'dove';
  for (const { geo, mat } of parts) {
    const m = new Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  g.traverse((o) => (o.userData.collision = 'none'));
  doves.add(g);
  g.addEventListener('removed', () => doves.delete(g));
  g.addEventListener('added', () => doves.add(g));
  return g;
}

/** Where the neck leaves the body, the way it goes up to the head, and how long it is. */
const NECK = new Vector3(0.105, 0.055, 0);
const NECK_UP = new Vector3(0.606, 0.795, 0);
const NECK_LONG = 0.115;
/** The ring of the neck where the head is parted from the body (Vayikra 1:15). */
const PART_RING = 43;

/** How the neck is held: `bend` lifts the head (down: less than 0), `turn` looks to its left, `stretch` in amot. */
export interface NeckPose {
  bend: number;
  turn: number;
  stretch: number;
}

/**
 * A tor held in the hands: its legs folded back, and a neck that bends. For an olah its head can be
 * parted from it; the two ends are plain dark red, nothing more is modelled.
 */
export class PosableDove {
  readonly root = new Group();
  /** The body with all that is on it, and the head. */
  readonly body = new Group();
  readonly head = new Group();
  parted = false;
  private skins: { mesh: Mesh; rest: BufferGeometry }[] = [];
  private bits = new Group();
  private caps: Mesh[] = [];

  constructor() {
    parts ??= build();
    const [skinPart, wings, tail, tips, beak, lid, iris, pupil, legs] = parts;
    const add = (to: Object3D, { geo, mat }: { geo: BufferGeometry; mat: MeshStandardMaterial }) => {
      const m = new Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      to.add(m);
      return m;
    };
    for (const p of [wings, tail, tips]) add(this.body, p);
    const l = add(this.body, legs);
    // the legs folded back along the belly
    l.rotation.z = -1.25;
    l.position.set(0.03, -0.035, 0);
    for (const p of [beak, lid, iris, pupil]) add(this.bits, p);
    this.head.add(this.bits);
    // the skin in two pieces, that meet at the ring where the head is parted
    const all = Array.from(skinPart.geo.index!.array);
    const cut = PART_RING * AROUND * 6;
    for (const [to, idx] of [[this.body, all.slice(0, cut)], [this.head, all.slice(cut)]] as const) {
      const rest = skinPart.geo.clone();
      rest.setIndex([...idx]);
      const mesh = add(to, { geo: rest.clone(), mat: skinPart.mat });
      mesh.frustumCulled = false;
      this.skins.push({ mesh, rest });
    }
    const red = new MeshStandardMaterial({ color: 0x5a0a0c, roughness: 0.5, side: DoubleSide });
    for (const to of [this.body, this.head]) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array((AROUND + 1) * 3), 3));
      g.setIndex(Array.from({ length: AROUND }, (_, j) => [0, 1 + j, 1 + ((j + 1) % AROUND)]).flat());
      const m = new Mesh(g, red);
      m.visible = false;
      m.frustumCulled = false;
      to.add(m);
      this.caps.push(m);
    }
    this.root.add(this.body, this.head);
    this.root.name = 'dove';
    this.root.traverse((o) => (o.userData.collision = 'none'));
    this.pose({ bend: 0, turn: 0, stretch: 0 });
  }

  private q = new Quaternion();
  private q2 = new Quaternion();
  private z = new Vector3(0, 0, 1);
  /** How a point `w` of the way up the neck (0 the body .. 1 the head) is turned. */
  private turnAt(w: number, n: NeckPose): Quaternion {
    this.q.setFromAxisAngle(this.z, n.bend * w);
    return this.q.multiply(this.q2.setFromAxisAngle(NECK_UP, n.turn * w));
  }

  pose(n: NeckPose): void {
    const v = new Vector3();
    const up = new Vector3();
    for (const { mesh, rest } of this.skins) {
      const p0 = rest.getAttribute('position');
      const n0 = rest.getAttribute('normal');
      const p = mesh.geometry.getAttribute('position');
      const nor = mesh.geometry.getAttribute('normal');
      for (let i = 0; i < p0.count; i++) {
        v.fromBufferAttribute(p0, i).sub(NECK);
        const s = Math.max(0, Math.min(1, v.dot(NECK_UP) / NECK_LONG));
        if (s === 0) continue;
        const w = s * s * (3 - 2 * s);
        const q = this.turnAt(w, n);
        v.applyQuaternion(q).addScaledVector(up.copy(NECK_UP).applyQuaternion(q), n.stretch * w).add(NECK);
        p.setXYZ(i, v.x, v.y, v.z);
        v.fromBufferAttribute(n0, i).applyQuaternion(q);
        nor.setXYZ(i, v.x, v.y, v.z);
      }
      p.needsUpdate = nor.needsUpdate = true;
    }
    // the beak and the eyes go with the head
    const q = this.turnAt(1, n);
    this.bits.quaternion.copy(q);
    this.bits.position.copy(NECK).sub(v.copy(NECK).applyQuaternion(q)).addScaledVector(up.copy(NECK_UP).applyQuaternion(q), n.stretch);
    // the parted ends
    const ring = this.skins[0].mesh.geometry.getAttribute('position');
    for (const c of this.caps) {
      const at = c.geometry.getAttribute('position');
      const mid = new Vector3();
      for (let j = 0; j < AROUND; j++) {
        v.fromBufferAttribute(ring, PART_RING * (AROUND + 1) + j);
        at.setXYZ(j + 1, v.x, v.y, v.z);
        mid.addScaledVector(v, 1 / AROUND);
      }
      at.setXYZ(0, mid.x, mid.y, mid.z);
      at.needsUpdate = true;
      c.geometry.computeVertexNormals();
    }
  }

  /** The middle of the neck, in the bird's own frame as it is held now. */
  neckAt(out = new Vector3()): Vector3 {
    return out.fromBufferAttribute(this.caps[0].geometry.getAttribute('position'), 0);
  }

  /** The head comes away from the body (after this `head` can be moved on its own). */
  part(): void {
    this.parted = true;
    for (const c of this.caps) c.visible = true;
  }
}
