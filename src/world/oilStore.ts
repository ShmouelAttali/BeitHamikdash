import {
  Box3, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh,
  MeshStandardMaterial, Object3D, Quaternion, RepeatWrapping, SRGBColorSpace, TorusGeometry, Vector2, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { photo } from './photoTextures';

/**
 * Inside Lishkat Beit Shemaniyah, in the south-west corner of Ezrat Nashim, where the wine and the oil were kept
 * (Abba Shaul, Middot 2:5). The court is open to the sky, as the four corner chambers were.
 *
 * Jars stand in two rows along three walls, on low timber stands with feet of stone: the oil on the east and the south,
 * in round jars, and the wine on the west, in tall ones. On the west, near the door, is a stone table with what one
 * measures and pours with. The middle is clear.
 *
 * ASSUMPTION: all of the order here, how many jars there were and their shapes, and the table. The source says only
 * what was kept here. The cups and bowls are of stone, which does not become tamei (Keilim 10:1).
 */

/** A small steady random: the same jars at every loading. */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Fired clay: thin rings from the wheel, lighter and darker clouds from the kiln, grains, and (`oily`) dark runs below the mouth. */
function clayTexture(oily: boolean): CanvasTexture {
  const [W, H] = [512, 512];
  const c = document.createElement('canvas');
  [c.width, c.height] = [W, H];
  const g = c.getContext('2d')!;
  const r = dice(oily ? 31 : 77);
  g.fillStyle = '#e8d9cc';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const [x, y, s] = [r() * W, r() * H, 40 + r() * 110];
    for (const dx of [-W, 0, W]) { // (the two sides of the picture meet at the back of the jar)
      const f = g.createRadialGradient(x + dx, y, 0, x + dx, y, s);
      const k = i % 3 === 0 ? '255,246,232' : i % 3 === 1 ? '150,96,72' : '120,92,80';
      f.addColorStop(0, `rgba(${k},${0.1 + r() * 0.16})`);
      f.addColorStop(1, `rgba(${k},0)`);
      g.fillStyle = f;
      g.fillRect(0, 0, W, H);
    }
  }
  for (let y = 0; y < H; y += 3 + r() * 7) {
    g.fillStyle = r() < 0.55 ? `rgba(92,52,36,${0.05 + r() * 0.13})` : `rgba(255,244,226,${0.05 + r() * 0.13})`;
    g.fillRect(0, y, W, 1 + r() * 2);
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(70,42,30,.28)' : 'rgba(255,248,236,.3)';
    g.fillRect(r() * W, r() * H, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  if (oily) {
    for (let i = 0; i < 9; i++) {
      const x = r() * W;
      const w = 5 + r() * 15;
      const len = 60 + r() * 190;
      const f = g.createLinearGradient(0, 30, 0, 30 + len);
      f.addColorStop(0, 'rgba(70,38,18,.5)');
      f.addColorStop(1, 'rgba(70,38,18,0)');
      g.fillStyle = f;
      g.beginPath();
      g.ellipse(x, 30 + len / 2, w / 2, len / 2, 0, 0, 7);
      g.fill();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Hewn limestone: pale, with pits and soft stains. */
function stoneTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = dice(55);
  g.fillStyle = '#e6dfd2';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const big = i < 90;
    g.fillStyle = r() < 0.55 ? `rgba(110,92,66,${big ? 0.07 : 0.05 + r() * 0.22})` : `rgba(255,252,244,${big ? 0.12 : 0.1 + r() * 0.25})`;
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, big ? 10 + r() * 36 : 0.6 + r() * 2.4, big ? 8 + r() * 20 : 0.5 + r() * 1.4, r() * 3, 0, 7);
    g.fill();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const lathe = (points: [number, number][], sides: number): BufferGeometry => new LatheGeometry(points.map(([a, d]) => new Vector2(a, d)), sides);

/** A handle from the shoulder to the neck: a bow of clay, its two ends inside the jar. */
function ear(out: number, y: number, size: number, thick: number, side: number): BufferGeometry {
  const g = new TorusGeometry(size, thick, 6, 12, Math.PI);
  g.rotateZ(-Math.PI / 2);
  g.translate(out, y, 0);
  if (side < 0) g.rotateY(Math.PI);
  return g;
}

/** The jars, each about its own height; the lid is a separate shape. */
const ROUND: [number, number][] = [[0, 0], [0.24, 0], [0.34, 0.1], [0.52, 0.42], [0.62, 0.8], [0.63, 1.08], [0.55, 1.36], [0.4, 1.56], [0.29, 1.65], [0.27, 1.74], [0.34, 1.8], [0.35, 1.85], [0.29, 1.86], [0.24, 1.78]];
const TALL: [number, number][] = [[0, 0], [0.17, 0], [0.22, 0.1], [0.34, 0.5], [0.44, 1], [0.47, 1.4], [0.42, 1.68], [0.26, 1.84], [0.18, 1.92], [0.17, 2.1], [0.23, 2.18], [0.23, 2.23], [0.18, 2.24], [0.14, 2.14]];

/** `at`: the middle of the chamber, on its floor; `half`: from there to each wall. */
export function buildOilStore(at: Vector3, half: number): { group: Group; colliders: Box3[] } {
  const group = new Group();
  const colliders: Box3[] = [];
  const r = dice(2718);
  const between = (a: number, b: number) => a + r() * (b - a);
  const grain = photo('rough_wood');
  const timber = new MeshStandardMaterial({ map: grain?.map, normalMap: grain?.normalMap, roughness: 0.95 });
  if (grain) timber.color.setRGB(1.75, 1.45, 1.15); // (the picture is of dark old wood)
  else timber.color.setHex(0x7d6a52);
  const hewn = stoneTexture();
  const rock = new MeshStandardMaterial({ map: hewn, bumpMap: hewn, bumpScale: 3, color: 0xe2d6bf, roughness: 0.95 });
  const chalk = new MeshStandardMaterial({ color: 0xe6dfcf, roughness: 0.8 }); // vessels turned from soft stone
  const oilClay = new MeshStandardMaterial({ map: clayTexture(true), roughness: 0.78 });
  const wineClay = new MeshStandardMaterial({ map: clayTexture(false), roughness: 0.88 });

  const small = new MeshStandardMaterial({ map: wineClay.map, color: 0xd8a684, roughness: 0.8 }); // the jugs (the jars have each its own colour)

  const put = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, shade = true) => {
    const m = new Mesh(geo, mat);
    m.position.set(at.x + x, at.y + y, at.z + z);
    m.castShadow = shade;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const plain = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
  const jar = (shape: [number, number][], e: [number, number, number, number]) => mergeGeometries([lathe(shape, 22), ear(...e, 1), ear(...e, -1)].map(plain))!;
  const kinds = [
    { geo: jar(ROUND, [0.34, 1.5, 0.2, 0.05]), mat: oilClay, mouth: 1.85, lid: 0.33, wide: 1.86, colors: [0xd8a684, 0xcc9270, 0xe2bd9c, 0xd6ad8c] },
    { geo: jar(TALL, [0.22, 1.9, 0.19, 0.045]), mat: wineClay, mouth: 2.23, lid: 0.22, wide: 1.42, colors: [0xdcb595, 0xe6c8aa, 0xd0a080, 0xd8b08f] },
  ];
  const places: { m: Matrix4; c: Color }[][] = [[], []];
  const lids: { m: Matrix4; c: Color }[] = [];
  const turn = new Quaternion();
  const LOW = 0.52; // the top of the stands

  /** A stand along a wall with two rows of jars on it. (x, z): its middle; `along`: the way it runs; `len`: its length. */
  const stand = (x: number, z: number, along: 'x' | 'z', len: number, kind: 0 | 1) => {
    const ax = along === 'x';
    const k = kinds[kind];
    const deep = k.wide * 2 + 0.3;
    for (const s of [-1, 0, 1]) { // three long planks
      const d = s * deep * 0.34;
      put(new BoxGeometry(ax ? len : deep * 0.3, 0.16, ax ? deep * 0.3 : len), timber, x + (ax ? 0 : d), LOW - 0.08, z + (ax ? d : 0));
    }
    const feet = Math.max(2, Math.round(len / 3.4));
    for (let i = 0; i < feet; i++) {
      const a = (i / (feet - 1) - 0.5) * (len - 0.9);
      put(new BoxGeometry(ax ? 0.62 : deep * 0.92, LOW - 0.16, ax ? deep * 0.92 : 0.62), rock, x + (ax ? a : 0), (LOW - 0.16) / 2, z + (ax ? 0 : a));
    }
    const n = Math.floor((len - 0.2) / k.wide);
    for (const row of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5 - n / 2) * (len / n) + between(-0.05, 0.05);
        const d = (row * k.wide) / 2 + between(-0.05, 0.05);
        const size = between(1.14, 1.3);
        const pos = new Vector3(at.x + x + (ax ? a : d), at.y + LOW, at.z + z + (ax ? d : a));
        const color = new Color(k.colors[Math.floor(r() * 4)]).multiplyScalar(between(0.88, 1.1));
        turn.setFromEuler(new Euler(0, r() * 6.28, 0));
        places[kind].push({ m: new Matrix4().compose(pos, turn, new Vector3(size, size, size)), c: color });
        const top = pos.clone().setY(pos.y + k.mouth * size);
        turn.setFromEuler(new Euler(between(-0.03, 0.03), r() * 6.28, between(-0.03, 0.03)));
        lids.push({ m: new Matrix4().compose(top, turn, new Vector3(k.lid * size, size, k.lid * size)), c: color.clone().lerp(new Color(0xd9c3a4), 0.45) });
      }
    }
    const [hx, hz] = ax ? [len / 2, deep / 2] : [deep / 2, len / 2];
    colliders.push(new Box3(new Vector3(at.x + x - hx, at.y, at.z + z - hz), new Vector3(at.x + x + hx, at.y + LOW + 2.4, at.z + z + hz)));
  };

  // (the chamber's walls stand about half an amah inside `half`, and the door is in the middle of the north)
  const back = half - 2.75;
  for (const s of [-1, 0, 1]) stand(s * 10.4, back, 'x', 9.6, 0);
  for (const s of [-11.4, -1, 9.4]) stand(back, s, 'z', 9.6, 0);
  for (const s of [-1, 9.4]) stand(-back - 0.45, s, 'z', 9.6, 1);

  const many = (geo: BufferGeometry, mat: Material, all: { m: Matrix4; c: Color }[]) => {
    const m = new InstancedMesh(geo, mat, all.length);
    all.forEach((l, i) => (m.setMatrixAt(i, l.m), m.setColorAt(i, l.c)));
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  };
  kinds.forEach((k, i) => many(k.geo, k.mat, places[i]));
  many(lathe([[0, -0.03], [1.12, -0.03], [1.14, 0.03], [0.9, 0.08], [0.25, 0.11], [0.2, 0.2], [0.12, 0.23], [0, 0.23]], 16), wineClay, lids);

  // ---------- the stone table, on the west near the door, with what one measures and pours with ----------
  {
    const [tx, tz] = [-half + 2.6, -11.2];
    put(new BoxGeometry(2, 0.34, 6.4), rock, tx, 1.5, tz);
    for (const s of [-1, 1]) put(new BoxGeometry(1.6, 1.34, 0.9), rock, tx, 0.67, tz + s * 2.3);
    colliders.push(new Box3(new Vector3(at.x + tx - 1, at.y, at.z + tz - 3.2), new Vector3(at.x + tx + 1, at.y + 1.7, at.z + tz + 3.2)));
    const jug = mergeGeometries([lathe([[0, 0], [0.15, 0], [0.26, 0.16], [0.27, 0.34], [0.14, 0.52], [0.1, 0.62], [0.15, 0.7], [0.11, 0.69]], 18), ear(0.13, 0.49, 0.14, 0.028, 1)].map(plain))!;
    for (const [jx, jz, k] of [[0.3, -2.5, 1], [-0.35, -2, 1.15], [0.35, -1.5, 0.85], [-0.3, -1.1, 1]]) {
      const m = put(jug, small, tx + jx, 1.67, tz + jz);
      m.scale.setScalar(k);
      m.rotation.y = r() * 6;
    }
    // cups of stone, from large to small, with a handle on each side, as a measure is held
    const cup = mergeGeometries([lathe([[0, 0], [0.2, 0], [0.22, 0.04], [0.24, 0.5], [0.2, 0.5], [0.18, 0.07], [0, 0.07]], 18), ear(0.22, 0.27, 0.1, 0.03, 1)].map(plain))!;
    for (const [i, k] of [1.25, 1, 0.78, 0.58].entries()) {
      const m = put(cup, chalk, tx - 0.25, 1.67, tz - 0.1 + i * 0.66);
      m.scale.setScalar(k);
    }
    const bowl = lathe([[0, 0], [0.24, 0], [0.5, 0.3], [0.56, 0.42], [0.5, 0.42], [0.42, 0.28], [0, 0.07]], 24);
    put(bowl, chalk, tx + 0.25, 1.67, tz + 2.4);
    put(bowl, chalk, tx + 0.2, 0, tz - 0.5).scale.setScalar(1.25);
    const pot = put(kinds[0].geo, small, tx, 0, tz + 0.9);
    pot.scale.setScalar(0.62);
  }

  // where the kuz stands, on a block by the table (scenario/sources.ts)
  const kuz = new Object3D();
  kuz.name = 'anchor:oil-block';
  kuz.position.set(at.x - 13.6, at.y, at.z - 11.2);
  group.add(kuz);

  // by the man who draws the oil, a low block of stone with an open jug on it
  put(new CylinderGeometry(0.5, 0.55, 0.7, 14), rock, 1.9, 0.35, back - 2.5);
  put(mergeGeometries([plain(lathe([[0, 0], [0.16, 0], [0.3, 0.18], [0.31, 0.4], [0.17, 0.6], [0.13, 0.72], [0.19, 0.82], [0.14, 0.8]], 18))])!, small, 1.9, 0.7, back - 2.5);
  return { group, colliders };
}
