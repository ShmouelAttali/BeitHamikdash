import {
  BoxGeometry, BufferAttribute, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
  type BufferGeometry, type Material, type Object3D,
} from 'three';
import { bowl, Heap, mixedPowder, powder, Sack, SPICES, today, unmixed, Vessel, type Spice } from './spices';

/**
 * Inside Beit Avtinas, where the ketoret was made. The recipe is Keritot 6a and the Rambam, Klei HaMikdash 2:1-5:
 * eleven spices by weight, 368 maneh in all, and with them, without weight, salt of Sedom (a quarter kav), kippat
 * haYarden and the plant that makes the smoke rise. The spices themselves: spices.ts.
 *
 *  - Along the south wall, on a low step, eleven open sacks. Everything here is as large as what it holds: 70 maneh,
 *    about 30 kg, are a sack of some 60 litres that two carry; all of it, 156 kg, fills the great basin.
 *  - By the west wall the trough in which the tziporen is rubbed and soaked, with the borit and the wine beside it, near
 *    its own sack; and the megillah, seen by him who comes in and by him who weighs.
 *  - In the middle the balance: he who weighs stands before it, by the bench of the stones, and sees both pans. What was weighed
 *    waits in bowls on the table behind it.
 *  - East of it the mortar, close by the great basin into which it is poured out; then the vessels of the finished
 *    ketoret, by the door.
 *  - Every vessel in which the ketoret is made is of metal: ketoret made in a vessel of chol is unfit (Rambam 2:6), and
 *    klei sharet are made of metal only (Beit HaBechirah 1:18). The mortar is of bronze ("there was a mortar in the
 *    Mikdash, of bronze, from the days of Moshe": Arachin 10b).
 *  - The plant of the smoke stays in a closed box: it was the family's secret (Yoma 38a).
 *
 * ASSUMPTIONS: the order in the room, the sacks, the balance and its stone weights (their shape and
 * which there were), the names written on the wall.
 */
/** Half the room, from wall to wall. */
export const HALF = { x: 8.5, z: 7.5 };
export const BORIT = 0xc9c3a6;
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

/** A little heap of powder, `r` wide and `h` high, not smooth. */
export function mound(r: number, h: number, seed: number): BufferGeometry {
  const g = new SphereGeometry(1, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const n = Math.sin(x * 5.1 + seed) * Math.cos(z * 4.3 + seed * 2) + 0.5 * Math.sin(x * 11 + z * 9 + seed * 3) + 0.3 * Math.sin(z * 19 - x * 13);
    p.setXYZ(i, x * r, h * (y ** 1.25 + 0.11 * n * y), z * r);
  }
  g.computeVertexNormals();
  return g;
}

export interface AvtinasRoom {
  group: Group;
  /** Everything that is too small to see from far away. */
  small: Group;
  /** The middle of the floor. */
  at: Vector3;
  /** The store of each spice, as it came: open sacks on the step along the south wall. */
  sacks: Sack[];
  /** The bowls for what was weighed of each, on the table behind the balance. */
  vessels: Vessel[];
  scale: {
    /** 0 level; positive: the west pan (the stones') is down. */
    tilt(a: number): void;
    west: Group;
    east: Group;
    /** The pan of the spices is tipped by `a` toward the stand beside it (+X). */
    tip(a: number): void;
    /** The dish of that pan, and how wide it is. */
    dish: Group;
    r: number;
    /** The top of the stand, for the bowl that what was weighed runs into. */
    stand: Vector3;
    /** Where the two pans hang, over the floor. */
    pans: { west: Vector3; east: Vector3 };
  };
  stones: { maneh: number; model: Group; home: Vector3 }[];
  scroll: { draw(lines: { text: string; amount: string; done: boolean }[], title: string, rtl: boolean): void; model: Object3D };
  /** Vessels on the table: each one's heap or liquid is `inside`. */
  borit: Group;
  /** The wine of Kafrisin, in three jugs. */
  jugs: Group[];
  /** The trough of the tziporen: `dust`: the borit that was poured on it. */
  trough: Group & { heap: Heap; wine: Mesh; dust: Dust; rim: number; face: number };
  salt: Group;
  kippah: Group;
  smoke: Group;
  /** It can be lifted (`model`: its foot at the origin). `inside`: how wide it is at a height. */
  mortar: { at: Vector3; rim: number; floor: number; r: number; model: Group; inside: (y: number) => number };
  mortarFill: Mesh;
  mix: { at: Vector3; r: number; rim: number; bed: Bed; paddles: Group[] };
  /** An empty bowl, to carry the ketoret in. */
  bowl: Group & { load: Mesh };
  /** Where the finished ketoret is kept: for the days of the year, and for Yom Kippur. */
  store: { year: Jar; kippur: Jar };
  /** Where the kaf stands, beside them (scenario/sources.ts). */
  kafAt: Vector3;
  /** What one can't walk through: circles, and boxes (x0, x1, z0, z1), from the middle of the floor. */
  solid: { round: [number, number, number][]; box: [number, number, number, number][] };
}

/** A jar of the finished ketoret: open, with what is in it seen; its lid lies beside it or on it. */
export class Jar extends Group {
  readonly lid: Mesh;
  private fillOf: Mesh;
  /** Where its lid lies while it is open (in the measures of what the jar stands in). */
  readonly aside = new Vector3();
  constructor(readonly r: number, readonly h: number, metal: Material) {
    super();
    const line = (pts: [number, number][]) => pts.map(([a, b]) => new Vector2(a * r, b * h));
    this.add(new Mesh(new LatheGeometry(line([[0, 0], [0.7, 0], [0.74, 0.05], [1, 0.45], [0.95, 0.8], [0.84, 0.96], [0.87, 1], [0.82, 1], [0.79, 0.96], [0.9, 0.79], [0.94, 0.45], [0.68, 0.08], [0, 0.06]]), 48), metal));
    this.lid = new Mesh(new LatheGeometry([[0.9 * r, 0], [0.92 * r, 0.025], [0.5 * r, 0.12 * r + 0.02], [0.1 * r, 0.2 * r], [0.14 * r, 0.3 * r], [0.07 * r, 0.36 * r], [0, 0.37 * r]].map(([a, b]) => new Vector2(a, b)), 48), metal);
    this.fillOf = new Mesh(mound(1, 0.13, 5), mixedPowder());
    this.add(this.fillOf);
    this.level(0);
  }
  /** How wide it is inside at the height `y` (of its own height). */
  private wide(y: number): number {
    return this.r * (y < 0.45 ? 0.68 + (0.26 * (y - 0.08)) / 0.37 : y < 0.79 ? 0.94 - (0.04 * (y - 0.45)) / 0.34 : 0.9 - (0.11 * (y - 0.79)) / 0.17);
  }
  private k = 0;
  /** How full it is, 0..1. */
  get full(): number {
    return this.k;
  }
  level(k: number): void {
    this.k = k;
    this.fillOf.visible = k > 0.004;
    const y = 0.08 + 0.76 * k;
    const w = this.wide(y) * 0.99;
    this.fillOf.position.y = y * this.h;
    this.fillOf.scale.set(w, this.r * 0.9, w);
  }
  /** The height of what is in it. */
  get top(): number {
    return (0.08 + 0.76 * this.k) * this.h + 0.05;
  }
  close(on: boolean): void {
    if (this.parent && this.lid.parent !== this.parent) this.parent.add(this.lid);
    this.lid.quaternion.identity();
    this.lid.position.copy(on ? this.position.clone().setY(this.position.y + this.h) : this.aside);
  }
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
  private piles = unmixed([SPICES[0]]);
  /** How far it is mixed: the heaps in it sink away. */
  private evened = 0;
  static R = 38;
  static S = 120;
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
    this.rough = new Mesh(this.geo, this.piles.mat);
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
  static wide(y: number): number {
    return y < 0.55 ? 0.5 + ((y - 0.25) / 0.3) * 0.7 : 1.2 + ((y - 0.55) / 0.6) * 0.24;
  }
  /** The height of its face, over the floor. */
  get top(): number {
    return 0.28 + 0.72 * this.n ** 0.6;
  }
  put(what: Spice[], n: number): void {
    this.visible = n > 0.002;
    this.n = n;
    if (what.length) this.rough.material = (this.piles = unmixed(what)).mat;
    this.draw();
  }
  blend(k: number): void {
    const m = this.even.material as MeshStandardMaterial;
    this.even.visible = k > 0;
    this.rough.visible = k < 1;
    m.opacity = k;
    m.transparent = k < 1;
    this.evened = k;
    this.draw();
  }
  smooth(): void {
    this.dents.fill(0);
    this.swirl.fill(0);
    this.draw();
  }
  /** The paddles at (x, z) from the middle; all of it goes slowly round by `turn` (rad) since the last time. */
  stir(at: { x: number; z: number }[], turn: number, dt: number): void {
    const { R, S } = Bed;
    const wide = Bed.wide(this.top) - 0.01;
    const [fast, slow] = [1 - Math.exp(-dt * 7), 1 - Math.exp(-dt * 0.45)];
    for (let i = 0; i <= R; i++) {
      const f = i / R;
      this.swirl[i] += turn * (0.35 + 0.65 * Math.exp(-(((f - 0.45) / 0.3) ** 2)));
      for (let j = 0; j <= S; j++) {
        const a = (j / S) * Math.PI * 2;
        const q = i * (S + 1) + j;
        const [x, z] = [Math.cos(a) * f * wide, Math.sin(a) * f * wide];
        // a furrow with soft sides under each blade, and what it pushes up round it
        let goal = 0;
        for (const p of at) {
          const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
          goal += 0.06 * Math.exp(-d2 / 0.13) - 0.17 * Math.exp(-d2 / 0.035);
        }
        this.dents[q] += (goal - this.dents[q]) * (Math.abs(goal) > Math.abs(this.dents[q]) ? fast : slow);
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
        const mound = 0.2 * this.n ** 0.4 * (1 - f * f) + 0.012 * Math.sin(a * 5 + f * 9) * f * (1 - f);
        const b = a - this.swirl[i];
        const [u, v] = [0.5 + 0.48 * f * Math.cos(b), 0.5 + 0.48 * f * Math.sin(b)];
        const heap = 0.3 * Math.cbrt(this.n) * (1 - this.evened) * (this.piles.high(u, v) - 0.5) * (1 - f ** 8);
        p.setXYZ(q, Math.cos(a) * f * wide, y + mound + heap + this.dents[q] * (1 - f ** 6), Math.sin(a) * f * wide);
        uv.setXY(q, u, v);
      }
    }
    p.needsUpdate = uv.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}
/** Borit strewn on what lies in a round vessel: thick or thin or gone from place to place, so that what is under it shows through. */
export class Dust extends Mesh {
  static R = 20;
  static S = 52;
  private thick: Float32Array;
  private way: Float32Array;
  private last = 1;
  constructor(private wide: number, private low: number, private rise: number, mat: Material) {
    const { R, S } = Dust;
    const g = new PlaneGeometry(1, 1, S, R);
    const ix = g.index!; // (laid out as a disc it is seen from above)
    for (let i = 0; i < ix.count; i += 3) {
      const q = ix.getX(i);
      ix.setX(i, ix.getX(i + 1));
      ix.setX(i + 1, q);
    }
    super(g, mat);
    this.thick = new Float32Array((R + 1) * (S + 1));
    this.way = this.thick.slice();
    this.each((q, x, z) => (this.way[q] = 0.5 * Math.sin(x * 23 + 4 * Math.sin(z * 17)) + 0.5 * Math.sin(z * 29 + 3 * Math.sin(x * 21) + 1)));
    this.draw();
  }
  private each(f: (q: number, x: number, z: number, far: number) => void): void {
    const { R, S } = Dust;
    for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) {
      const a = (j / S) * Math.PI * 2;
      f(i * (S + 1) + j, Math.cos(a) * (i / R) * this.wide, Math.sin(a) * (i / R) * this.wide, i / R);
    }
  }
  /** `x` (0..1) of it is poured, falling at (px, pz): it spreads from there. */
  pour(x: number, px: number, pz: number): void {
    this.last = 1;
    this.each((q, vx, vz) => (this.thick[q] = Math.max(0, Math.min(1, 2.2 * (1.5 * Math.sqrt(x) - Math.hypot(vx - px, vz - pz) / this.wide) + 0.35 * this.way[q] - 0.1))));
    this.draw();
  }
  /** A palm goes over it at `p` for `dt`. */
  rub(p: Vector3, dt: number): void {
    this.each((q, x, z) => (this.thick[q] *= Math.exp(-dt * 5.5 * (1 + 0.6 * this.way[q]) * Math.exp(-(((x - p.x) ** 2 + (z - p.z) ** 2) / 0.022)))));
    this.draw();
  }
  /** What is left of it falls among them, 1 .. 0. */
  fade(k: number): void {
    this.last = k;
  }
  private draw(): void {
    const p = this.geometry.attributes.position as BufferAttribute;
    const uv = this.geometry.attributes.uv as BufferAttribute;
    this.each((q, x, z, far) => {
      const t = this.thick[q] - (1 - this.last);
      p.setXYZ(q, x, this.low + this.rise * Math.sqrt(1 - far * far) - 0.05 + 0.13 * t + 0.016 * this.way[q] * t, z);
      uv.setXY(q, 0.5 + x, 0.5 + z);
    });
    p.needsUpdate = uv.needsUpdate = true;
    this.geometry.computeVertexNormals();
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
/** Is this place taken by a vessel or a table of Beit Avtinas (in the measures of the world)? */
export function amongVessels(x: number, z: number): boolean {
  if (!built) return false;
  const [a, b] = [x - built.at.x, z - built.at.z];
  return built.solid.round.some(([u, v, r]) => Math.hypot(a - u, b - v) < r) || built.solid.box.some(([x0, x1, z0, z1]) => a > x0 && a < x1 && b > z0 && b < z1);
}

/** `stone`: the marble of the step and the tables. `at`: the middle of the floor; the door is to the north. */
export function buildAvtinas(at: Vector3, stone: Material): AvtinasRoom {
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

  const [HX, HZ] = [HALF.x, HALF.z];

  // ---------- the sacks along the south wall, on a low step; the largest in the middle, nearest to the balance ----------
  const STEP = 0.35;
  put(new Mesh(block(HX * 2, STEP, 1.2), stone), 0, STEP / 2, HZ - 0.6);
  const W1 = (HX * 2) / SPICES.length;
  const ROW = ['mor', 'ketziah', 'tziporen', 'tzori', 'chelbenah', 'levonah', 'nerd', 'karkom', 'kosht', 'kilufah', 'kinamon'];
  const names: { x: number; text: string }[] = [];
  const sacks = SPICES.map((s, i) => {
    const x = -HX + (ROW.indexOf(s.id) + 0.5) * W1;
    const k = Math.cbrt(s.maneh / 70);
    names.push({ x, text: s.he });
    return put(new Sack(s, 0.42 * k, 1.02 * k, i + 1), x, STEP, HZ - 0.68, small);
  });
  {
    // the names, painted on the wall over them
    const W = HX * 2 - 0.2;
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 64;
    const k = c.getContext('2d')!;
    k.fillStyle = '#5a2a18';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.direction = 'rtl';
    k.font = '46px "Frank Ruhl Libre", "David", serif';
    for (const n of names) k.fillText(n.text, ((W / 2 - n.x) / W) * c.width, 32, (W1 / W) * c.width - 14);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    // a band of light plaster under them
    const band = decor(new Mesh(block(HX * 2, 0.62, 0.02), new MeshStandardMaterial({ color: 0xcdbf9f, roughness: 0.95 })));
    put(band, 0, 2.05, HZ - 0.02, small);
    const strip = decor(new Mesh(new PlaneGeometry(W, W / 32), new MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9 })));
    strip.rotation.y = Math.PI;
    put(strip, 0, 2.05, HZ - 0.036, small);
    strip.castShadow = band.castShadow = false;
  }

  // ---------- what was weighed, in bowls on the table behind the balance: the large ones toward it, the others behind them, higher ----------
  const TABLE = 1.5;
  const vessels: Vessel[] = [];
  put(new Mesh(block(5.4, 0.16, 2), stone), -0.1, TABLE - 0.08, -2.5);
  put(new Mesh(block(5.4, 0.22, 0.62), stone), -0.1, TABLE + 0.11, -3.19);
  for (const e of [-1, 1]) put(new Mesh(block(0.26, TABLE - 0.16, 1.6), stone), -0.1 + e * 2.2, (TABLE - 0.16) / 2, -2.5);
  let bx = -2.62;
  SPICES.forEach((s, i) => {
    const r = 0.62 * Math.cbrt(s.maneh / 70);
    const v = decor(new Vessel(s, r, bronze, i + 41, 0.95));
    if (i < 4) put(v, -2.08 + 1.32 * i, TABLE, -2.13, small);
    else {
      bx += r + 0.025;
      put(v, bx, TABLE + 0.22, -3.18, small);
      bx += r + 0.025;
    }
    vessels.push(v);
  });

  // ---------- the balance: he who weighs stands west of it, and sees both pans beside each other ----------
  const POST = 4.1;
  const ARM = 1.5;
  const DROP = 2.3;
  const [BX, SZ] = [-1.4, 2.45];
  /** The beam goes from north (the pan of the stones, near their bench) to south (the pan of the spices, near the sacks), before the post. */
  const FX = BX - 0.14;
  put(new Mesh(lathe([[0, 0], [0.46, 0], [0.46, 0.12], [0.26, 0.24], [0.12, 0.5], [0.085, 1], [0.08, POST - 0.3], [0.13, POST - 0.2], [0.05, POST + 0.12], [0, POST + 0.16]]), bronze), BX, 0, SZ);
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
  beam.rotation.y = -Math.PI / 2;
  put(beam, FX, POST, SZ);
  const PAN = 0.8;
  // (wide and nearly flat, it would throw the light of the door into your eyes)
  const dull = bronze.clone();
  dull.roughness = 0.62;
  const pan = () => {
    const g = new Group();
    const dish = new Group();
    dish.position.y = -DROP;
    dish.add(new Mesh(lathe([[0, 0], [PAN * 0.6, 0.02], [PAN, 0.16], [PAN + 0.03, 0.18], [PAN - 0.02, 0.17], [PAN * 0.58, 0.05], [0, 0.03]]), dull));
    // what lies on it is measured from the dish
    const load = new Group();
    load.name = 'load';
    load.position.y = 0.05;
    dish.add(load);
    g.add(dish);
    // four chains, with open ways between them before it (+Z) and at its sides
    const top = new Vector3(0, -0.14, 0);
    const chains = [1, 3, 5, 7].map((i) => {
      const foot = new Vector3(Math.cos((i * Math.PI) / 4) * PAN, 0.17, Math.sin((i * Math.PI) / 4) * PAN);
      const m = new Mesh(new CylinderGeometry(0.014, 0.014, 1, 5), bronze);
      g.add(m);
      return { m, foot };
    });
    const tip = (a: number) => {
      dish.rotation.z = -a;
      dish.updateMatrix();
      for (const { m, foot } of chains) {
        const f = foot.clone().applyMatrix4(dish.matrix);
        const d = top.clone().sub(f);
        m.position.copy(f).addScaledVector(d, 0.5);
        m.scale.y = d.length();
        m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
      }
    };
    tip(0);
    return { g: decor(g), dish, tip };
  };
  const [west, east] = [pan(), pan()];
  put(west.g, FX, POST, SZ - ARM);
  put(east.g, FX, POST, SZ + ARM);
  // a stand beside the pan of the spices, for the bowl that what was weighed runs into
  const STAND = 0.8;
  const SX = FX + 1.2;
  const SZ1 = SZ + ARM;
  put(new Mesh(lathe([[0, 0], [0.32, 0], [0.32, 0.1], [0.15, 0.2], [0.13, STAND - 0.22], [0.36, STAND - 0.08], [0.36, STAND], [0, STAND]]), stone), SX, 0, SZ1);
  const tilt = (a: number) => {
    beam.rotation.z = a;
    for (const [p, s] of [[west.g, -1], [east.g, 1]] as const) p.position.set(FX, POST + s * ARM * Math.sin(a), SZ + s * ARM * Math.cos(a));
  };

  // ---------- the stones, on a bench behind him who weighs ----------
  const BENCH = 1.5;
  // (the stones stand at its back; along its front those for the next weighing are made ready)
  const [BZ, BL, BC, BD] = [0.5, 3.3, -5.2, 1.4];
  put(new Mesh(block(BL, 0.16, BD), stone), BC, BENCH - 0.08, BZ);
  for (const s of [-1, 1]) put(new Mesh(block(0.24, BENCH - 0.16, BD - 0.2), stone), BC + s * (BL / 2 - 0.35), (BENCH - 0.16) / 2, BZ);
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
    const mat = new MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
    letter.set(m, mat);
    return mat;
  };
  const stones: AvtinasRoom['stones'] = [];
  /** Where each stands on it, from the largest, which is nearest to the pan. */
  const PLACES: [number, number][] = [[-4.02, 0.24], [-4.78, 0.16], [-5.37, 0.12], [-5.86, 0.1], [-6.24, 0.02], [-6.62, 0.06], [-6.44, 0.36]];
  const round = (m: number) => 0.098 * Math.cbrt(m) + 0.02;
  for (const [n, m] of STONES.entries()) {
    const r = round(m);
    const g = new Group();
    // a dome with a flat top, as the stone weights of Yerushalayim were cut; its letter on the top and before
    g.add(new Mesh(lathe([[0, 0], [r * 0.72, 0], [r, r * 0.5], [r * 0.93, r * 0.95], [r * 0.62, r * 1.25], [0, r * 1.25]], 28), lime));
    const top = new Mesh(new PlaneGeometry(r * 0.86, r * 0.86), face(m));
    top.rotation.set(-Math.PI / 2, 0, 0);
    top.position.y = r * 1.25 + 0.004;
    // the one before it is bent on the round of the stone
    const bent = new PlaneGeometry(r * 0.8, r * 0.8, 10, 10);
    const line: [number, number][] = [[0, 0.72], [0.5, 1], [0.95, 0.93], [1.25, 0.62]];
    const bp = bent.attributes.position;
    for (let v = 0; v < bp.count; v++) {
      const y = bp.getY(v) / r + 0.6;
      const k = line.findIndex((p) => p[0] >= y);
      const [a, b] = [line[k - 1], line[k]];
      const wide = r * (a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]));
      bp.setXYZ(v, bp.getX(v), y * r, Math.sqrt(wide ** 2 - bp.getX(v) ** 2) + 0.004);
    }
    bent.computeVertexNormals();
    const front = new Mesh(bent, face(m));
    g.add(top, front);
    decor(g);
    top.castShadow = front.castShadow = false;
    put(g, PLACES[n][0], BENCH, PLACES[n][1], small);
    stones.push({ maneh: m, model: g, home: g.position.clone() });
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
  const sheet = new Mesh(new PlaneGeometry(1.6, 1.25), new MeshStandardMaterial({ map: ink, roughness: 0.95, emissive: 0xffffff, emissiveMap: ink, emissiveIntensity: 0.12 }));
  board.add(back, sheet);
  for (const s of [-1, 1]) {
    const roll = new Mesh(new CylinderGeometry(0.055, 0.055, 1.5, 14), new MeshStandardMaterial({ color: 0xe0cfa4, roughness: 0.95 }));
    roll.position.set(s * 0.82, 0, 0.02);
    board.add(roll);
  }
  stand.add(board);
  const [MX, MZ] = [-7.35, -2.6];
  put(decor(stand), MX, 0, MZ, group);
  // toward him who comes in, and him who weighs
  stand.rotation.y = Math.atan2(0.94, 0.3);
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

  // ---------- by the trough: borit karshina and wine; and by the great basin, what goes in unweighed ----------
  const SHELF = 1.2;
  for (const [x0, z, w, l, h] of [[-7.3, 1.72, 2.3, 0.7, SHELF], [HX - 0.65, -1, 1.3, 2.8, TABLE]]) {
    put(new Mesh(block(w, 0.16, l), stone), x0, h - 0.08, z);
    for (const s of [-1, 1]) {
      const along = w > l;
      put(new Mesh(along ? block(0.22, h - 0.16, l - 0.16) : block(w - 0.3, h - 0.16, 0.24), stone), along ? x0 + s * (w / 2 - 0.25) : x0, (h - 0.16) / 2, along ? z : z + s * (l / 2 - 0.25));
    }
  }
  const vessel = (r: number, h: number, metal: Material, x: number, z: number, inside: { color: number }, y = TABLE) => {
    const g = new Group();
    g.add(new Mesh(bowl(r, h, 0.018), metal));
    if (inside) {
      const f = new Mesh(mound(r * 0.88, r * 0.34, Math.round(z * 7)), powder([inside.color, new Color(inside.color).multiplyScalar(0.92).getHex()], 0.5, 0.14));
      f.position.y = h * 0.78;
      f.name = 'inside';
      g.add(f);
    }
    return put(decor(g), x, y, z, small);
  };
  const borit = vessel(0.3, 0.42, bronze, -6.53, 1.72, { color: BORIT }, SHELF);
  const salt = vessel(0.16, 0.14, silver, 7.55, -2.05, { color: 0xf4f2ea });
  const kippah = vessel(0.11, 0.1, silver, 7.55, -1.55, { color: 0xc9a83a });
  // the plant that makes the smoke rise: in a closed box
  const smoke = new Group();
  smoke.add(new Mesh(lathe([[0, 0], [0.13, 0], [0.14, 0.04], [0.14, 0.17], [0.125, 0.17], [0.12, 0.03], [0, 0.025]]), gold));
  const plant = new Mesh(mound(0.122, 0.045, 3), powder([0x7a8a4a, 0x66763c, 0x8e9a5c], 0.6, 0.3));
  plant.position.y = 0.125;
  plant.name = 'inside';
  smoke.add(plant);
  const lid = hinged(new Mesh(lathe([[0.15, 0.17], [0.15, 0.2], [0.06, 0.25], [0.02, 0.27], [0.035, 0.31], [0, 0.34]]), gold), 0.15, 0.17);
  smoke.add(lid);
  put(decor(smoke), 7.55, TABLE, -1.05, small);
  const carry = Object.assign(new Group(), { load: new Mesh(mound(0.36, 0.145, 9), mixedPowder()) });
  carry.load.position.y = 0.23;
  carry.load.visible = false;
  carry.add(new Mesh(bowl(0.42, 0.3, 0.022), bronze), carry.load);
  put(decor(carry), 7.8, TABLE, -0.25, small);
  const jugs = [-7.15, -7.67, -8.19].map((x) => {
    const jug = new Group();
    // (open: the wine in it is seen)
    jug.add(new Mesh(lathe([[0, 0], [0.12, 0], [0.13, 0.03], [0.21, 0.2], [0.2, 0.34], [0.09, 0.5], [0.08, 0.58], [0.12, 0.66], [0.1, 0.66], [0.065, 0.57], [0.075, 0.5], [0.185, 0.33], [0.195, 0.2], [0.115, 0.045], [0, 0.03]]), bronze));
    const ear = new Mesh(new TorusGeometry(0.15, 0.024, 10, 22, Math.PI * 1.1), bronze);
    ear.position.set(0, 0.42, 0.13);
    ear.rotation.set(0, -Math.PI / 2, 0);
    ear.rotateZ(-Math.PI * 0.55);
    const wine = new Mesh(new CylinderGeometry(0.08, 0.09, 0.01, 20), new MeshStandardMaterial({ color: 0x5a0c1c, roughness: 0.1 }));
    wine.position.y = 0.5;
    wine.name = 'inside';
    jug.add(ear, wine);
    jug.scale.setScalar(1.15);
    jug.rotation.y = Math.PI; // (its ear is to the north, at the right hand of him who pours)
    return put(decor(jug), x, SHELF, 1.72, small);
  });
  // the trough, on feet, so that one rubs in it standing, from both sides
  const T = { w: 1.1, l: 2.2, rim: 1.52, deep: 0.6, face: 1.2 };
  const trough: AvtinasRoom['trough'] = Object.assign(new Group(), {
    heap: new Heap(SPICES[1], 0.5, 3, { w: T.w - 0.12, d: T.l - 0.12, rise: 0 }),
    dust: new Dust(0.46, T.face + 0.02, 0.06, powder([BORIT, 0xc1bb9e, 0xd2ccb2], 1, 0.12)),
    wine: new Mesh(new BoxGeometry(T.w - 0.1, 0.02, T.l - 0.1), new MeshStandardMaterial({ color: 0x6e0e20, roughness: 0.1, transparent: true, opacity: 0.8 })),
    rim: T.rim, face: T.face,
  });
  {
    const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new Mesh(new BoxGeometry(w, h, d), bronze);
      m.position.set(x, y, z);
      trough.add(m);
    };
    const mid = T.rim - T.deep / 2;
    for (const e of [-1, 1]) {
      wall(0.05, T.deep, T.l, e * (T.w / 2 - 0.025), mid, 0);
      wall(T.w, T.deep, 0.05, 0, mid, e * (T.l / 2 - 0.025));
      wall(0.09, 0.06, T.l + 0.06, e * (T.w / 2 - 0.01), T.rim, 0);
      wall(T.w + 0.06, 0.06, 0.09, 0, T.rim, e * (T.l / 2 - 0.01));
      for (const f of [-1, 1]) wall(0.14, T.rim - T.deep, 0.14, e * (T.w / 2 - 0.12), (T.rim - T.deep) / 2, f * (T.l / 2 - 0.15));
    }
    wall(T.w, 0.05, T.l, 0, T.rim - T.deep, 0);
    trough.heap.position.y = T.face;
    trough.dust.scale.set(1, 1, 2.1);
    trough.add(trough.heap, trough.wine, trough.dust);
    trough.heap.visible = trough.wine.visible = trough.dust.visible = false;
    put(decor(trough), -6.65, 0, 3.7, small);
    trough.wine.castShadow = false;
  }

  // ---------- the mortar of bronze (Arachin 10b) ----------
  const mortarIn = (y: number) => (y < 0.42 ? 0.5 : y < 0.9 ? 0.5 + ((y - 0.42) / 0.48) * 0.2 : 0.7 + ((y - 0.9) / 0.15) * 0.08);
  const mortar = { at: new Vector3(3.7, 0, 2.8), rim: 1.05, floor: 0.34, r: 0.72, model: new Group(), inside: mortarIn };
  mortar.model.add(new Mesh(lathe([[0, 0], [0.62, 0], [0.66, 0.1], [0.5, 0.2], [0.6, 0.36], [0.82, 0.95], [0.9, 1.05], [0.78, 1.05], [0.7, 0.9], [0.5, 0.42], [0, 0.34]], 56), bronze));
  const mortarFill = new Mesh(new SphereGeometry(0.62, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), mixedPowder());
  mortarFill.position.y = 0.66;
  mortarFill.scale.y = 0.2;
  mortar.model.add(mortarFill);
  put(decor(mortar.model), mortar.at.x, 0, mortar.at.z, small);

  // ---------- the great basin, to mix all of it ----------
  const mix = { at: new Vector3(6.3, 0, 2.8), r: 1.5, rim: 1.2, bed: new Bed(), paddles: [paddleModel(), paddleModel(), paddleModel()] };
  put(new Mesh(lathe([[0, 0], [0.8, 0], [0.84, 0.07], [0.62, 0.17], [1.22, 0.5], [1.5, 1.16], [1.56, 1.2], [1.44, 1.17], [1.2, 0.55], [0.5, 0.25], [0, 0.23]], 64), bronze), mix.at.x, 0, mix.at.z);
  put(mix.bed, mix.at.x, 0, mix.at.z, small);
  // the paddles lean on the east wall, two to the north of the basin and one to its south
  mix.paddles.forEach((p, i) => {
    put(p, HX - 0.86, 0.06, [-3.1, -2.68, 4.75][i], small);
    p.rotation.z = -0.32;
  });

  // ---------- the finished ketoret, by the door: 365 maneh are some 310 litres, and 3 maneh no more than a small jar ----------
  put(new Mesh(new BoxGeometry(2.3, STEP, 4), stone), HX - 1.15, STEP / 2, -5.45);
  const FOOT = 0.55;
  put(new Mesh(lathe([[0, 0], [0.3, 0], [0.3, 0.06], [0.2, 0.14], [0.2, FOOT - 0.1], [0.3, FOOT - 0.04], [0.3, FOOT], [0, FOOT]]), stone), 7.15, STEP, -3.76);
  const jar = (r: number, h: number, metal: Material, x: number, y: number, z: number, lid: [number, number]) => {
    const j = put(decor(new Jar(r, h, metal)), x, y, z, small);
    decor(j.lid);
    j.aside.set(lid[0], STEP, lid[1]);
    j.level(1);
    j.close(false);
    return j;
  };
  const store = { year: jar(0.86, 1.65, silver, 7.3, STEP, -4.95, [7.3, -6.72]), kippur: jar(0.2, 0.36, gold, 7.15, STEP + FOOT, -3.76, [7.7, -3.86]) };

  // what can be moved by hand still stops you: an unseen body for each
  const unseen = (g: BufferGeometry, x: number, y: number, z: number) => {
    const m = new Mesh(g, bronze);
    m.visible = false;
    m.position.set(x, y, z);
    group.add(m);
  };
  unseen(new CylinderGeometry(0.88, 0.7, 1.05, 16), mortar.at.x, 0.525, mortar.at.z);
  unseen(new BoxGeometry(1.14, 1.5, 2.24), -6.65, 0.75, 3.7);
  unseen(new CylinderGeometry(0.86, 0.7, 1.65, 16), 7.3, STEP + 0.82, -4.95);
  // nobody walks onto the podium, among the jars
  unseen(new BoxGeometry(2.3, 0.9, 4), HX - 1.15, 0.45, -5.45);

  const [PW, PE] = [new Vector3(FX, POST - DROP, SZ - ARM), new Vector3(FX, POST - DROP, SZ + ARM)];
  built = {
    group, small, at: at.clone(), sacks, vessels,
    scale: { tilt, west: west.g, east: east.g, tip: east.tip, dish: east.dish, r: PAN, stand: new Vector3(SX, STAND, SZ1), pans: { west: PW, east: PE } },
    stones, scroll: { draw, model: stand }, borit, jugs, trough, salt, kippah, smoke, mortar, mortarFill, mix, bowl: carry, store,
    kafAt: new Vector3(5.3, 0, -6.9),
    solid: {
      round: [[mortar.at.x, mortar.at.z, 0.9], [mix.at.x, mix.at.z, 1.56], [BX, SZ, 0.46], [PW.x, PW.z, PAN + 0.2], [PE.x, PE.z, PAN + 0.04], [SX, SZ1, 0.38], [MX, MZ, 1.15], [5.3, -6.9, 0.5]],
      box: [[-9, 9, HZ - 1.2, 9], [BC - BL / 2, BC + BL / 2, BZ - BD / 2, BZ + BD / 2], [-2.8, 2.6, -3.5, -1.5], [-9, -6.15, 1.37, 2.07], [-7.2, -6.1, 2.6, 4.8], [HX - 1.3, 9, -2.4, 0.4], [HX - 0.95, 9, -3.4, -2.4], [HX - 2.3, 9, -7.5, -3.45]],
    },
  };
  return built;
}
