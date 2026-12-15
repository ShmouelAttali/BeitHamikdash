import { Box3, Group, Object3D, InstancedMesh, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, BoxGeometry, Vector3 } from 'three';
import { Builder } from './builder';
import { AZARA, BIG_LISHKOT, CHEIL, EZRAT_NASHIM as EN, HEICHAL as H, LEVELS as L, PLACEMENT } from './measurements';
import { ashlarTexture, clonePbr, marbleTexture, pavingTexture, type PbrSet } from './textures';
import { photo } from './photoTextures';

export interface Temple {
  group: Group;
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
  /** half inner width of Heichal */
  innerHalf: number;
  /** Ezrat Nashim west and east inner faces */
  ENW: number; ENE: number;
  /** Soreg rectangle */
  soreg: { x0: number; x1: number; z0: number; z1: number };
  azaraFloor: number; heichalFloor: number;
  /** Azara wall thickness */
  wallT: number;
  /** x ranges of the two chambers built through the Azara wall (south: Gazit, north: Moked) */
  gazitX: [number, number]; mokedX: [number, number];
}

function pbrMat(set: PbrSet, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}): MeshStandardMaterial {
  const s = clonePbr(set);
  return new MeshStandardMaterial({ map: s.map, roughnessMap: s.roughnessMap, normalMap: s.normalMap, ...extra });
}

export function buildTemple(): Temple {
  const b = new Builder('temple');

  // --- materials (texture tile sizes in amot) ---
  // photo textures when loaded, procedural ones otherwise
  const wallPhoto = photo('large_sandstone_blocks');
  const stone = wallPhoto ? pbrMat(wallPhoto) : pbrMat(ashlarTexture());
  const STONE_TILE = wallPhoto?.size ?? 24;
  const floorPhoto = photo('marble_01');
  const floor = floorPhoto ? pbrMat(floorPhoto, { roughness: 1 }) : pbrMat(pavingTexture());
  const FLOOR_TILE = floorPhoto?.size ?? 14;
  const enPhoto = photo('rock_tile_floor');
  const enFloor = enPhoto ? pbrMat(enPhoto) : floor;
  const EN_TILE = enPhoto?.size ?? FLOOR_TILE;
  const m = clonePbr(marbleTexture());
  const marble = new MeshPhysicalMaterial({
    map: m.map, roughnessMap: m.roughnessMap, normalMap: m.normalMap, clearcoat: 0.35, clearcoatRoughness: 0.35,
  });
  const MARBLE_TILE = 30;
  const bronze = new MeshStandardMaterial({ color: 0xb98a52, metalness: 1, roughness: 0.38 });
  const soregMat = new MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.8 });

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
  // closed bronze doors in the north and south gates (open only the main east gate for now)
  for (const z of [ZN - t / 2, ZS + t / 2]) {
    // inset slightly so the leaf never shares a face with the jambs, sill or lintel (no flicker)
    b.box((ENW + ENE) / 2 - gate.width / 2 + 0.06, (ENW + ENE) / 2 + gate.width / 2 - 0.06, L.ezratNashim + 0.06, L.ezratNashim + gate.height - 0.06, z - 0.4, z + 0.4, bronze, 4);
  }
  // east gate passage and the 12 steps down to the Cheil
  // a hair above the wall's sill, so the two tops don't fight
  b.box(ENE - 0.05, ENE + t + 0.05, 0, L.ezratNashim + 0.06, C - gate.width / 2 + 0.05, C + gate.width / 2 - 0.05, floor, FLOOR_TILE, false);
  b.zone(ENE, ENE + t, C - gate.width / 2, C + gate.width / 2, L.ezratNashim);
  const stepsRun = 12 * L.stepDepth;
  b.steps(ENE + t, ENE + t + stepsRun, C - gate.width / 2 - 2, C + gate.width / 2 + 2, 0, 12, L.stepRise, '-x', floor, FLOOR_TILE);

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

  // ============ Azara ============
  // floors: Ezrat Yisrael, then the rest of the Azara 2.5 amot higher
  b.box(xYisrael, AE, 0, L.ezratYisrael, ZN, ZS, floor, FLOOR_TILE, false);
  b.zone(xYisrael, AE, ZN, ZS, L.ezratYisrael);
  b.box(AW, xYisrael, 0, L.ezratKohanim, ZN, ZS, floor, FLOOR_TILE, false);
  b.zone(AW, xYisrael, ZN, ZS, L.ezratKohanim);
  // the Duchan: steps from Ezrat Yisrael up to Ezrat Kohanim (Middot 2:6)
  b.steps(xYisrael, xYisrael + 2.5, ZN, ZS, L.ezratYisrael, 5, 0.5, '-x', marble, MARBLE_TILE);
  // where the Levi'im stood to sing (Middot 2:6)
  const duchan = new Object3D();
  duchan.name = 'anchor:duchan';
  duchan.position.set(xYisrael + 1.25, L.ezratKohanim, C);
  b.group.add(duchan);

  // Azara walls. Lishkat HaGazit (south) and Beit HaMoked (north) are built through them, so
  // each wall is open where that chamber stands. Gates sit between the lishkot (see lishkot.ts).
  // North: Sha'ar HaNitzotz, HaKorban, and Beit HaMoked itself; south: three closed gates.
  const gazitX: [number, number] = [xYisrael - 2 - BIG_LISHKOT.gazit.width, xYisrael - 2];
  const mokedX: [number, number] = [AW + 4, AW + 4 + BIG_LISHKOT.moked.width];
  const vaultR = (BIG_LISHKOT.moked.inside + t + BIG_LISHKOT.outside) / 2;
  const sides = [
    { z0: ZN - t, face: ZN, gates: [xYisrael - 22, AW + 62],
      open: { at: (mokedX[0] + mokedX[1]) / 2, width: BIG_LISHKOT.moked.width, bottom: L.ezratKohanim, top: L.ezratKohanim + BIG_LISHKOT.moked.height + vaultR } },
    { z0: ZS, face: ZS, gates: [gazitX[0] - 8, AW + 62, AW + 29],
      open: { at: (gazitX[0] + gazitX[1]) / 2, width: BIG_LISHKOT.gazit.width, bottom: L.ezratKohanim, top: L.ezratKohanim + BIG_LISHKOT.gazit.height + 1 } },
  ];
  for (const { z0, face, gates, open } of sides) {
    b.wall(AW - t, AE + t, 0, azTop, z0, z0 + t, stone, STONE_TILE, [open]);
    for (const gx of gates) {
      // closed bronze leaf against the inner face (inset a hair from the floor)
      b.box(gx - gate.width / 2, gx + gate.width / 2, L.ezratKohanim + 0.06, L.ezratKohanim + gate.height,
        face - (face === ZN ? 0 : 0.6), face + (face === ZN ? 0.6 : 0), bronze, 4, false);
    }
  }
  b.wall(AW - t, AW, 0, azTop, ZN, ZS, stone, STONE_TILE);
  b.wall(AE, AE + t, 0, azTop, ZN, ZS, stone, STONE_TILE, [
    { at: C, width: gate.width, bottom: L.ezratYisrael, top: L.ezratYisrael + gate.height },
  ]);
  // Sha'ar Nikanor passage, with a bronze lining (its doors were famously of Corinthian bronze)
  b.box(AE - 0.05, AE + t + 0.05, 0, L.ezratYisrael + 0.06, C - gate.width / 2 + 0.05, C + gate.width / 2 - 0.05, floor, FLOOR_TILE, false);
  b.zone(AE, AE + t, C - gate.width / 2, C + gate.width / 2, L.ezratYisrael);
  for (const s of [-1, 1]) {
    // the lining stands just inside the opening, in front of the stone jamb (sharing its face made it flicker)
    const z = C + s * (gate.width / 2 - 0.25);
    b.box(AE - 0.3, AE + t + 0.3, L.ezratYisrael + 0.06, L.ezratYisrael + gate.height, z - 0.27, z + 0.27, bronze, 4, false);
  }
  b.box(AE - 0.3, AE + t + 0.3, L.ezratYisrael + gate.height - 0.5, L.ezratYisrael + gate.height + 0.06, C - gate.width / 2, C + gate.width / 2, bronze, 4, false);

  // the 15 semicircular steps from Ezrat Nashim up to Sha'ar Nikanor (Middot 2:5)
  b.semicircleSteps(ENW, C, L.ezratNashim, 15, L.stepRise, L.stepDepth, gate.width / 2 + 1, marble);

  // ============ The Heichal building ============
  const fw = H.frontWidth / 2;
  const bw = H.bodyWidth / 2;
  const iw = H.innerWidth / 2;
  const base = L.ezratKohanim; // foundation starts at the Azara floor
  const fl = L.heichalFloor; // interior floor
  const top = base + H.height;
  const ulamBack = e(H.ulamSectionDepth);
  const hallEnd = e(H.ulamSectionDepth + H.heichalHall + H.amahTraksin + H.kodeshHaKodashim); // west end of the Kodesh HaKodashim
  const west = e(H.length);

  // foundation
  b.box(ulamBack, xUlamFront, base, fl, C - fw, C + fw, marble, MARBLE_TILE, false).userData.surface = 'marble';
  b.box(west, ulamBack, base, fl, C - bw, C + bw, marble, MARBLE_TILE, false).userData.surface = 'marble';
  b.zone(ulamBack, xUlamFront, C - fw, C + fw, fl);
  b.zone(west, ulamBack, C - bw, C + bw, fl);

  // Ulam front wall, with the great 20 × 40 opening
  b.wall(e(H.ulamWall), xUlamFront, fl, top, C - fw, C + fw, marble, MARBLE_TILE, [
    { at: C, width: H.ulamGate.width, bottom: fl, top: fl + H.ulamGate.height },
  ]);
  // Ulam end walls and ceiling
  const ulamInW = e(H.ulamWall + H.ulam);
  const ulamInE = e(H.ulamWall);
  b.box(ulamInW, ulamInE, fl, top, C - fw, C - fw + 5, marble, MARBLE_TILE);
  b.box(ulamInW, ulamInE, fl, top, C + fw - 5, C + fw, marble, MARBLE_TILE);
  b.box(ulamInW, ulamInE, fl + H.ulamInnerHeight, top, C - fw + 5, C + fw - 5, marble, MARBLE_TILE, false);
  // wall between Ulam and Heichal, with the 10 × 20 doorway
  b.wall(ulamBack, ulamInW, fl, top, C - fw, C + fw, marble, MARBLE_TILE, [
    { at: C, width: H.heichalGate.width, bottom: fl, top: fl + H.heichalGate.height },
  ]);
  // body: thick side masses (walls + three storeys of chambers), west mass, and the upper storey
  b.box(west, ulamBack, fl, top, C - bw, C - iw, marble, MARBLE_TILE);
  b.box(west, ulamBack, fl, top, C + iw, C + bw, marble, MARBLE_TILE);
  b.box(west, hallEnd, fl, top, C - iw, C + iw, marble, MARBLE_TILE);
  b.box(hallEnd, ulamBack, fl + H.hallHeight, top, C - iw, C + iw, marble, MARBLE_TILE, false);

  // the 12 steps up to the Ulam (Middot 3:6)
  const sw = H.stepsWidth / 2;
  b.steps(xUlamFront, xUlamFront + 12 * L.stepDepth, C - sw, C + sw, L.ezratKohanim, 12, L.stepRise, '-x', marble, MARBLE_TILE);
  // the top of the Ulam steps, where the kohanim stood for Birkat Kohanim (Tamid 7:2)
  const stepsTop = new Object3D();
  stepsTop.name = 'anchor:ulam-steps-top';
  stepsTop.position.set(xUlamFront + 1, L.ezratKohanim + 12 * L.stepRise, C);
  b.group.add(stepsTop);

  // ============ The Soreg (low lattice fence) around the Cheil ============
  const sx0 = AW - t - CHEIL.width;
  const sx1 = ENE + t + CHEIL.width;
  const sz0 = ZN - t - CHEIL.width;
  const sz1 = ZS + t + CHEIL.width;
  const posts: Vector3[] = [];
  const spacing = 0.6;
  const opening = 8; // gap opposite the main gate
  for (let x = sx0; x <= sx1; x += spacing) posts.push(new Vector3(x, 0, sz0), new Vector3(x, 0, sz1));
  for (let z = sz0 + spacing; z < sz1; z += spacing) {
    posts.push(new Vector3(sx0, 0, z));
    if (Math.abs(z - C) > opening) posts.push(new Vector3(sx1, 0, z));
  }
  const postGeo = new BoxGeometry(0.12, CHEIL.soregHeight, 0.12);
  postGeo.translate(0, CHEIL.soregHeight / 2, 0);
  const inst = new InstancedMesh(postGeo, soregMat, posts.length);
  const mtx = new Matrix4();
  posts.forEach((p, i) => inst.setMatrixAt(i, mtx.makeTranslation(p.x, p.y, p.z)));
  inst.castShadow = true;
  b.group.add(inst);
  // rails
  const railH = CHEIL.soregHeight;
  for (const [x0, x1, z0, z1] of [
    [sx0, sx1, sz0 - 0.1, sz0 + 0.1],
    [sx0, sx1, sz1 - 0.1, sz1 + 0.1],
    [sx0 - 0.1, sx0 + 0.1, sz0, sz1],
    [sx1 - 0.1, sx1 + 0.1, sz0, C - opening],
    [sx1 - 0.1, sx1 + 0.1, C + opening, sz1],
  ] as const) {
    b.box(x0, x1, railH - 0.15, railH, z0, z1, soregMat, 2);
    b.box(x0, x1, railH * 0.45, railH * 0.45 + 0.12, z0, z1, soregMat, 2, false);
  }

  const layout: Layout = {
    C, AW, AE, ZN, ZS, xYisrael, xUlamFront,
    hallEast: ulamBack, hallWest: ulamBack - H.heichalHall,
    kkEast: ulamBack - H.heichalHall - H.amahTraksin, kkWest: hallEnd,
    innerHalf: iw, azaraFloor: L.ezratKohanim, heichalFloor: fl,
    ENW, ENE, soreg: { x0: sx0, x1: sx1, z0: sz0, z1: sz1 },
    wallT: t, gazitX, mokedX,
  };

  return {
    layout,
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
