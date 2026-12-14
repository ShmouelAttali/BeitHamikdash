import {
  BoxGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  Object3D, SphereGeometry, TorusGeometry, Vector2, type Material,
} from 'three';
import { Builder } from './builder';
import { BIG_LISHKOT as BIG, EZRAT_NASHIM as EN, LEVELS } from './measurements';
import { photo } from './photoTextures';
import type { Layout } from './temple';
import { ashlarTexture, clonePbr } from './textures';

/**
 * The lishkot (chambers) of the Azara, Beit HaMoked, Beit Avtinas, and the contents of the
 * four corner chambers of Ezrat Nashim.
 *
 * Sources: Middot 5:3–4 (three chambers on the north, three on the south), Middot 1:6–8 (Beit HaMoked),
 * Middot 1:1 and Yoma 1:5 (Beit Avtinas), Middot 2:5 (Ezrat Nashim corners).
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

export function buildLishkot(L: Layout): Lishkot {
  const b = new Builder('lishkot');
  const items: Record<string, Object3D> = {};
  const points: Lishkot['points'] = {};

  const wallPhoto = photo('large_sandstone_blocks');
  const ws = wallPhoto ?? { ...clonePbr(ashlarTexture(512)), size: 24 };
  const stone = new MeshStandardMaterial({ map: ws.map, normalMap: ws.normalMap, roughnessMap: ws.roughnessMap });
  const TILE = ws.size;
  const cedarP = photo('japanese_cedar_planks');
  const wood = new MeshStandardMaterial({ color: cedarP ? 0xc9a27e : 0x8a5a36, map: cedarP?.map, normalMap: cedarP?.normalMap, roughness: 0.8 });
  const logP = photo('rough_wood');
  const logs = new MeshStandardMaterial({ map: logP?.map, normalMap: logP?.normalMap, color: logP ? 0xffffff : 0x6b4a2e });
  const bronze = new MeshStandardMaterial({ color: 0xb6834a, metalness: 1, roughness: 0.35, envMapIntensity: 2 });
  const clay = new MeshStandardMaterial({ color: 0xb5643c, roughness: 0.85 });
  const white = new MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.9 });
  const water = new MeshPhysicalMaterial({ color: 0x2f6f8f, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.85, clearcoat: 1 });
  const dark = new MeshStandardMaterial({ color: 0x14100c, roughness: 1 });
  const salt = new MeshStandardMaterial({ color: 0xf8f8f4, roughness: 0.6 });
  const hide = new MeshStandardMaterial({ color: 0x8c5b3a, roughness: 0.9, side: DoubleSide });
  const fl = L.azaraFloor;

  const mesh = (geo: BoxGeometry | CylinderGeometry | SphereGeometry | LatheGeometry | TorusGeometry, mat: Material, x: number, y: number, z: number) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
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
    points[id] = { x: cx, z: side === 'south' ? z0 - 6 : z1 + 6, yaw: side === 'south' ? 180 : 0 };
    return { g, cx, cz: (inZ0 + inZ1) / 2, inZ0, inZ1 };
  };

  // ---------- South side (Middot 5:4) ----------
  const xY = L.xYisrael;
  {
    // Lishkat HaGazit: built through the south wall, half in the Azara and half outside it (Yoma 25a).
    // The Sanhedrin sat in its outer half, in a half circle (Sanhedrin 4:3).
    const [x0, x1] = L.gazitX;
    const z0 = L.ZS - BIG.gazit.inside;
    const z1 = L.ZS + L.wallT + BIG.outside;
    const cx = (x0 + x1) / 2;
    const top = fl + BIG.gazit.height;
    b.wall(x0, x1, fl, top, z0, z0 + 1, stone, TILE, [{ at: cx, width: 6, bottom: fl, top: fl + 9 }]);
    b.wall(x0, x0 + 1, fl, top, z0, z1, stone, TILE);
    b.wall(x1 - 1, x1, fl, top, z0, z1, stone, TILE);
    b.wall(x0, x1, fl, top, z1 - 1, z1, stone, TILE);
    b.box(x0, x1, top, top + 1, z0, z1, stone, TILE, false);
    // the outer half stands on a stone platform across the Cheil, level with the Azara floor
    b.box(x0, x1, 0, fl, L.ZS + L.wallT, z1, stone, TILE);
    b.zone(x0 + 1, x1 - 1, z0 + 1, z1 - 1, fl);
    const g = item('lishkat-hagazit');
    // the pin lands inside, in front of the Sanhedrin
    points['lishkat-hagazit'] = { x: cx, z: L.ZS + 1.5, yaw: 180 };
    const seatGeo = new BoxGeometry(0.8, 0.9, 0.8);
    const backGeo = new BoxGeometry(0.8, 1.1, 0.12);
    const seat = (x: number, z: number, faceX: number, faceZ: number, scale = 1, back = true) => {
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
    // 71 sages in two curved rows, like half a round threshing floor, facing the middle
    const ac = L.ZS - 1;
    const rows: [number, number][] = [[11, 36], [13, 35]];
    for (const [R, n] of rows) {
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * (i + 0.5)) / n;
        seat(cx + Math.cos(a) * R, ac + Math.sin(a) * R, cx, ac);
      }
    }
    // the Nasi's raised seat at the head of the half circle
    seat(cx, ac + 9, cx, ac, 1.5);
    // two scribes before them, one writing the words of those who acquit and one of those who convict
    for (const sx of [-3, 3]) {
      g.add(mesh(new BoxGeometry(1.6, 1.1, 0.9), wood, cx + sx, fl + 0.55, ac - 1));
      seat(cx + sx, ac - 2, cx + sx, ac + 5, 1, false);
    }
    // three rows of 23 students in front, each knowing his place
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 23; i++) {
        const x = cx + (i - 11) * 1.05;
        const z = ac - 4.5 - row * 1.8;
        seat(x, z, x, ac + 10, 0.9, false);
      }
    }
  }
  {
    // Lishkat HaGolah: the well, with the wheel that drew water for the whole Azara (Middot 5:4)
    const r = room('lishkat-hagolah', xY - 73, xY - 57, 14, 'south');
    r.g.add(mesh(new CylinderGeometry(2, 2.2, 1.6, 32, 1, true), stone, r.cx, fl + 0.8, r.cz));
    r.g.add(mesh(new CylinderGeometry(1.8, 1.8, 0.05, 32), water, r.cx, fl + 0.9, r.cz));
    for (const s of [-1, 1]) r.g.add(mesh(new BoxGeometry(0.3, 4, 0.3), wood, r.cx + s * 2.2, fl + 2, r.cz));
    const wheel = mesh(new TorusGeometry(1.2, 0.12, 8, 24), wood, r.cx, fl + 4, r.cz);
    r.g.add(wheel);
    r.g.add(mesh(new BoxGeometry(4.6, 0.2, 0.2), wood, r.cx, fl + 4, r.cz));
  }
  {
    // Lishkat HaEitz / Parhedrin: where the Kohen Gadol stayed for seven days before Yom Kippur
    const r = room('lishkat-haeitz', xY - 90, xY - 75, 14, 'south');
    r.g.add(mesh(new BoxGeometry(2, 0.8, 4), wood, r.cx - 4, fl + 0.4, r.cz + 3)); // bed
    r.g.add(mesh(new BoxGeometry(1.8, 0.3, 3.6), white, r.cx - 4, fl + 0.95, r.cz + 3));
    r.g.add(mesh(new BoxGeometry(2.5, 1.2, 1.5), wood, r.cx + 3, fl + 0.6, r.cz)); // table
    // scrolls of the Yom Kippur service (Yoma 1:3)
    for (let i = 0; i < 3; i++) {
      const sc = mesh(new CylinderGeometry(0.12, 0.12, 1, 12), white, r.cx + 2.4 + i * 0.5, fl + 1.32, r.cz);
      sc.rotation.z = Math.PI / 2;
      r.g.add(sc);
    }
  }
  {
    // Beit Avtinas: where the ketoret was prepared (Yoma 3:11)
    const r = room('beit-avtinas', xY - 107, xY - 92, 14, 'south');
    const mortar = new LatheGeometry([[0, 0], [0.8, 0], [0.9, 0.9], [0.75, 0.9], [0.65, 0.2], [0, 0.2]].map(([a, c]) => new Vector2(a, c)), 24);
    r.g.add(mesh(mortar, stone, r.cx, fl, r.cz));
    const pestle = mesh(new CylinderGeometry(0.12, 0.18, 1.6, 10), wood, r.cx + 0.2, fl + 1.2, r.cz);
    pestle.rotation.z = 0.3;
    r.g.add(pestle);
    // eleven spices in bowls (Keritot 6a)
    const colours = [0x7b3f1d, 0xc99b4a, 0x5e2b16, 0xe0c08a, 0x9b5b2a, 0x3c2a1a, 0xb8803a, 0xd9b06a, 0x6b3a22, 0xa8723b, 0xefe3c4];
    colours.forEach((c, i) => {
      const x = r.cx - 5 + (i % 6) * 2;
      const z = r.cz + (i < 6 ? -3.5 : 3.5);
      r.g.add(mesh(new CylinderGeometry(0.5, 0.35, 0.4, 16), clay, x, fl + 0.2, z));
      r.g.add(mesh(new SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new MeshStandardMaterial({ color: c, roughness: 1 }), x, fl + 0.35, z));
    });
  }

  // ---------- North side (Middot 5:3) ----------
  {
    // Lishkat HaMedichin: where the innards were washed
    const r = room('lishkat-hamedichin', xY - 64, xY - 48, 12, 'north');
    r.g.add(mesh(new BoxGeometry(4, 1.2, 2), stone, r.cx, fl + 0.6, r.cz));
    r.g.add(mesh(new BoxGeometry(3.6, 0.05, 1.6), water, r.cx, fl + 1.21, r.cz));
    r.g.add(mesh(new BoxGeometry(3, 1.4, 1.5), white, r.cx + 4.5, fl + 0.7, r.cz));
  }
  {
    // Lishkat HaParvah: hides were salted here; on its roof, the Kohen Gadol's Yom Kippur mikveh
    const r = room('lishkat-haparvah', xY - 84, xY - 68, 12, 'north');
    for (let i = 0; i < 5; i++) {
      const h = mesh(new BoxGeometry(2.4, 0.04, 1.6), hide, r.cx - 4 + i * 2, fl + 2.5, r.inZ0 + 0.3);
      h.rotation.x = Math.PI / 2;
      r.g.add(h);
    }
    r.g.add(mesh(new BoxGeometry(5, 0.6, 3), salt, r.cx, fl + 0.3, r.cz + 1));
    // mikveh on the roof
    r.g.add(mesh(new BoxGeometry(6, 0.05, 6), water, r.cx, fl + 13.05, r.cz));
  }
  {
    // Lishkat HaMelach: salt for every korban (Vayikra 2:13)
    const r = room('lishkat-hamelach', xY - 104, xY - 88, 12, 'north');
    for (let i = 0; i < 4; i++) {
      const heap = mesh(new CylinderGeometry(0.1, 1.6, 1.8, 20), salt, r.cx - 4.5 + i * 3, fl + 0.9, r.cz);
      r.g.add(heap);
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
    b.wall(x0, x1, fl, top, z0, z0 + t, stone, TILE);
    // the outer half stands on a platform across the Cheil, level with the Azara floor
    b.box(x0, x1, 0, fl, z0, L.ZN - L.wallT, stone, TILE);
    b.zone(x0 + t, x1 - t, z0 + t, z1 - t, fl);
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
    // stone benches (rovdin) where the elders of the kohanim slept
    b.box(x0 + t + 10.5, x1 - t - 10.5, fl, fl + 1.2, z0 + t, z0 + t + 2.5, stone, TILE);
    // the fire, for warming after immersing
    const pit = mesh(new CylinderGeometry(1.4, 1.5, 0.4, 24), stone, cx, fl + 0.2, cz + 2);
    g.add(pit);
    const fire = new Object3D();
    fire.name = 'anchor:moked-fire';
    fire.position.set(cx, fl + 0.5, cz + 2);
    fire.userData.fx = { type: 'fire', width: 1.6, depth: 1.6, height: 1.8, smoke: 20 };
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
      const sx = rx + rw / 2;
      const sz = rz + rw / 2;
      if (id === 'moked-tlaim') {
        for (let i = 0; i < 6; i++) sub.add(sheep(sx - 3 + (i % 3) * 3, fl, sz - 2 + Math.floor(i / 3) * 3.5, i * 0.9, white, dark));
      } else if (id === 'moked-lechem') {
        sub.add(mesh(new CylinderGeometry(1.4, 1.6, 2.2, 24), clay, sx - 2, fl + 1.1, sz)); // oven
        sub.add(mesh(new BoxGeometry(3, 1.1, 1.6), wood, sx + 2, fl + 0.55, sz));
        for (let i = 0; i < 4; i++) sub.add(mesh(new BoxGeometry(0.8, 0.25, 1.4), new MeshStandardMaterial({ color: 0xd19a5b, roughness: 0.9 }), sx + 1 + i * 0.7, fl + 1.23, sz));
      } else if (id === 'moked-avanim') {
        for (let i = 0; i < 14; i++) {
          const s = mesh(new BoxGeometry(1 + (i % 3) * 0.3, 0.7, 0.9), stone, sx - 2.5 + (i % 5) * 1.3, fl + 0.35 + Math.floor(i / 5) * 0.7, sz + ((i * 7) % 3) - 1);
          s.rotation.y = i * 0.4;
          sub.add(s);
        }
      } else {
        // the opening down to the mikveh, a winding stair under the Birah (Middot 1:9)
        sub.add(mesh(new BoxGeometry(4, 0.05, 6), dark, sx, fl + 0.03, sz));
        for (let i = 0; i < 4; i++) sub.add(mesh(new BoxGeometry(4, 0.1, 0.7), stone, sx, fl - 0.1 - i * 0.5 + 0.08, sz - 2.6 + i * 0.7));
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
      f.userData.fx = { type: 'fire', width: 1.2, depth: 1.2, height: 1, smoke: 10 };
      g.add(f);
    }
    {
      // north-east: kohanim with blemishes checked the wood for worms
      const p = c(false, true);
      const g = item('lishkat-dir-haeitzim');
      for (let row = 0; row < 3; row++) {
        for (let layer = 0; layer < 4; layer++) {
          for (let i = 0; i < 8; i++) {
            const lg = mesh(new CylinderGeometry(0.22, 0.25, 4, 8), logs, p.x - 8 + row * 8, y + 0.25 + layer * 0.45, p.z - 6 + i * 0.5 + (layer % 2) * 0.25);
            lg.rotation.x = Math.PI / 2;
            lg.rotation.z = Math.PI / 2;
            g.add(lg);
          }
        }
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
      for (let i = 0; i < 18; i++) g.add(mesh(jar, clay, p.x - 6 + (i % 6) * 2.4, y, p.z - 3 + Math.floor(i / 6) * 3));
    }
  }

  return { group: b.group, builder: b, items, points };
}

/** A simple, friendly lamb. */
function sheep(x: number, y: number, z: number, yaw: number, wool: Material, face: Material): Group {
  const g = new Group();
  const body = new Mesh(new SphereGeometry(0.7, 16, 12), wool);
  body.scale.set(1.3, 0.9, 0.9);
  body.position.y = 1;
  const head = new Mesh(new SphereGeometry(0.32, 12, 10), face);
  head.position.set(0.95, 1.25, 0);
  g.add(body, head);
  for (const [lx, lz] of [[0.5, 0.35], [0.5, -0.35], [-0.5, 0.35], [-0.5, -0.35]]) {
    const leg = new Mesh(new CylinderGeometry(0.08, 0.08, 0.6, 6), face);
    leg.position.set(lx, 0.3, lz);
    g.add(leg);
  }
  g.traverse((o) => ((o as Mesh).castShadow = true));
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  return g;
}
