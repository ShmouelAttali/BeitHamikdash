import { Box3, BoxGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Vector3 } from 'three';
import { Builder } from './builder';
import { AZARA, PLACEMENT } from './measurements';
import { gateDoors } from './temple';
import { plantOlives } from './trees';
import { buildJerusalem, outsideCity } from './jerusalem';
import { terrainHeight } from './terrain';
import { weatherStone } from './stoneShader';
import { ashlarTexture, herodianAshlarTexture, pavingTexture, terrainTexture } from './textures';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { photo, photoRepeated } from './photoTextures';
import { DEEP_COPING, dressedStone, gateFrame, trim } from './mouldings';
import type { GroundFn } from '../engine/controls';

/** Har HaBayit is 500 × 500 amot (Mishnah Middot 2:1). */
export const MOUNT_SIZE = 500;
const HALF = MOUNT_SIZE / 2;
const WALL_DEPTH = 55; // retaining walls rise this far above the surrounding valleys
/**
 * The wall of Har HaBayit rose above its paving, and inside it ran a roofed colonnade, "a stav
 * within a stav" (Rambam, Beit HaBechirah 5:1). It had five gates, 10 wide and 20 high, with
 * doors (5:2). ASSUMPTION: the wall's height and the colonnade's size.
 */
const WALL_TOP = 30;
const GATE = { width: 10, height: 20 };
/** The wall above the eastern gate was built low, so a kohen on Har HaMishchah could see into the Heichal (6:5). */
const LOW_EAST = { top: 22, width: 40 };
const STAV = { rows: [8, 16], spacing: 6, roof: 24, radius: 0.7 };

export interface Site {
  group: Group;
  /** the five gates of Har HaBayit, as info-card items */
  gates: Record<string, Object3D>;
  colliders: Box3[];
  ground: GroundFn;
  spawn: { x: number; z: number; yaw: number };
}

export function buildSite(o: { low?: boolean } = {}): Site {
  const group = new Group();
  group.name = 'site';

  // --- Surrounding landscape ---
  let terr = photoRepeated('dry_ground_rocks', 8000);
  if (!terr) {
    const t0 = terrainTexture();
    for (const t of [t0.map, t0.roughnessMap, t0.normalMap]) t.repeat.set(120, 120);
    terr = { ...t0, size: 8000 / 120 };
  }
  // the grid is denser near Har HaBayit (the city and its valleys) and coarser far out
  const seg = o.low ? 200 : 320;
  const terrainGeo = new PlaneGeometry(8000, 8000, seg, seg);
  terrainGeo.rotateX(-Math.PI / 2);
  const p = terrainGeo.getAttribute('position');
  const warp = (v: number) => Math.sign(v) * 4000 * Math.abs(v / 4000) ** 1.5;
  for (let i = 0; i < p.count; i++) {
    const x = warp(p.getX(i));
    const z = warp(p.getZ(i));
    p.setXYZ(i, x, terrainHeight(x, z), z);
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new MeshStandardMaterial({ map: terr.map, roughnessMap: terr.roughnessMap, normalMap: terr.normalMap, roughness: 1 });
  breakTiling(terrainMat);
  const terrain = new Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // --- Paved surface of the mount ---
  let pave = photoRepeated('rock_tile_floor', MOUNT_SIZE);
  if (!pave) {
    const p0 = pavingTexture();
    const tile = 14; // one texture tile = 14 amot
    for (const t of [p0.map, p0.roughnessMap, p0.normalMap]) t.repeat.set(MOUNT_SIZE / tile, MOUNT_SIZE / tile);
    pave = { ...p0, size: tile };
  }
  const paveMat = new MeshStandardMaterial({ map: pave.map, roughnessMap: pave.roughnessMap, normalMap: pave.normalMap, color: 0xfff6ea });
  weatherStone(paveMat, { patches: 0.3 });
  const floor = new Mesh(new PlaneGeometry(MOUNT_SIZE, MOUNT_SIZE).rotateX(-Math.PI / 2), paveMat);
  floor.receiveShadow = true;
  group.add(floor);

  // --- Retaining walls (Herodian ashlar), rising above the paving, with five gates ---
  const ash = photo('sandstone_courses') ?? { ...ashlarTexture(), size: 24 };
  // the outer walls: big blocks with drafted margins, as still seen in the Kotel (12 amot = 6 courses)
  const her = { ...herodianAshlarTexture(), size: 12 };
  const wallMat = new MeshStandardMaterial({ map: her.map, roughnessMap: her.roughnessMap, normalMap: her.normalMap });
  weatherStone(wallMat, { courses: 6, patches: 0.5, streaks: 0.22 });
  const b = new Builder('har-habayit');
  group.add(b.group);
  const thick = 6;
  const C = PLACEMENT.northZ + AZARA.width / 2; // the Temple's centre line
  // where the gates are along each wall (ASSUMPTION: their places; east and west on the centre line)
  const G = {
    east: [{ at: C, id: 'gate-shushan' }],
    west: [{ at: C, id: 'gate-kiponos' }],
    north: [{ at: 0, id: 'gate-tadi' }],
    south: [{ at: -90, id: 'gate-chulda-west' }, { at: 30, id: 'gate-chulda-east' }],
  };
  const open = (at: number) => ({ at, width: GATE.width, bottom: 0, top: GATE.height });
  const bottom = -WALL_DEPTH - 90; // deep enough to meet the valleys round about
  // north and south walls run the whole width, past the corners
  b.wall(-HALF - thick, HALF + thick, bottom, WALL_TOP, -HALF - thick, -HALF, wallMat, her.size, G.north.map((g) => open(g.at)));
  b.wall(-HALF - thick, HALF + thick, bottom, WALL_TOP, HALF, HALF + thick, wallMat, her.size, G.south.map((g) => open(g.at)));
  b.wall(-HALF - thick, -HALF, bottom, WALL_TOP, -HALF, HALF, wallMat, her.size, G.west.map((g) => open(g.at)));
  // the east wall: low above the Shushan gate
  const le = LOW_EAST.width / 2;
  b.wall(HALF, HALF + thick, bottom, WALL_TOP, -HALF, HALF, wallMat, her.size, [{ at: C, width: LOW_EAST.width, bottom, top: WALL_TOP }]);
  b.wall(HALF, HALF + thick, bottom, LOW_EAST.top, C - le, C + le, wallMat, her.size, G.east.map((g) => open(g.at)));
  const gates: Record<string, Object3D> = {};
  const doorMat = new MeshStandardMaterial({ color: 0xc99a4e, metalness: 1, roughness: 0.35, envMapIntensity: 1.4 });
  const addGate = (id: string, x: number, z: number, facing: '+x' | '-x' | '+z' | '-z') => {
    const g = gateDoors(id, x, 0.02, z, GATE.width, GATE.height, facing, doorMat, false);
    gates[id] = g;
    group.add(g);
  };
  for (const g of G.north) addGate(g.id, g.at, -HALF + 0.3, '+z');
  for (const g of G.south) addGate(g.id, g.at, HALF - 0.3, '-z');
  for (const g of G.west) addGate(g.id, -HALF + 0.3, g.at, '+x');
  for (const g of G.east) addGate(g.id, HALF - 0.3, g.at, '-x');

  // stone frames round the gates, on both faces of the wall. "All the gates there had lintels,
  // except the Tadi gate, which had two stones leaning on one another" (Middot 2:3).
  const dressed = dressedStone();
  {
    const F = (facing: '+x' | '-x' | '+z' | '-z', at: number, o = {}) =>
      group.add(...gateFrame(facing, (facing[0] === '+' ? 1 : -1) * (HALF + thick), at, 0, GATE.width, GATE.height, dressed, o));
    const I = (facing: '+x' | '-x' | '+z' | '-z', at: number, o = {}) =>
      group.add(...gateFrame(facing, (facing[0] === '+' ? -1 : 1) * HALF, at, 0, GATE.width, GATE.height, dressed, o));
    for (const g of G.south) { F('+z', g.at); I('-z', g.at); }
    for (const g of G.west) { F('-x', g.at); I('+x', g.at); }
    // (the wall over the Shushan gate is only 2 amot higher than its opening)
    for (const g of G.east) { F('+x', g.at, { hood: false }); I('-x', g.at, { hood: false }); }
    for (const g of G.north) {
      F('-z', g.at, { posts: true });
      I('+z', g.at, { posts: true });
      // the two leaning stones, meeting over the middle of the gate
      const run = GATE.width / 2 + 1.6;
      const rise = 2.4;
      const long = Math.hypot(run, rise);
      const tilt = Math.atan2(rise, run);
      const thickness = 1.3;
      for (const face of [-HALF, -HALF - thick]) {
        for (const s of [-1, 1]) {
          const st = new Mesh(new BoxGeometry(long, thickness, 1.2), dressed);
          st.rotation.z = -s * tilt;
          st.position.set(g.at + s * (run / 2), GATE.height + rise / 2 + thickness / 2 - 0.15, face);
          st.castShadow = st.receiveShadow = true;
          group.add(st);
        }
      }
    }
  }
  // a coping along the top of the wall, and flat pilasters on its outer face, like those of the
  // Machpelah, built in the same days (ASSUMPTION)
  {
    const O = HALF + thick;
    const y = WALL_TOP - 1.15;
    const T = 12;
    for (const [side, face, a0, a1] of [['-z', -O, -O, O], ['+z', O, -O, O], ['-x', -O, -O, O], ['+x', O, -O, C - le], ['+x', O, C + le, O]] as const) {
      // (cut square where the wall drops above the Shushan gate)
      group.add(trim(side, face, a0, a1, y, DEEP_COPING, dressed, T, { start: a0 === -O ? 1 : 0, end: a1 === O ? 1 : 0 }));
    }
    group.add(trim('+x', O, C - le, C + le, LOW_EAST.top - 0.3, [[0, 0], [0.35, 0.1], [0.35, 0.4], [-3, 0.4]], dressed, T));
    const W = 3;
    const OUT = 0.9;
    const n = Math.round((2 * O - W) / 10);
    for (let i = 0; i <= n; i++) {
      const a = -O + W / 2 + ((2 * O - W) * i) / n;
      const free = (gs: { at: number }[], clear = GATE.width / 2 + 2.5 + W / 2) => !gs.some((g) => Math.abs(a - g.at) < clear);
      const put = (x0: number, x1: number, z0: number, z1: number) => b.box(x0, x1, 1, y, z0, z1, wallMat, her.size, false);
      if (free(G.north)) put(a - W / 2, a + W / 2, -O - OUT, -O);
      if (free(G.south)) put(a - W / 2, a + W / 2, O, O + OUT);
      if (free(G.west)) put(-O - OUT, -O, a - W / 2, a + W / 2);
      if (free(G.east, le + W / 2)) put(O, O + OUT, a - W / 2, a + W / 2);
    }
  }

  // Outside, the gates open high on the retaining walls, far above the valleys round about. Each
  // gets a landing in front of it and a long stair down along the wall to the ground, so the
  // doors don't hang in the air. ASSUMPTION: the stairs, where they run and how wide they are;
  // the Mishnah names the gates (Middot 1:3) but not how one climbed up to them.
  {
    const RISE = 0.5;
    const RUN = 0.8;
    const LANDING = 8; // how far the landing and the stair stand out from the wall
    const lw = GATE.width / 2 + 2; // half the landing's width along the wall
    // (the Chulda gates in the south already have their broad stair, in jerusalem.ts)
    const flights: { at: number; side: 'n' | 's' | 'e' | 'w'; down: 1 | -1 }[] = [
      { at: C, side: 'e', down: 1 }, // Shushan: down toward the south, the City of David
      { at: C, side: 'w', down: 1 }, // Kiponos
      { at: 0, side: 'n', down: 1 }, // Tadi: east, away from the Antonia
    ];
    for (const f of flights) {
      // (u: out from the wall's outer face, v: along the wall) to world (x, z)
      const alongX = f.side === 'n' || f.side === 's';
      const out = f.side === 'e' || f.side === 's' ? 1 : -1;
      const face = HALF + thick;
      const xz = (u: number, v: number): [number, number] => (alongX ? [v, out * (face + u)] : [out * (face + u), v]);
      const rect = (u0: number, u1: number, v0: number, v1: number) => {
        const [ax, az] = xz(u0, v0);
        const [bx, bz] = xz(u1, v1);
        return [Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz)] as const;
      };
      const groundAt = (v: number) => terrainHeight(...xz(LANDING / 2, v));
      // the stair starts at the landing's edge and runs along the wall until it reaches the ground
      const v0 = f.at + f.down * lw;
      let count = Math.ceil(-groundAt(v0) / RISE);
      for (let k = 0; k < 4; k++) count = Math.ceil(-groundAt(v0 + f.down * count * RUN) / RISE);
      const v1 = v0 + f.down * count * RUN;
      const base = -count * RISE;
      let low = base;
      for (let v = f.at - f.down * lw; Math.abs(v - v1) > 1; v += f.down) low = Math.min(low, groundAt(v));
      const [lx0, lx1, lz0, lz1] = rect(0, LANDING, f.at - lw, f.at + lw);
      b.box(lx0, lx1, low - 3, 0, lz0, lz1, wallMat, her.size, false);
      b.zone(lx0, lx1, lz0, lz1, 0);
      const [sx0, sx1, sz0, sz1] = rect(0, LANDING, v0, v1);
      b.box(sx0, sx1, low - 3, base, sz0, sz1, wallMat, her.size, false);
      const up = (alongX ? (f.down > 0 ? '-x' : '+x') : (f.down > 0 ? '-z' : '+z')) as '+x' | '-x' | '+z' | '-z';
      b.steps(sx0, sx1, sz0, sz1, base, count, RISE, up, wallMat, her.size);
    }
  }
  const colliders: Box3[] = b.colliders;

  // --- The colonnade: two rows of columns along all four walls, under one roof ---
  {
    const colMat = new MeshStandardMaterial({ color: 0xe6d9c0, roughness: 0.6 });
    const roofMat = new MeshStandardMaterial({ map: ash.map, normalMap: ash.normalMap, color: 0xf0e8da });
    weatherStone(roofMat, { courses: photo('sandstone_courses') ? 'photo' : 6 });
    const pts: [number, number][] = [];
    const clear = (along: number, gs: { at: number }[], extra = 0) => gs.some((g) => Math.abs(along - g.at) < GATE.width / 2 + 3 + extra);
    const depth = STAV.rows[STAV.rows.length - 1];
    for (const d of STAV.rows) {
      for (let a = -HALF + depth; a <= HALF - depth + 0.01; a += STAV.spacing) {
        if (!clear(a, G.north)) pts.push([a, -HALF + d]);
        if (!clear(a, G.south)) pts.push([a, HALF - d]);
        if (!clear(a, G.west)) pts.push([-HALF + d, a]);
        if (!clear(a, G.east, le - GATE.width / 2)) pts.push([HALF - d, a]);
      }
    }
    const h = STAV.roof;
    // ASSUMPTION: each column on a square plinth with a round moulding, and a plain capital under
    // a square abacus; one merged shape, so the colonnade stays a single draw call
    const R = STAV.radius;
    const part = (g: BoxGeometry | CylinderGeometry, y: number) => g.translate(0, y, 0);
    const geo = mergeGeometries([
      part(new BoxGeometry(2.6 * R, 0.5, 2.6 * R), 0.25),
      part(new CylinderGeometry(R * 1.15, R * 1.25, 0.45, 12, 1, true), 0.72),
      part(new CylinderGeometry(R * 0.85, R, h - 1.9, 12, 1, true), 0.95 + (h - 1.9) / 2),
      part(new CylinderGeometry(R * 1.3, R * 0.85, 0.6, 12, 1, true), h - 0.95 + 0.3),
      part(new BoxGeometry(2.8 * R, 0.4, 2.8 * R), h - 0.2),
    ]);
    const cols = new InstancedMesh(geo, colMat, pts.length);
    const m = new Matrix4();
    pts.forEach(([x, z], i) => {
      cols.setMatrixAt(i, m.makeTranslation(x, 0, z));
      colliders.push(new Box3(new Vector3(x - STAV.radius, 0, z - STAV.radius), new Vector3(x + STAV.radius, h, z + STAV.radius)));
    });
    cols.castShadow = cols.receiveShadow = true;
    cols.name = 'stav-columns';
    group.add(cols);
    // the roof, open above the eastern gate so the low wall there can be seen over
    const r = depth + 1.5;
    // each roof wing gets a beam (architrave) along the inner row and a cornice overhanging the court
    const wing = (x0: number, x1: number, z0: number, z1: number, inner: '+x' | '-x' | '+z' | '-z') => {
      b.box(x0, x1, h, h + 1.5, z0, z1, roofMat, ash.size, false);
      const o = 0.7; // the cornice's overhang
      const beam = 1.1; // half the architrave's width
      if (inner === '+z') {
        b.box(x0, x1, h - 1.2, h, -HALF + depth - beam, -HALF + depth + beam, roofMat, ash.size, false);
        b.box(x0, x1, h + 1.5, h + 2.1, z1 - 0.5, z1 + o, roofMat, ash.size, false);
      } else if (inner === '-z') {
        b.box(x0, x1, h - 1.2, h, HALF - depth - beam, HALF - depth + beam, roofMat, ash.size, false);
        b.box(x0, x1, h + 1.5, h + 2.1, z0 - o, z0 + 0.5, roofMat, ash.size, false);
      } else if (inner === '+x') {
        b.box(-HALF + depth - beam, -HALF + depth + beam, h - 1.2, h, z0, z1, roofMat, ash.size, false);
        b.box(x1 - 0.5, x1 + o, h + 1.5, h + 2.1, z0, z1, roofMat, ash.size, false);
      } else {
        b.box(HALF - depth - beam, HALF - depth + beam, h - 1.2, h, z0, z1, roofMat, ash.size, false);
        b.box(x0 - o, x0 + 0.5, h + 1.5, h + 2.1, z0, z1, roofMat, ash.size, false);
      }
    };
    wing(-HALF, HALF, -HALF, -HALF + r, '+z');
    wing(-HALF, HALF, HALF - r, HALF, '-z');
    wing(-HALF, -HALF + r, -HALF + r, HALF - r, '+x');
    wing(HALF - r, HALF, -HALF + r, C - le, '-x');
    wing(HALF - r, HALF, C + le, HALF - r, '-x');
  }

  // Jerusalem round about: the walls, the houses, the Antonia, Herod's palace, the Shiloach
  group.add(buildJerusalem({ low: o.low }));
  plantOlives(group, terrainHeight, HALF, outsideCity);

  const ground: GroundFn = (x, z) => {
    if (Math.abs(x) <= HALF && Math.abs(z) <= HALF) return 0;
    const h = b.ground(x, z); // the landings and stairs outside the gates
    return Number.isNaN(h) ? terrainHeight(x, z) : h;
  };

  // Start inside the Eastern (Shushan) Gate, facing west toward where the Temple will stand.
  return { group, gates, colliders, ground, spawn: { x: 235, z: -87.5, yaw: 90 } };
}

/**
 * Hide the repeating pattern of a tiled ground texture when seen from far away: the texture is
 * blended with a second, larger and rotated copy of itself, and both are tinted by slow,
 * irregular patches of lighter and darker earth, so no two tiles look alike.
 */
function breakTiling(mat: MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        float tileHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float tileNoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(tileHash(i), tileHash(i + vec2(1, 0)), f.x), mix(tileHash(i + vec2(0, 1)), tileHash(i + vec2(1, 1)), f.x), f.y);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec2 uvA = vMapUv;
          vec2 uvB = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.31 + vec2(0.37, 0.71);
          float n = tileNoise(vMapUv * 0.35) * 0.65 + tileNoise(vMapUv * 1.3) * 0.35;
          vec4 tA = texture2D(map, uvA);
          vec4 tB = texture2D(map, uvB);
          vec4 sampledDiffuseColor = mix(tA, tB, smoothstep(0.3, 0.7, n));
          // broad patches of lighter and darker, redder and paler earth
          float m = tileNoise(vMapUv * 0.06);
          sampledDiffuseColor.rgb *= mix(vec3(0.82, 0.78, 0.74), vec3(1.1, 1.05, 0.98), m);
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      );
  };
}
