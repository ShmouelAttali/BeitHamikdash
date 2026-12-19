import { Box3, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import type { Experience } from '../engine/experience';

/**
 * Where things come from. Nothing in the avodah appears ready by itself: each thing is fetched
 * from its own place in the Mikdash.
 *
 * - The kaf with its bazach of ketoret: from Beit Avtinas, where the ketoret was made
 *   (Shekalim 5:1; Yoma 3:11). It used to wait on a table in the Heichal.
 * - The kuz of oil for the Menorah: filled in Lishkat Beit HaShemaniyah, where the oil was kept
 *   (Middot 2:5). After tending the first five lamps the Kohen leaves it on the step before the
 *   Menorah (Tamid 3:9), and takes it from there for the last two (Tamid 6:1).
 * - The wood for the ma'arachah: ASSUMPTION, a stack beside the kevesh, brought in from Lishkat
 *   HaEtzim, where Kohanim with a blemish checked every log for worms (Middot 2:5). The gates are
 *   still shut when the fire is arranged, so it must be inside the Azara already.
 */
export interface Sources {
  /** The kuz waits in Beit HaShemaniyah (a new morning). */
  kuzAtOil(): void;
  /** The kuz was left on the step before the Menorah. */
  kuzAtMenorah(): void;
  kuzIsAtOil(): boolean;
  /** Before the stone block in Beit HaShemaniyah, on the side toward the Azara (where the oil and the wine are given out). */
  oilSpot: { x: number; z: number } | null;
  /** The stack of wood for the ma'arachah, and where to stand to take from it. */
  woodStack: Object3D;
  woodSpot: { x: number; z: number };
  /** An armful of logs, to carry. */
  logs(): Group;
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
    // a small gold table just inside the door (the door is on the north wall)
    const x = c.x + 1;
    const z = avtinas.min.z - 0.6;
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
  const wy = floorAt(o.woodAt.x, o.woodAt.z, 0);
  woodStack.position.set(o.woodAt.x, wy, o.woodAt.z);
  woodStack.traverse((x) => (x.userData.collision = 'none'));
  o.props.add(woodStack);

  return {
    kuzAtOil: () => moveKuz(oilHome),
    kuzAtMenorah: () => moveKuz(byMenorah),
    kuzIsAtOil: () => !!kuz && !!oilHome && kuz.home === oilHome,
    oilSpot,
    woodStack,
    woodSpot: { x: o.woodAt.x - 2.2, z: o.woodAt.z },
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
