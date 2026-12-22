import { BoxGeometry, BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { photo } from './photoTextures';
import { weatherStone } from './stoneShader';
import { ashlarTexture, herodianAshlarTexture } from './textures';
import { terrainHeight, pathDist, VALLEYS } from './terrain';

/**
 * Jerusalem around Har HaBayit, seen from Har HaBayit and from the air in the opening.
 * ASSUMPTION, all of it: there is no exact source for the city as there is for the Mikdash
 * (Middot). The layout follows Josephus (Wars 5:4) and the usual reconstruction (the Holyland
 * model): the First Wall round the Upper City and the City of David, the Second Wall to the
 * north, the Antonia at Har HaBayit's north-west corner, Herod's palace with its three towers
 * (Hippicus, Phasael, Mariamne) on the west, the Shiloach pool at the southern end, and the
 * stairs up to the Chulda gates in the south. Houses are plain flat-roofed blocks.
 *
 * Built for little cost: the walls and buildings are one merged mesh per material, the houses
 * one InstancedMesh; nothing casts shadows (the shadow box only covers the courts anyway).
 */

type P = [number, number];
const h = terrainHeight;

/** A box whose UVs repeat the texture every `tile` amot on each face. */
function box(w: number, hh: number, d: number, tile: number): BufferGeometry {
  const g = new BoxGeometry(w, hh, d);
  const uv = g.getAttribute('uv');
  // BoxGeometry faces, 4 vertices each: +x, -x, +y, -y, +z, -z
  const size: [number, number][] = [[d, hh], [d, hh], [w, d], [w, d], [w, hh], [w, hh]];
  for (let i = 0; i < uv.count; i++) {
    const [su, sv] = size[Math.floor(i / 4)];
    uv.setXY(i, (uv.getX(i) * su) / tile, (uv.getY(i) * sv) / tile);
  }
  return g;
}

/** A box standing on the ground at (x, z), from below the lowest ground under it up to `top` above the highest. */
function onGround(x: number, z: number, w: number, d: number, top: number, tile: number, yaw = 0, sink = 6): BufferGeometry {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let lo = Infinity;
  let hi = -Infinity;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]] as const) {
    const px = x + (a * w * c) / 2 - (b * d * s) / 2;
    const pz = z + (a * w * s) / 2 + (b * d * c) / 2;
    const y = h(px, pz);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  const bottom = lo - sink;
  const g = box(w, hi + top - bottom, d, tile);
  g.rotateY(-yaw);
  g.translate(x, (bottom + hi + top) / 2, z);
  return g;
}

/** A city wall along a line, with a tower every `every` amot. */
function wall(path: P[], height: number, thick: number, tile: number, out: BufferGeometry[], every = 140): void {
  let since = every;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i];
    const [bx, bz] = path[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const yaw = Math.atan2(bz - az, bx - ax);
    const n = Math.max(1, Math.ceil(len / 30));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      out.push(onGround(ax + (bx - ax) * t, az + (bz - az) * t, len / n + 0.6, thick, height, tile, yaw));
    }
    for (let d = 0; d < len; d += 10) {
      since += 10;
      if (since < every) continue;
      since = 0;
      const t = d / len;
      out.push(onGround(ax + (bx - ax) * t, az + (bz - az) * t, 16, 16, height + 9, tile, yaw));
    }
  }
  // a tower at the end too
  const [ex, ez] = path[path.length - 1];
  out.push(onGround(ex, ez, 16, 16, height + 9, tile));
}

/** Inside a polygon (even-odd). */
function inside(x: number, z: number, poly: P[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// ---- the plan (amot; +X east, +Z south; Har HaBayit is -250..250) ----

/** Herod's palace and its three towers, on the west of the Upper City (Wars 5:4:3-4). */
const PALACE = { x0: -1640, x1: -1460, z0: -170, z1: 420 };
const TOWERS: { x: number; z: number; w: number; top: number }[] = [
  { x: -1620, z: -230, w: 30, top: 80 }, // Hippicus
  { x: -1540, z: -235, w: 34, top: 90 }, // Phasael
  { x: -1460, z: -225, w: 24, top: 55 }, // Mariamne
];

/** The First Wall: from Hippicus east to Har HaBayit, and round the Upper City and the City of David. */
const FIRST_WALL: P[][] = [
  [[-1620, -230], [-1100, -250], [-700, -230], [-420, -170], [-262, -130]],
  [[-1620, -230], [-1700, 200], [-1660, 800], [-1400, 1350], [-900, 1680], [-400, 1760], [-60, 1700], [150, 1560], [260, 1150], [300, 700], [290, 300], [262, 262]],
];
/** The Second Wall, round the northern quarter, from the Gennath gate to the Antonia. */
const SECOND_WALL: P[] = [[-1150, -250], [-1120, -650], [-850, -900], [-500, -880], [-300, -620], [-230, -360]];

/** Where people lived: inside the walls, off the valley floors. */
const QUARTERS: { poly: P[]; share: number }[] = [
  // the Upper City
  { poly: [[-1640, -200], [-420, -160], [-360, 300], [-300, 900], [-420, 1600], [-900, 1640], [-1380, 1320], [-1640, 800]], share: 0.5 },
  // the Lower City and the City of David
  { poly: [[-300, 300], [270, 300], [280, 700], [240, 1150], [130, 1540], [-60, 1660], [-300, 1650], [-240, 900]], share: 0.3 },
  // the northern quarter, inside the Second Wall
  { poly: [[-1120, -270], [-1100, -640], [-840, -870], [-520, -850], [-320, -600], [-270, -270]], share: 0.2 },
];

export function buildJerusalem(o: { low?: boolean } = {}): Group {
  const group = new Group();
  group.name = 'jerusalem';
  const her = photo('sandstone_courses') ?? { ...herodianAshlarTexture(), size: 12 };
  const stoneTile = her.size;
  const stoneMat = new MeshStandardMaterial({ map: her.map, normalMap: her.normalMap, roughnessMap: her.roughnessMap, color: 0xe8dcc4 });
  weatherStone(stoneMat, { courses: photo('sandstone_courses') ? 'photo' : 6, streaks: 0.18 });
  const parts: BufferGeometry[] = [];

  // --- the walls ---
  for (const p of FIRST_WALL) wall(p, 26, 8, stoneTile, parts);
  wall(SECOND_WALL, 24, 7, stoneTile, parts);

  // --- the Antonia, at the north-west corner of Har HaBayit (Wars 5:5:8): a raised fortress with four corner towers ---
  {
    const x0 = -250;
    const x1 = -80;
    const z0 = -360;
    const z1 = -258;
    parts.push(onGround((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 38, stoneTile, 0, 10));
    const corner = (x: number, z: number, top: number) => parts.push(onGround(x, z, 22, 22, top, stoneTile));
    corner(x0 + 11, z0 + 11, 58);
    corner(x1 - 11, z0 + 11, 58);
    corner(x0 + 11, z1 - 11, 58);
    corner(x1 - 11, z1 - 11, 78); // the south-east tower, higher, looking over the Mikdash
  }

  // --- Herod's palace and its towers ---
  {
    const { x0, x1, z0, z1 } = PALACE;
    parts.push(onGround((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 14, stoneTile, 0, 10)); // the raised court
    for (const [cz, len] of [[-90, 120], [300, 150]] as const) parts.push(onGround((x0 + x1) / 2, cz, x1 - x0 - 30, len, 40, stoneTile)); // the two wings
    for (const t of TOWERS) parts.push(onGround(t.x, t.z, t.w, t.w, t.top, stoneTile));
  }

  // --- the stairs up to the Chulda gates, along the south wall (ASSUMPTION: one broad stair) ---
  {
    const steps = 24;
    const x0 = -125;
    const x1 = 65;
    const z0 = 256; // the wall's outer face
    const run = 92;
    for (let i = 0; i < steps; i++) {
      const top = -1 - (i * 47) / steps;
      const g = box(x1 - x0, top + 70, run / steps + 0.05, stoneTile);
      g.translate((x0 + x1) / 2, (top - 70) / 2, z0 + (i + 0.5) * (run / steps));
      parts.push(g);
    }
  }

  // --- the Shiloach pool, at the foot of the City of David (stepped on its sides) ---
  const pool = { x: -40, z: 1585, w: 120, d: 70 };
  {
    const y = h(pool.x, pool.z);
    for (let k = 0; k < 4; k++) {
      const inset = k * 5;
      const g = box(pool.w + 30 - inset * 2, 4, pool.d + 30 - inset * 2, stoneTile);
      g.translate(pool.x, y - 1 - k * 1.5, pool.z);
      parts.push(g);
    }
  }

  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  for (const g of parts) g.dispose();
  const city = new Mesh(merged, stoneMat);
  city.name = 'jerusalem-walls';
  city.matrixAutoUpdate = false;
  group.add(city);

  const water = new Mesh(
    new PlaneGeometry(pool.w + 6, pool.d + 6).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: 0x3f6f78, roughness: 0.08, metalness: 0.1 }),
  );
  water.position.set(pool.x, h(pool.x, pool.z) - 3.5, pool.z);
  water.name = 'shiloach-water';
  group.add(water);

  // --- the houses: flat-roofed blocks, packed along the slopes ---
  {
    const lime = photo('castle_wall_varriation') ?? { ...ashlarTexture(), size: 12 };
    const houseMat = new MeshStandardMaterial({ map: lime.map, normalMap: lime.normalMap, roughness: 0.9 });
    const total = o.low ? 2000 : 4000;
    const geo = box(1, 1, 1, 1);
    geo.translate(0, 0.5, 0);
    // stretch the texture with each house: about one tile per house side
    const mesh = new InstancedMesh(geo, houseMat, total);
    mesh.name = 'jerusalem-houses';
    let seed = 1234;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const col = new Color();
    const keepOut = (x: number, z: number) =>
      (Math.abs(x) < 275 && Math.abs(z) < 275) || // Har HaBayit and the street round it
      (x > -265 && x < -65 && z > -375 && z < -245) || // the Antonia
      (x > PALACE.x0 - 30 && x < PALACE.x1 + 30 && z > PALACE.z0 - 50 && z < PALACE.z1 + 20) ||
      (x > -140 && x < 80 && z > 250 && z < 360) || // the stairs
      Math.hypot(x - pool.x, z - pool.z) < 90 ||
      VALLEYS.some((v) => v.name !== 'tyropoeon' && pathDist(x, z, v.path) < v.width * 0.55) ||
      [...FIRST_WALL, SECOND_WALL].some((p) => pathDist(x, z, p) < 14);
    let n = 0;
    for (let tries = 0; n < total && tries < total * 30; tries++) {
      const r = rnd();
      let acc = 0;
      const qtr = QUARTERS.find((qq) => (acc += qq.share) >= r) ?? QUARTERS[0];
      // a random point in the quarter's bounding box, kept if inside
      const xs = qtr.poly.map((p) => p[0]);
      const zs = qtr.poly.map((p) => p[1]);
      const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs));
      const z = Math.min(...zs) + rnd() * (Math.max(...zs) - Math.min(...zs));
      if (!inside(x, z, qtr.poly) || keepOut(x, z)) continue;
      // not on a steep slope
      const slope = Math.hypot(h(x + 6, z) - h(x - 6, z), h(x, z + 6) - h(x, z - 6)) / 12;
      if (slope > 0.45) continue;
      const w = 10 + rnd() * 14;
      const d = 10 + rnd() * 14;
      const tall = 7 + rnd() * (rnd() < 0.15 ? 12 : 6);
      // houses follow the streets, which run roughly along the slope's contours
      const yaw = Math.atan2(h(x, z + 6) - h(x, z - 6), h(x + 6, z) - h(x - 6, z)) + (rnd() - 0.5) * 0.4;
      let lo = Infinity;
      for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) lo = Math.min(lo, h(x + a * w, z + b * d));
      const top = h(x, z) + tall;
      q.setFromAxisAngle(up, -yaw);
      m.compose(new Vector3(x, lo - 3, z), q, new Vector3(w, top - lo + 3, d));
      mesh.setMatrixAt(n, m);
      // pale limestone, some whitewashed, some darker and older
      const v = rnd();
      col.setRGB(0.68 + v * 0.18, 0.6 + v * 0.17, 0.48 + v * 0.17);
      mesh.setColorAt(n, col);
      n++;
    }
    mesh.count = n;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }

  for (const c of group.children) {
    c.castShadow = false;
    c.receiveShadow = false;
  }
  return group;
}

/** Where olive trees may grow: outside the city and off the roads. */
export function outsideCity(x: number, z: number): boolean {
  if (QUARTERS.some((q) => inside(x, z, q.poly))) return false;
  if (x > -265 && x < -65 && z > -375 && z < -245) return false;
  if (x > PALACE.x0 - 40 && x < PALACE.x1 + 40 && z > PALACE.z0 - 60 && z < PALACE.z1 + 30) return false;
  return ![...FIRST_WALL, SECOND_WALL].some((p) => pathDist(x, z, p) < 20);
}
