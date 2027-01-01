import {
  Box3, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Euler, Group, InstancedMesh, LatheGeometry,
  Matrix4, Mesh, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, RepeatWrapping, SRGBColorSpace, TorusGeometry, Vector2, Vector3, type Material,
} from 'three';
import { photo } from './photoTextures';

/**
 * Inside Lishkat HaMelach, where the salt was, and where the hides of the kodashim were salted (Rambam, Issurei
 * Mizbeach 5:11-13; Middot 5:3).
 *
 * Three bins of loose salt in the middle, before them the Kohen who fills a basket; against the back wall three smaller
 * ones, the middle one with blocks as they were quarried; and a stone table. One walks freely along both side walls and
 * between the two rows.
 *
 * The salt for the korbanot was melach sdomit (Menachot 21a). Blocks from Har Sedom are crystal in thin bands of white,
 * smoky grey and a little brown, half clear; they do not look like building stone.
 *
 * ASSUMPTION: all of the order here, the bins, and that the salt came also in blocks.
 */

/** A small steady random: the same salt at every loading. */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void, seed: number): CanvasTexture {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d')!, dice(seed));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Coarse salt from near: white grains with small grey shadows between. */
const grains = () => canvas(512, 512, (g, r) => {
  g.fillStyle = '#f0eee8';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 15000; i++) {
    const l = 205 + r() * 50;
    g.fillStyle = `rgba(${l},${l},${l - 3},.75)`;
    const s = 2 + r() * 5;
    g.save();
    g.translate(r() * 512, r() * 512);
    g.rotate(r() * 3);
    g.fillRect(-s / 2, -s / 2, s, s * (0.6 + r() * 0.4));
    g.restore();
  }
}, 12);

/** A block of salt from Har Sedom: straight bands, and clouds in them where the crystal is clear. */
const bands = () => canvas(256, 256, (g, r) => {
  for (let y = 0; y < 256;) {
    const h = 2 + r() * r() * 22;
    const k = r();
    const l = r();
    g.fillStyle = k < 0.6 ? `rgb(${222 + l * 26},${220 + l * 26},${214 + l * 26})` : k < 0.9 ? `rgb(${158 + l * 44},${156 + l * 44},${152 + l * 44})` : `rgb(${196 + l * 18},${180 + l * 18},${164 + l * 18})`;
    // (straight, but not ruled: each band swells and thins a little)
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin((x / 256) * 6.283 + y) * 1.2 + (x % 256 ? r() * 1.6 : 0));
    g.lineTo(256, 256);
    g.lineTo(0, 256);
    g.fill();
    y += h;
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = r() < 0.65 ? `rgba(255,254,250,${0.12 + r() * 0.3})` : `rgba(112,108,102,${0.05 + r() * 0.12})`;
    g.beginPath();
    const [x, y, s] = [r() * 256, r() * 256, 3 + r() * 16];
    for (let k = 0; k < 4; k++) g.lineTo(x + Math.cos(k * 1.57 + 0.4) * s * (0.6 + r() * 0.5), y + Math.sin(k * 1.57 + 0.4) * s * 0.6);
    g.fill();
  }
}, 40);

/** Hewn limestone: pale, with pits and soft stains. */
const hewn = () => canvas(256, 256, (g, r) => {
  g.fillStyle = '#e6dfd2';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const big = i < 90;
    g.fillStyle = r() < 0.55 ? `rgba(110,92,66,${big ? 0.1 : 0.05 + r() * 0.25})` : `rgba(255,252,244,${big ? 0.12 : 0.1 + r() * 0.25})`;
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, big ? 10 + r() * 36 : 0.6 + r() * 2.6, big ? 8 + r() * 20 : 0.5 + r() * 1.6, r() * 3, 0, 7);
    g.fill();
  }
}, 55);

/** A box with its corners and edges knocked a little out of true, `n` cuts on each side. */
function rough(w: number, h: number, d: number, n: number, by: number, seed: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d, n, n, n);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    // (the same corner, on each of the sides it is part of, moves alike)
    const q = (k: number) => {
      const s = Math.sin(Math.round(x * 97) * 12.99 + Math.round(y * 89) * 78.23 + Math.round(z * 83) * 37.72 + k * 11.3 + seed) * 43758.5453;
      return s - Math.floor(s) - 0.5;
    };
    const edge = [Math.abs(x) > w * 0.49, Math.abs(y) > h * 0.49, Math.abs(z) > d * 0.49].filter(Boolean).length;
    const inn = 1 - (edge - 1) * by * 0.45;
    at.setXYZ(i, x * inn + q(1) * by * w, y * inn + q(2) * by * h, z * inn + q(3) * by * d);
  }
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/**
 * (x, z): the middle of the room's floor; `y`: its height; `wide`, `deep`: the room inside. The door is in the middle of
 * the north wall, and the Kohen stands just inside it, a little to the west.
 */
export function buildSaltStore(x: number, y: number, z: number, wide: number, deep: number): { group: Group; colliders: Box3[] } {
  const group = new Group();
  const colliders: Box3[] = [];
  const r = dice(613);
  const between = (a: number, b: number) => a + r() * (b - a);
  const turn = new Quaternion();
  const tone = new Color();

  const grain = grains();
  const loose = new MeshStandardMaterial({ map: grain, color: 0xfffaf0, roughness: 0.8 });
  const crystal = new MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.35, flatShading: true });
  const face = hewn();
  const kerb = new MeshStandardMaterial({ map: face, bumpMap: face, bumpScale: 5, color: 0xe4d6bc, roughness: 0.95 });
  const block = new MeshStandardMaterial({ map: bands(), color: 0xfffcf4, roughness: 0.25 });
  const plank = photo('rough_wood');
  const timber = new MeshStandardMaterial({ map: plank?.map, color: 0x8a6a4e, roughness: 0.9, side: DoubleSide });
  if (plank) timber.color.setRGB(2.2, 1.75, 1.3);

  const add = (geo: BufferGeometry, mat: Material, px: number, py: number, pz: number) => {
    const m = new Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const stones: { m: Matrix4; c: Color }[] = [];
  const bits: Matrix4[] = [];
  /** A course of kerb stones from a to b, along x or z. */
  const course = (ax: boolean, a: number, b: number, across: number, base: number, high: number, thick: number) => {
    for (let p = a; p < b - 0.05;) {
      let len = between(0.6, 1.05);
      if (b - p - len < 0.45) len = b - p;
      const mid = p + len / 2;
      turn.setFromEuler(new Euler(0, (ax ? 0 : Math.PI / 2) + between(-0.02, 0.02) + (r() < 0.5 ? Math.PI : 0), 0));
      stones.push({
        m: new Matrix4().compose(new Vector3(ax ? mid : across, base + high / 2, ax ? across : mid), turn, new Vector3(len * 1.005, high * between(0.94, 1.03), thick * between(0.94, 1.05))),
        c: tone.setHex(0xffffff).multiplyScalar(between(0.8, 1.06)).clone(),
      });
      p += len;
    }
  };
  /** A crystal of loose salt. */
  const bit = (px: number, py: number, pz: number, s: number) => {
    turn.setFromEuler(new Euler(r() * 6, r() * 6, r() * 6));
    bits.push(new Matrix4().compose(new Vector3(px, py, pz), turn, new Vector3(s, s * between(0.6, 1), s * between(0.6, 1))));
  };
  /** A heap of salt `w` by `d` inside its bin, `low` at the kerb and `high` in the middle. */
  const heap = (hx: number, hz: number, w: number, d: number, low: number, high: number, count: number) => {
    const [n, k] = [34, 30];
    const g = new PlaneGeometry(w, d, n, k);
    g.rotateX(-Math.PI / 2);
    const at = g.attributes.position;
    const uv = g.attributes.uv;
    const [cx, cz, p1, p2] = [between(-0.12, 0.12) * w, between(-0.12, 0.12) * d, r() * 6, r() * 6];
    const top = (px: number, pz: number) => {
      const a = Math.atan2(pz - cz, px - cx);
      const e = Math.hypot((px - cx) / (w * 0.56), (pz - cz) / (d * 0.56)) * (1 + 0.07 * Math.sin(a * 3 + p1) + 0.04 * Math.sin(a * 7 + p2));
      // (loose salt lies at a steady slope, a little rounded at its top and its foot)
      const s = Math.max(0, 1 - Math.sqrt(e * e + 0.02));
      const h = low + (high - low) * s + 0.03 * Math.sin(px * 7 + p1) * Math.sin(pz * 6 + p2);
      // at the kerb it is never above it
      return Math.min(h, low + 0.06 + 1.5 * Math.min(w / 2 - Math.abs(px), d / 2 - Math.abs(pz)));
    };
    for (let i = 0; i < at.count; i++) {
      const [px, pz] = [at.getX(i), at.getZ(i)];
      at.setY(i, top(px, pz) + between(-0.014, 0.014));
      uv.setXY(i, px / 1.5, pz / 1.5);
    }
    g.computeVertexNormals();
    add(g, loose, hx, y, hz);
    for (let i = 0; i < count; i++) {
      const [px, pz] = [between(-0.49, 0.49) * w, between(-0.49, 0.49) * d];
      bit(hx + px, y + top(px, pz) + 0.01, hz + pz, between(0.02, 0.065) * (r() < 0.05 ? 2 : 1));
    }
  };
  /** `n` bins side by side round `cx`; (w, d): each of them from kerb to kerb; `rows` courses high. */
  const bins = (cx: number, cz: number, n: number, w: number, d: number, rows: number, fill: (i: number, bx: number, top: number) => void) => {
    const t = 0.42;
    const h = 0.42;
    const x0 = cx - (n * w) / 2;
    for (let row = 0; row < rows; row++) {
      for (const s of [-1, 1]) course(true, x0 - t / 2, x0 + n * w + t / 2, cz + (s * d) / 2, y + row * h, h, t);
      for (let i = 0; i <= n; i++) course(false, cz - d / 2 + t / 2, cz + d / 2 - t / 2, x0 + i * w, y + row * h, h, t);
    }
    for (let i = 0; i < n; i++) fill(i, x0 + (i + 0.5) * w, rows * h);
    colliders.push(new Box3(new Vector3(x0 - t / 2, y, cz - d / 2 - t / 2), new Vector3(x0 + n * w + t / 2, y + rows * h + 0.7, cz + d / 2 + t / 2)));
  };

  // the bins in the middle: `side` is left free along each side wall
  const side = 2.7;
  const w = (wide - side * 2) / 3;
  const mid = z - deep / 2 + 5.5;
  bins(x, mid, 3, w, 2.8, 1, (i, bx) => heap(bx, mid, w - 0.38, 2.42, 0.26, [1.35, 1.5, 1.15][i], 480));
  // those at the back, a little toward the west, for the table stands on the east
  const back = z + deep / 2 - 1.05;
  bins(x - 0.9, back, 3, 2, 1.55, 2, (i, bx, top) => {
    heap(bx, back, 1.62, 1.17, top - 0.16, i === 1 ? top - 0.08 : top + 0.5, 110);
    if (i !== 1) return;
    // blocks as they came from Har Sedom
    for (const [dx, dy, dz, s, yaw] of [[-0.42, 0.2, 0.1, 0.72, 0.3], [0.4, 0.17, 0.2, 0.64, 1.1], [0.1, 0.13, -0.33, 0.5, 2], [-0.02, 0.62, 0.1, 0.66, 0.8]]) {
      const b = add(rough(1, 0.74, 0.84, 2, 0.17, dx * 10), block, bx + dx, y + top + dy, back + dz);
      b.scale.setScalar(s);
      b.rotation.set(between(-0.25, 0.25), yaw, between(-0.3, 0.3));
    }
  });

  // a stone table in the south-east corner, a block on it, a wooden scoop and a bowl of stone; a basket below
  const [tx, tz] = [x + wide / 2 - 1.5, z + deep / 2 - 0.95];
  add(rough(2.4, 0.3, 1.4, 4, 0.02, 3), kerb, tx, y + 1.35, tz);
  for (const s of [-1, 1]) add(rough(0.42, 1.2, 1.1, 3, 0.03, s), kerb, tx + s * 0.8, y + 0.6, tz);
  colliders.push(new Box3(new Vector3(tx - 1.2, y, tz - 0.7), new Vector3(tx + 1.2, y + 1.5, tz + 0.7)));
  const big = add(rough(1, 0.74, 0.84, 2, 0.17, 9), block, tx + 0.5, y + 1.78, tz + 0.1);
  big.scale.set(0.95, 0.85, 0.85);
  big.rotation.set(0.05, 0.5, 0.06);
  const lathe = (p: [number, number][], n = 20) => new LatheGeometry(p.map(([a, b]) => new Vector2(a, b)), n);
  const scoop = new Group();
  const cup = new Mesh(lathe([[0, 0], [0.12, 0.02], [0.2, 0.1], [0.22, 0.2], [0.19, 0.2], [0.16, 0.1], [0, 0.04]]), timber);
  const grip = new Mesh(new CylinderGeometry(0.03, 0.035, 0.6, 8), timber);
  grip.rotation.z = Math.PI / 2 - 0.25;
  grip.position.set(0.48, 0.2, 0);
  scoop.add(cup, grip);
  scoop.position.set(tx - 0.5, y + 1.5, tz - 0.1);
  scoop.rotation.y = 0.7;
  scoop.traverse((o) => (o.castShadow = o.receiveShadow = true));
  group.add(scoop);

  // baskets woven in rounds: one below the table, and one beside the Kohen, being filled
  const weave = canvas(256, 128, (g, q) => {
    g.fillStyle = '#5b4222';
    g.fillRect(0, 0, 256, 128);
    for (let row = 0; row < 11; row++) for (let i = 0; i < 16; i++) {
      const l = 150 + q() * 60;
      g.fillStyle = `rgb(${l},${l * 0.78},${l * 0.48})`;
      g.beginPath();
      g.ellipse(i * 16 + (row % 2) * 8 + 4, row * 12 + 5, 8.6, 4.6, 0, 0, 7);
      g.fill();
    }
  }, 5);
  weave.repeat.set(3, 1);
  const wicker = new MeshStandardMaterial({ map: weave, bumpMap: weave, bumpScale: 3, roughness: 1, side: DoubleSide });
  const basket = (bx: number, bz: number, s: number, full: boolean) => {
    const b = new Group();
    b.add(new Mesh(lathe([[0, 0.02], [0.33, 0.02], [0.4, 0.15], [0.47, 0.4], [0.46, 0.6]], 28), wicker));
    const rim = new Mesh(new TorusGeometry(0.46, 0.035, 8, 28), wicker);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.6;
    b.add(rim);
    for (const e of [-1, 1]) {
      const h = new Mesh(new TorusGeometry(0.12, 0.026, 6, 14, Math.PI), wicker);
      h.position.set(e * 0.46, 0.6, 0);
      h.rotation.y = Math.PI / 2;
      b.add(h);
    }
    b.traverse((o) => (o.castShadow = o.receiveShadow = true));
    b.position.set(bx, y, bz);
    b.scale.setScalar(s);
    group.add(b);
    if (full) {
      const g = new CylinderGeometry(0.06, 0.45, 0.22, 20, 4);
      add(g, loose, bx, y + 0.56 * s, bz).scale.setScalar(s);
      for (let i = 0; i < 90; i++) {
        const a = r() * 6.28;
        const d = Math.sqrt(r()) * 0.42;
        bit(bx + Math.cos(a) * d * s, y + (0.67 - d * 0.5) * s, bz + Math.sin(a) * d * s, between(0.035, 0.08));
      }
    }
  };
  basket(tx, tz - 0.1, 1, false);
  basket(x - 1.75, mid - 2.35, 1, true);

  // what was spilled, by the kerbs, where no one's way is hidden by it
  for (let i = 0; i < 260; i++) {
    const front = i % 3 > 0;
    bit(x + between(-0.5, 0.5) * w * 3, y + 0.05, front ? mid - 1.65 - Math.abs(between(-1, 1) * r()) * 0.7 : back - 1.05 - r() * r() * 0.7, between(0.02, 0.06));
  }

  const many = (geo: BufferGeometry, mat: Material, all: Matrix4[], shade: boolean, colors?: Color[]) => {
    const m = new InstancedMesh(geo, mat, all.length);
    all.forEach((o, i) => {
      m.setMatrixAt(i, o);
      if (colors) m.setColorAt(i, colors[i]);
    });
    m.castShadow = shade;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  };
  many(rough(1, 1, 1, 3, 0.055, 1), kerb, stones.map((s) => s.m), true, stones.map((s) => s.c));
  many(new OctahedronGeometry(0.55, 0), crystal, bits, false);
  return { group, colliders };
}
