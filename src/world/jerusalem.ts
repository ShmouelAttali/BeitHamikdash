import { BoxGeometry, BufferGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { photo } from './photoTextures';
import { weatherStone } from './stoneShader';
import { herodianAshlarTexture } from './textures';
import { buildHouses, type Quarter } from './houses';
import { terrainHeight, pathDist, VALLEYS } from './terrain';

/**
 * Jerusalem around Har HaBayit, seen from Har HaBayit and from the air in the opening.
 * ASSUMPTION, all of it: there is no exact source for the city as there is for the Mikdash
 * (Middot). The layout follows Josephus (Wars 5:4) and the usual reconstruction (the Holyland
 * model): the First Wall round the Upper City and the City of David, the Second Wall to the
 * north, the Antonia at Har HaBayit's north-west corner, Herod's palace with its three towers
 * (Hippicus, Phasael, Mariamne) on the west, the Shiloach pool at the southern end, and the
 * stairs up to the Chulda gates in the south. The houses are in houses.ts.
 *
 * Built for little cost: the walls and buildings are one merged mesh, the houses one for each
 * part of the city; nothing casts shadows (the shadow box only covers the courts anyway).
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
function onGround(x: number, z: number, w: number, d: number, top: number, tile: number, yaw = 0, sink = 6, crown?: BufferGeometry[]): BufferGeometry {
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
  if (crown) battlements(x, z, w, d, hi + top, yaw, tile, crown);
  return g;
}

/** A row of merlons round the top of a wall or tower. */
function battlements(x: number, z: number, w: number, d: number, y: number, yaw: number, tile: number, out: BufferGeometry[]): void {
  const [MW, MH, MT, GAP] = [3, 2.6, 1.4, 5.2];
  const put = (lx: number, lz: number, along: boolean) => {
    const g = box(along ? MW : MT, MH, along ? MT : MW, tile);
    g.translate(lx, MH / 2, lz);
    g.rotateY(-yaw);
    g.translate(x, y, z);
    out.push(g);
  };
  const row = (len: number, f: (a: number) => void) => {
    const n = Math.max(1, Math.round(len / GAP));
    for (let i = 0; i < n; i++) f(-len / 2 + ((i + 0.5) * len) / n);
  };
  row(w, (a) => { put(a, d / 2 - MT / 2, true); put(a, -d / 2 + MT / 2, true); });
  if (d > 12) row(d - 6, (a) => { put(w / 2 - MT / 2, a, false); put(-w / 2 + MT / 2, a, false); });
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
      out.push(onGround(ax + (bx - ax) * t, az + (bz - az) * t, len / n + 0.6, thick, height, tile, yaw, 6, out));
    }
    for (let d = 0; d < len; d += 10) {
      since += 10;
      if (since < every) continue;
      since = 0;
      const t = d / len;
      out.push(onGround(ax + (bx - ax) * t, az + (bz - az) * t, 16, 16, height + 9, tile, yaw, 6, out));
    }
  }
  // a tower at the end too
  const [ex, ez] = path[path.length - 1];
  out.push(onGround(ex, ez, 16, 16, height + 9, tile, 0, 6, out));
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
const QUARTERS: Quarter[] = [
  // the Upper City: large houses round courts, along straight streets
  { poly: [[-1640, -200], [-420, -160], [-360, 300], [-300, 900], [-420, 1600], [-900, 1640], [-1380, 1320], [-1640, 800]], plot: 24, row: 4, full: 0.93, court: 0.6, yaw: 0.06 },
  // the Lower City and the City of David: small and crowded
  { poly: [[-300, 300], [270, 300], [280, 700], [240, 1150], [130, 1540], [-60, 1660], [-300, 1650], [-240, 900]], plot: 15, row: 6, full: 0.95, court: 0, yaw: 0.14 },
  // the northern quarter, inside the Second Wall
  { poly: [[-1120, -270], [-1100, -640], [-840, -870], [-520, -850], [-320, -600], [-270, -270]], plot: 18, row: 5, full: 0.93, court: 0.2, yaw: -0.25 },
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
    // four wings round a court: "inside it was like a palace, with courts" (Wars 5:5:8)
    const [mx, mz, T] = [(x0 + x1) / 2, (z0 + z1) / 2, 24];
    let ground = -Infinity;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [mx, mz]]) ground = Math.max(ground, h(x, z));
    const wing = (x: number, z: number, w: number, d: number, top: number, crown = true) => {
      const g = box(w, top + 60, d, stoneTile);
      g.translate(x, ground + (top - 60) / 2, z);
      parts.push(g);
      if (crown) battlements(x, z, w, d, ground + top, 0, stoneTile, parts);
    };
    wing(mx, z0 + T / 2, x1 - x0, T, 38);
    wing(mx, z1 - T / 2, x1 - x0, T, 38);
    wing(x0 + T / 2, mz, T, z1 - z0 - 2 * T, 38);
    wing(x1 - T / 2, mz, T, z1 - z0 - 2 * T, 38);
    wing(mx, mz, T, z1 - z0 - 2 * T, 34);
    wing(mx, mz, x1 - x0 - 2 * T, z1 - z0 - 2 * T, 16, false);
    const corner = (x: number, z: number, top: number) => parts.push(onGround(x, z, 22, 22, top, stoneTile, 0, 6, parts));
    corner(x0 + 11, z0 + 11, 58);
    corner(x1 - 11, z0 + 11, 58);
    corner(x0 + 11, z1 - 11, 58);
    corner(x1 - 11, z1 - 11, 78); // the south-east tower, higher, looking over the Mikdash
  }

  // --- Herod's palace and its towers ---
  {
    const { x0, x1, z0, z1 } = PALACE;
    parts.push(onGround((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 14, stoneTile, 0, 10)); // the raised court
    for (const [cz, len] of [[-90, 120], [300, 150]] as const) parts.push(onGround((x0 + x1) / 2, cz, x1 - x0 - 30, len, 40, stoneTile, 0, 6, parts)); // the two wings
    for (const t of TOWERS) {
      // each a solid block below, with a narrower tower on it (Wars 5:4:3)
      parts.push(onGround(t.x, t.z, t.w, t.w, t.top * 0.62, stoneTile, 0, 6, parts));
      parts.push(onGround(t.x, t.z, t.w * 0.66, t.w * 0.66, t.top, stoneTile, 0, 6, parts));
    }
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

  // --- the houses ---
  {
    const walls = [...FIRST_WALL, SECOND_WALL];
    const free = (x: number, z: number, m: number) =>
      !((Math.abs(x) < 268 + m && Math.abs(z) < 268 + m) || // Har HaBayit and the street round it
        (x > -258 - m && x < -70 + m && z > -368 - m && z < -250) || // the Antonia
        (x > PALACE.x0 - 20 - m && x < PALACE.x1 + 20 + m && z > PALACE.z0 - 75 - m && z < PALACE.z1 + 10 + m) ||
        (x > -130 - m && x < 70 + m && z > 250 && z < 352 + m) || // the stairs
        Math.hypot(x - pool.x, z - pool.z) < 80 + m ||
        VALLEYS.some((v) => v.name !== 'tyropoeon' && pathDist(x, z, v.path) < v.width * 0.5) ||
        // the paved street down the Tyropoeon to the Shiloach
        pathDist(x, z, VALLEYS.find((v) => v.name === 'tyropoeon')!.path) < 8 + m ||
        walls.some((p) => pathDist(x, z, p) < 6 + m));
    group.add(buildHouses(QUARTERS, h, free, !!o.low));
  }

  for (const c of group.children) {
    c.castShadow = false;
    c.receiveShadow = false;
  }
  return group;
}

/** Is this inside the lived-in city? 1 inside, falling to 0 a little way out. */
export function cityGround(x: number, z: number): number {
  return QUARTERS.some((q) => inside(x, z, q.poly)) ? 1 : 0;
}

/** Where olive trees may grow: outside the city and off the roads. */
export function outsideCity(x: number, z: number): boolean {
  if (QUARTERS.some((q) => inside(x, z, q.poly))) return false;
  if (x > -265 && x < -65 && z > -375 && z < -245) return false;
  if (x > PALACE.x0 - 40 && x < PALACE.x1 + 40 && z > PALACE.z0 - 60 && z < PALACE.z1 + 30) return false;
  return ![...FIRST_WALL, SECOND_WALL].some((p) => pathDist(x, z, p) < 20);
}
