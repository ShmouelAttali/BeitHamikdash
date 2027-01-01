import {
  Box3, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh,
  MeshStandardMaterial, Object3D, Quaternion, SRGBColorSpace, Vector3, type Material,
} from 'three';
import { photo } from './photoTextures';

/**
 * Inside Lishkat Dir HaEtzim, the store of wood for the Mizbeach, in the north-east corner of Ezrat Nashim, where
 * Kohanim with a blemish looked every log over for worms (Middot 2:5). The court is open to the sky, as the four
 * corner chambers were.
 *
 * Along three walls the checked wood is stacked high, its cut ends outward. West of the door lies the wood that has
 * just come in and was not looked at yet; before it the Kohanim check it, log by log, on low trestles; and on the east
 * lie, apart, those in which a worm was found. The stack the player takes from stands by the door (scenario/sources.ts).
 *
 * ASSUMPTION: all of the order here, the amount of wood, and the trestles, ladder and hand barrow. The source says
 * only what was done here. The kinds of wood: most of it was fig, walnut and pine (Tamid 2:3), so the three walls differ.
 */

/** A small steady random: the same wood at every loading. */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const PINE = 0xe6c9a4;
const FIG = 0xe2dccb;
const WALNUT = 0xc9b29c;

/** The cut end of a log: rings, pale wood, and a thin bark round it. With `worms`, their holes too. */
function cutEnd(worms: boolean): CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const r = dice(worms ? 91 : 17);
  g.fillStyle = '#4b3728';
  g.fillRect(0, 0, S, S);
  const ring = (radius: number, wob: number) => {
    g.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const k = radius * (1 + wob * (Math.sin(a * 3 + 1) * 0.5 + Math.sin(a * 5) * 0.3));
      g.lineTo(S / 2 + Math.cos(a) * k, S / 2 + Math.sin(a) * k);
    }
    g.closePath();
  };
  const fill = g.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S * 0.47);
  fill.addColorStop(0, '#c89a6c');
  fill.addColorStop(0.45, '#e0bd90');
  fill.addColorStop(1, '#efd9b4');
  ring(S * 0.465, 0.02);
  g.fillStyle = fill;
  g.fill();
  for (let k = 8; k < S * 0.45; k += 5 + r() * 5) {
    ring(k, 0.03);
    g.strokeStyle = `rgba(120,78,42,${0.16 + r() * 0.3})`;
    g.lineWidth = 1 + r() * 1.6;
    g.stroke();
  }
  if (worms) {
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * S * 0.42;
      g.beginPath();
      g.ellipse(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 4 + r() * 5, 3 + r() * 3, r() * 3, 0, 7);
      g.fillStyle = '#2a190f';
      g.fill();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * A log one amah long and up to one amah thick, lying along x, its heart at the origin: whole (`part` 1), split in two (0.5) or in four
 * (0.25). Group 0 is the bark and the split faces, group 1 the two cut ends.
 */
function logGeometry(part: 1 | 0.5 | 0.25, sides: number, seed: number): BufferGeometry {
  const r = dice(seed);
  const rim: [number, number][] = [];
  const n = part === 1 ? sides : sides + 1;
  for (let i = 0; i < n; i++) {
    const a = (i / sides) * Math.PI * 2 * part;
    const k = 0.5 * (0.9 + r() * 0.1);
    rim.push([Math.cos(a) * k, Math.sin(a) * k]);
  }
  const ring = part === 1 ? rim : [[0, 0] as [number, number], ...rim];
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const vert = (x: number, [y, z]: [number, number], m: [number, number, number], u: number, v: number) => {
    pos.push(x, y, z);
    nor.push(...m);
    uv.push(u, v);
  };
  let round = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const flat = part !== 1 && (i === 0 || i === ring.length - 1); // a split face
    const face: [number, number, number] = [0, (q[1] - p[1]) / len, -(q[0] - p[0]) / len];
    const out = (s: [number, number]): [number, number, number] => {
      if (flat) return face;
      const h = Math.hypot(...s);
      return [0, s[0] / h, s[1] / h];
    };
    const v0 = round;
    round += len;
    for (const [x, s, v] of [[-0.5, p, v0], [-0.5, q, round], [0.5, q, round], [-0.5, p, v0], [0.5, q, round], [0.5, p, v0]] as [number, [number, number], number][]) vert(x, s, out(s), x + 0.5, v);
  });
  const bark = pos.length / 3;
  for (const x of [-0.5, 0.5]) {
    const m: [number, number, number] = [Math.sign(x), 0, 0];
    for (let i = 1; i < ring.length - 1; i++) {
      const tri = x > 0 ? [ring[0], ring[i], ring[i + 1]] : [ring[0], ring[i + 1], ring[i]];
      for (const s of tri) vert(x, s, m, s[0] + 0.5, s[1] + 0.5);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.addGroup(0, bark, 0);
  geo.addGroup(bark, pos.length / 3 - bark, 1);
  return geo;
}

/** The bark of a log, and its cut ends (with `worms`, their holes too). */
function logMaterials(worms = false): [Material, Material] {
  const grain = photo('rough_wood');
  const bark = new MeshStandardMaterial({ map: grain?.map, normalMap: grain?.normalMap, roughness: 0.95 });
  if (grain) bark.color.setRGB(2.3, 1.95, 1.6); // (the picture is of dark old wood)
  else bark.color.setHex(0x8a6a4e);
  return [bark, new MeshStandardMaterial({ map: cutEnd(worms), roughness: 0.95 })];
}

let single: { geo: BufferGeometry; mats: [Material, Material] } | null = null;
/** One whole log of this size, lying along x. */
export function oneLog(length: number, thick: number): Mesh {
  single ??= { geo: logGeometry(1, 11, 5), mats: logMaterials() };
  const m = new Mesh(single.geo, single.mats);
  m.scale.set(length, thick, thick);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** `at`: the middle of the chamber, on its floor; `half`: from there to each wall. */
export function buildWoodStore(at: Vector3, half: number): { group: Group; colliders: Box3[]; ready: Object3D } {
  const plank = photo('rough_wood');
  const timber = new MeshStandardMaterial({ map: plank?.map, normalMap: plank?.normalMap, roughness: 0.95 }); // posts and trestles, greyed by the weather
  if (plank) timber.color.setRGB(1.5, 1.32, 1.12);
  else timber.color.setHex(0x7d6a52);
  const group = new Group();
  const colliders: Box3[] = [];
  const r = dice(4711);
  const between = (a: number, b: number) => a + r() * (b - a);

  const kinds = [logGeometry(1, 9, 5), logGeometry(0.5, 7, 6), logGeometry(0.25, 5, 7)];
  const lots: { m: Matrix4; c: Color }[][] = [[], [], []]; // lying loose
  const stacked: typeof lots = [[], [], []];
  const spin = new Quaternion();
  const turn = new Quaternion();
  const X = new Vector3(1, 0, 0);
  const tone = new Color();
  /** One log: `yaw` turns it on the floor, `tilt` lifts its end, `roll` turns it about itself. */
  const log = (to: { m: Matrix4; c: Color }[][], x: number, y: number, z: number, len: number, thick: number, yaw: number, o: { tilt?: number; roll?: number; kind?: number; color?: number } = {}) => {
    const k = o.kind ?? (r() < 0.62 ? 0 : r() < 0.6 ? 1 : 2);
    turn.setFromEuler(new Euler(0, yaw, o.tilt ?? 0, 'YXZ')).multiply(spin.setFromAxisAngle(X, o.roll ?? r() * 6.28));
    // (a split log is thicker than its share of a whole one, to fill its place; its middle, not its heart, is at x, y, z)
    const t = k === 0 ? thick : k === 1 ? thick * 1.3 : thick * 1.5;
    const middle = k === 0 ? new Vector3() : k === 1 ? new Vector3(0, 0, -0.22 * t) : new Vector3(0, -0.24 * t, -0.24 * t);
    middle.applyQuaternion(turn);
    tone.setHex(o.color ?? PINE).multiplyScalar(between(0.8, 1.05));
    to[k].push({ m: new Matrix4().compose(new Vector3(x, y, z).add(middle), turn, new Vector3(len, t, t)), c: tone.clone() });
  };
  const post = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new Mesh(new BoxGeometry(w, h, d), timber);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const dark = new MeshStandardMaterial({ color: 0x1c130d, roughness: 1 });

  /**
   * A long stack of logs, each lying across it, on two sleepers and between posts.
   * (x, z): its middle; `along`: the way it runs; `len`, `high`, `deep`: its size.
   */
  const stack = (x: number, z: number, along: 'x' | 'z', len: number, high: number, deep: number, color: number) => {
    const ax = along === 'x';
    const yaw = ax ? Math.PI / 2 : 0;
    const put = (a: number, y: number, d: number): [number, number, number] => (ax ? [x + a, y, z + d] : [x + d, y, z + a]);
    const beam = (a: number, y: number, d: number, la: number, h: number, ld: number) => post(ax ? la : ld, h, ax ? ld : la, ...put(a, y, d));
    for (const s of [-1, 1]) beam(0, at.y + 0.14, s * deep * 0.3, len, 0.28, 0.34);
    const wide = 0.5;
    const rise = 0.43;
    const cols = Math.floor(len / wide);
    const rows = Math.floor((high - 0.3) / rise);
    const wave = r() * 6;
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < cols - (row % 2); i++) {
        const a = (i + 0.5 + (row % 2) * 0.5) * wide - (cols * wide) / 2;
        // the top is not even: here and there a few rows were already taken
        const top = rows - 1.2 + Math.sin(a * 0.55 + wave) * 0.8 + Math.sin(a * 1.7 + wave * 2) * 0.5;
        if (row > top) continue;
        const [lx, ly, lz] = put(a + between(-0.03, 0.03), at.y + 0.5 + row * rise + between(-0.02, 0.02), between(-0.13, 0.13));
        log(stacked, lx, ly, lz, deep * between(0.94, 1.02), between(0.45, 0.53), yaw + between(-0.03, 0.03), { color });
      }
    }
    // between the logs one sees into the dark, not through to the other side
    const core = new Mesh(new BoxGeometry(ax ? len - 1.6 : deep - 0.9, (rows - 2.6) * rise, ax ? deep - 0.9 : len - 1.6), dark);
    core.castShadow = true; // for the whole stack: a shadow of each of its logs would cost much and show little
    core.position.set(x, at.y + 0.3 + ((rows - 2.6) * rise) / 2, z);
    group.add(core);
    for (const s of [-1, 1]) for (const d of [-1, 1]) beam(s * (len / 2 + 0.14), at.y + high / 2, d * deep * 0.34, 0.28, high, 0.28);
    const [ha, hd] = [len / 2 + 0.3, deep / 2 + 0.1];
    colliders.push(new Box3(new Vector3(x - (ax ? ha : hd), at.y, z - (ax ? hd : ha)), new Vector3(x + (ax ? ha : hd), at.y + high, z + (ax ? hd : ha))));
  };

  const deep = 2.2;
  const wall = half - deep / 2 - 0.25;
  // the three walls, in lengths with a gap between, as they were brought in
  for (const s of [-1, 0, 1]) stack(at.x + s * 11.4, at.z - wall, 'x', 10.4, 8.2 - Math.abs(s) * 0.7, deep, PINE);
  for (const [s, h] of [[-9.6, 7.6], [1.6, 6.6], [12.4, 5]]) stack(at.x - wall, at.z + s, 'z', 10, h, deep, FIG);
  for (const [s, h] of [[-9.6, 7], [1.6, 7.8], [12.4, 5.6]]) stack(at.x + wall, at.z + s, 'z', 10, h, deep, WALNUT);
  // two stacks standing free, with a way between them and round them
  for (const s of [-1, 1]) stack(at.x + s * 7.6, at.z - 9.6, 'x', 8, 3.4, deep, s < 0 ? FIG : WALNUT);

  // ---------- what came in and was not looked at yet: a tumbled heap ----------
  {
    const [hx, hz] = [at.x - 10.6, at.z + 7.4];
    for (let i = 0; i < 150; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      const h = (1 - d) * 2.1;
      log(lots, hx + Math.cos(a) * d * 3.9, at.y + 0.24 + h * between(0.55, 1), hz + Math.sin(a) * d * 3.4, between(1.9, 2.5), between(0.4, 0.54), r() * Math.PI, {
        tilt: d > 0.85 ? between(-0.04, 0.04) : between(-0.28, 0.28), color: [PINE, FIG, WALNUT][i % 3],
      });
    }
    colliders.push(new Box3(new Vector3(hx - 3.6, at.y, hz - 3.1), new Vector3(hx + 3.6, at.y + 1.8, hz + 3.1)));
  }

  // ---------- where they check: a low trestle before each of the two Kohanim (lishkot.ts) ----------
  for (const [x, z] of [[-4, -0.9], [4.2, -0.6]]) {
    for (const s of [-1, 1]) {
      post(0.22, 0.2, 1.5, at.x + x + s * 1.05, at.y + 0.85, at.z + z);
      for (const d of [-1, 1]) post(0.18, 0.78, 0.18, at.x + x + s * 1.05, at.y + 0.39, at.z + z + d * 0.6);
    }
    for (let i = 0; i < 3; i++) log(lots, at.x + x + between(-0.1, 0.1), at.y + 1.17, at.z + z - 0.46 + i * 0.47, 2.6, 0.44, between(-0.04, 0.04), { kind: 0, color: [FIG, PINE, WALNUT][i] });
    colliders.push(new Box3(new Vector3(at.x + x - 1.3, at.y, at.z + z - 0.8), new Vector3(at.x + x + 1.3, at.y + 1.3, at.z + z + 0.8)));
    // beside him, those he has found good
    for (let i = 0; i < 7; i++) log(lots, at.x + x + 2.9 + between(-0.06, 0.06), at.y + 0.24 + Math.floor(i / 4) * 0.42, at.z + z - 0.7 + (i % 4) * 0.49 + Math.floor(i / 4) * 0.24, 2.1, 0.47, between(-0.05, 0.05), { kind: 0, color: FIG });
    colliders.push(new Box3(new Vector3(at.x + x + 1.8, at.y, at.z + z - 1), new Vector3(at.x + x + 4, at.y + 0.9, at.z + z + 1.1)));
  }

  // ---------- a hand barrow, for two to carry, half loaded ----------
  {
    const [bx, bz] = [at.x + 6.6, at.z + 11.6];
    for (const s of [-1, 1]) post(5, 0.16, 0.16, bx, at.y + 0.5, bz + s * 0.75);
    for (let i = 0; i < 6; i++) post(0.24, 0.08, 1.7, bx - 1.4 + i * 0.56, at.y + 0.6, bz);
    for (const s of [-1, 1]) for (const d of [-1, 1]) post(0.16, 0.5, 0.16, bx + s * 1.5, at.y + 0.25, bz + d * 0.75);
    for (let i = 0; i < 5; i++) log(lots, bx + between(-0.1, 0.1), at.y + 0.88 + Math.floor(i / 3) * 0.4, bz - 0.48 + (i % 3) * 0.48 + Math.floor(i / 3) * 0.24, 2.5, 0.46, between(-0.04, 0.04), { kind: 0, color: PINE });
    colliders.push(new Box3(new Vector3(bx - 2.5, at.y, bz - 0.9), new Vector3(bx + 2.5, at.y + 1.4, bz + 0.9)));
  }

  // ---------- a ladder against the high stack on the north ----------
  {
    const ladder = new Group();
    for (const s of [-1, 1]) {
      const side = new Mesh(new BoxGeometry(0.16, 9, 0.2), timber);
      side.position.set(s * 0.6, 4.5, 0);
      ladder.add(side);
    }
    for (let i = 0; i < 11; i++) {
      const rung = new Mesh(new CylinderGeometry(0.07, 0.07, 1.2, 8), timber);
      rung.rotation.z = Math.PI / 2;
      rung.position.y = 0.6 + i * 0.78;
      ladder.add(rung);
    }
    ladder.traverse((o) => (o.castShadow = o.receiveShadow = true));
    ladder.position.set(at.x + 2.6, at.y, at.z - half + deep + 2.2);
    ladder.rotation.x = -0.26;
    group.add(ladder);
  }

  // ---------- the logs in which a worm was found, put aside ----------
  const bad: typeof lots = [[], [], []];
  for (let i = 0; i < 13; i++) {
    const row = i < 6 ? 0 : i < 10 ? 1 : 2;
    const n = [i, i - 6, i - 10][row];
    log(bad, at.x + 10.6 + between(-0.25, 0.25), at.y + 0.24 + row * 0.4, at.z + 2.9 + n * 0.52 + row * 0.3, between(2, 2.7), between(0.42, 0.52), between(-0.14, 0.14), { kind: 0, color: 0xa39a88 });
  }
  colliders.push(new Box3(new Vector3(at.x + 9.3, at.y, at.z + 2.6), new Vector3(at.x + 11.9, at.y + 1.2, at.z + 5.8)));

  // ---------- chips and bark on the floor, where they work and swept together in heaps ----------
  const chips = 1500;
  const chip = new InstancedMesh(new CylinderGeometry(0.5, 0.42, 0.025, 5), new MeshStandardMaterial({ map: plank?.map, roughness: 1 }), chips);
  for (let i = 0; i < chips; i++) {
    const [cx, cz, w] = i % 2 ? [[-13.5, 13.6, 2.6], [14.2, 8.6, 2.4], [-4.2, -3.2, 2], [4, -3, 2], [-15.4, 7, 2.4]][(i >> 1) % 5] : [[-10.6, 7.4, 6.5], [-4, 0, 4], [4.2, 0, 4], [0, -13, 9]][(i >> 1) % 4];
    const a = r() * 6.28;
    const d = Math.sqrt(r()) * w;
    const k = i % 2 ? between(0.1, 0.42) : between(0.07, 0.26);
    chip.setMatrixAt(i, new Matrix4().compose(
      new Vector3(at.x + cx + Math.cos(a) * d, at.y + 0.05 + (i % 2 ? (1 - d / w) * 0.22 * r() : 0), at.z + cz + Math.sin(a) * d * 0.8),
      turn.setFromEuler(new Euler(between(-0.12, 0.12), r() * 6.28, between(-0.12, 0.12))), new Vector3(k, 1, k * between(0.25, 0.6)),
    ));
    chip.setColorAt(i, tone.setHex(i % 2 ? 0xa58a72 : i % 3 ? 0xf0d3a6 : 0x8c6c52).multiplyScalar(between(0.9, 2.2)));
  }
  chip.receiveShadow = true;
  group.add(chip);

  // long strips of bark that came off: heaps in the two corners beside the door and low ones where they work. They lie off
  // the ways (from the door to the stacks, between the trestles, and round the free stacks), and nothing is stopped by them.
  const strip = new CylinderGeometry(0.5, 0.5, 1, 5, 1, true, -0.7, 1.4);
  strip.rotateZ(Math.PI / 2); // along x, its hollow side down
  strip.computeBoundingBox();
  strip.translate(0, -strip.boundingBox!.max.y, 0);
  const heaps: [x: number, z: number, wide: number, high: number, count: number][] = [
    [-11.4, 15.3, 3.3, 0.55, 680], [12.6, 15.6, 3.1, 0.5, 620], [-6.9, -2.9, 1.7, 0.26, 150], [1.5, -2.9, 1.5, 0.24, 130], [9.9, -2.4, 1.5, 0.24, 130], [-15.6, 2.4, 1.4, 0.22, 110],
  ];
  const rind = new MeshStandardMaterial({ map: plank?.map, normalMap: plank?.normalMap, color: 0x8a6a4e, roughness: 1, side: DoubleSide });
  if (plank) rind.color.setRGB(2.5, 2.25, 1.95);
  const strips = new InstancedMesh(strip, rind, heaps.reduce((n, h) => n + h[4], 0));
  let at0 = 0;
  for (const [hx, hz, wide, high, count] of heaps) {
    for (let i = 0; i < count; i++) {
      const a = r() * 6.28;
      const d = Math.pow(r(), 0.62);
      const k = between(0.35, 1.5) * (wide > 2 ? 1 : 0.75);
      const w = between(0.1, 0.34);
      strips.setMatrixAt(at0, new Matrix4().compose(
        new Vector3(at.x + hx + Math.cos(a) * d * wide, at.y + 0.07 + (1 - d) * high * Math.sqrt(r()), at.z + hz + Math.sin(a) * d * wide * 0.85),
        turn.setFromEuler(new Euler(between(-0.35, 0.35), r() * 6.28, between(-0.16, 0.16) * (1 - d * 0.7), 'YXZ')), new Vector3(k, w * 0.8, w),
      ));
      strips.setColorAt(at0++, tone.setHex([0xb08a6a, 0x8a6a50, 0xd0a67c, 0x9a8878][i % 4]).multiplyScalar(between(1, 1.9)));
    }
  }
  strips.castShadow = strips.receiveShadow = true;
  group.add(strips);

  const lay = (to: Group, from: typeof lots, mats: [Material, Material], shade = true) => from.forEach((all, k) => {
    if (!all.length) return;
    const m = new InstancedMesh(kinds[k], mats, all.length);
    all.forEach((l, i) => (m.setMatrixAt(i, l.m), m.setColorAt(i, l.c)));
    m.castShadow = shade;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    to.add(m);
  });
  const mats = logMaterials();
  lay(group, stacked, mats, false);
  lay(group, lots, mats);
  const aside = new Group();
  aside.name = 'wormy-logs'; // (contest/course.ts)
  group.add(aside);
  lay(aside, bad, logMaterials(true));

  // where the stack of checked logs for the ma'arachah stands, inside the door (scenario/sources.ts)
  const ready = new Object3D();
  ready.name = 'anchor:wood-ready';
  ready.position.set(at.x - 2.7, at.y, at.z + 10.2);
  group.add(ready);
  return { group, colliders, ready };
}
