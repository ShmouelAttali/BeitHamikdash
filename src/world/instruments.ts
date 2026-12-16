import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hands, type Place } from './people';

/**
 * The Levi'im's instruments, in their hands while they play (Arachin 2:3–5: at least two
 * nevalim, nine kinorot and one tziltzal). Each kind is one instanced mesh for all who hold it.
 *
 *   kinor   a lyre: a sound box below, two arms and a yoke above, held up against the chest
 *   nevel   a bigger harp: a tall sound box, a neck, and longer strings
 *   tziltzal a pair of bronze cymbals, one in each hand
 *
 * Sizes in amot, in the figure's own space (it faces +X; a figure is about 3 amot tall). ASSUMPTION: the shapes follow the
 * lyres and harps of the period (as on the Bar Kochba coins); the sources give no measures.
 */

const WOOD = new MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.55, metalness: 0.05 });
const STRING = new MeshStandardMaterial({ color: 0xeee3c8, roughness: 0.4, metalness: 0.2 });
const BRONZE = new MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.3, metalness: 0.85 });

export type Instrument = 'kinor' | 'nevel' | 'tziltzal';

const at = (g: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1)));

/** Strings from (y0) to (y1) across the width, in the YZ plane. */
function strings(n: number, z0: number, z1: number, y0: (z: number) => number, y1: (z: number) => number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const z = z0 + ((z1 - z0) * i) / (n - 1);
    const a = y0(z);
    const b = y1(z);
    out.push(at(new CylinderGeometry(0.006, 0.006, b - a, 3), 0, (a + b) / 2, z));
  }
  return out;
}

/** A lyre, its bottom at y = 0, standing in the YZ plane (facing +X), about 1.1 amot tall. */
function kinor(): BufferGeometry {
  const wood: BufferGeometry[] = [
    at(new BoxGeometry(0.14, 0.3, 0.52), 0, 0.15, 0), // the sound box
    at(new CylinderGeometry(0.03, 0.035, 0.85, 6), 0, 0.68, -0.2, -0.2, 0, 0), // the arms, spreading a little
    at(new CylinderGeometry(0.03, 0.035, 0.85, 6), 0, 0.68, 0.2, 0.2, 0, 0),
    at(new CylinderGeometry(0.025, 0.025, 0.66, 6), 0, 1.08, 0, Math.PI / 2, 0, 0), // the yoke
  ];
  const s = strings(7, -0.15, 0.15, () => 0.3, () => 1.06);
  return group([mergeGeometries(wood)!, mergeGeometries(s)!]);
}

/** A harp, taller than the kinor (about 1.5 amot), its bottom at y = 0. */
function nevel(): BufferGeometry {
  const wood: BufferGeometry[] = [
    at(new BoxGeometry(0.16, 1.4, 0.2), 0, 0.7, -0.3, -0.12, 0, 0), // the sound box, a tall column at the back
    at(new CylinderGeometry(0.035, 0.035, 0.75, 6), 0, 1.36, 0.02, Math.PI / 2 - 0.35, 0, 0), // the neck
    at(new CylinderGeometry(0.03, 0.03, 0.5, 6), 0, 0.1, 0.0, Math.PI / 2, 0, 0), // the foot
  ];
  const s = strings(9, -0.18, 0.28, (z) => 0.12 + (z + 0.18) * 0.1, (z) => 1.48 - (z + 0.18) * 0.55);
  return group([mergeGeometries(wood)!, mergeGeometries(s)!]);
}

/** Two cymbals facing each other, one by each hand (z = ±0.12), centred on y = 0. */
function tziltzal(): BufferGeometry {
  const disc = () => mergeGeometries([new CylinderGeometry(0.22, 0.22, 0.02, 20), at(new TorusGeometry(0.05, 0.02, 6, 12), 0, 0.02, 0, Math.PI / 2)])!;
  const a = at(disc(), 0, 0, -0.12, Math.PI / 2, 0, 0);
  const b = at(disc(), 0, 0, 0.12, -Math.PI / 2, 0, 0);
  return group([mergeGeometries([a, b])!]);
}

/** One geometry with a group per material (wood, strings). */
function group(parts: BufferGeometry[]): BufferGeometry {
  const clean = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    return n;
  });
  return mergeGeometries(clean, true)!;
}

const MATS: Record<Instrument, MeshStandardMaterial[]> = { kinor: [WOOD, STRING], nevel: [WOOD, STRING], tziltzal: [BRONZE] };
const BUILD: Record<Instrument, () => BufferGeometry> = { kinor, nevel, tziltzal };

/** Who holds what: one tziltzal, a few nevalim, and kinorot for the rest. */
export function whoPlays(n: number): Instrument[] {
  return Array.from({ length: n }, (_, i) => (i === 5 ? 'tziltzal' : i % 6 === 2 ? 'nevel' : 'kinor'));
}

/**
 * The instruments for the Levi'im at `places` (in the 'play' pose), one per Levi as `kinds` says.
 * Hidden until they play.
 */
export function buildInstruments(places: Place[], kinds: Instrument[]): Group {
  const g = new Group();
  g.name = 'leviim:instruments';
  const h = hands('play');
  if (!h) return g;
  // between the two hands, a little in front of them
  const mid = h.left.clone().add(h.right).multiplyScalar(0.5);
  const low = Math.min(h.left.y, h.right.y);
  const local: Record<Instrument, Matrix4> = {
    // the lyre stands on the lower hand, leaning a little away from the body
    kinor: new Matrix4().compose(new Vector3(mid.x + 0.12, low - 0.32, mid.z), new Quaternion().setFromEuler(new Euler(0, 0, -0.2)), new Vector3(0.75, 0.75, 0.75)),
    nevel: new Matrix4().compose(new Vector3(mid.x + 0.15, low - 0.85, mid.z), new Quaternion().setFromEuler(new Euler(0, 0, -0.1)), new Vector3(0.8, 0.8, 0.8)),
    tziltzal: new Matrix4().compose(new Vector3(mid.x + 0.05, mid.y, mid.z), new Quaternion(), new Vector3(1, 1, 1)),
  };
  const up = new Vector3(0, 1, 0);
  for (const kind of ['kinor', 'nevel', 'tziltzal'] as Instrument[]) {
    const idx = places.map((_, i) => i).filter((i) => kinds[i] === kind);
    if (!idx.length) continue;
    const mesh = new InstancedMesh(BUILD[kind](), MATS[kind], idx.length);
    mesh.name = `instrument:${kind}`;
    mesh.castShadow = true;
    const m = new Matrix4();
    idx.forEach((pi, i) => {
      const p = places[pi];
      const s = p.scale ?? 1;
      m.compose(new Vector3(p.x, p.y, p.z), new Quaternion().setFromAxisAngle(up, (p.yaw * Math.PI) / 180), new Vector3(s, s, s));
      mesh.setMatrixAt(i, m.multiply(local[kind]));
    });
    mesh.computeBoundingSphere();
    g.add(mesh);
  }
  g.visible = false;
  return g;
}
