import { avtinasRoom, type AvtinasRoom } from '../world/avtinas';
import { ease } from './own-scene';
import { Box3, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import type { Experience } from '../engine/experience';

/**
 * Where things come from. Nothing in the avodah appears ready by itself: each thing is fetched
 * from its own place in the Mikdash.
 *
 * - The kaf with its bazach of ketoret: from Beit Avtinas, where the ketoret was made
 *   (Shekalim 5:1; Yoma 3:11). It waits there empty, by the silver jar of the year's ketoret, and he
 *   who takes it fills it from the jar (`dip`). It used to wait on a table in the Heichal.
 * - The kuz of oil for the Menorah: filled in Lishkat Beit HaShemaniyah, where the oil was kept
 *   (Middot 2:5). After tending the first five lamps the Kohen leaves it on the step before the
 *   Menorah (Tamid 3:9), and takes it from there for the last two (Tamid 6:1).
 * - The wood for the ma'arachah: from Lishkat Dir HaEtzim, the north-east corner chamber of Ezrat
 *   Nashim, where Kohanim with a blemish checked every log for worms (Middot 2:5): a stack of
 *   checked logs waits inside its door. No source says where the wood was kept for the morning
 *   fire (Tamid 2:3 only says "they began bringing up the logs"); the user chose this over a
 *   stack in the Azara (2026-12-21). Falls back to a stack beside the kevesh if the chamber
 *   isn't there.
 */
export interface Sources {
  /** The kuz waits in Beit HaShemaniyah (a new morning). */
  kuzAtOil(): void;
  /** The kuz was left on the step before the Menorah. */
  kuzAtMenorah(): void;
  kuzIsAtOil(): boolean;
  /** Where it waits there. */
  oilAt: Vector3 | null;
  /** Before the stone block in Beit HaShemaniyah, on the side toward the Azara (where the oil and the wine are given out). */
  oilSpot: { x: number; z: number } | null;
  /** The stack of wood for the ma'arachah, and where to stand to take from it. */
  woodStack: Object3D;
  woodSpot: { x: number; z: number };
  /** Which way to face at woodSpot (map yaw, 0 = north). */
  woodYaw: number;
  /** True when the wood is fetched from Lishkat Dir HaEtzim (else the fallback stack by the kevesh). */
  woodFromDir: boolean;
  /** An armful of logs, to carry. */
  logs(): Group;
}

/** How long he fills the kaf (ms). */
const DIP = 2400;
/** With the kaf in his hand he turns to the silver jar, dips it in the ketoret and lifts it out full. */
function dip(life: Experience, R: AvtinasRoom, kaf: Object3D, spice: Object3D, held: () => boolean): () => void {
  const jar = R.store.year;
  const mouth = jar.getWorldPosition(new Vector3());
  mouth.y += jar.top;
  const from = { x: life.feet.x, z: life.feet.z };
  const to = { x: R.at.x + R.kafAt.x + 0.1, z: R.at.z + jar.position.z + 0.1 };
  spice.visible = false;
  // from the headset, or from far, it is only filled
  if (life.inHeadset || Math.hypot(from.x - to.x, from.z - to.z) > 6) {
    spice.visible = true;
    return () => undefined;
  }
  const rest = kaf.position.clone();
  const g = life.gaze;
  const [yaw0, pitch0] = [Math.atan2(-g.x, -g.z), Math.asin(g.y)];
  let t = 0;
  let over = false;
  life.standStill(true);
  const end = () => {
    if (over) return;
    over = true;
    stop();
    life.over.set(0, 0, 0);
    life.stoop = 0;
    life.standStill(false);
    kaf.position.copy(rest);
  };
  const part = (a: number, b: number) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));
  const stop = life.addUpdatable({
    update: (dt) => {
      if (!held()) return end();
      t = Math.min(1, t + (dt * 1000) / DIP);
      const go = part(0, 0.35);
      const lean = part(0.15, 0.42) - part(0.68, 0.95);
      const x = from.x + (to.x - from.x) * go;
      const z = from.z + (to.z - from.z) * go;
      const way = mouth.clone().sub(new Vector3(to.x, 0, to.z)).setY(0).normalize();
      life.over.copy(way).multiplyScalar(0.28 * lean);
      life.stoop = 0.35 * lean;
      const eye = life.eye;
      const flat = Math.hypot(mouth.x - to.x, mouth.z - to.z) - 0.28 * lean;
      const yaw1 = Math.atan2(-(mouth.x - to.x), -(mouth.z - to.z));
      const by = Math.atan2(Math.sin(yaw1 - yaw0), Math.cos(yaw1 - yaw0));
      const down = Math.max(-0.68, Math.atan2(mouth.y - eye.y, flat)); // (steeper, he would see down his own collar)
      life.step(x, z);
      const [y, q] = [yaw0 + by * go, pitch0 + (down - pitch0) * go];
      life.look(life.eye.add(new Vector3(-Math.sin(y) * Math.cos(q), Math.sin(q), -Math.cos(y) * Math.cos(q)).multiplyScalar(5)));
      // over the jar, down into it, and up
      const goal = mouth.clone().addScaledVector(way, -0.2);
      goal.y += 0.42 - 0.44 * (part(0.36, 0.5) - part(0.56, 0.7));
      life.tools.hands.updateWorldMatrix(true, false);
      kaf.position.copy(rest).lerp(life.tools.hands.worldToLocal(goal), lean);
      if (t > 0.53) spice.visible = true;
      if (t >= 1) end();
    },
  });
  return end;
}

export function setupSources(life: Experience, o: { find: (n: string) => Object3D | null; ground: (x: number, z: number) => number; props: Group; woodAt: { x: number; z: number } }): Sources {
  const tools = life.tools;
  const gold = new MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.3 });
  const stone = new MeshStandardMaterial({ color: 0xd9cdb4, roughness: 0.9 });
  const box = (obj: Object3D | null) => (obj ? new Box3().setFromObject(obj) : null);
  const floorAt = (x: number, z: number, fallback: number) => {
    const y = o.ground(x, z);
    return Number.isNaN(y) ? fallback : y;
  };

  // ---------- the kaf, in Beit Avtinas ----------
  const kaf = tools.get('kaf');
  const avtinas = box(o.find('item:beit-avtinas'));
  if (kaf && avtinas && !avtinas.isEmpty()) {
    const c = avtinas.getCenter(new Vector3());
    // a small gold table inside, beside the jars of the finished ketoret
    const room = avtinasRoom();
    const x = room ? room.at.x + room.kafAt.x : c.x + 1;
    const z = room ? room.at.z + room.kafAt.z : avtinas.min.z - 0.6;
    const y = floorAt(x, z, avtinas.min.y);
    const table = new Group();
    table.name = 'kaf-table-avtinas';
    const top = new Mesh(new CylinderGeometry(0.5, 0.5, 0.08, 20), gold);
    top.position.y = 1.2;
    const leg = new Mesh(new CylinderGeometry(0.07, 0.12, 1.2, 10), gold);
    leg.position.y = 0.6;
    table.add(top, leg);
    table.position.set(x, y, z);
    o.props.add(table);
    const home = new Object3D();
    home.name = 'tool-kaf-avtinas';
    home.position.set(x, y + 1.25, z);
    o.props.add(home);
    kaf.home = home;
    if (tools.held !== kaf) home.add(kaf.model);
    const spice = kaf.model.getObjectByName('ketoret');
    if (room && spice) {
      spice.visible = false;
      const { onTake, onPutBack } = kaf;
      let stop: (() => void) | null = null;
      kaf.onTake = () => {
        onTake?.();
        stop?.();
        stop = dip(life, room, kaf.model, spice, () => tools.held === kaf);
      };
      kaf.onPutBack = () => {
        onPutBack?.();
        stop?.();
        stop = null;
        spice.visible = false;
      };
    }
    // the old table in the Heichal stays empty
    const old = o.find('kaf-table');
    if (old) old.visible = false;
  }

  // ---------- the kuz, in Beit HaShemaniyah ----------
  const kuz = tools.get('kuz');
  const byMenorah = kuz?.home ?? null;
  let oilHome: Object3D | null = null;
  let oilSpot: { x: number; z: number } | null = null;
  const shemen = box(o.find('item:lishkat-beit-shemaniyah'));
  if (kuz && shemen && !shemen.isEmpty()) {
    const c = shemen.getCenter(new Vector3());
    // on a stone block by the jars, on the side toward the Azara
    const x = shemen.max.x + 1.5;
    const z = c.z;
    const y = floorAt(x, z, shemen.min.y);
    const block = new Mesh(new CylinderGeometry(0.55, 0.6, 1.1, 16), stone);
    block.position.set(x, y + 0.55, z);
    o.props.add(block);
    oilHome = new Object3D();
    oilHome.name = 'tool-kuz-shemen';
    oilHome.position.set(x, y + 1.1, z);
    o.props.add(oilHome);
    oilSpot = { x: x + 2, z };
  }
  const moveKuz = (to: Object3D | null) => {
    if (!kuz || !to || kuz.home === to) return;
    kuz.home = to;
    if (tools.held !== kuz) to.add(kuz.model);
  };

  // ---------- the wood ----------
  const bark = new MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1 });
  const cut = new MeshStandardMaterial({ color: 0xc8a27a, roughness: 0.9 });
  const log = (len: number, r: number) => {
    const m = new Mesh(new CylinderGeometry(r, r * 1.05, len, 9), [bark, cut, cut]);
    m.rotation.z = Math.PI / 2;
    m.castShadow = true;
    return m;
  };
  const woodStack = new Group();
  woodStack.name = 'wood-stack';
  for (let layer = 0; layer < 4; layer++) {
    for (let i = 0; i < 5 - (layer % 2); i++) {
      const l = log(2.4, 0.16);
      l.position.set(0, 0.17 + layer * 0.3, (i - 2 + (layer % 2) * 0.5) * 0.34);
      l.rotation.x = (i * 0.37) % 0.12;
      woodStack.add(l);
    }
  }
  // the checked logs wait just inside the door of Lishkat Dir HaEtzim (its door is in the south
  // wall, toward the middle of Ezrat Nashim), south of the big pile the Kohanim are sorting
  const dir = box(o.find('item:lishkat-dir-haeitzim'));
  const woodFromDir = !!dir && !dir.isEmpty();
  const wood = woodFromDir ? { x: dir!.getCenter(new Vector3()).x - 3, z: dir!.max.z + 5 } : o.woodAt;
  const wy = floorAt(wood.x, wood.z, woodFromDir ? dir!.min.y : 0);
  woodStack.position.set(wood.x, wy, wood.z);
  woodStack.traverse((x) => (x.userData.collision = 'none'));
  o.props.add(woodStack);

  return {
    kuzAtOil: () => moveKuz(oilHome),
    kuzAtMenorah: () => moveKuz(byMenorah),
    kuzIsAtOil: () => !!kuz && !!oilHome && kuz.home === oilHome,
    oilAt: oilHome?.getWorldPosition(new Vector3()) ?? null,
    oilSpot,
    woodStack,
    woodSpot: woodFromDir ? { x: wood.x, z: wood.z + 2.4 } : { x: wood.x - 2.2, z: wood.z },
    woodYaw: woodFromDir ? 0 : -90,
    woodFromDir,
    logs: () => {
      const g = new Group();
      for (let i = 0; i < 3; i++) {
        const l = log(1.2, 0.09);
        l.position.set(0, i * 0.17, (i - 1) * 0.1);
        g.add(l);
      }
      return g;
    },
  };
}
