import { waterMaterial } from './water';
import type { Cradle } from './people';
import { Box3, BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { jugModel } from '../scenario/models';
import type { Layout } from './temple';
import { LEVELS, SLAUGHTER, MIZBEACH as M } from './measurements';
import { modelBox } from './models';
import { photo } from './photoTextures';

/**
 * The Kohanim at work in the open Azara, by Beit HaMitbachayim in the north-east and along the
 * south wall: getting things ready, so nobody stands about like a statue. They wipe the marble
 * tables and rinse in a basin, bring water in silver jugs, sweep the floor, stack the wood for the
 * ma'arachah and carry it over, and polish the vessels. They keep off the places the player works.
 *
 * ASSUMPTION: who did which of these chores, and where, is not told; none of them is an avodah.
 *
 * These are only the places and the things lying there; workers.ts puts the people in.
 */
export function buildAzaraWork(L: Layout, ground: (x: number, z: number) => number, low = false): { group: Group; colliders: Box3[] } {
  const group = new Group();
  group.name = 'azara-work';
  const colliders: Box3[] = [];
  const y0 = LEVELS.ezratKohanim;
  const at = (x: number, z: number) => {
    const y = ground(x, z);
    return Number.isNaN(y) ? y0 : y;
  };
  const worker = (kind: string, x: number, z: number, yaw: number, more: Record<string, unknown> = {}) => {
    const o = new Object3D();
    o.name = 'anchor:worker';
    o.position.set(x, at(x, z), z);
    o.userData.worker = { kind, yaw, dress: 'kohen', bows: true, ...more };
    group.add(o);
    // those who stay in their place are in the way, like the people of the crowds
    if (!more.carry) colliders.push(new Box3(new Vector3(x - 0.5, o.position.y, z - 0.5), new Vector3(x + 0.5, o.position.y + 3.6, z + 0.5)));
  };
  const put = (o: Object3D, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    o.traverse((m) => {
      m.userData.collision = 'none';
      m.castShadow = m.receiveShadow = true;
    });
    group.add(o);
    return o;
  };

  /** A stack of split logs lying along x. */
  const woodpile = (x: number, z: number, across = 4, rows = 3) => {
    const y = at(x, z);
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < across - r; i++) {
        const log = logOf(2.4 + ((i * 7 + r * 3) % 3) * 0.1, 0.4);
        put(log, x + ((i + r) % 2) * 0.08, y + r * 0.34, z + (i - (across - r - 1) / 2) * 0.41);
      }
    }
    colliders.push(new Box3(new Vector3(x - 1.3, y, z - across * 0.21), new Vector3(x + 1.3, y + 0.4 + rows * 0.3, z + across * 0.21)));
  };
  const silver = new MeshStandardMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.25 });
  const water = waterMaterial({ depth: 0.2, bottom: 0xc9ced2 });
  const basin = (x: number, y: number, z: number) => {
    const g = new Group();
    const wall = new Mesh(new CylinderGeometry(0.48, 0.34, 0.26, 24, 1, true), silver.clone());
    (wall.material as MeshStandardMaterial).side = 2;
    wall.position.y = 0.13;
    const bottom = new Mesh(new CylinderGeometry(0.34, 0.34, 0.02, 24), silver);
    const top = new Mesh(new CylinderGeometry(0.44, 0.44, 0.01, 24), water);
    top.position.y = 0.19;
    g.add(wall, bottom, top);
    put(g, x, y, z);
  };
  const jugs = (x: number, z: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const j = jugModel();
      j.scale.setScalar(1.5);
      j.rotation.y = i * 1.9;
      put(j, x + i * 0.65, at(x, z), z + (i % 2) * 0.35);
    }
  };

  const xY = L.xYisrael;
  // the marble tables, as vessels.ts sets them out (the eastmost is number 7)
  const cx = xY - 11 - M.base / 2;
  const tablesZ = L.ZS - M.fromSouthWall - M.keveshAndMizbeach - SLAUGHTER.toRings - SLAUGHTER.rings - SLAUGHTER.tablesDepth / 2;
  const tableX = (i: number) => cx - 14 + i * 4;

  // ---- the north-east, by the tables and pillars ----
  basin(tableX(5), y0 + 1.4, tablesZ - 0.4);
  // at the table's edge; `on`: how far before them, and how high, is what their hands work at
  worker('wash', tableX(5), tablesZ - 1.5, -90, { on: { ahead: 1.1, up: 1.59 } });
  worker('wipe', tableX(7), tablesZ - 1.52, -90, { on: { ahead: 0.98, up: 1.4 } });
  // (clear of the stair of Beit HaNitzotz, which stands against the wall here, and of its door)
  const nz = L.ZN + 7;
  jugs(xY - 6.4, nz + 2, 3);
  worker('carry', xY - 6.4, nz + 3.6, 90, { carry: { what: 'jug', to: [tableX(6), tablesZ - 1.7], face: [90, -90] } });
  worker('sweep', xY - 14.5, nz + 5.2, 180);
  woodpile(xY - 9.5, nz + 2.2);
  if (!low) {
    worker('sort', xY - 9.5, nz + 4, 90);
    worker('polish', xY - 13, nz + 2, 200);
  }

  // ---- the south-east, along the wall ----
  woodpile(xY - 9.5, L.ZS - 2.2);
  woodpile(xY - 18, L.ZS - 4, 3, 2);
  worker('sort', xY - 9.8, L.ZS - 4, -90);
  worker('carry', xY - 11.6, L.ZS - 3.4, 0, { carry: { what: 'logs', to: [xY - 16.1, L.ZS - 4.4], face: [0, 180] } });
  worker('polish', xY - 2.8, L.ZS - 3.2, 160);
  if (!low) {
    worker('polish', xY - 4.6, L.ZS - 3.9, -20);
    worker('sweep', xY - 6, L.ZS - 8, 180);
  }
  return { group, colliders };
}

/** One split log lying along x, `thick` through, its underside at 0 (the generated one, or a round one). */
function logOf(length: number, thick: number): Object3D {
  const split = modelBox('firewood', length, thick, thick);
  if (split) return split;
  const bark = photo('rough_wood');
  const g = new Group();
  const log = new Mesh(new CylinderGeometry(thick / 2, thick / 2, length, 9), new MeshStandardMaterial({ map: bark?.map, normalMap: bark?.normalMap, color: bark ? 0xffffff : 0x6b4a2e, roughness: 0.9 }));
  log.rotation.z = Math.PI / 2;
  log.position.y = thick / 2;
  g.add(log);
  return g;
}

/** What a Kohen holds or carries at his work. */
export function workThing(kind: 'broom' | 'cloth' | 'bowl' | 'jug' | 'logs' | 'pestle'): Object3D {
  const g = new Group();
  const wood = new MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.8 });
  if (kind === 'broom' || kind === 'pestle') g.userData.grip = kind === 'broom' ? 0 : 0.4;
  if (kind === 'pestle') {
    // a handle the hand closes round, and the heavy end
    const handle = new Mesh(new CylinderGeometry(0.042, 0.05, 1, 10), wood);
    handle.position.y = 0.25;
    // (of metal, like the mortar: a vessel of wood is no kli sharet, Rambam, Beit HaBechirah 1:18)
    const bronze = new MeshStandardMaterial({ color: 0xb6834a, metalness: 1, roughness: 0.34 });
    handle.material = bronze;
    const end = new Mesh(new CylinderGeometry(0.07, 0.14, 0.55, 12), bronze);
    end.position.y = -0.475;
    g.add(handle, end);
  }
  if (kind === 'broom') {
    // a stick with a bundle of twigs; the origin is where the hand holds it
    const stick = new Mesh(new CylinderGeometry(0.035, 0.04, 2.2, 8), wood);
    stick.position.y = -0.35;
    const straw = new MeshStandardMaterial({ color: 0xb08a4a, roughness: 1 });
    const twigs = new Mesh(new CylinderGeometry(0.07, 0.24, 0.6, 12), straw);
    twigs.position.y = -1.6;
    const tie = new Mesh(new CylinderGeometry(0.08, 0.1, 0.08, 12), wood);
    tie.position.y = -1.32;
    g.add(stick, twigs, tie);
  }
  if (kind === 'cloth') g.userData.flat = true;
  if (kind === 'cloth') g.add(new Mesh(new BoxGeometry(0.34, 0.03, 0.3), new MeshStandardMaterial({ color: 0xe9e2d0, roughness: 1 })));
  if (kind === 'bowl') {
    const size = { top: 0.25, bottom: 0.13, height: 0.22 };
    // resting on the left palm, the right hand rubbing its side
    g.userData.cradle = { at: [0.62, 2.3, 0.02], tilt: 0.2, left: { at: [0, -0.12, 0], fingers: [0.85, 0, 0.53], palm: [0, 1, 0] }, rub: size } satisfies Cradle;
    const silver = new MeshStandardMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.2, side: 2 });
    const bowl = new Mesh(new CylinderGeometry(size.top, size.bottom, size.height, 24, 1, true), silver);
    const bottom = new Mesh(new CylinderGeometry(0.13, 0.13, 0.015, 24), silver);
    bottom.position.y = -0.11;
    // the cloth under his rubbing hand: wrapped on the bowl's side, its edges a little uneven
    const linen = new CylinderGeometry(size.top + 0.012, size.bottom + 0.012, size.height, 18, 4, true, -0.6, 1.2);
    const p = linen.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const out = 1 + 0.03 * (Math.sin(a * 9 + p.getY(i) * 20) + 1) * Math.abs(a);
      p.setXYZ(i, p.getX(i) * out, p.getY(i) + 0.012 * Math.sin(a * 5 + 1), p.getZ(i) * out);
    }
    linen.computeVertexNormals();
    const cloth = new Mesh(linen, new MeshStandardMaterial({ color: 0xa8926c, roughness: 1, side: 2 }));
    cloth.name = 'cloth';
    g.add(bowl, bottom, cloth);
  }
  if (kind === 'jug') {
    // the left palm under it, the right one round its side
    g.userData.cradle = {
      at: [0.54, 2.49, 0],
      left: { at: [-0.03, -0.355, -0.04], fingers: [0.85, 0, 0.53], palm: [0, 1, 0] },
      right: { at: [0.04, -0.06, 0.275], fingers: [1, 0.25, 0], palm: [-0.12, 0, -1] },
    } satisfies Cradle;
    const j = jugModel();
    j.scale.setScalar(1.5);
    j.position.y = -0.35;
    g.add(j);
  }
  if (kind === 'logs') {
    // lying on both palms
    g.userData.cradle = {
      at: [0.62, 2.35, 0],
      left: { at: [0, -0.185, -0.36], fingers: [1, 0, 0.15], palm: [0, 1, 0] },
      right: { at: [0, -0.185, 0.36], fingers: [1, 0, -0.15], palm: [0, 1, 0] },
    } satisfies Cradle;
    for (const [y, z] of [[0, -0.14], [0, 0.14], [0.24, 0]]) {
      const log = logOf(2, 0.28);
      log.position.set(0, y - 0.04, z);
      g.add(log);
    }
  }
  if (kind === 'broom' || kind === 'pestle') g.children.forEach((o) => (o.position.multiplyScalar(1.2), o.scale.multiplyScalar(1.2))); // to a man's height
  g.traverse((o) => {
    o.userData.collision = 'none';
    o.castShadow = true;
  });
  return g;
}
