import {
  BoxGeometry, BufferAttribute, CanvasTexture, ConeGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
  type BufferGeometry, type Material, type Object3D,
} from 'three';
import { bowl, Heap, mixedPowder, powder, SPICES, today, unmixed, Vessel, type Spice } from './spices';

/**
 * Inside Beit Avtinas, where the ketoret was made. The recipe is Keritot 6a and the Rambam, Klei HaMikdash 2:1-5:
 * eleven spices by weight, 368 maneh in all, and with them, without weight, salt of Sedom (a quarter kav), kippat
 * haYarden and the plant that makes the smoke rise. The spices themselves: spices.ts.
 *
 *  - Along the south wall, on two levels: above, cedar bins with a store of each spice as it came; below, under each
 *    bin, a bronze bowl for what was weighed out of it. They are as large as their weights (70 maneh .. 3).
 *  - In the middle the balance, with its stones by the west wall; the mortar, and beside it the great basin into
 *    which each spice goes when it is ground.
 *  - The megillah is by the north wall, out of the way of the work, facing those who weigh.
 *  - Every vessel in which the ketoret is made is of metal: ketoret made in a vessel of chol is unfit (Rambam 2:6), and
 *    klei sharet are made of metal only (Beit HaBechirah 1:18). The mortar is of bronze ("there was a mortar in the
 *    Mikdash, of bronze, from the days of Moshe": Arachin 10b).
 *  - The plant of the smoke stays in a closed box: it was the family's secret (Yoma 38a).
 *
 * ASSUMPTIONS: the order in the room, the store in bins of cedar, the balance and its stone weights (their shape and
 * which there were), the names written along the ledge.
 */
/** The stones: enough for every weight in the recipe. */
export const STONES = [50, 20, 10, 5, 2, 2, 1];
const LETTER: Record<number, string> = { 50: 'נ', 20: 'כ', 10: 'י', 5: 'ה', 2: 'ב', 1: 'א' };

/** A thing that moves, is never walked into, and keeps its own meshes (engine/merge-static.ts). */
function decor<T extends Object3D>(o: T): T {
  o.traverse((x) => {
    x.userData.collision = 'none';
    x.castShadow = x.receiveShadow = true;
  });
  return o;
}

export interface AvtinasRoom {
  group: Group;
  /** Everything that is too small to see from far away. */
  small: Group;
  /** The middle of the floor. */
  at: Vector3;
  /** The store of each spice, as it came, and the scoop that stands in it. */
  bins: { box: Object3D; heap: Heap; scoop: Group; at: Vector3 }[];
  /** What was weighed of each, on the ledge before its bin. */
  vessels: Vessel[];
  scale: {
    /** 0 level; positive: the west pan (the stones') is down. */
    tilt(a: number): void;
    west: Group;
    east: Group;
    /** Where the two pans hang, over the floor. */
    pans: { west: Vector3; east: Vector3 };
  };
  stones: { maneh: number; model: Group; home: Vector3 }[];
  scroll: { draw(lines: { text: string; amount: string; done: boolean }[], title: string, rtl: boolean): void; model: Object3D };
  /** Vessels on the table: each one's heap or liquid is `inside`. */
  borit: Group;
  jug: Group;
  soak: Vessel & { wine: Mesh };
  salt: Group;
  kippah: Group;
  smoke: Group;
  mortar: { at: Vector3; rim: number; floor: number; r: number };
  mortarFill: Mesh;
  mix: { at: Vector3; r: number; rim: number; bed: Bed; scoop: Group; paddle: Group };
  /** An empty bowl, to carry the ketoret in. */
  bowl: Group & { load: Mesh };
  /** Where the finished ketoret is kept: for the days of the year, and for Yom Kippur. */
  store: { year: Group; kippur: Group };
  /** What one can't walk through: circles, and boxes (x0, x1, z0, z1), from the middle of the floor. */
  solid: { round: [number, number, number][]; box: [number, number, number, number][] };
}

/** A scoop of bronze: what it holds is over the origin, and its handle goes toward +Z. */
export const SCOOP = { r: 0.2, hold: 0.74 };
export function scoopModel(metal: Material): Group {
  const g = new Group();
  const pan = new LatheGeometry([[0, 0], [0.1, 0.005], [0.17, 0.05], [0.2, 0.12], [0.187, 0.12], [0.158, 0.06], [0.09, 0.022], [0, 0.018]].map(([r, h]) => new Vector2(r, h)), 24).scale(1, 1, 1.12);
  const rod = new CylinderGeometry(0.019, 0.024, 0.78, 10).rotateX(Math.PI / 2).rotateX(-0.12).translate(0, 0.155, 0.58);
  const end = new SphereGeometry(0.034, 10, 8).translate(0, 0.202, 0.97);
  g.add(new Mesh(pan, metal), new Mesh(rod, metal), new Mesh(end, metal));
  return decor(g);
}
/** A long paddle to stir with: its blade at the origin, the handle up. */
export function paddleModel(): Group {
  const g = new Group();
  const bronze = new MeshStandardMaterial({ color: 0xb6834a, metalness: 1, roughness: 0.34, envMapIntensity: 1.6 });
  g.add(new Mesh(new SphereGeometry(0.5, 20, 14).scale(0.3, 0.5, 0.05).translate(0, 0.2, 0), bronze));
  g.add(new Mesh(new CylinderGeometry(0.028, 0.034, 2.06, 14).translate(0, 1.38, 0), bronze), new Mesh(new SphereGeometry(0.042, 12, 10).translate(0, 2.42, 0), bronze));
  return decor(g);
}

/**
 * What is in the great basin: its face is a disc that the paddle leaves furrows in, and that turns with it. `put`:
 * which spices are in it, and how full; `blend`: 0 poured on each other .. 1 one powder.
 */
export class Bed extends Group {
  private geo: BufferGeometry;
  private rough: Mesh;
  private even: Mesh;
  private dents: Float32Array;
  private swirl: Float32Array;
  private n = 0;
  static R = 18;
  static S = 56;
  constructor() {
    super();
    const { R, S } = Bed;
    this.geo = new PlaneGeometry(1, 1, S, R);
    // (laid out as a disc it is seen from above)
    const ix = this.geo.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const q = ix.getX(i);
      ix.setX(i, ix.getX(i + 1));
      ix.setX(i + 1, q);
    }
    this.dents = new Float32Array((R + 1) * (S + 1));
    this.swirl = new Float32Array(R + 1);
    this.rough = new Mesh(this.geo, unmixed([SPICES[0]]));
    this.even = new Mesh(this.geo, mixedPowder().clone());
    (this.even.material as MeshStandardMaterial).transparent = true;
    (this.even.material as MeshStandardMaterial).polygonOffset = true;
    (this.even.material as MeshStandardMaterial).polygonOffsetFactor = -2;
    this.even.renderOrder = 1;
    this.add(this.rough, this.even);
    decor(this);
    this.rough.castShadow = this.even.castShadow = false;
    this.put([], 0);
  }
  /** How wide the basin is inside at the height `y`. */
  private static wide(y: number): number {
    return y < 0.48 ? 0.3 + ((y - 0.24) / 0.24) * 0.45 : 0.75 + ((y - 0.48) / 0.47) * 0.19;
  }
  /** The height of its face, over the floor. */
  get top(): number {
    return 0.27 + 0.46 * Math.cbrt(this.n);
  }
  put(what: Spice[], n: number): void {
    this.visible = n > 0.002;
    this.n = n;
    if (what.length) this.rough.material = unmixed(what);
    this.draw();
  }
  blend(k: number): void {
    const m = this.even.material as MeshStandardMaterial;
    this.even.visible = k > 0;
    this.rough.visible = k < 1;
    m.opacity = k;
    m.transparent = k < 1;
  }
  smooth(): void {
    this.dents.fill(0);
    this.swirl.fill(0);
    this.draw();
  }
  /** The paddle at (x, z) from the middle, going round by `turn` (rad) since the last time. */
  stir(x: number, z: number, turn: number, dt: number): void {
    const { R, S } = Bed;
    const wide = Bed.wide(this.top) - 0.01;
    const far = Math.hypot(x, z) / wide;
    for (let i = 0; i <= R; i++) {
      const near = Math.exp(-(((i / R - far) / 0.32) ** 2));
      this.swirl[i] += turn * 0.5 * near;
      for (let j = 0; j <= S; j++) {
        const a = (j / S) * Math.PI * 2;
        const q = i * (S + 1) + j;
        const d = Math.hypot(Math.cos(a) * (i / R) * wide - x, Math.sin(a) * (i / R) * wide - z);
        const goal = d < 0.15 ? -0.1 * (1 - (d / 0.15) ** 2) : d < 0.32 ? 0.045 * Math.sin(((d - 0.15) / 0.17) * Math.PI) : 0;
        this.dents[q] += goal ? (goal - this.dents[q]) * Math.min(1, dt * 16) : -this.dents[q] * Math.min(1, dt * 0.35);
      }
    }
    this.draw();
  }
  private draw(): void {
    const { R, S } = Bed;
    const y = this.top;
    const wide = Bed.wide(y);
    const p = this.geo.attributes.position as BufferAttribute;
    const uv = this.geo.attributes.uv as BufferAttribute;
    for (let i = 0; i <= R; i++) {
      const f = i / R;
      for (let j = 0; j <= S; j++) {
        const a = (j / S) * Math.PI * 2;
        const q = i * (S + 1) + j;
        const mound = 0.16 * this.n ** 0.4 * (1 - f * f) + 0.012 * Math.sin(a * 5 + f * 9) * f * (1 - f);
        p.setXYZ(q, Math.cos(a) * f * wide, y + mound + this.dents[q] * (1 - f ** 6), Math.sin(a) * f * wide);
        const b = a - this.swirl[i];
        uv.setXY(q, 0.5 + 0.48 * f * Math.cos(b), 0.5 + 0.48 * f * Math.sin(b));
      }
    }
    p.needsUpdate = uv.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}
/**
 * A pestle of bronze, as high as a man's chest: its foot at the origin, leaning toward its holder, who is on its
 * own -X side. `HOLD`: where along it the two hands are.
 */
export function pestleModel(): Group {
  const g = new Group();
  const bronze = new MeshStandardMaterial({ color: 0xb6834a, metalness: 1, roughness: 0.34, envMapIntensity: 1.6 });
  g.add(new Mesh(new LatheGeometry([[0, 0], [0.13, 0.02], [0.17, 0.12], [0.15, 0.45], [0.055, 0.7], [0.045, 2], [0.06, 2.1], [0, 2.12]].map(([r, h]) => new Vector2(r, h)), 20), bronze));
  return decor(g);
}
export const HOLD = { right: 1.75, left: 1.3 };
/** And yours: higher, as you stand over it. */
export const OWN_HOLD = { right: 1.98, left: 1.62 };
/** The pestle over the mortar: `up` 0 down on what is ground .. 1 raised; `from`: the way from the mortar to its holder. */
export function pestleAt(g: Object3D, mortar: Vector3, from: Vector3, up: number, lean = 0.2): void {
  g.position.copy(mortar).addScaledVector(from, 0.02 + 0.06 * up);
  g.position.y += 0.5 + 0.42 * up;
  g.rotation.set(0, Math.atan2(from.z, -from.x), lean, 'YXZ');
}

let built: AvtinasRoom | null = null;
export const avtinasRoom = (): AvtinasRoom | null => built;

/** `stone`: the marble of the ledge and the tables; `wood`: cedar. `at`: the middle of the floor; the door is to the north. */
export function buildAvtinas(at: Vector3, stone: Material, wood: Material): AvtinasRoom {
  const group = new Group();
  const small = new Group();
  group.position.copy(at);
  group.add(small);
  small.name = 'avtinas:small';
  const bronze = new MeshStandardMaterial({ color: 0xb6834a, metalness: 1, roughness: 0.34, envMapIntensity: 1.6, side: DoubleSide });
  const silver = new MeshStandardMaterial({ color: 0xd9dde2, metalness: 1, roughness: 0.28, side: DoubleSide });
  const gold = new MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.3, side: DoubleSide });
  const put = <T extends Object3D>(o: T, x: number, y: number, z: number, into: Object3D = group): T => {
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    into.add(o);
    return o;
  };
  const lathe = (pts: [number, number][], n = 40) => new LatheGeometry(pts.map(([r, h]) => new Vector2(r, h)), n);
  /** A lid that turns on a hinge at its back (+X), `r` from the middle and `h` up. */
  const hinged = (m: Mesh, r: number, h: number) => {
    const g = new Group();
    g.name = 'lid';
    g.position.set(r, h, 0);
    m.position.set(-r, -h, 0);
    g.add(m);
    return g;
  };
  /** A board or a block, its picture as large on every side of it. */
  const block = (w: number, h: number, d: number, tile = 3) => {
    const g = new BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const [a, b] = Math.abs(n.getX(i)) > 0.5 ? [d, h] : Math.abs(n.getY(i)) > 0.5 ? [w, d] : [w, h];
      uv.setXY(i, (uv.getX(i) * a) / tile, (uv.getY(i) * b) / tile);
    }
    return g;
  };

  // ---------- the spices along the south wall, from the right (west) in the order of the baraita: the store above,
  // and before it, lower, what was weighed ----------
  const bins: AvtinasRoom['bins'] = [];
  const vessels: Vessel[] = [];
  const LEDGE = 1.7;
  const EDGE = 4.4; // the front of the ledge
  const BIN = { z0: 5.45, z1: 6.5, front: 2.3, back: 2.95 };
  put(new Mesh(block(13, 0.14, 1.12), stone), 0, LEDGE - 0.07, EDGE + 0.53);
  put(new Mesh(block(13, LEDGE - 0.14, 0.95), stone), 0, (LEDGE - 0.14) / 2, EDGE + 0.62);
  const W1 = 13 / SPICES.length;
  put(new Mesh(block(13, BIN.front, 0.07, 2), wood), 0, BIN.front / 2, BIN.z0);
  put(new Mesh(block(13, 0.06, 0.16, 2), wood), 0, BIN.front + 0.03, BIN.z0);
  put(new Mesh(block(13, 0.7, 0.06, 2), wood), 0, BIN.back, BIN.z1 - 0.03);
  for (let i = 0; i <= SPICES.length; i++) {
    // the boards between them, higher at the back
    const g = block(0.07, 1.1, BIN.z1 - BIN.z0, 2);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) if (p.getY(v) > 0) p.setY(v, p.getZ(v) < 0 ? 0.55 : 1.15);
    g.computeVertexNormals();
    put(new Mesh(g, wood), Math.max(-6.46, Math.min(6.46, -6.5 + i * W1)), BIN.front - 0.5, (BIN.z0 + BIN.z1) / 2);
  }
  const names: { x: number; text: string }[] = [];
  SPICES.forEach((s, i) => {
    const cx = -6.5 + (i + 0.5) * W1;
    const zc = (BIN.z0 + BIN.z1) / 2;
    const box = decor(new Group());
    put(box, cx, BIN.front + 0.1, zc, small);
    const heap = new Heap(s, 0.5, i + 1, { w: W1 - 0.08, d: BIN.z1 - BIN.z0 - 0.08, rise: 0.42 });
    box.add(heap);
    // its scoop stands in it, the handle toward you
    const scoop = scoopModel(bronze);
    scoop.position.set(cx + 0.3, BIN.front + 0.12, zc + 0.1);
    scoop.rotation.set(-0.75, 0.12 * (i % 3) - 0.1, 0, 'YXZ');
    small.add(scoop);
    bins.push({ box, heap, scoop, at: new Vector3(cx, BIN.front + 0.12, zc - 0.1) });
    const v = decor(new Vessel(s, 0.5 * Math.cbrt(s.maneh / 70), bronze, i + 41));
    put(v, cx, LEDGE, EDGE + 0.53, small);
    vessels.push(v);
    names.push({ x: cx, text: s.he });
  });
  {
    // the names, painted along the ledge
    const W = 12.8;
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 64;
    const k = c.getContext('2d')!;
    k.fillStyle = '#5a2a18';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.direction = 'rtl';
    k.font = '44px "Frank Ruhl Libre", "David", serif';
    for (const n of names) {
      const room = (W1 / W) * c.width - 14;
      k.fillText(n.text, ((W / 2 - n.x) / W) * c.width, 32, room);
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    const strip = decor(new Mesh(new PlaneGeometry(W, W / 32), new MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9 })));
    strip.rotation.y = Math.PI;
    put(strip, 0, 1.3, EDGE + 0.14, small);
    strip.castShadow = false;
  }

  // ---------- the balance ----------
  const POST = 4.1;
  const ARM = 1.7;
  const DROP = 2.3;
  const [BX, SZ] = [-1.6, -1.5];
  put(new Mesh(lathe([[0, 0], [0.62, 0], [0.62, 0.12], [0.3, 0.24], [0.12, 0.5], [0.085, 1], [0.08, POST - 0.3], [0.13, POST - 0.2], [0.05, POST + 0.12], [0, POST + 0.16]]), bronze), BX, 0, SZ);
  const beam = new Group();
  const arm = new Mesh(new CylinderGeometry(0.05, 0.05, ARM * 2, 12), bronze);
  arm.rotation.z = Math.PI / 2;
  const hub = new Mesh(new CylinderGeometry(0.13, 0.13, 0.2, 20), bronze);
  hub.rotation.x = Math.PI / 2;
  const tongue = new Mesh(new ConeGeometry(0.04, 0.5, 8), bronze);
  tongue.position.y = 0.3;
  beam.add(arm, hub, tongue);
  for (const s of [-1, 1]) {
    const ring = new Mesh(new TorusGeometry(0.08, 0.022, 8, 16), bronze);
    ring.position.set(s * ARM, -0.08, 0);
    beam.add(ring);
  }
  decor(beam);
  put(beam, BX, POST, SZ + 0.14);
  const pan = () => {
    const g = new Group();
    const R = 0.74;
    const dish = new Mesh(lathe([[0, 0], [R * 0.6, 0.02], [R, 0.16], [R + 0.03, 0.18], [R - 0.02, 0.17], [R * 0.58, 0.05], [0, 0.03]]), bronze);
    dish.position.y = -DROP;
    g.add(dish);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const foot = new Vector3(Math.cos(a) * R, -DROP + 0.17, Math.sin(a) * R);
      const top = new Vector3(0, -0.14, 0);
      const d = top.clone().sub(foot);
      const chain = new Mesh(new CylinderGeometry(0.014, 0.014, d.length(), 5), bronze);
      chain.position.copy(foot).addScaledVector(d, 0.5);
      chain.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
      g.add(chain);
    }
    // what lies on it is measured from the dish
    const load = new Group();
    load.name = 'load';
    load.position.y = -DROP + 0.05;
    g.add(load);
    return decor(g);
  };
  const west = put(pan(), BX - ARM, POST, SZ + 0.14);
  const east = put(pan(), BX + ARM, POST, SZ + 0.14);
  const tilt = (a: number) => {
    beam.rotation.z = a;
    for (const [p, s] of [[west, -1], [east, 1]] as const) p.position.set(BX + s * ARM * Math.cos(a), POST + s * ARM * Math.sin(a), SZ + 0.14);
  };

  // ---------- the stones, on a bench along the west wall ----------
  const BENCH = 1.5;
  const [BZ, BL] = [-1.2, 4.1];
  put(new Mesh(block(1, 0.16, BL), stone), -5.96, BENCH - 0.08, BZ);
  for (const s of [-1, 1]) put(new Mesh(block(0.8, BENCH - 0.16, 0.24), stone), -5.96, (BENCH - 0.16) / 2, BZ + s * (BL / 2 - 0.4));
  const lime = new MeshStandardMaterial({ color: 0xcfc0a2, roughness: 0.95 });
  const letter = new Map<number, MeshStandardMaterial>();
  const face = (m: number) => {
    const has = letter.get(m);
    if (has) return has;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const k = c.getContext('2d')!;
    k.fillStyle = '#3a2416';
    k.font = 'bold 104px "Frank Ruhl Libre", "David", serif';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.fillText(LETTER[m], 64, 70);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    const mat = new MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
    letter.set(m, mat);
    return mat;
  };
  const stones: AvtinasRoom['stones'] = [];
  const GAP = 0.09;
  const round = (m: number) => 0.098 * Math.cbrt(m) + 0.02;
  // (all of them stand on it, from the largest in the north)
  let sz = BZ - (STONES.reduce((a, m) => a + 2 * round(m) + GAP, -GAP)) / 2;
  for (const m of STONES) {
    const r = round(m);
    const g = new Group();
    // a dome with a flat top, as the stone weights of Yerushalayim were cut; its letter on the top and before
    g.add(new Mesh(lathe([[0, 0], [r * 0.72, 0], [r, r * 0.5], [r * 0.93, r * 0.95], [r * 0.62, r * 1.25], [0, r * 1.25]], 28), lime));
    const top = new Mesh(new PlaneGeometry(r * 1.1, r * 1.1), face(m));
    top.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    top.position.y = r * 1.25 + 0.004;
    const front = new Mesh(new PlaneGeometry(r * 0.95, r * 0.95), face(m));
    front.rotation.set(0, Math.PI / 2, 0);
    front.position.set(r * 1.02, r * 0.62, 0);
    g.add(top, front);
    decor(g);
    top.castShadow = front.castShadow = false;
    sz += r;
    put(g, -5.92, BENCH, sz, small);
    stones.push({ maneh: m, model: g, home: g.position.clone() });
    sz += r + GAP;
  }

  // ---------- the megillah of the spices, on a stand ----------
  const stand = new Group();
  const post = new Mesh(new CylinderGeometry(0.06, 0.09, 1.9, 12), bronze);
  post.position.y = 0.95;
  const foot = new Mesh(new CylinderGeometry(0.4, 0.45, 0.1, 20), bronze);
  foot.position.y = 0.05;
  stand.add(post, foot);
  const board = new Group();
  board.position.y = 2.75;
  board.rotation.x = -0.12;
  board.scale.setScalar(1.5);
  const back = new Mesh(new BoxGeometry(1.75, 1.45, 0.05), bronze);
  back.position.z = -0.04;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 800;
  const ink = new CanvasTexture(canvas);
  ink.colorSpace = SRGBColorSpace;
  ink.anisotropy = 8;
  const sheet = new Mesh(new PlaneGeometry(1.6, 1.25), new MeshStandardMaterial({ map: ink, roughness: 0.95 }));
  board.add(back, sheet);
  for (const s of [-1, 1]) {
    const roll = new Mesh(new CylinderGeometry(0.055, 0.055, 1.5, 14), new MeshStandardMaterial({ color: 0xe0cfa4, roughness: 0.95 }));
    roll.position.set(s * 0.82, 0, 0.02);
    board.add(roll);
  }
  stand.add(board);
  put(decor(stand), -3.95, 0, -5.95, group);
  stand.rotation.y = 0.3; // by the north wall, toward one who stands at the balance
  const draw: AvtinasRoom['scroll']['draw'] = (lines, title, rtl) => {
    const k = canvas.getContext('2d')!;
    const [W, H] = [canvas.width, canvas.height];
    k.fillStyle = '#ead9b2';
    k.fillRect(0, 0, W, H);
    k.direction = rtl ? 'rtl' : 'ltr';
    k.fillStyle = '#2c1a0e';
    k.textBaseline = 'middle';
    k.textAlign = 'center';
    k.font = 'bold 60px "Frank Ruhl Libre", "David", serif';
    k.fillText(title, W / 2, 50);
    const step = (H - 100) / lines.length;
    const [a, z] = rtl ? [W - 70, 90] : [70, W - 90];
    lines.forEach((l, i) => {
      const y = 100 + step * (i + 0.5);
      k.globalAlpha = l.done ? 0.45 : 1;
      k.font = `${Math.min(52, step * 0.86)}px "Frank Ruhl Libre", "David", serif`;
      k.textAlign = rtl ? 'right' : 'left';
      k.fillText(l.text, a, y);
      k.textAlign = rtl ? 'left' : 'right';
      k.fillText(l.amount, z, y);
      k.globalAlpha = 1;
      if (l.done) {
        k.strokeStyle = '#2f6b2a';
        k.lineWidth = 7;
        k.beginPath();
        const tx = rtl ? 45 : W - 50;
        k.moveTo(tx - 16, y);
        k.lineTo(tx - 4, y + 14);
        k.lineTo(tx + 18, y - 16);
        k.stroke();
      }
    });
    ink.needsUpdate = true;
  };
  draw(SPICES.map((s) => ({ text: s.he, amount: `${s.maneh} מנה, ${today(s.maneh).he}`, done: false })), 'סממני הקטורת', true);

  // ---------- the table along the east wall: borit karshina, wine, a basin to soak in, and what goes in unweighed ----------
  const TABLE = 1.5;
  for (const [x0, z, w, l] of [[5.6, -0.65, 1.7, 3.1], [5.8, 3.45, 1.4, 1.6]]) {
    put(new Mesh(block(w, 0.16, l), stone), x0, TABLE - 0.08, z);
    for (const s of [-1, 1]) put(new Mesh(block(w - 0.3, TABLE - 0.16, 0.24), stone), x0, (TABLE - 0.16) / 2, z + s * (l / 2 - 0.25));
  }
  const vessel = (r: number, h: number, metal: Material, x: number, z: number, inside?: { color: number; k?: number }) => {
    const g = new Group();
    g.add(new Mesh(bowl(r, h, 0.018), metal));
    if (inside) {
      const f = new Mesh(new SphereGeometry(r * 0.88, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), powder([inside.color], 0.5, 0.22));
      f.scale.y = 0.35;
      f.position.y = h * 0.78;
      f.name = 'inside';
      g.add(f);
    }
    return put(decor(g), x, TABLE, z, small);
  };
  const borit = vessel(0.3, 0.26, bronze, 5.25, -1.72, { color: 0xb9b49a });
  const salt = vessel(0.16, 0.14, silver, 5.4, 2.9, { color: 0xf4f2ea });
  const kippah = vessel(0.11, 0.1, silver, 5.38, 3.27, { color: 0xc9a83a });
  // the plant that makes the smoke rise: in a closed box
  const smoke = new Group();
  smoke.add(new Mesh(lathe([[0, 0], [0.13, 0], [0.14, 0.04], [0.14, 0.17], [0, 0.17]]), gold));
  const lid = hinged(new Mesh(lathe([[0.15, 0.17], [0.15, 0.2], [0.06, 0.25], [0.02, 0.27], [0.035, 0.31], [0, 0.34]]), gold), 0.15, 0.17);
  smoke.add(lid);
  put(decor(smoke), 5.8, TABLE, 2.97, small);
  const carry = Object.assign(new Group(), { load: new Mesh(new SphereGeometry(0.36, 26, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), mixedPowder()) });
  carry.load.position.y = 0.23;
  carry.load.visible = false;
  carry.add(new Mesh(bowl(0.42, 0.3, 0.022), bronze), carry.load);
  put(decor(carry), 5.85, TABLE, 3.75, small);
  const jug = new Group();
  jug.add(new Mesh(lathe([[0, 0], [0.12, 0], [0.13, 0.03], [0.21, 0.2], [0.2, 0.34], [0.09, 0.5], [0.08, 0.58], [0.12, 0.66], [0.1, 0.66], [0.06, 0.57], [0, 0.5]]), bronze));
  const ear = new Mesh(new TorusGeometry(0.15, 0.024, 10, 22, Math.PI * 1.1), bronze);
  ear.position.set(0, 0.42, 0.13);
  ear.rotation.set(0, -Math.PI / 2, 0);
  ear.rotateZ(-Math.PI * 0.55);
  jug.add(ear);
  jug.scale.setScalar(1.15);
  put(decor(jug), 5.35, TABLE, 0.42, small);
  // the rest of the 21 kabin of wine, in jars on the floor
  for (const [jx, jz] of [[6.05, 1.25], [6.05, 2]]) {
    put(new Mesh(lathe([[0, 0], [0.18, 0], [0.36, 0.45], [0.37, 0.85], [0.16, 1.2], [0.14, 1.35], [0.2, 1.42], [0.13, 1.4], [0, 1.38]], 28), bronze), jx, 0, jz);
  }
  const soak: AvtinasRoom['soak'] = Object.assign(new Vessel(SPICES[1], 0.62, bronze, 3, 0.62, 0.5, 0.13), {
    wine: new Mesh(new CylinderGeometry(0.575, 0.5, 0.02, 40), new MeshStandardMaterial({ color: 0x6e0e20, roughness: 0.1, transparent: true, opacity: 0.8 })),
  });
  soak.add(soak.wine);
  soak.heap.visible = soak.wine.visible = false;
  put(decor(soak), 5.3, TABLE, -0.65, small);
  soak.wine.castShadow = false;

  // ---------- the mortar of bronze (Arachin 10b) ----------
  const mortar = { at: new Vector3(1.3, 0, 2.2), rim: 1.05, floor: 0.34, r: 0.72 };
  put(new Mesh(lathe([[0, 0], [0.62, 0], [0.66, 0.1], [0.5, 0.2], [0.6, 0.36], [0.82, 0.95], [0.9, 1.05], [0.78, 1.05], [0.7, 0.9], [0.5, 0.42], [0, 0.34]]), bronze), mortar.at.x, 0, mortar.at.z);
  const mortarFill = put(decor(new Mesh(new SphereGeometry(0.66, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), mixedPowder())), mortar.at.x, 0.6, mortar.at.z, small);
  mortarFill.scale.y = 0.2;

  // ---------- the great basin, to mix all of it ----------
  const mix = { at: new Vector3(3.7, 0, 2.2), r: 0.98, rim: 0.95, bed: new Bed(), scoop: scoopModel(bronze), paddle: paddleModel() };
  put(new Mesh(lathe([[0, 0], [0.55, 0], [0.58, 0.06], [0.42, 0.14], [0.8, 0.45], [0.98, 0.95], [1.04, 0.98], [0.94, 0.95], [0.75, 0.48], [0.3, 0.24], [0, 0.22]], 48), bronze), mix.at.x, 0, mix.at.z);
  put(mix.bed, mix.at.x, 0, mix.at.z, small);
  // (its scoop leans on its rim)
  put(mix.scoop, mix.at.x - 0.62, 0.78, mix.at.z + 0.45, small);
  mix.scoop.rotation.set(-0.5, -0.35, 0, 'YXZ');

  // the paddle leans on the east wall
  put(mix.paddle, 5.6, 0.06, 2.5, small);
  mix.paddle.rotation.z = -0.32;

  // ---------- the finished ketoret, by the door ----------
  put(new Mesh(new BoxGeometry(1.5, 0.35, 2.7), stone), 5.7, 0.175, -4.95);
  const jar = (r: number, h: number, metal: Material, z: number) => {
    const g = new Group();
    g.add(new Mesh(lathe([[0, 0], [r * 0.7, 0], [r * 0.74, h * 0.05], [r, h * 0.45], [r * 0.95, h * 0.8], [r * 0.8, h], [r * 0.76, h], [r * 0.9, h * 0.78], [0, h * 0.7]]), metal));
    const cover = hinged(new Mesh(lathe([[r * 0.84, h], [r * 0.84, h * 1.03], [r * 0.4, h * 1.12], [r * 0.08, h * 1.16], [r * 0.12, h * 1.24], [0, h * 1.27]]), metal), r * 0.84, h);
    g.add(cover);
    return put(decor(g), 5.7, 0.35, z, small);
  };
  const store = { year: jar(0.66, 1.35, silver, -4.55), kippur: jar(0.3, 0.6, gold, -5.8) };

  built = {
    group, small, at: at.clone(), bins, vessels, scale: { tilt, west, east, pans: { west: new Vector3(BX - ARM, POST - DROP, SZ + 0.14), east: new Vector3(BX + ARM, POST - DROP, SZ + 0.14) } }, stones, scroll: { draw, model: stand }, borit, jug, soak, salt, kippah, smoke,
    mortar, mortarFill, mix, bowl: carry, store,
    solid: {
      round: [[mortar.at.x, mortar.at.z, 0.9], [mix.at.x, mix.at.z, 1.04], [BX, SZ, 0.62], [BX - ARM, SZ + 0.14, 0.78], [BX + ARM, SZ + 0.14, 0.78], [6.05, 1.25, 0.4], [6.05, 2, 0.4]],
      box: [[-7, 7, EDGE, 7], [-7, -5.46, BZ - BL / 2, BZ + BL / 2], [4.75, 7, -2.2, 0.9], [5.1, 7, 2.65, 4.25], [4.95, 7, -6.5, -3.6], [-6.3, -5.1, -5, -3.8]],
    },
  };
  return built;
}
