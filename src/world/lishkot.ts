import { waterMaterial } from './water';
import {
  Box3, BoxGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, type BufferGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Object3D, TorusGeometry, Vector2, Vector3, type Material,
} from 'three';
import { buildAvtinas } from './avtinas';
import { closedStair, STAIR } from './closed-stair';
import { column } from './furniture';
import { dressedStone } from './mouldings';
import { lambModel } from './animals';
import { model, modelBox } from './models';
import { Builder } from './builder';
import { BIG_LISHKOT as BIG, EZRAT_NASHIM as EN, LEVELS, LISHKOT as LK } from './measurements';
import { photo } from './photoTextures';
import { lightRooms, type Room } from '../engine/roomLight';
import type { Layout } from './temple';
import { weatherStone } from './stoneShader';
import { ashlarTexture, clonePbr } from './textures';

/**
 * The lishkot (chambers) of the Azara, Beit HaMoked, Beit Avtinas, and the contents of the
 * four corner chambers of Ezrat Nashim.
 *
 * Sources: Rambam, Beit HaBechirah 5:17 (Gazit, HaGolah, HaEitz on the north; HaMelach, HaParvah,
 * HaMedichin on the south; Pinchas HaMalbish and Osei Chavitin beside the east gate),
 * 5:9–11 (Beit HaMoked), 8:5 (Beit Avtinas), 5:8 (Ezrat Nashim corners).
 * ASSUMPTION: the exact positions along the walls, room sizes and heights. Beit Avtinas was an
 * upper storey (aliyah); here it is on the ground so it can be visited.
 */
export interface Lishkot {
  group: Group;
  builder: Builder;
  items: Record<string, Object3D>;
  points: Record<string, { x: number; z: number; yaw: number }>;
}

type Side = 'north' | 'south';

/**
 * The light in each room (engine/roomLight.ts): how bright by the door, the share of it left far inside, and its colour.
 * Not in Beit Avtinas and Beit HaMoked, which have their fires. ASSUMPTION: all of them.
 */
const LIGHT: Record<string, { bright: number; deep: number; tint: [number, number, number] }> = {
  'lishkat-hamelach': { bright: 1.15, deep: 0.66, tint: [1.07, 0.96, 0.87] }, // white salt gives the light back
  'lishkat-haparvah': { bright: 1, deep: 0.55, tint: [1.12, 0.94, 0.78] }, // brown hides
  'lishkat-hamedichin': { bright: 1.05, deep: 0.55, tint: [1.02, 0.97, 0.91] }, // wet stone
  'lishkat-hagolah': { bright: 1.05, deep: 0.5, tint: [1, 0.98, 0.94] }, // water
  'lishkat-haeitz': { bright: 1, deep: 0.55, tint: [1.12, 0.94, 0.79] }, // a room to live in
  'lishkat-hagazit': { bright: 1.15, deep: 0.62, tint: [1.07, 0.96, 0.87] }, // large, with two doors
  'lishkat-pinchas': { bright: 1.15, deep: 0.7, tint: [1.06, 0.97, 0.89] }, // small, and white linen
  'lishkat-chavitin': { bright: 1.05, deep: 0.65, tint: [1.14, 0.93, 0.75] }, // the glow of the hearth
};

export function buildLishkot(L: Layout): Lishkot {
  const b = new Builder('lishkot');
  const items: Record<string, Object3D> = {};
  const points: Lishkot['points'] = {};
  const lit: Room[] = [];

  const wallPhoto = photo('sandstone_courses');
  const ws = wallPhoto ?? { ...clonePbr(ashlarTexture(512)), size: 24 };
  const stone = new MeshStandardMaterial({ map: ws.map, normalMap: ws.normalMap, roughnessMap: ws.roughnessMap });
  const TILE = ws.size;
  weatherStone(stone, { courses: wallPhoto ? 'photo' : 6, streaks: 0.14 });
  const cedarP = photo('japanese_cedar_planks');
  const wood = new MeshStandardMaterial({ color: cedarP ? 0xc9a27e : 0x8a5a36, map: cedarP?.map, normalMap: cedarP?.normalMap, roughness: 0.8 });
  const logP = photo('rough_wood');
  const logs = new MeshStandardMaterial({ map: logP?.map, normalMap: logP?.normalMap, color: logP ? 0xffffff : 0x6b4a2e });
  const bronze = new MeshStandardMaterial({ color: 0xb6834a, metalness: 1, roughness: 0.35, envMapIntensity: 2 });
  const clay = new MeshStandardMaterial({ color: 0xb5643c, roughness: 0.85 });
  const white = new MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.9 });
  const water = waterMaterial({ depth: 1.2, stir: 0.6 });
  const wellWater = waterMaterial({ depth: 5, stir: 0.6 });
  const salt = new MeshStandardMaterial({ color: 0xf8f8f4, roughness: 0.6 });
  const hide = new MeshStandardMaterial({ color: 0x8c5b3a, roughness: 0.9, side: DoubleSide });
  const fl = L.azaraFloor;

  const mesh = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  /**
   * Where someone works (see workers.ts): `kind` is what he does, `yaw` the way he faces in
   * degrees (0 east, 90 north), `dress` kohen, levi or yisrael.
   */
  const worker = (parent: Object3D, kind: string, x: number, y: number, z: number, yaw: number, dress = 'kohen') => {
    const o = new Object3D();
    o.name = 'anchor:worker';
    o.position.set(x, y, z);
    o.userData.worker = { kind, yaw, dress };
    parent.add(o);
    return o;
  };
  const floorP = photo('marble_01');
  const flags = new MeshStandardMaterial({ map: floorP?.map, normalMap: floorP?.normalMap, roughnessMap: floorP?.roughnessMap, color: 0xd9d0c0 });
  const FLOOR_TILE = floorP?.size ?? 6;
  const item = (id: string) => {
    const g = new Group();
    g.name = `item:${id}`;
    b.group.add(g);
    items[id] = g;
    return g;
  };

  /** A roofed room against the north or south Azara wall, with a door facing the courtyard. */
  const room = (id: string, x0: number, x1: number, depth: number, side: Side, height = 12): { g: Group; cx: number; cz: number; inZ0: number; inZ1: number } => {
    const t = 1;
    const z0 = side === 'south' ? L.ZS - depth : L.ZN;
    const z1 = side === 'south' ? L.ZS : L.ZN + depth;
    const cx = (x0 + x1) / 2;
    const top = fl + height;
    const doorZ = side === 'south' ? z0 : z1 - t;
    b.wall(x0, x1, fl, top, doorZ, doorZ + t, stone, TILE, [{ at: cx, width: 4, bottom: fl, top: fl + 7 }]);
    b.wall(x0, x0 + t, fl, top, z0, z1, stone, TILE);
    b.wall(x1 - t, x1, fl, top, z0, z1, stone, TILE);
    b.box(x0, x1, top, top + 1, z0, z1, stone, TILE, false);
    const g = item(id);
    const inZ0 = side === 'south' ? z0 + t : z0;
    const inZ1 = side === 'south' ? z1 : z1 - t;
    // inside: a dressed stone floor, cedar beams under the roof, and a cedar frame round the door
    b.box(x0 + t, x1 - t, fl, fl + 0.04, inZ0, inZ1, flags, FLOOR_TILE, false);
    for (let bx = x0 + t + 2; bx < x1 - t - 1; bx += 3) b.box(bx - 0.25, bx + 0.25, top - 0.7, top, inZ0, inZ1, wood, 2, false);
    for (const s of [-1, 1]) b.box(cx + s * 2 - 0.3, cx + s * 2 + 0.3, fl, fl + 7.3, doorZ - 0.15, doorZ + t + 0.15, wood, 2, false);
    b.box(cx - 2.3, cx + 2.3, fl + 7, fl + 7.6, doorZ - 0.15, doorZ + t + 0.15, wood, 2, false);
    if (LIGHT[id]) lit.push({ from: new Vector3(x0 + t, fl, inZ0), to: new Vector3(x1 - t, top, inZ1), door: new Vector3(cx, fl + 4, doorZ + t / 2), reach: depth * 0.6, row: side === 'north' ? 0 : 1, ...LIGHT[id] });
    points[id] = { x: cx, z: side === 'south' ? z0 - 6 : z1 + 6, yaw: side === 'south' ? 180 : 0 };
    return { g, cx, cz: (inZ0 + inZ1) / 2, inZ0, inZ1 };
  };

  // ---------- North side (Rambam 5:17) ----------
  const xY = L.xYisrael;
  const at = (r: readonly [number, number]) => [xY - r[0], xY - r[1]] as const;
  {
    // Lishkat HaGazit: built through the north wall, half kodesh and half chol, with a door to
    // each. The Sanhedrin sat only in the chol half, since no one sat in the Azara (Rambam 5:17, 7:6).
    const [x0, x1] = L.gazitX;
    const wallOut = L.ZN - L.wallT; // outer face of the Azara wall: chol begins here (Rambam 6:9)
    const z0 = wallOut - BIG.gazit.outside;
    const z1 = L.ZN + BIG.gazit.inside;
    const cx = (x0 + x1) / 2;
    const top = fl + BIG.gazit.height;
    // door to the kodesh, facing the Azara court
    b.wall(x0, x1, fl, top, z1 - 1, z1, stone, TILE, [{ at: cx, width: 6, bottom: fl, top: fl + 9 }]);
    b.wall(x0, x0 + 1, fl, top, z0, z1, stone, TILE);
    // door to the chol, in the side of its outer half, onto the raised Cheil (temple.ts).
    // ASSUMPTION: on which side; the source says only a door to each (Rambam 5:17).
    const doorZ = wallOut - 5;
    b.wall(x1 - 1, x1, fl, top, z0, z1, stone, TILE, [{ at: doorZ, width: 4, bottom: fl, top: fl + 8 }]);
    b.wall(x0, x1, fl, top, z0, z0 + 1, stone, TILE);
    b.box(x0, x1, top, top + 1, z0, z1, stone, TILE, false);
    // the outer half stands on a stone platform over the Cheil, level with the Azara floor
    b.box(x0, x1, 0, fl, z0, wallOut, stone, TILE);
    b.zone(x0 + 1, x1 - 1, z0 + 1, z1 - 1, fl);
    b.zone(x1 - 1, x1, doorZ - 2, doorZ + 2, fl);
    const g = item('lishkat-hagazit');
    lit.push({ from: new Vector3(x0 + 1, fl, z0 + 1), to: new Vector3(x1 - 1, top, z1 - 1), door: new Vector3(cx, fl + 6, z1 - 0.5), reach: 16, row: 0, ...LIGHT['lishkat-hagazit'] });
    // "rashei pasifasin": a line of marker stones across the floor where kodesh ends (Rambam 5:10)
    const marker = new MeshStandardMaterial({ color: 0x6d6255, roughness: 0.8 });
    for (let x = x0 + 1.6; x < x1 - 1; x += 1.4) g.add(mesh(new BoxGeometry(0.9, 0.12, 0.5), marker, x, fl + 0.06, wallOut + 0.25));
    // the pin lands in the kodesh half, looking north at the Sanhedrin
    points['lishkat-hagazit'] = { x: cx, z: L.ZN + 4, yaw: 0 };
    const seatGeo = new BoxGeometry(0.8, 0.9, 0.8);
    const backGeo = new BoxGeometry(0.8, 1.1, 0.12);
    // everyone's seat, for the sages and students who sit on them (workers.ts)
    const seats: { x: number; y: number; z: number; yaw: number; scale: number; who: string }[] = [];
    let who = 'sage';
    const seat = (x: number, z: number, faceX: number, faceZ: number, scale = 1, back = true) => {
      seats.push({ x, y: fl + 0.9 * scale, z, yaw: (Math.atan2(-(faceZ - z), faceX - x) * 180) / Math.PI, scale, who });
      const s = mesh(seatGeo, wood, x, fl + 0.45 * scale, z);
      s.scale.setScalar(scale);
      const yaw = Math.atan2(faceX - x, faceZ - z);
      s.rotation.y = yaw;
      g.add(s);
      if (back) {
        const bk = mesh(backGeo, wood, x - Math.sin(yaw) * 0.4 * scale, fl + (0.9 + 0.55) * scale, z - Math.cos(yaw) * 0.4 * scale);
        bk.scale.setScalar(scale);
        bk.rotation.y = yaw;
        g.add(bk);
      }
    };
    // 70 sages in three curved rows, like half a round threshing floor, open toward the Azara,
    // all in the chol half (Sanhedrin 4:3)
    const ac = wallOut - 7.5;
    const rows: [number, number][] = [[8, 21], [9.6, 24], [11.2, 25]];
    for (const [R, n] of rows) {
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * (i + 0.5)) / n;
        seat(cx + Math.cos(a) * R, ac - Math.sin(a) * R, cx, ac);
      }
    }
    // the Nasi, the 71st, at the head of the half circle
    seat(cx, ac - 6, cx, ac, 1.5);
    who = 'scribe';
    // two scribes before them, one writing the words of those who acquit and one of those who convict
    for (const sx of [-3, 3]) {
      g.add(mesh(new BoxGeometry(1.6, 1.1, 0.9), wood, cx + sx, fl + 0.55, ac + 0.6));
      seat(cx + sx, ac + 1.6, cx + sx, ac - 5, 1, false);
    }
    who = 'student';
    // three rows of 23 students in front of them, still in the chol half, each knowing his place
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 23; i++) {
        const x = cx + (i - 11) * 1.05;
        const z = ac + 3.2 + row * 1.5;
        seat(x, z, x, ac - 10, 0.85, false);
      }
    }
    // the payis: the kohanim stood in a circle in the kodesh half (Yoma 25a)
    g.userData.seats = seats;
    const payis = new Object3D();
    payis.name = 'anchor:payis-circle';
    payis.position.set(cx, fl, L.ZN + 5.5);
    g.add(payis);
  }
  {
    // Lishkat HaGolah: the well, with the wheel that drew water for the whole Azara (Middot 5:4)
    const r = room('lishkat-hagolah', ...at(LK.golah), LK.depth, 'north');
    r.g.add(mesh(new CylinderGeometry(2, 2.2, 1.6, 32, 1, true), stone, r.cx, fl + 0.8, r.cz));
    r.g.add(mesh(new CylinderGeometry(1.8, 1.8, 0.05, 32), wellWater, r.cx, fl + 0.9, r.cz));
    for (const s of [-1, 1]) r.g.add(mesh(new BoxGeometry(0.3, 4, 0.3), wood, r.cx + s * 2.2, fl + 2, r.cz));
    // the wheel (galgal) that drew the water, turned by a crank; it turns while he works
    const wheel = new Group();
    wheel.name = 'golah-wheel';
    wheel.position.set(r.cx, fl + 4, r.cz);
    wheel.add(mesh(new TorusGeometry(1.2, 0.12, 8, 24), wood, 0, 0, 0));
    for (let i = 0; i < 4; i++) {
      const spoke = mesh(new BoxGeometry(2.4, 0.12, 0.12), wood, 0, 0, 0);
      spoke.rotation.z = (i * Math.PI) / 4;
      wheel.add(spoke);
    }
    r.g.add(wheel);
    r.g.add(mesh(new BoxGeometry(4.6, 0.2, 0.2), wood, r.cx, fl + 4, r.cz));
    const crank = mesh(new BoxGeometry(0.12, 0.12, 0.9), wood, r.cx + 2.45, fl + 4, r.cz + 0.4);
    r.g.add(crank);
    // the rope down into the well, and a bucket on it
    r.g.add(mesh(new CylinderGeometry(0.03, 0.03, 2.6, 6), hide, r.cx + 1.2, fl + 2.7, r.cz));
    r.g.add(mesh(new CylinderGeometry(0.35, 0.28, 0.6, 16, 1, true), wood, r.cx + 1.2, fl + 1.3, r.cz));
    worker(r.g, 'crank', r.cx + 3.1, fl, r.cz + 0.9, 180, 'levi');
  }
  {
    // Lishkat HaEitz / Parhedrin: where the Kohen Gadol stayed for seven days before Yom Kippur.
    // It was "behind both" Gazit and HaGolah; the roofs of all three were level (Rambam 5:17).
    const r = room('lishkat-haeitz', ...at(LK.eitz), LK.depth, 'north');
    r.g.add(mesh(new BoxGeometry(2, 0.8, 4), wood, r.cx - 4, fl + 0.4, r.cz + 3)); // bed
    r.g.add(mesh(new BoxGeometry(1.8, 0.3, 3.6), white, r.cx - 4, fl + 0.95, r.cz + 3));
    r.g.add(mesh(new BoxGeometry(2.5, 1.2, 1.5), wood, r.cx + 3, fl + 0.6, r.cz)); // table
    // an elder reading to the Kohen Gadol from the order of the day (Yoma 1:3)
    worker(r.g, 'read', r.cx + 3, fl, r.cz + 1.6, 90);
    // scrolls of the Yom Kippur service (Yoma 1:3)
    for (let i = 0; i < 3; i++) {
      const sc = mesh(new CylinderGeometry(0.12, 0.12, 1, 12), white, r.cx + 2.4 + i * 0.5, fl + 1.32, r.cz);
      sc.rotation.z = Math.PI / 2;
      r.g.add(sc);
    }
  }
  {
    // Beit Avtinas: where the ketoret was prepared (Yoma 3:11). It was an upper room beside an
    // Azara gate where young kohanim kept guard (Rambam 8:5); here on the ground so it can be visited.
    const r = room('beit-avtinas', ...at(LK.avtinas), LK.avtinasDepth, 'south');
    const marble = new MeshStandardMaterial({ map: floorP?.map, normalMap: floorP?.normalMap, color: 0xf0e8d8, roughness: 0.5 });
    const a = buildAvtinas(new Vector3(r.cx, fl, r.cz), marble, wood);
    r.g.add(a.group);
    // "hadek heitev, heitev hadek": he pounds and says it, for the voice is good for the spices
    // (Keritot 6b). His pestle is in his hand (workers.ts).
    worker(r.g, 'pound', r.cx + a.mortar.at.x, fl, r.cz + a.mortar.at.z - 1.2, -90, 'levi').userData.worker.mortar = new Vector3(r.cx + a.mortar.at.x, fl, r.cz + a.mortar.at.z);
    // another takes of the spices to weigh them
    worker(r.g, 'scoop', r.cx - 3.5, fl, r.cz + 4.85, -90, 'levi');
  }

  // ---------- South side (Rambam 5:17) ----------
  {
    // Lishkat HaMedichin: where the innards were washed. From it a stair went up to the roof of
    // Beit HaParvah (Rambam 5:17): here it climbs in the gap between the two.
    const r = room('lishkat-hamedichin', ...at(LK.medichin), LK.depth, 'south');
    // it runs between the two rooms' walls, and from its top you step west onto the roof
    const sx0 = xY - LK.parvah[1];
    const sx1 = xY - LK.medichin[0];
    const roofY = fl + 12 + 1;
    const n = Math.round((roofY - fl) / 0.5);
    b.steps(sx0, sx1, L.ZS - LK.depth, L.ZS, fl, n, 0.5, '+z', stone, TILE);
    r.g.add(mesh(new BoxGeometry(4, 1.2, 2), stone, r.cx, fl + 0.6, r.cz));
    r.g.add(mesh(new BoxGeometry(3.6, 0.05, 1.6), water, r.cx, fl + 1.21, r.cz));
    r.g.add(mesh(new BoxGeometry(3, 1.4, 1.5), white, r.cx + 4.5, fl + 0.7, r.cz));
    const innards = new MeshPhysicalMaterial({ color: 0x9a4a42, roughness: 0.45, clearcoat: 0.6 });
    for (let i = 0; i < 5; i++) {
      const k = mesh(new TorusGeometry(0.28, 0.1, 8, 16), innards, r.cx + 3.6 + (i % 3) * 0.6, fl + 1.47, r.cz - 0.3 + Math.floor(i / 3) * 0.6);
      k.rotation.x = Math.PI / 2;
      r.g.add(k);
    }
    worker(r.g, 'wash', r.cx, fl, r.cz - 1.75, -90);
  }
  {
    // Lishkat HaParvah: hides were salted here; on its roof, the Kohen Gadol's Yom Kippur mikveh
    const r = room('lishkat-haparvah', ...at(LK.parvah), LK.depth, 'south');
    for (let i = 0; i < 5; i++) {
      const h = mesh(new BoxGeometry(2.4, 0.04, 1.6), hide, r.cx - 4 + i * 2, fl + 2.5, r.inZ0 + 0.3);
      h.rotation.x = Math.PI / 2;
      r.g.add(h);
    }
    r.g.add(mesh(new BoxGeometry(5, 0.6, 3), salt, r.cx, fl + 0.3, r.cz + 1));
    r.g.add(mesh(new BoxGeometry(2.6, 0.04, 1.8), hide, r.cx - 0.8, fl + 0.62, r.cz + 1));
    worker(r.g, 'scoop', r.cx - 0.8, fl, r.cz - 1.1, -90);
    // the Kohen Gadol's mikveh on the roof, reached by the stair from Beit HaMedichin
    const roofY = fl + 13;
    // the roof is a solid box you can stand on, so the room below stays walkable
    b.box(xY - LK.parvah[0], xY - LK.parvah[1], roofY - 0.2, roofY, L.ZS - LK.depth, L.ZS, stone, TILE);
    for (const [a0, a1, c0, c1] of [[-3.4, 3.4, -3.4, -3], [-3.4, 3.4, 3, 3.4], [-3.4, -3, -3, 3], [3, 3.4, -3, 3]]) {
      b.box(r.cx + a0, r.cx + a1, roofY, roofY + 0.8, r.cz + c0, r.cz + c1, stone, TILE);
    }
    r.g.add(mesh(new BoxGeometry(6, 0.05, 6), water, r.cx, roofY + 0.6, r.cz));
    b.box(r.cx - 3, r.cx + 3, roofY, roofY + 0.5, r.cz - 3, r.cz + 3, stone, TILE);
    // a parapet round the roof, 13 amot up, and beside the head of the stair; open where one steps
    // from the stair onto the roof. ASSUMPTION: the parapet and its height (ten tefachim and a little).
    {
      const [x0, x1] = [xY - LK.parvah[0], xY - LK.parvah[1]];
      const [z0, z1] = [L.ZS - LK.depth, L.ZS];
      const w = 0.6;
      const rail = (a0: number, a1: number, c0: number, c1: number) => {
        b.box(a0, a1, roofY, roofY + 1.8, c0, c1, stone, TILE);
        b.box(a0 - 0.1, a1 + 0.1, roofY + 1.8, roofY + 2, c0 - 0.1, c1 + 0.1, stone, TILE, false);
      };
      rail(x0, x1, z0, z0 + w);
      rail(x0, x0 + w, z0 + w, z1);
      rail(x1 - w, x1, z0 + w, z1 - 3);
    }
  }
  {
    // Lishkat HaMelach: salt for every korban (Vayikra 2:13)
    const r = room('lishkat-hamelach', ...at(LK.melach), LK.depth, 'south');
    for (let i = 0; i < 4; i++) {
      const heap = mesh(new CylinderGeometry(0.1, 1.6, 1.8, 20), salt, r.cx - 4.5 + i * 3, fl + 0.9, r.cz);
      r.g.add(heap);
    }
    // salt was taken from here for every korban; a basket being filled
    r.g.add(mesh(new CylinderGeometry(0.45, 0.35, 0.6, 16, 1, true), new MeshStandardMaterial({ color: 0xa88a52, roughness: 1, side: DoubleSide }), r.cx - 2.2, fl + 0.3, r.cz - 2.4));
    worker(r.g, 'scoop', r.cx - 3, fl, r.cz - 2.2, -90);
  }

  // ---------- Beit HaNitzotz (Rambam 8:5; Middot 1:5) ----------
  {
    // An exedra in front of Sha'ar HaNitzotz with an upper room (aliyah) built on it, where young
    // kohanim kept watch above and Levi'im below. ASSUMPTION: its size.
    const gx = xY - 22;
    const g = item('beit-hanitzotz');
    // its place on the map: in the Azara, against the north wall, in front of Sha'ar HaNitzotz
    points['beit-hanitzotz'] = { x: gx, z: L.ZN + 14, yaw: 0 };
    const d = 7;
    const colStone = dressedStone();
    const colGeo = column(0.5, 20);
    for (const dx of [-8, -3.5, 3.5, 8]) {
      const c = mesh(colGeo, colStone, gx + dx, fl, L.ZN + d - 0.6);
      g.add(c);
      b.colliders.push(new Box3(new Vector3(gx + dx - 0.5, fl, L.ZN + d - 1.1), new Vector3(gx + dx + 0.5, fl + 20, L.ZN + d - 0.1)));
    }
    b.box(gx - 9, gx + 9, fl + 20, fl + 21, L.ZN, L.ZN + d, stone, TILE); // (stood on above, walked under below)
    b.wall(gx - 9, gx + 9, fl + 21, fl + 30, L.ZN + d - 1, L.ZN + d, stone, TILE, [
      { at: gx - 4, width: 2, bottom: fl + 24, top: fl + 27 }, { at: gx + 4, width: 2, bottom: fl + 24, top: fl + 27 },
    ]);
    b.box(gx - 9, gx - 8, fl + 21, fl + 30, L.ZN, L.ZN + d - 1, stone, TILE);
    b.box(gx - 9, xY, fl + 30, fl + 31, L.ZN, L.ZN + d, stone, TILE, false);

    // The way up: a closed stair beside the porch, on its east (closed-stair.ts; ASSUMPTION)
    const aliyah = fl + STAIR.rise;
    const zIn = L.ZN + d - 1;
    closedStair(b, { at: (a, out) => [gx + 9 + a, L.ZN + out], y: fl, roof: fl + 30 }, { mat: stone, tile: TILE }, { mat: flags, tile: FLOOR_TILE });
    b.wall(gx + 8, gx + 9, fl, fl + 20, L.ZN, L.ZN + d, stone, TILE);
    b.wall(gx + 8, gx + 9, aliyah, fl + 30, L.ZN, zIn, stone, TILE, [{ at: zIn - STAIR.laneWidth / 2, width: 2, bottom: aliyah, top: aliyah + 6 }]);
    // the aliyah itself: a flagged floor, a deep shelf along the wall (it also boxes in the head of the
    // gate's frame, which reaches above this floor) with a bench before it, and the young kohanim's bedding,
    // rolled up by day (they slept on the ground, Middot 1:8, said of Beit HaMoked). ASSUMPTION: what stood here.
    b.box(gx - 8, gx + 9, aliyah, aliyah + 0.04, L.ZN, zIn, flags, FLOOR_TILE, false);
    b.box(gx - 8, gx + 8, aliyah, aliyah + 2.1, L.ZN, L.ZN + 1.2, stone, TILE);
    b.box(gx - 8, gx + 3, aliyah, aliyah + 0.9, L.ZN + 1.2, L.ZN + 2.2, stone, TILE);
    for (let i = 0; i < 4; i++) {
      const roll = mesh(new CylinderGeometry(0.32, 0.32, 1.5, 16), i % 2 ? white : hide, gx - 6.2 + i * 2, aliyah + 2.42, L.ZN + 0.6);
      roll.rotation.z = Math.PI / 2;
      g.add(roll);
    }
    const jug = new LatheGeometry([[0, 0], [0.22, 0], [0.34, 0.3], [0.3, 0.6], [0.13, 0.8], [0.17, 0.95]].map(([a, c]) => new Vector2(a, c)), 20);
    g.add(mesh(jug, clay, gx + 2.3, aliyah + 2.1, L.ZN + 0.6));
  }

  // ---------- Beside the east gate, in Ezrat Yisrael (Rambam 5:17) ----------
  {
    // Lishkat Pinchas HaMalbish on the right of Sha'ar Nikanor as one enters (north), where the
    // kohanim's garments were kept; Lishkat Osei Chavitin on the left (south), where the Kohen
    // Gadol's daily chavitin were baked. The morning inspection ended there (Rambam 8:11).
    // ASSUMPTION: their size, and that they stand beyond the gate's two pishpashim (temple.ts).
    const y = LEVELS.ezratYisrael;
    const ex = L.AE;
    const d = 6;
    const make = (id: string, z0: number, z1: number) => {
      const top = y + 10;
      const t = 1;
      b.wall(ex - d, ex - d + t, y, top, z0, z1, stone, TILE, [{ at: (z0 + z1) / 2, width: 3, bottom: y, top: y + 6.5 }]);
      b.wall(ex - d, ex, y, top, z0, z0 + t, stone, TILE);
      b.wall(ex - d, ex, y, top, z1 - t, z1, stone, TILE);
      b.box(ex - d, ex, top, top + 0.8, z0, z1, stone, TILE, false);
      lit.push({ from: new Vector3(ex - d + t, y, z0 + t), to: new Vector3(ex, top, z1 - t), door: new Vector3(ex - d + t / 2, y + 4, (z0 + z1) / 2), reach: 6, row: 2, ...LIGHT[id] });
      points[id] = { x: ex - d - 5, z: (z0 + z1) / 2, yaw: -90 };
      return { g: item(id), cx: ex - d / 2, cz: (z0 + z1) / 2 };
    };
    {
      const r = make('lishkat-pinchas', L.C - 10.3 - 12.5, L.C - 10.3);
      // shelves of folded white garments: ketonet, michnasayim, migba'at, avnet
      for (let level = 0; level < 3; level++) {
        r.g.add(mesh(new BoxGeometry(1.2, 0.1, 9), wood, ex - 1, y + 0.8 + level * 1.4, r.cz));
        for (let i = 0; i < 8; i++) r.g.add(mesh(new BoxGeometry(0.8, 0.35, 0.8), white, ex - 1, y + 1.03 + level * 1.4, r.cz - 3.7 + i * 1.05));
      }
      // Pinchas, over the garments, hands a Kohen his clothes for the day (Shekalim 5:1)
      worker(r.g, 'offer', ex - 3.2, y, r.cz + 1, 180);
    }
    {
      const r = make('lishkat-chavitin', L.C + 10.3, L.C + 10.3 + 12.5);
      // a hearth with a flat griddle, and a trough of fine flour
      r.g.add(mesh(new BoxGeometry(2, 0.9, 2), stone, r.cx, y + 0.45, r.cz - 2));
      r.g.add(mesh(new CylinderGeometry(0.8, 0.8, 0.08, 24), bronze, r.cx, y + 0.95, r.cz - 2));
      r.g.add(mesh(new BoxGeometry(1.6, 0.6, 2.4), wood, r.cx, y + 0.3, r.cz + 2));
      r.g.add(mesh(new BoxGeometry(1.4, 0.1, 2.2), salt, r.cx, y + 0.62, r.cz + 2));
      // a low fire under the griddle (no light of its own, the room is small)
      const f = new Object3D();
      f.name = 'anchor:chavitin-fire';
      f.position.set(r.cx, y + 0.92, r.cz - 2);
      f.userData.fx = { type: 'fire', width: 0.5, depth: 0.5, height: 0.15, smoke: false, light: 0 };
      r.g.add(f);
      // the Kohen Gadol's chavitin, half in the morning and half toward evening (Vayikra 6:13):
      // one kneads, one fries them on the griddle
      worker(r.g, 'stir', r.cx - 1.7, y, r.cz - 2, 0);
      worker(r.g, 'knead', r.cx - 1.6, y, r.cz + 2, 0);
    }
  }

  // ---------- Beit HaMoked (Middot 1:6–8) ----------
  {
    // built through the north wall: half in kodesh, half in chol (Middot 1:6)
    const [x0, x1] = L.mokedX;
    const z0 = L.ZN - L.wallT - BIG.outside;
    const z1 = L.ZN + BIG.moked.inside;
    const t = 1.5;
    const top = fl + BIG.moked.height;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    b.wall(x0, x1, fl, top, z1 - t, z1, stone, TILE, [{ at: cx, width: 5, bottom: fl, top: fl + 8 }]);
    b.wall(x0, x0 + t, fl, top, z0, z1, stone, TILE);
    b.wall(x1 - t, x1, fl, top, z0, z1, stone, TILE);
    // two doors: the small gate into the Azara (above), and one out to the Cheil (Rambam 5:9),
    // which is raised here to the height of the Azara's floor (temple.ts)
    b.wall(x0, x1, fl, top, z0, z0 + t, stone, TILE, [{ at: cx, width: 4, bottom: fl, top: fl + 7 }]);
    // the outer half stands on a platform across the Cheil, level with the Azara floor,
    // hollowed under the north-west corner room for Beit HaTevilah (below)
    const wallOut = L.ZN - L.wallT;
    const hx0 = x0 + t, hx1 = x0 + t + 10, hz0 = z0 + t, hz1 = wallOut;
    b.box(x0, hx0, 0, fl, z0, wallOut, stone, TILE);
    b.box(hx1, x1, 0, fl, z0, wallOut, stone, TILE);
    b.box(hx0, hx1, 0, fl, z0, hz0, stone, TILE);
    b.zone(x0 + t, x1 - t, z0 + t, z1 - t, fl);
    b.zone(cx - 2, cx + 2, z0, z0 + t, fl);
    // the dome (a vault): it was built "kippah"; seen from inside too
    const vaultStone = stone.clone();
    vaultStone.side = DoubleSide;
    const vault = new Mesh(new CylinderGeometry((z1 - z0) / 2, (z1 - z0) / 2, x1 - x0, 32, 1, false, 0, Math.PI), vaultStone);
    // after the turn below, theta 0..π is the upper half (y >= 0)
    vault.rotation.z = Math.PI / 2;
    vault.position.set(cx, top, cz);
    vault.castShadow = vault.receiveShadow = true;
    b.group.add(vault);
    const g = item('beit-hamoked');
    // stone ledges (rovdin) all around the hall, where the elders of the kohanim slept (Rambam 5:9, 8:5)
    {
      const rw0 = 10 + 1; // keep clear of the corner rooms
      const ledge = (a0: number, a1: number, c0: number, c1: number) => b.box(a0, a1, fl, fl + 1.2, c0, c1, stone, TILE);
      for (const zz of [[z0 + t, z0 + t + 2.5], [z1 - t - 2.5, z1 - t]] as const) {
        ledge(x0 + t + rw0, cx - 3.5, zz[0], zz[1]);
        ledge(cx + 3.5, x1 - t - rw0, zz[0], zz[1]);
      }
      for (const xx of [[x0 + t, x0 + t + 2.5], [x1 - t - 2.5, x1 - t]] as const) {
        ledge(xx[0], xx[1], z0 + t + rw0, z1 - t - rw0);
      }
      // "rashei pasifasin": marker stones across the floor where kodesh ends and chol begins;
      // two of the corner rooms are kodesh and two chol (Rambam 5:10)
      const marker = new MeshStandardMaterial({ color: 0x6d6255, roughness: 0.8 });
      for (let x = x0 + t + 3; x < x1 - t - 2.5; x += 1.4) {
        if (Math.abs(x - cx) < 1.2) continue; // leave the fire pit clear
        b.group.add(mesh(new BoxGeometry(0.9, 0.12, 0.5), marker, x, fl + 0.06, L.ZN - L.wallT + 0.25));
      }
    }
    // the fire, for warming after immersing
    const pit = mesh(new CylinderGeometry(1.4, 1.5, 0.4, 24), stone, cx, fl + 0.2, cz + 2);
    g.add(pit);
    const fire = new Object3D();
    fire.name = 'anchor:moked-fire';
    fire.position.set(cx, fl + 0.5, cz + 2);
    fire.userData.fx = { type: 'fire', width: 1.6, depth: 1.6, height: 1.8, smoke: 20, indoor: true };
    g.add(fire);
    // four small chambers in the corners, opening into the hall
    const rw = 10;
    const corners: [string, number, number][] = [
      ['moked-tlaim', x0 + t, z1 - t - rw], // lambs for the Tamid
      ['moked-lechem', x1 - t - rw, z1 - t - rw], // making the Lechem HaPanim
      ['moked-avanim', x1 - t - rw, z0 + t], // the Mizbeach stones hidden by the Chashmonaim
      ['moked-mikveh', x0 + t, z0 + t], // stairs down to the mikveh
    ];
    for (const [id, rx, rz] of corners) {
      const north = rz === z0 + t;
      const west = rx === x0 + t;
      // inner walls with a doorway
      const wz = north ? rz + rw : rz - 1;
      b.wall(rx, rx + rw, fl, fl + 10, wz, wz + 1, stone, TILE, [{ at: rx + rw / 2, width: 3, bottom: fl, top: fl + 6 }]);
      const wx = west ? rx + rw : rx - 1;
      b.wall(wx, wx + 1, fl, fl + 10, north ? rz : rz - 1, north ? rz + rw + 1 : rz + rw, stone, TILE);
      const sub = item(id);
      const way = new Object3D(); // its doorway
      way.name = `anchor:${id}-door`;
      way.position.set(rx + rw / 2, fl, wz + 0.5);
      sub.add(way);
      const sx = rx + rw / 2;
      const sz = rz + rw / 2;
      if (id === 'moked-tlaim') {
        for (let i = 0; i < 6; i++) {
          const lamb = lambModel();
          lamb.position.set(sx - 3 + (i % 3) * 3, fl, sz - 2 + Math.floor(i / 3) * 3.5);
          lamb.rotation.y = i * 0.9;
          sub.add(lamb);
        }
        // the doorway into the hall, where the lamb for the Tamid is brought out (Tamid 3:3)
        // the mevaker checks each lamb for a blemish
        worker(sub, 'inspect', sx + 1.5, fl, sz + 3.2, 120);
        const door = new Object3D();
        door.name = 'anchor:lamb-room';
        door.position.set(sx, fl, wz + 0.5);
        sub.add(door);
      } else if (id === 'moked-lechem') {
        sub.add(mesh(new CylinderGeometry(1.4, 1.6, 2.2, 24), clay, sx - 2, fl + 1.1, sz)); // oven
        sub.add(mesh(new BoxGeometry(3, 1.1, 1.6), wood, sx + 2, fl + 0.55, sz));
        for (let i = 0; i < 4; i++) {
          const loaf = modelBox('lechem', 0.62, 0.22, 0.75);
          if (loaf) {
            loaf.position.set(sx + 1 + i * 0.7, fl + 1.1, sz);
            sub.add(loaf);
          } else sub.add(mesh(new BoxGeometry(0.6, 0.25, 1.4), new MeshStandardMaterial({ color: 0xd19a5b, roughness: 0.9 }), sx + 1 + i * 0.7, fl + 1.23, sz));
        }
        // the open-topped oven glows; Beit Garmu knead and shape the loaves, and put them in
        const f = new Object3D();
        f.name = 'anchor:lechem-oven';
        f.position.set(sx - 2, fl + 2.1, sz);
        f.userData.fx = { type: 'fire', width: 0.7, depth: 0.7, height: 0.2, smoke: false, light: 0 };
        sub.add(f);
        worker(sub, 'knead', sx + 2, fl, sz + 1.5, 90);
        worker(sub, 'stir', sx - 2, fl, sz + 2.3, 90);
      } else if (id === 'moked-avanim') {
        for (let i = 0; i < 14; i++) {
          const s = mesh(new BoxGeometry(1 + (i % 3) * 0.3, 0.7, 0.9), stone, sx - 2.5 + (i % 5) * 1.3, fl + 0.35 + Math.floor(i / 5) * 0.7, sz + ((i * 7) % 3) - 1);
          s.rotation.y = i * 0.4;
          sub.add(s);
        }
      } else {
        // Beit HaTevilah: "one who had a keri went out and walked down the stair that goes
        // under the Birah, with lamps burning on either side, until he came to the house of
        // immersion" (Middot 1:9; Tamid 1:1). ASSUMPTION: here a straight stair down from this
        // room to a chamber under it, and the mikveh in that chamber; 1 x 1 x 3 amot is the
        // least a mikveh holds (40 se'ah, Eruvin 4b); this one is larger.
        const lower = fl - 7; // the chamber floor
        const deep = 3; // the pool
        const pz0 = hz0 + 2.3, pz1 = hz1 - 0.6; // the pool, north to south
        const px0 = hx0 + 5, px1 = hx1 - 0.5; // west to east, its steps at the west end
        // the chamber floor around the pool, and the pool's own floor
        const slab = (a0: number, a1: number, c0: number, c1: number, top: number) => b.box(a0, a1, 0, top, c0, c1, flags, FLOOR_TILE, false);
        slab(hx0, px0, hz0, hz1, lower);
        slab(px0, hx1, hz0, pz0, lower);
        slab(px0, hx1, pz1, hz1, lower);
        slab(px1, hx1, pz0, pz1, lower);
        slab(px0, px1, pz0, pz1, lower - deep);
        b.zone(hx0, hx1, hz0, hz1, lower);
        // the pool: six steps down into it from the west, and water up to half an amah below the rim
        b.steps(px0, px0 + 3, pz0, pz1, lower - deep, 6, 0.5, '-x', flags, FLOOR_TILE);
        b.zone(px0 + 3, px1, pz0, pz1, lower - deep);
        const clear = waterMaterial({ depth: 1.5, clear: 0.45, stir: 0.6 });
        const pool = mesh(new BoxGeometry(px1 - px0, 0.04, pz1 - pz0), clear, (px0 + px1) / 2, lower - 0.55, (pz0 + pz1) / 2);
        pool.castShadow = false;
        sub.add(pool);
        // where you stand to immerse (scenario/more-steps.ts): at the head of its steps, facing the water
        const edge = new Object3D();
        edge.name = 'anchor:mikveh-edge';
        edge.position.set(px0 - 0.9, lower, (pz0 + pz1) / 2 + 1.4); // beside the Kohen below, who stops there too
        sub.add(edge);
        // the stair down from this room, along its west wall
        b.steps(hx0, hx0 + 3, hz0, hz1, lower, 14, 0.5, '+z', stone, TILE);
        // a railing round the opening, on the side you don't go down
        b.box(hx0 + 3, hx1, fl, fl + 1.2, hz1, hz1 + 0.3, stone, TILE);
        b.box(hx0 + 3, hx0 + 3.3, lower, fl + 1.2, hz0 + 2, hz1, stone, TILE); // open at the foot of the stair
        // the lamps that burned along the way down
        for (const [lx, ly, lz] of [[hx0 + 0.3, fl - 2, hz1 - 2.5], [hx0 + 0.3, lower + 2, hz0 + 2], [hx1 - 0.3, lower + 2, (pz0 + pz1) / 2]]) {
          sub.add(mesh(new BoxGeometry(0.5, 0.12, 0.5), clay, lx, ly, lz));
          const f = new Object3D();
          f.name = 'anchor:tevilah-lamp';
          f.position.set(lx, ly + 0.15, lz);
          f.userData.fx = { type: 'flame', size: 0.25 };
          sub.add(f);
        }
        // a Kohen goes down to the edge of the mikveh, stands there a while, comes up and goes back to the fire (workers.ts)
        const pmz = (pz0 + pz1) / 2;
        const w = worker(sub, 'tevilah', hx0 + 5, fl, hz1 + 1, 0);
        w.userData.worker.path = [
          [hx0 + 1.5, hz1 + 0.8], [hx0 + 1.5, hz0 + 0.7], [hx0 + 4, hz0 + 1.1], [px0 - 0.6, pmz],
          [hx0 + 4, hz0 + 1.1], [hx0 + 1.5, hz0 + 0.7], [hx0 + 1.5, hz1 + 0.8], [hx0 + 5, hz1 + 1],
        ];
        w.userData.worker.dipAt = 3; // he stops at the pool's edge (he does not walk in dressed)
      }
    }
    // the pin lands inside the hall, facing the fire
    points['beit-hamoked'] = { x: cx, z: cz + 7, yaw: 0 };
  }

  // ---------- Ezrat Nashim corner chambers (Middot 2:5) ----------
  {
    const y = LEVELS.ezratNashim;
    const ch = EN.cornerChamber;
    const c = (west: boolean, north: boolean) => ({
      x: west ? L.ENW + ch / 2 : L.ENE - ch / 2,
      z: north ? L.ZN + ch / 2 : L.ZS - ch / 2,
    });
    // their walls, warm from the sunlit stone all round, each court a little different (engine/roomLight.ts; ASSUMPTION)
    for (const [west, north, tint] of [
      [false, true, [1.3, 1.14, 0.93]], // the wood
      [true, false, [1.34, 1.18, 0.98]], // the oil and the wine
      [false, false, [1.32, 1.12, 0.9]], // the fire under the pot
      [true, true, [1.2, 1.12, 1]], // the water
    ] as [boolean, boolean, [number, number, number]][]) {
      const p = c(west, north);
      const inner = p.z + (north ? ch / 2 : -ch / 2);
      lit.push({
        from: new Vector3(p.x - ch / 2, y, p.z - ch / 2), to: new Vector3(p.x + ch / 2, y + EN.chamberWallHeight - 0.3, p.z + ch / 2),
        door: new Vector3(p.x, y + 5, inner), bright: 1, deep: 1, reach: 20, tint, row: north ? 3 : 4, open: true,
      });
    }
    {
      // south-east: the Nazirites cooked their shelamim and threw their hair under the pot
      const p = c(false, false);
      const g = item('lishkat-hanezirim');
      const pot = new LatheGeometry([[0, 0], [1.2, 0.1], [1.6, 0.8], [1.5, 1.8], [1.4, 1.8], [1.4, 0.9], [0, 0.4]].map(([a, d]) => new Vector2(a, d)), 32);
      g.add(mesh(pot, bronze, p.x, y + 1.2, p.z));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        g.add(mesh(new BoxGeometry(0.5, 1.3, 0.5), stone, p.x + Math.cos(a) * 1.4, y + 0.65, p.z + Math.sin(a) * 1.4));
      }
      const f = new Object3D();
      f.name = 'anchor:nazir-fire';
      f.position.set(p.x, y + 0.2, p.z);
      f.userData.fx = { type: 'fire', width: 1.2, depth: 1.2, height: 1, smoke: 10, indoor: true };
      g.add(f);
      // a nazir stirring his shelamim, another waiting with the ram's foreleg (Nazir 6:8)
      worker(g, 'stir', p.x, y, p.z - 2.7, -90, 'yisrael'); // on the north: the player's nazir stands on the west (korbanot-day.ts)
      worker(g, 'offer', p.x + 1.5, y, p.z + 3.2, 110, 'yisrael');
    }
    {
      // north-east: kohanim with blemishes checked the wood for worms
      const p = c(false, true);
      const g = item('lishkat-dir-haeitzim');
      for (let row = 0; row < 3; row++) {
        for (let layer = 0; layer < 4; layer++) {
          for (let i = 0; i < 8; i++) {
            const lx = p.x - 8 + row * 8;
            const ly = y + 0.25 + layer * 0.45;
            const lz = p.z - 6 + i * 0.5 + (layer % 2) * 0.25;
            const split = modelBox('firewood', 4, 0.47, 0.47); // the generated split log, lying along X
            if (split) {
              split.position.set(lx, ly - 0.235, lz);
              g.add(split);
              continue;
            }
            const lg = mesh(new CylinderGeometry(0.22, 0.25, 4, 8), logs, lx, ly, lz);
            lg.rotation.x = Math.PI / 2;
            lg.rotation.z = Math.PI / 2;
            g.add(lg);
          }
        }
      }
    }
    // Kohanim with blemishes, who could not serve, sort the wood: a log with a worm in it was
    // unfit for the Mizbeach (Middot 2:5)
    {
      const p = c(false, true);
      const g = items['lishkat-dir-haeitzim'];
      worker(g, 'sort', p.x - 4, y, p.z + 0.5, 90);
      worker(g, 'sort', p.x + 4.2, y, p.z + 0.8, 80);
      // the wormy logs, put aside
      const wormy = new Group();
      wormy.name = 'wormy-logs';
      g.add(wormy);
      for (let i = 0; i < 5; i++) {
        const lg = mesh(new CylinderGeometry(0.2, 0.23, 3, 8), logs, p.x + 9 + (i % 2) * 0.3, y + 0.22 + Math.floor(i / 2) * 0.4, p.z + 4 + (i % 3) * 0.5);
        lg.rotation.z = Math.PI / 2;
        wormy.add(lg);
      }
    }
    {
      // north-west: the metzora'im immersed here before bringing their korbanot
      const p = c(true, true);
      const g = item('lishkat-hametzoraim');
      b.box(p.x - 6, p.x + 6, y, y + 1.2, p.z - 4, p.z - 3.5, stone, TILE);
      b.box(p.x - 6, p.x + 6, y, y + 1.2, p.z + 3.5, p.z + 4, stone, TILE);
      b.box(p.x - 6, p.x - 5.5, y, y + 1.2, p.z - 3.5, p.z + 3.5, stone, TILE);
      b.box(p.x + 5.5, p.x + 6, y, y + 1.2, p.z - 3.5, p.z + 3.5, stone, TILE);
      g.add(mesh(new BoxGeometry(11, 0.05, 7), water, p.x, y + 1.0, p.z));
    }
    {
      // south-west: Lishkat Beit Shemaniyah, the oil and wine (Abba Shaul)
      const p = c(true, false);
      const g = item('lishkat-beit-shemaniyah');
      const jar = new LatheGeometry([[0, 0], [0.25, 0.05], [0.55, 0.6], [0.5, 1.2], [0.2, 1.5], [0.18, 1.75], [0.24, 1.8]].map(([a, d]) => new Vector2(a, d)), 20);
      for (let i = 0; i < 18; i++) {
        const x = p.x - 6 + (i % 6) * 2.4;
        const z = p.z - 3 + Math.floor(i / 6) * 3;
        const m = model('jar'); // the generated clay jar, if it loaded
        if (m) {
          m.position.set(x, y, z);
          m.rotation.y = i * 1.7;
          g.add(m);
        } else g.add(mesh(jar, clay, x, y, z));
      }
      worker(g, 'scoop', p.x - 3.6, y, p.z + 4.6, 90);
    }
  }

  lightRooms(lit);
  return { group: b.group, builder: b, items, points };
}

/** A simple, friendly lamb. */
