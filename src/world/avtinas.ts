import { LinearMipmapLinearFilter, LinearFilter,
  BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, Euler, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh,
  MeshStandardMaterial, PlaneGeometry, Quaternion, RepeatWrapping, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3, type BufferGeometry, type Material, type Object3D,
} from 'three';

/**
 * Inside Beit Avtinas, where the ketoret was made. The recipe is Keritot 6a and the Rambam, Klei HaMikdash 2:1-5:
 * eleven spices by weight, 368 maneh in all, and with them, without weight, salt of Sedom (a quarter kav), kippat
 * haYarden and the plant that makes the smoke rise.
 *
 *  - Every vessel here is of metal: ketoret made in a vessel of chol is unfit (Rambam 2:6), and klei sharet are made
 *    of metal only (Beit HaBechirah 1:18). The mortar is of bronze ("there was a mortar in the Mikdash, of bronze,
 *    from the days of Moshe": Arachin 10b).
 *  - The heaps are as large as their weights: the big basins hold 70 maneh, the smallest 3.
 *  - How each spice looks follows the Rambam's own names for them (Klei HaMikdash 1:3, 2:4); others identify some of
 *    them otherwise. The plant of the smoke stays in a closed box: it was the family's secret (Yoma 38a).
 *
 * ASSUMPTIONS: the order in the room, the balance and its stone weights (their shape and which there were), the names
 * written along the ledge.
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
  { id: 'tziporen', he: 'ציפורן', en: 'Tziporen (onycha)', maneh: 70, color: 0x6a4a38 },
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
/** The stones: enough for every weight in the recipe. */
export const STONES = [50, 20, 10, 5, 2, 2, 1];
const LETTER: Record<number, string> = { 50: 'נ', 20: 'כ', 10: 'י', 5: 'ה', 2: 'ב', 1: 'א' };

/** Finely ground: grains of a few shades, not one smooth skin. `mixed`: of all these colours together. */
function powder(colors: number[], repeat = 1.6, rough = 0.6): MeshStandardMaterial {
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
const powderOf = (s: Spice): MeshStandardMaterial => {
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
  const lumps = Array.from({ length: 66 }, (_, i) => ({ x: rnd(i, 12.9898), y: rnd(i, 78.233), c: new Color().setHex(colors[i % colors.length], SRGBColorSpace).convertLinearToSRGB() }));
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
/** The texture laid on a heap from above, so that it isn't drawn together at the top. */
function fromAbove<T extends BufferGeometry>(g: T, r: number): T {
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2.05 * r), 0.5 + p.getZ(i) / (2.05 * r));
  return g;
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
export const mixedPowder = (even: boolean): MeshStandardMaterial => {
  const key = even ? 'ketoret' : 'unmixed';
  const has = powders.get(key);
  if (has) return has;
  const m = even ? powder([0x7a4a2a, 0x6e4226, 0x865632]) : patches(SPICES.map((s) => s.color));
  powders.set(key, m);
  return m;
};

/** One piece of a spice as it comes, about 1 long, and what it is made of. */
function piece(s: Spice): { geo: BufferGeometry; mat: MeshStandardMaterial; size: number; long: boolean } {
  const mat = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial({ side: DoubleSide, ...o });
  const lump = (d = 0) => {
    const g = new IcosahedronGeometry(0.5, d);
    const p = g.attributes.position;
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const h = Math.sin(v.x * 91.7 + v.y * 47.3 + v.z * 73.1) * 43758.5;
      v.multiplyScalar(0.7 + 0.5 * (h - Math.floor(h)));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  };
  switch (s.id) {
    case 'tzori': // drops of clear resin from the wood of the ketaf
      return { geo: new SphereGeometry(0.5, 10, 8).scale(1, 0.75, 0.85), mat: mat({ color: 0xd98a2a, roughness: 0.18, emissive: 0x4a2204, emissiveIntensity: 0.5 }), size: 0.13, long: false };
    case 'tziporen': { // the shell's cover, curved and flat like a fingernail
      const g = new SphereGeometry(0.62, 12, 6, 0, Math.PI * 2, 0, 0.95).translate(0, -0.5, 0).scale(1, 0.8, 0.72);
      return { geo: g, mat: mat({ color: 0x7a5540, roughness: 0.42 }), size: 0.17, long: false };
    }
    case 'chelbenah': // "like black honey" (Rambam 2:4): soft lumps run together
      return { geo: new SphereGeometry(0.5, 12, 8).scale(1.2, 0.45, 1), mat: mat({ color: 0x2c1909, roughness: 0.16 }), size: 0.26, long: false };
    case 'levonah': // tears of pale resin
      return { geo: lump(1), mat: mat({ color: 0xf0e4c2, roughness: 0.55, flatShading: true }), size: 0.12, long: false };
    case 'mor': // the Rambam: dried blood of an animal of India (1:3): dark grains
      return { geo: lump(), mat: mat({ color: 0x4a1c14, roughness: 0.6, flatShading: true }), size: 0.075, long: false };
    case 'ketziah': // pieces of thick bark, curled in
      return { geo: new CylinderGeometry(0.17, 0.17, 1, 9, 1, true, 0, 3.6).rotateZ(Math.PI / 2), mat: mat({ color: 0x7d4a2c, roughness: 0.9 }), size: 0.24, long: true };
    case 'nerd': // the spike of nard, hairy like an ear of grain
      return { geo: new ConeGeometry(0.13, 1, 7).rotateZ(Math.PI / 2), mat: mat({ color: 0x94794a, roughness: 1, flatShading: true }), size: 0.24, long: true };
    case 'karkom': // threads
      return { geo: new CylinderGeometry(0.035, 0.015, 1, 4).rotateZ(Math.PI / 2), mat: mat({ color: 0xc23210, roughness: 0.8 }), size: 0.15, long: true };
    case 'kosht': // cut root
      return { geo: new CylinderGeometry(0.2, 0.24, 0.8, 8).rotateZ(Math.PI / 2), mat: mat({ color: 0xccad80, roughness: 0.95 }), size: 0.15, long: true };
    case 'kilufah': // peelings
      return { geo: new BoxGeometry(1, 0.05, 0.4), mat: mat({ color: 0xa06c3e, roughness: 0.95 }), size: 0.16, long: true };
    default: // quills
      return { geo: new CylinderGeometry(0.1, 0.1, 1, 9, 1, true, 0, 5.4).rotateZ(Math.PI / 2), mat: mat({ color: 0xa8602c, roughness: 0.85 }), size: 0.24, long: true };
  }
}
const pieces = new Map<string, ReturnType<typeof piece>>();

/** A heap of one spice, `r` wide at its foot; as it comes, or ground. */
export class Heap extends Group {
  private body: Mesh;
  private bits: InstancedMesh;
  private raw: Material;
  constructor(readonly spice: Spice, readonly r: number, seed = 1) {
    super();
    const p = pieces.get(spice.id) ?? pieces.set(spice.id, piece(spice)).get(spice.id)!;
    this.raw = p.mat;
    const high = r * 0.5;
    this.body = new Mesh(new SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), p.mat);
    this.body.scale.set(r, high, r);
    const n = Math.min(600, Math.max(60, Math.round(((r * r) / (p.size * p.size)) * (p.long ? 11 : 11))));
    this.bits = new InstancedMesh(p.geo, p.mat, n);
    const rnd = (i: number, k: number) => {
      const v = Math.sin((i + 1) * k + seed * 3.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const m = new Matrix4();
    const [at, up, q, turn] = [new Vector3(), new Vector3(), new Quaternion(), new Quaternion()];
    const Y = new Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const a = rnd(i, 12.9898) * Math.PI * 2;
      const out = Math.sqrt(rnd(i, 78.233)) * 0.99;
      const h = Math.sqrt(1 - out * out);
      at.set(Math.cos(a) * out * r, h * high, Math.sin(a) * out * r);
      up.set((Math.cos(a) * out) / r, h / high, (Math.sin(a) * out) / r).normalize();
      q.setFromUnitVectors(Y, up).multiply(turn.setFromEuler(new Euler((rnd(i, 39.42) - 0.5) * 1.1, rnd(i, 5.31) * 6.28, (rnd(i, 61.7) - 0.5) * (p.long ? 0.7 : 1.4))));
      const size = p.size * (0.7 + 0.6 * rnd(i, 23.14));
      this.bits.setMatrixAt(i, m.compose(at, q, up.setScalar(size)));
    }
    this.add(this.body, this.bits);
    decor(this);
  }
  /** How much of it there is, 0..1. */
  amount(k: number): void {
    this.visible = k > 0.001;
    this.scale.setScalar(Math.cbrt(Math.max(0.001, k)));
  }
  /** How far it is ground, 0 (as it comes) .. 1 (powder): the pieces sink into the powder and are gone. */
  ground(k: number): void {
    this.body.material = k > 0.12 ? powderOf(this.spice) : this.raw;
    this.bits.visible = k < 1;
    this.bits.position.y = -k * this.r * 0.42;
  }
  /** The tziporen when it has been rubbed and soaked: bright. */
  clean(on: boolean): void {
    if (this.spice.id !== 'tziporen') return;
    const m = this.raw as MeshStandardMaterial;
    m.color.setHex(on ? 0xc09068 : 0x7a5540);
    m.roughness = on ? 0.2 : 0.42;
  }
}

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
  heaps: Heap[];
  /** The basins, one for each spice (to aim at). */
  basins: Object3D[];
  scale: {
    /** 0 level; positive: the west pan (the stones') is down. */
    tilt(a: number): void;
    west: Group;
    east: Group;
  };
  stones: { maneh: number; model: Group; home: Vector3 }[];
  scroll: { draw(lines: { text: string; amount: string; done: boolean }[], title: string, rtl: boolean): void; model: Object3D };
  /** Vessels on the table: each one's heap or liquid is `inside`. */
  borit: Group;
  jug: Group;
  soak: Group & { heap?: Heap; wine?: Mesh };
  salt: Group;
  kippah: Group;
  smoke: Group;
  mortar: { at: Vector3; rim: number; floor: number; r: number };
  mortarFill: Mesh;
  mix: { at: Vector3; r: number; rim: number; heap: Mesh };
  /** Where the finished ketoret is kept: for the days of the year, and for Yom Kippur. */
  store: { year: Group; kippur: Group };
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

/** `stone`: the marble of the ledge and the tables. `at`: the middle of the floor; the door is to the north. */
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
  /** An open bowl, `r` at the rim. */
  const bowl = (r: number, h: number, t = 0.03) => lathe([[0, 0], [r * 0.55, 0], [r * 0.6, h * 0.08], [r * 0.9, h * 0.5], [r, h], [r + t, h + t], [r - t, h], [r * 0.87, h * 0.5], [r * 0.5, h * 0.14], [0, h * 0.12]]);

  // ---------- the spices: a marble ledge along the south wall, from the right (west) in the order of the baraita ----------
  const heaps: Heap[] = [];
  const basins: Object3D[] = [];
  const LEDGE = 0.9;
  put(new Mesh(new BoxGeometry(13, LEDGE, 1.5), stone), 0, LEDGE / 2, 5.75);
  const size = (m: number) => (m === 70 ? { r: 0.66, w: 1.5 } : m >= 12 ? { r: 0.44, w: 1 } : m === 9 ? { r: 0.36, w: 0.82 } : { r: 0.27, w: 0.7 });
  const wide = SPICES.reduce((a, s) => a + size(s.maneh).w, 0);
  const names: { x: number; text: string }[] = [];
  let x = -wide / 2;
  SPICES.forEach((s, i) => {
    const { r, w } = size(s.maneh);
    const cx = x + w / 2;
    x += w;
    const g = decor(new Group());
    const h = r * 0.62;
    g.add(new Mesh(bowl(r, h), bronze));
    put(g, cx, LEDGE, 5.72, small);
    decor(g);
    const heap = new Heap(s, r * 0.9, i + 1);
    heap.position.y = h * 0.82;
    g.add(heap); // (carried with it)
    heaps.push(heap);
    basins.push(g);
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
      const room = (size(SPICES[names.indexOf(n)].maneh).w / W) * c.width - 10;
      k.fillText(n.text, ((W / 2 - n.x) / W) * c.width, 32, room);
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    const strip = decor(new Mesh(new PlaneGeometry(W, W / 32), new MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9 })));
    strip.rotation.y = Math.PI;
    put(strip, 0, 0.62, 4.985, small);
    strip.castShadow = false;
  }

  // ---------- the balance ----------
  const POST = 4.1;
  const ARM = 1.7;
  const DROP = 2.3;
  const SZ = 0.6;
  put(new Mesh(lathe([[0, 0], [0.62, 0], [0.62, 0.12], [0.3, 0.24], [0.12, 0.5], [0.085, 1], [0.08, POST - 0.3], [0.13, POST - 0.2], [0.05, POST + 0.12], [0, POST + 0.16]]), bronze), 0, 0, SZ);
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
  put(beam, 0, POST, SZ - 0.14);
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
  const west = put(pan(), -ARM, POST, SZ - 0.14);
  const east = put(pan(), ARM, POST, SZ - 0.14);
  const tilt = (a: number) => {
    beam.rotation.z = a;
    for (const [p, s] of [[west, -1], [east, 1]] as const) p.position.set(s * ARM * Math.cos(a), POST + s * ARM * Math.sin(a), SZ - 0.14);
  };

  // ---------- the stones, on a bench to the right ----------
  const BENCH = 1.25;
  put(new Mesh(new BoxGeometry(2.9, 0.16, 0.85), stone), -4, BENCH - 0.08, 0.3);
  for (const s of [-1, 1]) put(new Mesh(new BoxGeometry(0.22, BENCH - 0.16, 0.7), stone), -4 + s * 1.2, (BENCH - 0.16) / 2, 0.3);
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
  let sx = -5.25;
  for (const m of STONES) {
    const r = 0.098 * Math.cbrt(m) + 0.02;
    const g = new Group();
    // a dome with a flat top, as the stone weights of Yerushalayim were cut; its letter on the top and before
    g.add(new Mesh(lathe([[0, 0], [r * 0.72, 0], [r, r * 0.5], [r * 0.93, r * 0.95], [r * 0.62, r * 1.25], [0, r * 1.25]], 28), lime));
    const top = new Mesh(new PlaneGeometry(r * 1.1, r * 1.1), face(m));
    top.rotation.set(-Math.PI / 2, 0, Math.PI);
    top.position.y = r * 1.25 + 0.004;
    const front = new Mesh(new PlaneGeometry(r * 0.95, r * 0.95), face(m));
    front.rotation.set(0.06, Math.PI, 0);
    front.position.set(0, r * 0.62, -r * 1.02);
    g.add(top, front);
    decor(g);
    top.castShadow = front.castShadow = false;
    sx += r;
    put(g, sx, BENCH, 0.22, small);
    stones.push({ maneh: m, model: g, home: g.position.clone() });
    sx += r + 0.09;
  }

  // ---------- the megillah of the spices, on a stand ----------
  const stand = new Group();
  const post = new Mesh(new CylinderGeometry(0.06, 0.09, 2.1, 12), bronze);
  post.position.y = 1.05;
  const foot = new Mesh(new CylinderGeometry(0.4, 0.45, 0.1, 20), bronze);
  foot.position.y = 0.05;
  stand.add(post, foot);
  const board = new Group();
  board.position.y = 2.35;
  board.rotation.x = -0.45;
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
  put(decor(stand), 2.35, 0, -1.2, group);
  stand.rotation.y = Math.PI + 1.05; // toward one who stands before the balance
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
  put(new Mesh(new BoxGeometry(1.4, 0.16, 3.2), stone), 5.45, TABLE - 0.08, 0);
  for (const s of [-1, 1]) put(new Mesh(new BoxGeometry(1.1, TABLE - 0.16, 0.24), stone), 5.45, (TABLE - 0.16) / 2, s * 1.35);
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
  const borit = vessel(0.3, 0.26, bronze, 5.15, -1.15, { color: 0xb9b49a });
  const salt = vessel(0.16, 0.14, silver, 5.05, 0.92, { color: 0xf4f2ea });
  const kippah = vessel(0.11, 0.1, silver, 5.3, 1.3, { color: 0xc9a83a });
  // the plant that makes the smoke rise: in a closed box
  const smoke = new Group();
  smoke.add(new Mesh(lathe([[0, 0], [0.13, 0], [0.14, 0.04], [0.14, 0.17], [0, 0.17]]), gold));
  const lid = new Mesh(lathe([[0.15, 0.17], [0.15, 0.2], [0.06, 0.25], [0.02, 0.27], [0.035, 0.31], [0, 0.34]]), gold);
  lid.name = 'lid';
  smoke.add(lid);
  put(decor(smoke), 4.98, TABLE, 1.33, small);
  const jug = new Group();
  jug.add(new Mesh(lathe([[0, 0], [0.12, 0], [0.13, 0.03], [0.21, 0.2], [0.2, 0.34], [0.09, 0.5], [0.08, 0.58], [0.12, 0.66], [0.1, 0.66], [0.06, 0.57], [0, 0.5]]), bronze));
  const ear = new Mesh(new TorusGeometry(0.15, 0.02, 8, 18, Math.PI * 1.1), bronze);
  ear.position.set(-0.13, 0.42, 0);
  ear.rotation.z = Math.PI * 0.47;
  jug.add(ear);
  put(decor(jug), 5.75, TABLE, -0.78, small);
  // the rest of the 21 kabin of wine, in jars on the floor
  for (const [jx, jz] of [[5.95, 2.1], [5.95, 2.95], [5.95, 3.8]]) {
    put(new Mesh(lathe([[0, 0], [0.18, 0], [0.36, 0.45], [0.37, 0.85], [0.16, 1.2], [0.14, 1.35], [0.2, 1.42], [0.13, 1.4], [0, 1.38]], 28), bronze), jx, 0, jz);
  }
  const soak: AvtinasRoom['soak'] = new Group();
  soak.add(new Mesh(bowl(0.52, 0.36), bronze));
  soak.heap = new Heap(SPICES[1], 0.42, 3);
  soak.heap.position.y = 0.2;
  soak.wine = new Mesh(new CylinderGeometry(0.485, 0.42, 0.02, 32), new MeshStandardMaterial({ color: 0x5a1018, roughness: 0.12, transparent: true, opacity: 0.86 }));
  soak.wine.position.y = 0.3;
  soak.wine.visible = soak.heap.visible = false;
  soak.add(soak.heap, soak.wine);
  soak.traverse((o) => {
    o.userData.collision = 'none';
    o.castShadow = o.receiveShadow = true;
  });
  put(soak, 5.2, TABLE, 0, small);

  // ---------- the mortar of bronze (Arachin 10b) ----------
  const mortar = { at: new Vector3(-3.6, 0, 3), rim: 1.05, floor: 0.34, r: 0.72 };
  put(new Mesh(lathe([[0, 0], [0.62, 0], [0.66, 0.1], [0.5, 0.2], [0.6, 0.36], [0.82, 0.95], [0.9, 1.05], [0.78, 1.05], [0.7, 0.9], [0.5, 0.42], [0, 0.34]]), bronze), mortar.at.x, 0, mortar.at.z);
  const mortarFill = put(decor(new Mesh(new SphereGeometry(0.66, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), mixedPowder(true))), mortar.at.x, 0.6, mortar.at.z, small);
  mortarFill.scale.y = 0.2;

  // ---------- the great basin, to mix all of it ----------
  const mix = { at: new Vector3(3.6, 0, 3), r: 0.98, rim: 0.95, heap: null as unknown as Mesh };
  put(new Mesh(lathe([[0, 0], [0.55, 0], [0.58, 0.06], [0.42, 0.14], [0.8, 0.45], [0.98, 0.95], [1.04, 0.98], [0.94, 0.95], [0.75, 0.48], [0.3, 0.24], [0, 0.22]], 48), bronze), mix.at.x, 0, mix.at.z);
  mix.heap = put(decor(new Mesh(fromAbove(new SphereGeometry(0.9, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0.9), mixedPowder(true))), mix.at.x, 0.78, mix.at.z, small);
  mix.heap.scale.y = 0.42;

  // ---------- the finished ketoret, by the door ----------
  put(new Mesh(new BoxGeometry(1.5, 0.35, 2.7), stone), -5.7, 0.175, -4.95);
  const jar = (r: number, h: number, metal: Material, z: number) => {
    const g = new Group();
    g.add(new Mesh(lathe([[0, 0], [r * 0.7, 0], [r * 0.74, h * 0.05], [r, h * 0.45], [r * 0.95, h * 0.8], [r * 0.8, h], [r * 0.76, h], [r * 0.9, h * 0.78], [0, h * 0.7]]), metal));
    const cover = new Mesh(lathe([[r * 0.84, h], [r * 0.84, h * 1.03], [r * 0.4, h * 1.12], [r * 0.08, h * 1.16], [r * 0.12, h * 1.24], [0, h * 1.27]]), metal);
    cover.name = 'cover';
    g.add(cover);
    return put(decor(g), -5.65, 0.35, z, small);
  };
  const store = { year: jar(0.66, 1.35, silver, -4.55), kippur: jar(0.3, 0.6, gold, -5.8) };

  built = {
    group, small, at: at.clone(), heaps, basins, scale: { tilt, west, east }, stones, scroll: { draw, model: stand }, borit, jug, soak, salt, kippah, smoke,
    mortar, mortarFill, mix, store,
  };
  return built;
}
