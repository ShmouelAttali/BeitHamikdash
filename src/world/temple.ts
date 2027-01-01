import { Box3, ConeGeometry, CylinderGeometry, Group, Object3D, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, BoxGeometry, SphereGeometry, Vector3, type Material } from 'three';
import { closedStair, STAIR } from './closed-stair';
import { Builder } from './builder';
import { NIKANOR_WICKETS, AZARA, BIG_LISHKOT, CHEIL, DUCHAN, EZRAT_NASHIM as EN, HEICHAL as H, LEVELS as L, LISHKOT, PLACEMENT } from './measurements';
import { ashlarTexture, clonePbr, kiyorTexture, marbleTexture, pavingTexture, templeCoursesTexture, type PbrSet } from './textures';
import { weatherStone } from './stoneShader';
import { photo } from './photoTextures';
import { BAND, COPING, CORNICE, DEEP_COPING, dressedStone, gateFrame, trim, trimRing, type Profile } from './mouldings';
import { warmMetal } from './furniture';

export interface Temple {
  group: Group;
  /** the gates with doors, as info-card items ("item:gate-...") */
  gates: Record<string, Object3D>;
  colliders: Box3[];
  /** floor height, or NaN outside the Temple's courts */
  ground: (x: number, z: number) => number;
  /** handy reference points for spawning and the mini-map */
  points: Record<string, { x: number; z: number; yaw: number }>;
  /** key coordinates, for placing the vessels */
  layout: Layout;
}

export interface Layout {
  /** centre line z of the Temple */
  C: number;
  /** Azara inner faces */
  AW: number; AE: number; ZN: number; ZS: number;
  /** boundary between Ezrat Yisrael and Ezrat Kohanim */
  xYisrael: number;
  /** east face of the Ulam */
  xUlamFront: number;
  /** Heichal hall: east (inner face of the Ulam/Heichal wall) and west (start of amah traksin) */
  hallEast: number; hallWest: number;
  /** Kodesh HaKodashim: east and west inner faces */
  kkEast: number; kkWest: number;
  /** the cell in the north-east corner, its doorway into the Heichal, and the centre of the pishpash before it */
  cell: { x0: number; x1: number; z0: number; z1: number; doorX: number; pishpashZ: number };
  /** half inner width of Heichal */
  innerHalf: number;
  /** Ezrat Nashim west and east inner faces */
  ENW: number; ENE: number;
  /** the doors of the two instrument chambers, in the west wall of Ezrat Nashim: the z of each one's middle */
  shirZ: number[];
  /** Soreg rectangle */
  soreg: { x0: number; x1: number; z0: number; z1: number };
  azaraFloor: number; heichalFloor: number;
  /** Azara wall thickness */
  wallT: number;
  /** x ranges of the two chambers built through the Azara wall (south: Gazit, north: Moked) */
  gazitX: [number, number]; mokedX: [number, number];
  /** the raised Cheil round the Azara: its edges (the north one lies further out west of `jog`), and how far its steps reach */
  walk: { x0: number; x1: number; jog: number; zMoked: number; z0: number; z1: number; steps: number };
}

function pbrMat(set: PbrSet, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}): MeshStandardMaterial {
  const s = clonePbr(set);
  return new MeshStandardMaterial({ map: s.map, roughnessMap: s.roughnessMap, normalMap: s.normalMap, ...extra });
}

/**
 * A pair of gold-plated door leaves for a gate opening, as separate meshes the engine can swing
 * (userData.fx door). The leaves sit just inside the opening at the wall face and open
 * toward the court: `facing` is the world direction they swing into.
 * Every gate was 20 × 10 and had doors (Middot 2:3).
 */
export function gateDoors(
  id: string, x: number, y: number, z: number, width: number, height: number,
  facing: '+x' | '-x' | '+z' | '-z', mat: Material, open: boolean,
): Group {
  const g = new Group();
  g.name = `item:${id}`;
  // the frame is turned so its local +X runs along the wall and its local +Z faces `facing`
  const frame = new Group();
  frame.rotation.y = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[facing];
  frame.position.set(x, y + height / 2, z);
  g.add(frame);
  const w = width / 2 - 0.08;
  const panelGeo = new BoxGeometry(w - 1, height / 3 - 1.2, 0.1);
  const studGeo = new SphereGeometry(0.09, 10, 6);
  for (const s of [-1, 1]) {
    const leaf = new Group();
    leaf.name = `${id}-${s < 0 ? 'a' : 'b'}`;
    const slab = new Mesh(new BoxGeometry(w, height - 0.25, 0.4), mat);
    leaf.add(slab);
    for (const side of [-1, 1]) {
      // three raised panels a side, framed by rows of studs
      for (let k = 0; k < 3; k++) {
        const py = -height / 2 + height / 6 + (k * height) / 3;
        const p = new Mesh(panelGeo, mat);
        p.position.set(0, py, side * 0.24);
        leaf.add(p);
        for (let j = 0; j < 4; j++) {
          const st = new Mesh(studGeo, mat);
          st.position.set(-w / 2 + 0.3 + (j * (w - 0.6)) / 3, py + height / 6 - 0.3, side * 0.22);
          leaf.add(st);
        }
      }
    }
    leaf.traverse((o) => ((o as Mesh).castShadow = (o as Mesh).receiveShadow = true));
    leaf.position.set(s * (w / 2 + 0.04), 0, 0);
    leaf.userData.fx = { type: 'door', hinge: s < 0 ? 'left' : 'right', angle: -90, pair: id, gate: true, open };
    leaf.userData.surface = 'metal';
    frame.add(leaf);
  }
  return g;
}

/** The leaf of a small door (pishpash): a slab with two raised panels a side. */
function wicketLeaf(name: string, w: number, h: number, mat: Material): Group {
  const leaf = new Group();
  leaf.name = name;
  leaf.add(new Mesh(new BoxGeometry(w, h, 0.24), mat));
  for (const side of [-1, 1]) for (const k of [-1, 1]) {
    const panel = new Mesh(new BoxGeometry(w - 0.8, h / 2 - 0.8, 0.08), mat);
    panel.position.set(0, (k * h) / 4, side * 0.14);
    leaf.add(panel);
  }
  leaf.traverse((o) => ((o as Mesh).castShadow = (o as Mesh).receiveShadow = true));
  leaf.userData.surface = 'metal';
  return leaf;
}

export function buildTemple(): Temple {
  const b = new Builder('temple');

  // --- materials (texture tile sizes in amot) ---
  // photo textures when loaded, procedural ones otherwise
  const wallPhoto = photo('sandstone_courses');
  const stone = wallPhoto ? pbrMat(wallPhoto) : pbrMat(ashlarTexture());
  const STONE_TILE = wallPhoto?.size ?? 24;
  weatherStone(stone, { courses: wallPhoto ? 'photo' : 6, streaks: 0.18 });
  const floorPhoto = photo('marble_01');
  const floor = floorPhoto ? pbrMat(floorPhoto, { roughness: 1 }) : pbrMat(pavingTexture());
  const FLOOR_TILE = floorPhoto?.size ?? 14;
  weatherStone(floor, { patches: 0.3 });
  const enPhoto = photo('rock_tile_floor');
  const enFloor = enPhoto ? pbrMat(enPhoto) : floor;
  const EN_TILE = enPhoto?.size ?? FLOOR_TILE;
  if (enPhoto) weatherStone(enFloor, { patches: 0.3 });
  const m = clonePbr(marbleTexture());
  const marble = new MeshPhysicalMaterial({
    color: 0xfff5e6, map: m.map, roughnessMap: m.roughnessMap, normalMap: m.normalMap, clearcoat: 0.35, clearcoatRoughness: 0.35,
  });
  const MARBLE_TILE = 30;
  // the Heichal's own walls: white and blue-grey marble, a course out and a course in (Bava Batra 4a)
  const hc = clonePbr(templeCoursesTexture());
  const hstone = new MeshPhysicalMaterial({
    color: 0xfff5e6, map: hc.map, roughnessMap: hc.roughnessMap, normalMap: hc.normalMap, clearcoat: 0.2, clearcoatRoughness: 0.45,
  });
  const HTILE = 16; // 8 courses of 2 amot
  weatherStone(hstone, { courses: 8, patches: 0.25, streaks: 0.06 });
  const dressed = dressedStone();
  const bronze = new MeshStandardMaterial({ color: 0xb98a52, metalness: 1, roughness: 0.38 });
  const soregMat = new MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.8 });
  // the gates were changed to gold, except Nikanor's, whose bronze shone like gold (Middot 2:3)
  const goldDoor = warmMetal(new MeshStandardMaterial({ color: 0xe8bf5a, metalness: 1, roughness: 0.32, envMapIntensity: 1.6 }));
  const nikanorBronze = warmMetal(new MeshStandardMaterial({ color: 0xd09a55, metalness: 1, roughness: 0.3, envMapIntensity: 1.6 }));

  // --- key coordinates ---
  const t = AZARA.wallThickness;
  const AW = PLACEMENT.azaraWestX; // Azara west inner face
  const AE = AW + AZARA.length; // Azara east inner face (Sha'ar Nikanor wall)
  const ZN = PLACEMENT.northZ; // north inner face
  const ZS = ZN + AZARA.width; // south inner face
  const C = (ZN + ZS) / 2; // centre line (east–west axis of the Temple)
  const ENW = AE + t; // Ezrat Nashim west inner face
  const ENE = ENW + EN.size; // Ezrat Nashim east inner face

  const xYisrael = AE - AZARA.ezratYisrael; // boundary Ezrat Yisrael / Ezrat Kohanim
  const xUlamFront = xYisrael - AZARA.ezratKohanim - AZARA.mizbeach - AZARA.betweenUlamAndMizbeach; // east face of the Heichal
  const e = (d: number) => xUlamFront - d; // distance d west of the Ulam front

  const azTop = L.ezratKohanim + AZARA.wallHeight;
  const enTop = L.ezratNashim + EN.wallHeight;
  const gate = AZARA.gate;

  // ============ Ezrat Nashim ============
  b.box(ENW, ENE, 0, L.ezratNashim, ZN, ZS, enFloor, EN_TILE, false);
  b.zone(ENW, ENE, ZN, ZS, L.ezratNashim);
  // walls (west side is the Azara's east wall)
  b.wall(ENW, ENE + t, 0, enTop, ZN - t, ZN, stone, STONE_TILE, [
    { at: (ENW + ENE) / 2, width: gate.width, bottom: L.ezratNashim, top: L.ezratNashim + gate.height },
  ]);
  b.wall(ENW, ENE + t, 0, enTop, ZS, ZS + t, stone, STONE_TILE, [
    { at: (ENW + ENE) / 2, width: gate.width, bottom: L.ezratNashim, top: L.ezratNashim + gate.height },
  ]);
  b.wall(ENE, ENE + t, 0, enTop, ZN, ZS, stone, STONE_TILE, [
    { at: C, width: gate.width, bottom: L.ezratNashim, top: L.ezratNashim + gate.height },
  ]);
  // gold double doors in the north and south gates, with a passage through the wall and
  // 12 steps down to the Cheil like the east gate (Middot 2:3)
  const gates: Record<string, Object3D> = {};
  const addGate = (g: Group) => {
    gates[g.name.slice(5)] = g;
    b.group.add(g);
  };
  const enX = (ENW + ENE) / 2;
  const stepsOut = 12 * L.stepDepth;
  for (const north of [true, false]) {
    const z0 = north ? ZN - t : ZS;
    b.box(enX - gate.width / 2 + 0.05, enX + gate.width / 2 - 0.05, 0, L.ezratNashim + 0.06, z0 - 0.05, z0 + t + 0.05, floor, FLOOR_TILE, false);
    b.zone(enX - gate.width / 2, enX + gate.width / 2, z0, z0 + t, L.ezratNashim);
    if (north) b.steps(enX - gate.width / 2 - 1, enX + gate.width / 2 + 1, z0 - stepsOut, z0, 0, 12, L.stepRise, '+z', floor, FLOOR_TILE);
    else b.steps(enX - gate.width / 2 - 1, enX + gate.width / 2 + 1, z0 + t, z0 + t + stepsOut, 0, 12, L.stepRise, '-z', floor, FLOOR_TILE);
    const id = north ? 'gate-en-north' : 'gate-en-south';
    addGate(gateDoors(id, enX, L.ezratNashim + 0.06, north ? ZN - 0.3 : ZS + 0.3, gate.width, gate.height, north ? '+z' : '-z', goldDoor, false));
  }
  // east gate passage and the 12 steps down to the Cheil
  // a hair above the wall's sill, so the two tops don't fight
  b.box(ENE - 0.05, ENE + t + 0.05, 0, L.ezratNashim + 0.06, C - gate.width / 2 + 0.05, C + gate.width / 2 - 0.05, floor, FLOOR_TILE, false);
  b.zone(ENE, ENE + t, C - gate.width / 2, C + gate.width / 2, L.ezratNashim);
  const stepsRun = 12 * L.stepDepth;
  b.steps(ENE + t, ENE + t + stepsRun, C - gate.width / 2 - 2, C + gate.width / 2 + 2, 0, 12, L.stepRise, '-x', floor, FLOOR_TILE);
  addGate(gateDoors('gate-en-east', ENE + 0.3, L.ezratNashim + 0.06, C, gate.width, gate.height, '-x', goldDoor, true));

  // stone frames round the gates, inside and out (every gate had a lintel, Middot 2:3)
  const frames = (alongX: boolean, faceLow: number, faceHigh: number, at: number, y: number) => {
    b.group.add(...gateFrame(alongX ? '-z' : '-x', faceLow, at, y, gate.width, gate.height, dressed));
    b.group.add(...gateFrame(alongX ? '+z' : '+x', faceHigh, at, y, gate.width, gate.height, dressed));
  };
  frames(true, ZN - t, ZN, enX, L.ezratNashim);
  frames(true, ZS, ZS + t, enX, L.ezratNashim);
  frames(false, ENE, ENE + t, C, L.ezratNashim);
  frames(false, AE, AE + t, C, L.ezratYisrael); // Nikanor

  // four unroofed corner chambers, 40 × 40 (Middot 2:5)
  const ch = EN.cornerChamber;
  const cw = 1.5;
  const chTop = L.ezratNashim + EN.chamberWallHeight;
  const chambers: [number, number, number, number][] = [
    [ENE - ch, ENE, ZN, ZN + ch], // NE – wood
    [ENE - ch, ENE, ZS - ch, ZS], // SE – Nazirites
    [ENW, ENW + ch, ZN, ZN + ch], // NW – metzora'im
    [ENW, ENW + ch, ZS - ch, ZS], // SW – oils
  ];
  for (const [x0, x1, z0, z1] of chambers) {
    const westSide = x0 === ENW;
    const northSide = z0 === ZN;
    // wall facing the middle of the court (along X) with a doorway
    const zWall = northSide ? z1 : z0 - cw;
    b.wall(x0, x1, L.ezratNashim, chTop, zWall, zWall + cw, stone, STONE_TILE, [
      { at: (x0 + x1) / 2, width: 6, bottom: L.ezratNashim, top: L.ezratNashim + 10 },
    ]);
    // wall along Z
    const xWall = westSide ? x1 : x0 - cw;
    b.wall(xWall, xWall + cw, L.ezratNashim, chTop, northSide ? z0 : z0 - cw, northSide ? z1 + cw : z1, stone, STONE_TILE);
  }

  // the gezuztra: a balcony around Ezrat Nashim, so the women watched from above and the men
  // from below, and they did not mix (Rambam 5:9; Middot 2:5). It runs along the north, east and
  // south walls above the corner chambers, and a closed stair climbs to it beside the east gate.
  // ASSUMPTION: its height, depth and the place of the stair.
  {
    // above the tops of the 20-amah gates, so it passes over them (and over the corner chambers)
    const by = L.ezratNashim + gate.height + 1;
    const bd = 4;
    const rail = 2; // (to a man's waist)
    const balc = new MeshStandardMaterial({ color: 0xcdbfa6, roughness: 0.8 });
    const g = new Group();
    g.name = 'item:gezuztra';
    gates.gezuztra = g;
    b.group.add(g);
    const slab = (x0: number, x1: number, z0: number, z1: number) => g.add(b.box(x0, x1, by - 0.6, by, z0, z1, balc, 4));
    const railing = (x0: number, x1: number, z0: number, z1: number) => g.add(b.box(x0, x1, by, by + rail, z0, z1, balc, 4));
    slab(ENW, ENE, ZN, ZN + bd);
    slab(ENW, ENE, ZS - bd, ZS);
    // the stair stands against the east wall just south of the gate (clear of the Levi who guards it),
    // with its door toward the gate; at the top one walks out of it onto the balcony, both ways
    const sz0 = C + gate.width / 2 + 3;
    const run = STAIR.length + 1;
    closedStair(b, { at: (a, d) => [ENE - d, sz0 + STAIR.length - a], y: L.ezratNashim, roof: enTop - 1, through: true }, { mat: stone, tile: STONE_TILE }, { mat: enFloor, tile: EN_TILE });
    b.wall(ENE - STAIR.depth, ENE, L.ezratNashim, enTop - 1, sz0 + STAIR.length, sz0 + run, stone, STONE_TILE,
      [{ at: ENE - STAIR.laneWidth / 2, width: 2, bottom: by, top: by + 6 }]);
    b.box(ENE - STAIR.depth, ENE, enTop - 1, enTop, sz0, sz0 + run, stone, STONE_TILE, false);
    slab(ENE - bd, ENE, ZN + bd, sz0);
    slab(ENE - bd, ENE, sz0 + run, ZS - bd);
    railing(ENW, ENE - bd, ZN + bd - 0.25, ZN + bd);
    railing(ENW, ENE - bd, ZS - bd, ZS - bd + 0.25);
    railing(ENE - bd, ENE - bd + 0.25, ZN + bd, sz0);
    railing(ENE - bd, ENE - bd + 0.25, sz0 + run, ZS - bd);
    // corbels under the balcony
    for (let x = ENW + 3; x < ENE - 1; x += 6) {
      if (Math.abs(x - enX) < gate.width / 2 + 1) continue; // keep clear of the north and south gates
      for (const [z0, z1] of [[ZN, ZN + 1.2], [ZS - 1.2, ZS]]) g.add(b.box(x - 0.3, x + 0.3, by - 2, by - 0.6, z0, z1, balc, 2, false));
    }
  }

  // ============ Azara ============
  // floors: Ezrat Yisrael, then the rest of the Azara 2.5 amot higher
  // (hollowed where the instrument chambers below it open into Ezrat Nashim, see below)
  // (midway between the foot of the 15 steps and the wall of the corner chamber, so nothing stands
  // in front of the doors)
  const stepsEnd = NIKANOR_WICKETS.landing + 15 * L.stepDepth;
  const shirAt = (stepsEnd + (ZS - C - ch - cw)) / 2;
  const shirRooms = [C - shirAt, C + shirAt];
  const SHIR = { width: 10, depth: 7, height: 5.5, door: 3.5 };
  {
    const cuts = shirRooms.map((z) => [z - SHIR.width / 2 - 0.5, z + SHIR.width / 2 + 0.5]);
    let z = ZN;
    for (const [c0, c1] of cuts) {
      b.box(xYisrael, AE, 0, L.ezratYisrael, z, c0, floor, FLOOR_TILE, false);
      b.box(xYisrael, AE - SHIR.depth - 0.5, 0, L.ezratYisrael, c0, c1, floor, FLOOR_TILE, false);
      b.box(AE - SHIR.depth - 0.5, AE, 0, L.ezratNashim - 0.2, c0, c1, floor, FLOOR_TILE, false);
      z = c1;
    }
    b.box(xYisrael, AE, 0, L.ezratYisrael, z, ZS, floor, FLOOR_TILE, false);
  }
  b.zone(xYisrael, AE, ZN, ZS, L.ezratYisrael);
  {
    const f = b.box(AW, xYisrael, 0, L.ezratKohanim, ZN, ZS, floor, FLOOR_TILE, false);
    // "The whole floor was made of rows and rows of marble slabs, and each row is called a rovad", counted from
    // the Heichal outward (Rashi, Yoma 43b): so the rows run from north to south, and the first begins at the foot
    // of the Ulam's steps. The photo has four rows to a tile, with a joint at its lower edge.
    const [p, n, uv] = [f.geometry.attributes.position, f.geometry.attributes.normal, f.geometry.attributes.uv];
    const foot = xUlamFront + 12 * L.stepDepth;
    for (let i = 0; i < p.count; i++) if (n.getY(i) > 0.5) uv.setXY(i, (p.getZ(i) + f.position.z) / FLOOR_TILE, 1.004 - (p.getX(i) + f.position.x - foot) / FLOOR_TILE);
  }
  b.zone(AW, xYisrael, ZN, ZS, L.ezratKohanim);
  // the Duchan (Rambam 6:3): from Ezrat Yisrael one step an amah high, and on it three steps of
  // half an amah up to Ezrat Kohanim
  {
    const d = DUCHAN;
    const x1 = xYisrael + d.steps * d.depth + 1; // east edge of the one-amah step
    b.box(x1 - 1, x1, 0, L.ezratYisrael + d.firstStep, ZN, ZS, marble, MARBLE_TILE, false);
    b.zone(x1 - 1, x1, ZN, ZS, L.ezratYisrael + d.firstStep);
    b.steps(xYisrael, xYisrael + d.steps * d.depth, ZN, ZS, L.ezratYisrael + d.firstStep, d.steps, d.rise, '-x', marble, MARBLE_TILE);
  }
  // where the Levi'im stood to sing (Middot 2:6)
  const duchan = new Object3D();
  duchan.name = 'anchor:duchan';
  duchan.position.set(xYisrael + 1.25, L.ezratKohanim, C);
  b.group.add(duchan);

  // Azara walls. Lishkat HaGazit and Beit HaMoked are both built through the north wall
  // (Rambam 5:9, 5:17), so it is open where they stand. Gates sit between the lishkot (see lishkot.ts).
  // North: Sha'ar HaNitzotz, HaKorban, and Beit HaMoked itself; south: three closed gates.
  const gazitX: [number, number] = [xYisrael - LISHKOT.gazit[0], xYisrael - LISHKOT.gazit[1]];
  const mokedX: [number, number] = [AW + 4, AW + 4 + BIG_LISHKOT.moked.width];
  const vaultR = (BIG_LISHKOT.moked.inside + t + BIG_LISHKOT.outside) / 2;
  // Gate names (Middot 1:4–5), listed west to east on the south and east to west on the north
  const sides = [
    { z0: ZN - t, face: ZN, north: true, gates: [
      { x: xYisrael - 22, id: 'gate-hanitzotz' }, { x: AW + 62, id: 'gate-hakorban' }],
      open: [
        { at: (mokedX[0] + mokedX[1]) / 2, width: BIG_LISHKOT.moked.width, bottom: L.ezratKohanim, top: L.ezratKohanim + BIG_LISHKOT.moked.height + vaultR },
        { at: (gazitX[0] + gazitX[1]) / 2, width: BIG_LISHKOT.gazit.width, bottom: L.ezratKohanim, top: L.ezratKohanim + BIG_LISHKOT.gazit.height + 1 },
      ] },
    { z0: ZS, face: ZS, north: false, gates: [
      { x: xYisrael - 42, id: 'gate-hamayim' }, { x: AW + 62, id: 'gate-habechorot' }, { x: AW + 29, id: 'gate-hadelek' }],
      open: [] },
  ];
  const azFloor = L.ezratKohanim;
  // outside, the gates open onto the raised Cheil (below)
  for (const { z0, face, north, gates: gs, open } of sides) {
    b.wall(AW - t, AE + t, 0, azTop, z0, z0 + t, stone, STONE_TILE, [
      ...open, ...gs.map((g) => ({ at: g.x, width: gate.width, bottom: azFloor, top: azFloor + gate.height })),
    ]);
    for (const { x: gx, id } of gs) {
      // passage through the wall
      b.box(gx - gate.width / 2 + 0.05, gx + gate.width / 2 - 0.05, 0, azFloor + 0.06, z0 - 0.05, z0 + t + 0.05, floor, FLOOR_TILE, false);
      b.zone(gx - gate.width / 2, gx + gate.width / 2, z0, z0 + t, azFloor);
      frames(true, z0, z0 + t, gx, azFloor);
      addGate(gateDoors(id, gx, azFloor + 0.06, north ? face - 0.3 : face + 0.3, gate.width, gate.height, north ? '+z' : '-z', goldDoor, false));
    }
  }
  b.wall(AW - t, AW, 0, azTop, ZN, ZS, stone, STONE_TILE);

  // ============ The Cheil round the Azara: a raised walk, and broad steps down from it ============
  // (see CHEIL in measurements.ts for the sources and what is an ASSUMPTION)
  const walkW = AW - t - CHEIL.width; // its west edge
  const walkE = ENW; // it ends where Ezrat Nashim begins, whose own gates have their 12 steps
  const mokedOut = ZN - t - BIG_LISHKOT.outside; // the outer faces of the two halls built through the wall
  const gazitOut = ZN - t - BIG_LISHKOT.gazit.outside;
  const northEdge = ZN - t - CHEIL.width;
  const northEdgeMoked = mokedOut - CHEIL.width; // further out, round Beit HaMoked
  const jog = AW + 72; // (past Sha'ar HaKorban)
  const southEdge = ZS + t + CHEIL.width;
  // the steps, from the walk's edge outward: how far each tread's outer end is, and how high it lies
  const treads: { from: number; to: number; y: number }[] = [];
  {
    let u = 0;
    let y = azFloor;
    CHEIL.flights.forEach((n, i) => {
      for (let k = 0; k < n; k++) {
        y -= L.stepRise;
        // the last step of a flight is its landing (of the lowest, the ground)
        const deep = k < n - 1 ? L.stepDepth : i < CHEIL.flights.length - 1 ? CHEIL.landing : 0;
        if (deep) treads.push({ from: u, to: u + deep, y });
        u += deep;
      }
    });
  }
  const stepsOutBy = treads[treads.length - 1].to;
  const levelAt = (u: number) => (u <= 0 ? azFloor : treads.find((s) => u <= s.to)?.y ?? 0);
  {
    const pave = (x0: number, x1: number, z0: number, z1: number) =>
      b.box(x0, x1, azFloor - 1, azFloor, z0, z1, dressed, 12, false);
    // a side of the walk and its steps: `out` is the way down (-1 north, 1 south); `clear` is a hall
    // that stands in the steps, up to its outer face
    const side = (x0: number, x1: number, edge: number, out: 1 | -1, clear?: { x0: number; x1: number; z: number }) => {
      const g = Builder.grow();
      const strip = (a0: number, a1: number, s: { from: number; to: number; y: number }) => {
        const p = edge + out * s.from;
        const q = edge + out * s.to;
        b.box(a0, a1, s.y - 1, s.y, Math.min(p, q), Math.max(p, q), dressed, 12, false, g);
      };
      for (const s of treads) {
        if (clear && s.from < Math.abs(clear.z - edge)) {
          strip(x0, clear.x0, s);
          strip(clear.x1, x1, s);
          if (s.to > Math.abs(clear.z - edge)) strip(clear.x0, clear.x1, { ...s, from: Math.abs(clear.z - edge) });
        } else strip(x0, x1, s);
      }
      const far = edge + out * stepsOutBy;
      b.zone(x0, x1, Math.min(edge, far), Math.max(edge, far), (_x, z) => levelAt((z - edge) * out));
    };
    // a wall closing the end of the steps, going down with them, so no edge is open
    const cheek = (x0: number, x1: number, z0: number, edge: number, out: 1 | -1) => {
      const g = Builder.grow();
      const put = (p: number, q: number, y: number) =>
        b.box(x0, x1, 0, y + CHEIL.parapet, Math.min(p, q), Math.max(p, q), stone, STONE_TILE, true, g);
      put(z0, edge, azFloor);
      // (four treads to a block)
      for (let i = 0; i < treads.length;) {
        let j = i;
        while (j + 1 < treads.length && j - i < 3 && treads[j].to - treads[j].from < CHEIL.landing) j++;
        put(edge + out * treads[i].from, edge + out * treads[j].to, treads[i].y);
        i = j + 1;
      }
    };
    // north, round Beit HaMoked (whose own floor and Beit HaTevilah under it are in lishkot.ts)
    pave(walkW, mokedX[0], northEdgeMoked, ZN - t);
    pave(mokedX[0], mokedX[1], northEdgeMoked, mokedOut);
    pave(mokedX[1], jog, northEdgeMoked, ZN - t);
    b.zone(walkW, jog, northEdgeMoked, ZN - t, azFloor);
    side(walkW, jog, northEdgeMoked, -1);
    // north, from there to the end, with Lishkat HaGazit standing in it
    pave(jog, gazitX[0], northEdge, ZN - t);
    pave(gazitX[1], walkE, northEdge, ZN - t);
    b.zone(jog, walkE, northEdge, ZN - t, azFloor);
    side(jog, walkE, northEdge, -1, { x0: gazitX[0], x1: gazitX[1], z: gazitOut });
    // south, all along
    pave(walkW, walkE, ZS + t, southEdge);
    b.zone(walkW, walkE, ZS + t, southEdge, azFloor);
    side(walkW, walkE, southEdge, 1);
    // west: no gate here, so no steps; a parapet over the wall that holds the walk up
    pave(walkW, AW - t, ZN - t, ZS + t);
    b.zone(walkW, AW - t, ZN - t, ZS + t, azFloor);
    b.box(walkW - 1, walkW, 0, azFloor + CHEIL.parapet, northEdgeMoked, southEdge, stone, STONE_TILE);
    cheek(walkW - 1, walkW, northEdgeMoked, northEdgeMoked, -1);
    cheek(walkW - 1, walkW, southEdge, southEdge, 1);
    cheek(jog - 1, jog, northEdge, northEdgeMoked, -1);
    cheek(walkE, walkE + 1, ZN - t, northEdge, -1);
    cheek(walkE, walkE + 1, ZS + t, southEdge, 1);
  }
  // chambers under Ezrat Yisrael, opening into Ezrat Nashim, where the Levi'im kept their
  // kinorot, nevalim, metziltayim and all the instruments of song (Rambam 6:6; Middot 2:6).
  // ASSUMPTION: two chambers, one each side of the 15 steps, and their size.
  const NW = NIKANOR_WICKETS;
  b.wall(AE, AE + t, 0, azTop, ZN, ZS, stone, STONE_TILE, [
    { at: C, width: gate.width, bottom: L.ezratYisrael, top: L.ezratYisrael + gate.height },
    ...[-1, 1].map((s) => ({ at: C + s * NW.at, width: NW.width, bottom: L.ezratYisrael, top: L.ezratYisrael + NW.height })),
    ...shirRooms.map((z) => ({ at: z, width: SHIR.door, bottom: L.ezratNashim, top: L.ezratNashim + 4.5 })),
  ]);
  {
    const y = L.ezratNashim;
    const x0 = AE - SHIR.depth;
    const cedar = new MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.7 });
    const strings = new MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.4 });
    const brass = new MeshStandardMaterial({ color: 0xc99a4e, metalness: 1, roughness: 0.3 });
    shirRooms.forEach((zc, k) => {
      const z0 = zc - SHIR.width / 2;
      const z1 = zc + SHIR.width / 2;
      // its own floor, walls and ceiling inside the raised floor of Ezrat Yisrael; the ceiling is
      // a solid slab, so Ezrat Yisrael above can still be walked on
      b.box(x0, AE, y - 0.2, y, z0, z1, floor, FLOOR_TILE, false);
      b.zone(x0, AE + t, zc - SHIR.door / 2, zc + SHIR.door / 2, y);
      b.zone(x0, AE, z0, z1, y);
      // (it reaches over the back wall too: stopping at the room's edge left a half-amah slot
      // open in the floor of Ezrat Yisrael above, which looked like a crack)
      b.box(x0 - 0.5, AE, y + SHIR.height, L.ezratYisrael, z0 - 0.5, z1 + 0.5, floor, FLOOR_TILE);
      // the way in through the wall: a paved floor, and a cedar frame with its doors standing open
      b.box(AE, AE + t, y, y + 0.03, zc - SHIR.door / 2, zc + SHIR.door / 2, floor, FLOOR_TILE, false);
      for (const s of [-1, 1]) {
        b.box(AE + t - 0.1, AE + t + 0.25, y, y + 4.8, zc + s * (SHIR.door / 2 + 0.05) - 0.3, zc + s * (SHIR.door / 2 + 0.05) + 0.3, cedar, 2, false);
        // a door leaf, swung back against the side of the passage
        b.box(AE + 0.3, AE + 0.3 + SHIR.door / 2, y + 0.05, y + 4.4, zc + s * (SHIR.door / 2 - 0.1) - 0.08, zc + s * (SHIR.door / 2 - 0.1) + 0.08, cedar, 2, false);
      }
      b.box(AE + t - 0.1, AE + t + 0.25, y + 4.5, y + 5.1, zc - SHIR.door / 2 - 0.4, zc + SHIR.door / 2 + 0.4, cedar, 2, false);
      b.box(x0 - 0.5, x0, y, y + SHIR.height, z0, z1, stone, STONE_TILE);
      b.box(x0 - 0.5, AE, y, y + SHIR.height, z0 - 0.5, z0, stone, STONE_TILE);
      b.box(x0 - 0.5, AE, y, y + SHIR.height, z1, z1 + 0.5, stone, STONE_TILE);
      const g = new Group();
      g.name = `item:lishkat-kli-shir-${k}`;
      gates[`lishkat-kli-shir-${k}`] = g;
      b.group.add(g);
      // a shelf of kinorot (lyres) and nevalim (harps) along the back wall, and cymbals
      b.box(x0, x0 + 1, y + 1.5, y + 1.65, z0 + 0.5, z1 - 0.5, cedar, 2, false);
      for (let i = 0; i < 6; i++) {
        const lz = z0 + 1.3 + i * 1.5;
        const lyre = new Group();
        const frame = new BoxGeometry(0.08, 1.1, 0.08);
        for (const s of [-1, 1]) {
          const arm = new Mesh(frame, cedar);
          arm.position.set(0, 0.55, s * 0.3);
          arm.rotation.x = s * 0.12;
          lyre.add(arm);
        }
        const bar = new Mesh(new BoxGeometry(0.08, 0.08, 0.8), cedar);
        bar.position.y = 1.1;
        const box = new Mesh(new BoxGeometry(0.2, 0.35, 0.65), cedar);
        box.position.y = 0.18;
        lyre.add(bar, box);
        for (let j = 0; j < (i % 2 ? 10 : 7); j++) {
          const st = new Mesh(new BoxGeometry(0.01, 0.75, 0.01), strings);
          st.position.set(0.02, 0.7, -0.24 + j * (0.48 / (i % 2 ? 9 : 6)));
          lyre.add(st);
        }
        lyre.scale.setScalar(i % 2 ? 1.4 : 1); // the nevel was larger than the kinor
        lyre.position.set(x0 + 0.5, y + 1.65, lz);
        lyre.rotation.z = 0.15;
        g.add(lyre);
      }
      for (const dz of [-1.5, 1.5]) {
        const cym = new Mesh(new CylinderGeometry(0.35, 0.35, 0.05, 24), brass);
        cym.position.set(x0 + 3, y + 0.9, zc + dz);
        cym.rotation.x = Math.PI / 2;
        g.add(cym);
      }
      b.box(x0 + 2.4, x0 + 3.6, y, y + 0.6, zc - 2.3, zc + 2.3, cedar, 2);
      // a Levi tuning a kinor before going up to the Duchan (workers.ts)
      const lev = new Object3D();
      lev.name = 'anchor:worker';
      lev.position.set(x0 + 4.6, y, zc + (k ? -2.5 : 2.5));
      lev.userData.worker = { kind: 'tune', yaw: 180, dress: 'levi' };
      g.add(lev);
    });
  }
  // Sha'ar Nikanor passage, with a bronze lining (its doors were famously of Corinthian bronze)
  b.box(AE - 0.05, AE + t + 0.05, 0, L.ezratYisrael + 0.06, C - gate.width / 2 + 0.05, C + gate.width / 2 - 0.05, floor, FLOOR_TILE, false);
  b.zone(AE, AE + t, C - gate.width / 2, C + gate.width / 2, L.ezratYisrael);
  for (const s of [-1, 1]) {
    // the lining stands just inside the opening, in front of the stone jamb (sharing its face made it flicker)
    const z = C + s * (gate.width / 2 - 0.25);
    b.box(AE - 0.3, AE + t + 0.3, L.ezratYisrael + 0.06, L.ezratYisrael + gate.height, z - 0.27, z + 0.27, bronze, 4, false);
  }
  b.box(AE - 0.3, AE + t + 0.3, L.ezratYisrael + gate.height - 0.5, L.ezratYisrael + gate.height + 0.06, C - gate.width / 2, C + gate.width / 2, bronze, 4, false);
  // its doors stayed bronze when all the others were changed to gold (Middot 2:3)
  addGate(gateDoors('gate-nikanor', AE - 0.6, L.ezratYisrael + 0.06, C, gate.width - 1.1, gate.height - 0.6, '-x', nikanorBronze, true));

  // its two pishpashim, one on each side (Middot 2:6): small bronze doors that open into Ezrat Yisrael
  {
    const g = new Group();
    g.name = 'item:nikanor-wickets';
    addGate(g);
    const y = L.ezratYisrael;
    const hw = NW.width / 2;
    for (const s of [-1, 1]) {
      const z = C + s * NW.at;
      b.box(AE - 0.05, AE + t + 0.05, y - 0.5, y + 0.06, z - hw + 0.02, z + hw - 0.02, floor, FLOOR_TILE, false);
      b.zone(AE, AE + t, z - hw, z + hw, y);
      // a plain frame on both faces of the wall
      for (const [x0, x1] of [[AE - 0.14, AE - 0.02], [AE + t + 0.02, AE + t + 0.14]] as const) {
        for (const k of [-1, 1]) g.add(b.box(x0, x1, y, y + NW.height + 0.3, z + k * (hw + 0.1) - 0.2, z + k * (hw + 0.1) + 0.2, nikanorBronze, 2, false));
        g.add(b.box(x0, x1, y + NW.height - 0.1, y + NW.height + 0.3, z - hw, z + hw, nikanorBronze, 2, false));
      }
      const leaf = wicketLeaf(s < 0 ? 'nikanor-wicket-north' : 'nikanor-wicket-south', NW.width - 0.1, NW.height - 0.16, nikanorBronze);
      leaf.userData.fx = { type: 'door', hinge: s < 0 ? 'left' : 'right', angle: -90, pair: leaf.name, gate: false };
      const turned = new Group();
      turned.rotation.y = -Math.PI / 2;
      turned.position.set(AE + 0.2, y + 0.06 + (NW.height - 0.16) / 2, z);
      turned.add(leaf);
      g.add(turned);
    }
  }

  // the 15 semicircular steps from Ezrat Nashim up to Sha'ar Nikanor (Middot 2:5)
  b.semicircleSteps(ENW, C, L.ezratNashim, 15, L.stepRise, L.stepDepth, NW.landing, marble);

  // the walls of the courts: a coping along their tops, inside and out, and flat pilasters on
  // their outer faces, as on the great walls built in those days (the Machpelah's still stand).
  // ASSUMPTION: the coping, the pilasters and their spacing.
  {
    const T = 12;
    b.group.add(
      ...trimRing(AW - t, AE + t, ZN - t, ZS + t, azTop - 1.15, DEEP_COPING, dressed, T),
      ...trimRing(AW, AE, ZN, ZS, azTop - 1.15, COPING, dressed, T, true),
      // Ezrat Nashim: its west side is the Azara's wall, where the coping runs on as a band and
      // stops at the frame of Nikanor's gate
      ...trimRing(ENW - t, ENE + t, ZN - t, ZS + t, enTop - 1.15, DEEP_COPING, dressed, T).filter((_, i) => i !== 2),
      ...trimRing(ENW, ENE, ZN, ZS, enTop - 1.15, COPING, dressed, T, true).filter((_, i) => i !== 2),
      trim('+x', ENW, ZN, C - gate.width / 2 - 1.6, enTop - 1.15, COPING, dressed, T, { start: -1 }),
      trim('+x', ENW, C + gate.width / 2 + 1.6, ZS, enTop - 1.15, COPING, dressed, T, { end: -1 }),
    );
    const foot = 14; // the pilasters begin on a band, high on the wall
    b.group.add(
      trim('-z', ZN - t, AW - t, ENW, foot - 0.7, BAND, dressed, T, { start: 1 }),
      trim('+z', ZS + t, AW - t, ENW, foot - 0.7, BAND, dressed, T, { start: 1 }),
      trim('-x', AW - t, ZN - t, ZS + t, foot - 0.7, BAND, dressed, T, { start: 1, end: 1 }),
    );
    const W = 2.6;
    const OUT = 0.8;
    const row = (from: number, to: number, y0: number, y1: number, skip: [number, number][], put: (a0: number, a1: number, y0: number, y1: number) => void) => {
      const n = Math.round((to - from - W) / 9);
      for (let i = 0; i <= n; i++) {
        const a = from + W / 2 + ((to - from - W) * i) / n;
        if (!skip.some(([s0, s1]) => a + W / 2 > s0 && a - W / 2 < s1)) put(a - W / 2, a + W / 2, y0, y1);
      }
    };
    const near = (x: number): [number, number] => [x - gate.width / 2 - 2.5, x + gate.width / 2 + 2.5];
    const north = (a0: number, a1: number, y0: number, y1: number) => b.box(a0, a1, y0, y1, ZN - t - OUT, ZN - t, stone, STONE_TILE, false);
    const south = (a0: number, a1: number, y0: number, y1: number) => b.box(a0, a1, y0, y1, ZS + t, ZS + t + OUT, stone, STONE_TILE, false);
    row(AW - t, ENW, foot, azTop - 1.1, [...sides[0].gates.map((g) => near(g.x)), [mokedX[0] - 1, mokedX[1] + 1], [gazitX[0] - 1, gazitX[1] + 1]], north);
    row(AW - t, ENW, foot, azTop - 1.1, sides[1].gates.map((g) => near(g.x)), south);
    row(ZN - t, ZS + t, foot, azTop - 1.1, [], (a0, a1, y0, y1) => b.box(AW - t - OUT, AW - t, y0, y1, a0, a1, stone, STONE_TILE, false));
    const low = L.ezratNashim + 2;
    row(ENW + 4, ENE + t, low, enTop - 1.1, [near(enX)], north);
    row(ENW + 4, ENE + t, low, enTop - 1.1, [near(enX)], south);
    row(ZN - t, ZS + t, low, enTop - 1.1, [near(C)], (a0, a1, y0, y1) => b.box(ENE + t, ENE + t + OUT, y0, y1, a0, a1, stone, STONE_TILE, false));
  }

  // ============ The Heichal building ============
  const fw = H.frontWidth / 2;
  const bw = H.bodyWidth / 2;
  const iw = H.innerWidth / 2;
  const base = L.ezratKohanim; // foundation starts at the Azara floor
  const fl = L.heichalFloor; // interior floor
  const top = fl + H.roofAboveFloor; // the roof; the parapet and kaleh orev rise above it
  const ulamBack = e(H.ulamSectionDepth);
  const hallEnd = e(H.ulamSectionDepth + H.heichalHall + H.amahTraksin + H.kodeshHaKodashim); // west end of the Kodesh HaKodashim
  const west = e(H.length);

  // foundation
  b.box(ulamBack, xUlamFront, base, fl, C - fw, C + fw, hstone, HTILE, false).userData.surface = 'marble';
  b.box(west, ulamBack, base, fl, C - bw, C + bw, hstone, HTILE, false).userData.surface = 'marble';
  b.zone(ulamBack, xUlamFront, C - fw, C + fw, fl);
  b.zone(west, ulamBack, C - bw, C + bw, fl);

  // Ulam front wall, with the great 20 × 40 opening
  b.wall(e(H.ulamWall), xUlamFront, fl, top, C - fw, C + fw, hstone, HTILE, [
    { at: C, width: H.ulamGate.width, bottom: fl, top: fl + H.ulamGate.height },
  ]);
  // Ulam end walls and ceiling
  const ulamInW = e(H.ulamWall + H.ulam);
  const ulamInE = e(H.ulamWall);
  b.box(ulamInW, ulamInE, fl, top, C - fw, C - fw + 5, hstone, HTILE);
  b.box(ulamInW, ulamInE, fl, top, C + fw - 5, C + fw, hstone, HTILE);
  b.box(ulamInW, ulamInE, fl + H.ulamInnerHeight, top, C - fw + 5, C + fw - 5, hstone, HTILE, false);
  // The cell in the north-east corner, on the lowest storey (Middot 4:3–4), and the two pishpashim,
  // each in line with the cells on its side.
  const P = H.pishpash;
  const cz1 = C - iw - H.cell.wall;
  const cell = {
    x0: ulamBack - H.cell.length, x1: ulamBack, z0: cz1 - H.cell.width, z1: cz1,
    doorX: ulamBack - H.cell.doorway.at, pishpashZ: cz1 - H.cell.width / 2,
  };
  const pishpashS = 2 * C - cell.pishpashZ;
  // wall between Ulam and Heichal, with the 10 × 20 doorway and the pishpashim
  b.wall(ulamBack, ulamInW, fl, top, C - fw, C + fw, hstone, HTILE, [
    { at: C, width: H.heichalGate.width, bottom: fl, top: fl + H.heichalGate.height },
    { at: cell.pishpashZ, width: P.width, bottom: fl, top: fl + P.height },
    { at: pishpashS, width: P.width, bottom: fl, top: fl + P.height },
  ]);
  // no one ever went in by the southern one: behind its door the wall is whole
  b.box(ulamBack, ulamInW - 0.4, fl, fl + P.height, pishpashS - P.width / 2, pishpashS + P.width / 2, hstone, HTILE);
  // body: thick side masses (walls + three storeys of chambers), west mass, and the upper storey
  // (on the north, all of one growth amount, built around the cell and its doorway into the Heichal)
  {
    const g = 8 * Builder.GROW;
    const cTop = fl + H.cell.height;
    const D = H.cell.doorway;
    b.box(west, ulamBack, fl, top, C - bw, cell.z0, hstone, HTILE, true, g);
    b.box(west, cell.x0, fl, top, cell.z0, C - iw, hstone, HTILE, true, g);
    b.box(cell.x0, ulamBack, cTop, top, cell.z0, C - iw, hstone, HTILE, true, g);
    b.box(cell.x0, cell.doorX - D.width / 2, fl, cTop, cell.z1, C - iw, hstone, HTILE, true, g);
    b.box(cell.doorX + D.width / 2, ulamBack, fl, cTop, cell.z1, C - iw, hstone, HTILE, true, g);
    b.box(cell.doorX - D.width / 2, cell.doorX + D.width / 2, fl + D.height, cTop, cell.z1, C - iw, hstone, HTILE, true, g);
  }
  b.box(west, ulamBack, fl, top, C + iw, C + bw, hstone, HTILE);
  b.box(west, hallEnd, fl, top, C - iw, C + iw, hstone, HTILE);
  b.box(hallEnd, ulamBack, fl + H.hallHeight, top, C - iw, C + iw, hstone, HTILE, false);

  // the 12 steps up to the Ulam (Middot 3:6)
  const sw = H.stepsWidth / 2;
  b.steps(xUlamFront, xUlamFront + 12 * L.stepDepth, C - sw, C + sw, L.ezratKohanim, 12, L.stepRise, '-x', marble, MARBLE_TILE);
  // the top of the Ulam steps, where the kohanim stood for Birkat Kohanim (Tamid 7:2)
  const stepsTop = new Object3D();
  stepsTop.name = 'anchor:ulam-steps-top';
  stepsTop.position.set(xUlamFront + 1, L.ezratKohanim + 12 * L.stepRise, C);
  b.group.add(stepsTop);

  // the roof's parapet (ma'akeh) and the kaleh orev on it (Middot 4:6; Rambam 4:3)
  {
    const pTop = top + H.parapet;
    const edges: [number, number, number, number][] = [
      [xUlamFront - 1, xUlamFront, C - fw, C + fw],
      [ulamBack, xUlamFront, C - fw, C - fw + 1],
      [ulamBack, xUlamFront, C + fw - 1, C + fw],
      [ulamBack, ulamBack + 1, C - fw, C - bw + 1],
      [ulamBack, ulamBack + 1, C + bw - 1, C + fw],
      [west, ulamBack, C - bw, C - bw + 1],
      [west, ulamBack, C + bw - 1, C + bw],
      [west, west + 1, C - bw, C + bw],
    ];
    // The kaleh orev, so birds could not perch: iron, an amah high, sharp, all around on the
    // parapet. The Rambam and Bartenura: a plate like a sword. Rashi (Arachin 6a): iron plates set
    // with nails an amah high; Tiferet Yisrael: these covered the parapet's top too (and the roof,
    // which we leave bare); Josephus (War 5:224) saw sharp spikes. We follow the nails, on the
    // parapet as the Rambam places it.
    // ASSUMPTION: two staggered rows, an amah and a half apart along each, and the
    // nails' thickness (stout enough to be made out from the Azara).
    const iron = new MeshStandardMaterial({ color: 0x6a6660, metalness: 0.6, roughness: 0.42, flatShading: true });
    const coping = 0.3; // ASSUMPTION: a moulded coping along the parapet's top, overhanging a little
    const plateH = 0.08;
    const plates = new InstancedMesh(new BoxGeometry(1, 1, 1), iron, edges.length);
    const m4 = new Matrix4();
    edges.forEach(([x0, x1, z0, z1], i) => {
      b.box(x0, x1, top, pTop - 0.45, z0, z1, hstone, HTILE);
      const alongX = x1 - x0 > z1 - z0;
      const ox = alongX ? 0 : coping;
      const oz = alongX ? coping : 0;
      b.box(x0 - ox, x1 + ox, pTop - 0.45, pTop, z0 - oz, z1 + oz, hstone, HTILE);
      m4.makeScale(x1 - x0 + 2 * ox, plateH, z1 - z0 + 2 * oz).setPosition((x0 + x1) / 2, pTop + plateH / 2, (z0 + z1) / 2);
      plates.setMatrixAt(i, m4);
    });
    // a row goes round the roof at `d` in from the walls' faces; the outer one stands by the
    // coping's lip, or the parapet would hide it from the Azara below
    const spots: [number, number][] = [];
    [-0.04, 0.78].forEach((d, row) => {
      const half: [number, number][] = [[xUlamFront - d, fw - d], [ulamBack + d, fw - d], [ulamBack + d, bw - d], [west + d, bw - d]];
      const ring = [...half.map(([x, z]) => [x, C + z]), ...half.reverse().map(([x, z]) => [x, C - z])];
      ring.forEach(([x0, z0], i) => {
        const [x1, z1] = ring[(i + 1) % ring.length];
        const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5));
        for (let k = row / 2; k < n; k++) spots.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);
      });
    });
    const nailH = H.kalehOrev - plateH; // the points end an amah above the parapet
    const nail = new ConeGeometry(0.36, nailH, 4).rotateY(Math.PI / 4).translate(0, nailH / 2, 0);
    const nails = new InstancedMesh(nail, iron, spots.length);
    spots.forEach(([x, z], i) => nails.setMatrixAt(i, m4.makeTranslation(x, pTop + plateH, z)));
    plates.castShadow = nails.castShadow = true;
    plates.name = 'kaleh-orev-plates';
    nails.name = 'kaleh-orev';
    b.group.add(plates, nails);
  }
  // the kiyor, a carved border 1 amah high at the top of each storey: above the hall (40) and
  // above the upper storey (45 + 40) (Middot 4:6; Rambam 4:3). On the sides and the back; the
  // Ulam's front has its ledges (rovdin) instead.
  {
    const k = kiyorTexture();
    // the bands sit on whole amot, so each shows exactly one of the texture's two bands
    const kiyorMat = new MeshPhysicalMaterial({ map: k.map, roughnessMap: k.roughnessMap, normalMap: k.normalMap, clearcoat: 0.3, clearcoatRoughness: 0.4 });
    const p = 0.45; // how far it stands out from the wall
    for (const y of [fl + 40, fl + 85]) {
      const y1 = y + 1;
      b.box(ulamBack - p, xUlamFront + p, y, y1, C - fw - p, C - fw, kiyorMat, 2, false); // Ulam, north side
      b.box(ulamBack - p, xUlamFront + p, y, y1, C + fw, C + fw + p, kiyorMat, 2, false); // Ulam, south side
      b.box(ulamBack - p, ulamBack, y, y1, C - fw, C - bw, kiyorMat, 2, false); // the Ulam's shoulders, facing west
      b.box(ulamBack - p, ulamBack, y, y1, C + bw, C + fw, kiyorMat, 2, false);
      b.box(west - p, ulamBack, y, y1, C - bw - p, C - bw, kiyorMat, 2, false); // the body's sides
      b.box(west - p, ulamBack, y, y1, C + bw, C + bw + p, kiyorMat, 2, false);
      b.box(west - p, west, y, y1, C - bw, C + bw, kiyorMat, 2, false); // the back
    }
  }
  // the ledges (rovdin) up the Ulam's front: an amah plain, then a 3-amah ledge, to the top (Rambam 4:9)
  {
    const { plain, ledge } = H.rovdin;
    // each ledge is one course of great white stones, cut back below and widening to a shelf on top
    const shape: Profile = [[0, 0], [0.2, 0], [0.32, 0.12], [0.32, 2.3], [0.38, 2.38], [0.42, 2.55], [0.62, 2.72], [0.62, ledge], [0, ledge]];
    let course = 0;
    const gw = H.ulamGate.width / 2;
    for (let y = fl + plain; y + ledge <= top; y += plain + ledge) {
      // up to the stone posts beside the opening, then clear of the oak lintels above it
      const gap = gw + (y + ledge <= fl + H.ulamGate.height ? 4 : 6);
      const segs: [number, number][] = y < fl + H.ulamGate.height + 10 ? [[C - fw, C - gap], [C + gap, C + fw]] : [[C - fw, C + fw]];
      // (the texture's white courses are its odd eighths; a different one each time)
      const v = (2 * course++ + 1) / 8;
      for (const [z0, z1] of segs) {
        b.group.add(trim('+x', xUlamFront, z0, z1, y, shape, hstone, 20, { start: z0 === C - fw ? 1 : 0, end: z1 === C + fw ? 1 : 0, v: [v + 0.004, v + 0.121] }));
      }
    }
  }
  // the stone posts on either side of the opening, under the oak lintels (ASSUMPTION: their shape)
  b.group.add(...gateFrame('+x', xUlamFront, C, fl, H.ulamGate.width, H.ulamGate.height, marble, { size: 2.6, posts: true }));
  // the great cornice, under the parapet, all round
  b.group.add(
    trim('+x', xUlamFront, C - fw, C + fw, top - 2, CORNICE, marble, MARBLE_TILE, { start: 1, end: 1 }),
    trim('-z', C - fw, ulamBack, xUlamFront, top - 2, CORNICE, marble, MARBLE_TILE, { start: 1, end: 1 }),
    trim('+z', C + fw, ulamBack, xUlamFront, top - 2, CORNICE, marble, MARBLE_TILE, { start: 1, end: 1 }),
    trim('-x', ulamBack, C - fw, C - bw, top - 2, CORNICE, marble, MARBLE_TILE, { start: 1, end: -1 }),
    trim('-x', ulamBack, C + bw, C + fw, top - 2, CORNICE, marble, MARBLE_TILE, { start: -1, end: 1 }),
    trim('-z', C - bw, west, ulamBack, top - 2, CORNICE, marble, MARBLE_TILE, { start: 1, end: -1 }),
    trim('+z', C + bw, west, ulamBack, top - 2, CORNICE, marble, MARBLE_TILE, { start: 1, end: -1 }),
    trim('-x', west, C - bw, C + bw, top - 2, CORNICE, marble, MARBLE_TILE, { start: 1, end: 1 }),
  );
  // five oak lintels above the Ulam opening, with a course of stones between each (Rambam 4:8)
  {
    const oak = new MeshStandardMaterial({ color: 0x7b5a3a, roughness: 0.75 });
    const g = new Group();
    g.name = 'item:malteraot';
    gates.malteraot = g;
    b.group.add(g);
    const gw = H.ulamGate.width / 2;
    for (let i = 0; i < H.malteraot; i++) {
      const half = gw + 1 + i;
      const y = fl + H.ulamGate.height + i * 2;
      g.add(b.box(xUlamFront - 0.2, xUlamFront + 0.55, y, y + 1, C - half, C + half, oak, 3, false));
      g.add(b.box(xUlamFront - 0.2, xUlamFront + 0.45, y + 1, y + 2, C - half, C + half, hstone, HTILE, false));
    }
  }
  // two small doors (pishpashim) on either side of the great gate of the Heichal. Through the
  // northern one a kohen went into the cell, and from it into the Heichal, to open the great gate
  // from inside (Middot 4:2); the southern one was never opened (Rambam 4:6).
  {
    const g = new Group();
    g.name = 'item:pishpashim';
    gates.pishpashim = g;
    b.group.add(g);
    for (const s of [-1, 1]) {
      const z = s < 0 ? cell.pishpashZ : pishpashS;
      const hw = P.width / 2;
      // the frame, a little over the edges of the opening
      for (const k of [-1, 1]) g.add(b.box(ulamInW + 0.02, ulamInW + 0.14, fl, fl + P.height + 0.4, z + k * (hw + 0.15) - 0.3, z + k * (hw + 0.15) + 0.3, nikanorBronze, 2, false));
      g.add(b.box(ulamInW + 0.02, ulamInW + 0.13, fl + P.height - 0.12, fl + P.height + 0.4, z - hw, z + hw, nikanorBronze, 2, false));
      // The leaf, just inside the opening. As with the leaves of the great gate, it sits unturned in
      // a frame turned so local +X runs south and +Z faces west, the way it opens.
      const w = P.width - 0.3;
      const h = P.height - 0.12;
      const leaf = wicketLeaf(s < 0 ? 'pishpash-north' : 'pishpash-south', w, h, goldDoor);
      if (s < 0) leaf.userData.fx = { type: 'door', hinge: 'left', angle: -90, pair: 'pishpash', gate: false };
      const turned = new Group();
      turned.rotation.y = -Math.PI / 2;
      turned.position.set(ulamInW - 0.2, fl + h / 2, z);
      turned.add(leaf);
      g.add(turned);
    }
  }

  // ============ The Soreg (low lattice fence) around the Cheil ============
  // Inside the Har HaBayit wall stood the Soreg, 10 tefachim high, and inside it the Cheil, 10 amot.
  // The Greek kings broke 13 breaches in it; when they were repaired, the Sages ordained 13
  // bows facing them (Middot 2:3; Rambam, Beit HaBechirah 5:3).
  const cheil = new Group();
  cheil.name = 'item:cheil';
  b.group.add(cheil);
  gates.cheil = cheil; // listed with the gates so the explorer gives it an info card
  // it goes round outside the steps of the raised Cheil, so on the way in one first passes the Soreg
  const sx0 = walkW - 3;
  const sx1 = ENE + t + CHEIL.width;
  const sz0 = northEdgeMoked - stepsOutBy - 3;
  const sz1 = southEdge + stepsOutBy + 3;
  const opening = 8; // gap opposite the main gate
  // ways in on the north and south too, before the steps. ASSUMPTION: where they were.
  const gapN = AW + 62; // opposite Sha'ar HaKorban
  const gapS = xYisrael - 42; // opposite Sha'ar HaMayim
  const half = 5;
  // the 13 repaired breaches, spread around the four sides (ASSUMPTION: where they were)
  const BREACH = 3;
  const breaches: { x: number; z: number; alongX: boolean }[] = [];
  const north = [AW + 20, AW + 92, ENW + 30, ENW + 95];
  const south = [AW + 15, AW + 70, AW + 120, ENW + 25, ENW + 75, ENW + 120];
  for (const x of north) breaches.push({ x, z: sz0, alongX: true });
  for (const x of south) breaches.push({ x, z: sz1, alongX: true });
  breaches.push({ x: sx0, z: C - 35, alongX: false }, { x: sx0, z: C + 35, alongX: false });
  breaches.push({ x: sx1, z: C + 40, alongX: false });
  const inBreach = (x: number, z: number) => breaches.some((p) =>
    p.alongX ? Math.abs(z - p.z) < 0.01 && Math.abs(x - p.x) < BREACH / 2 : Math.abs(x - p.x) < 0.01 && Math.abs(z - p.z) < BREACH / 2);
  const posts: Vector3[] = [];
  const spacing = 0.6;
  for (let x = sx0; x <= sx1; x += spacing) {
    if (Math.abs(x - gapN) > half && !inBreach(x, sz0)) posts.push(new Vector3(x, 0, sz0));
    if (Math.abs(x - gapS) > half && !inBreach(x, sz1)) posts.push(new Vector3(x, 0, sz1));
  }
  for (let z = sz0 + spacing; z < sz1; z += spacing) {
    if (!inBreach(sx0, z)) posts.push(new Vector3(sx0, 0, z));
    if (Math.abs(z - C) > opening && !inBreach(sx1, z)) posts.push(new Vector3(sx1, 0, z));
  }
  const postGeo = new BoxGeometry(0.12, CHEIL.soregHeight, 0.12);
  postGeo.translate(0, CHEIL.soregHeight / 2, 0);
  const inst = new InstancedMesh(postGeo, soregMat, posts.length);
  const mtx = new Matrix4();
  posts.forEach((p, i) => inst.setMatrixAt(i, mtx.makeTranslation(p.x, p.y, p.z)));
  inst.castShadow = true;
  cheil.add(inst);
  // rails
  const railH = CHEIL.soregHeight;
  for (const [x0, x1, z0, z1] of [
    [sx0, gapN - half, sz0 - 0.1, sz0 + 0.1],
    [gapN + half, sx1, sz0 - 0.1, sz0 + 0.1],
    [sx0, gapS - half, sz1 - 0.1, sz1 + 0.1],
    [gapS + half, sx1, sz1 - 0.1, sz1 + 0.1],
    [sx0 - 0.1, sx0 + 0.1, sz0, sz1],
    [sx1 - 0.1, sx1 + 0.1, sz0, C - opening],
    [sx1 - 0.1, sx1 + 0.1, C + opening, sz1],
  ] as const) {
    cheil.add(b.box(x0, x1, railH - 0.15, railH, z0, z1, soregMat, 2));
    cheil.add(b.box(x0, x1, railH * 0.45, railH * 0.45 + 0.12, z0, z1, soregMat, 2, false));
  }
  // a stone post at each side of every way in, so it is seen from far. ASSUMPTION: that there were any, and
  // their form. They stand over the ends of the fence, so the ways in keep their width. White, to show against the steps.
  const gatePost = (x: number, z: number) => {
    const block = (h: number, y0: number, y1: number, collide = false) =>
      cheil.add(b.box(x - h, x + h, y0, y1, z - h, z + h, marble, MARBLE_TILE, collide));
    block(0.85, 0, 0.5);
    block(0.6, 0.5, 6, true);
    block(0.8, 6, 6.5);
  };
  for (const s of [-1, 1]) {
    gatePost(gapN + s * (half + 0.5), sz0);
    gatePost(gapS + s * (half + 0.5), sz1);
    gatePost(sx1, C + s * (opening + 0.5));
  }
  // each breach was closed again: a stretch of newer, paler fence, solid rather than latticed,
  // with a low stone before it where people bowed
  const repairMat = new MeshStandardMaterial({ color: 0xc2a27a, roughness: 0.7 });
  const bowStone = new MeshStandardMaterial({ color: 0xd8cfbf, roughness: 0.9 });
  breaches.forEach((p, i) => {
    const h = BREACH / 2;
    const inward = p.alongX ? (p.z === sz0 ? 1 : -1) : (p.x === sx0 ? 1 : -1);
    if (p.alongX) {
      cheil.add(b.box(p.x - h, p.x + h, 0, railH - 0.15, p.z - 0.07, p.z + 0.07, repairMat, 2));
      cheil.add(b.box(p.x - 0.4, p.x + 0.4, 0, 0.08, p.z - inward * 1.2 - 0.3, p.z - inward * 1.2 + 0.3, bowStone, 2, false));
    } else {
      cheil.add(b.box(p.x - 0.07, p.x + 0.07, 0, railH - 0.15, p.z - h, p.z + h, repairMat, 2));
      cheil.add(b.box(p.x - inward * 1.2 - 0.3, p.x - inward * 1.2 + 0.3, 0, 0.08, p.z - 0.4, p.z + 0.4, bowStone, 2, false));
    }
    const a = new Object3D();
    a.name = `anchor:pirtzah-${i}`;
    a.position.set(p.x, 0, p.z);
    cheil.add(a);
  });

  const layout: Layout = {
    C, AW, AE, ZN, ZS, xYisrael, xUlamFront,
    hallEast: ulamBack, hallWest: ulamBack - H.heichalHall,
    kkEast: ulamBack - H.heichalHall - H.amahTraksin, kkWest: hallEnd,
    cell, innerHalf: iw, azaraFloor: L.ezratKohanim, heichalFloor: fl,
    ENW, ENE, shirZ: shirRooms, soreg: { x0: sx0, x1: sx1, z0: sz0, z1: sz1 },
    wallT: t, gazitX, mokedX,
    walk: { x0: walkW, x1: walkE, jog, zMoked: northEdgeMoked, z0: northEdge, z1: southEdge, steps: stepsOutBy },
  };

  return {
    layout,
    gates,
    group: b.group,
    colliders: b.colliders,
    ground: b.ground,
    points: {
      shushanGate: { x: 235, z: 0, yaw: 90 },
      ezratNashimGate: { x: ENE + t + stepsRun + 6, z: C, yaw: 90 },
      ezratNashim: { x: ENW + 30, z: C, yaw: 90 },
      ezratYisrael: { x: AE - 5, z: C, yaw: 90 },
      heichalSteps: { x: xUlamFront + 18, z: C, yaw: 90 },
      heichal: { x: ulamBack - 5, z: C, yaw: 90 },
      mizbeach: { x: xYisrael - 46, z: ZS - 30, yaw: -40 },
      kodeshHaKodashim: { x: hallEnd + 10, z: C, yaw: 90 },
    },
  };
}
