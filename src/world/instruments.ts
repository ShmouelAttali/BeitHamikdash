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
import { strikeTime, VAT_FPS, type Place } from './people';
import { cymbalAt, INSTRUMENTS, type Instrument } from './playing';

/**
 * The Levi'im's instruments, in their hands while they play (Arachin 2:3–5: at least two
 * nevalim, nine kinorot and one tziltzal). Each kind is one instanced mesh for all who hold it.
 *
 *   kinor   a lyre: a sound box below, two arms and a yoke above, held up against the chest
 *   nevel   a bigger harp: a tall sound box, a neck, and longer strings
 *   tziltzal a pair of bronze cymbals, one in each hand
 *
 * How the hands move on them: playing.ts.
 *
 * Sizes in amot, in the figure's own space (it faces +X; a figure is about 3 amot tall). ASSUMPTION: the shapes follow the
 * lyres and harps of the period (as on the Bar Kochba coins); the sources give no measures.
 */

const WOOD = new MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.55, metalness: 0.05 });
const STRING = new MeshStandardMaterial({ color: 0xeee3c8, roughness: 0.4, metalness: 0.2 });
const BRONZE = new MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.3, metalness: 0.85 });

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
  const s = strings(9, -0.18, 0.24, () => 0.1, (z) => 1.36 + (z - 0.02) * 0.365);
  return group([mergeGeometries(wood)!, mergeGeometries(s)!]);
}

/** One cymbal, its middle at the origin and its boss toward the right hand (+Z). */
function tziltzal(): BufferGeometry {
  const disc = mergeGeometries([new CylinderGeometry(0.22, 0.22, 0.02, 20), at(new TorusGeometry(0.05, 0.02, 6, 12), 0, 0.02, 0, Math.PI / 2)])!;
  return group([at(disc, 0, 0, 0, Math.PI / 2, 0, 0)]);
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

/** Where each is held, in the figure's own space; the hands of playing.ts reach it there. */
const HELD: Record<'kinor' | 'nevel', Matrix4> = {
  // the lyre before his chest, a little to his left, its top leaning away from him
  kinor: new Matrix4().compose(new Vector3(0.42, 1.86, -0.12), new Quaternion().setFromEuler(new Euler(0, 0, -0.16)), new Vector3(0.95, 0.95, 0.95)),
  // the harp with its sound box against him and the strings going away from him
  nevel: new Matrix4().compose(new Vector3(0.68, 1.6, -0.02), new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, 0)), new Vector3(0.96, 0.96, 0.96)),
};

export interface Instruments {
  group: Group;
  /** Keep Ben Arza's cymbals in his hands (each frame, after the people's own update). */
  update(): void;
}

/**
 * The instruments for the Levi'im at `places` (in the 'play' pose), as each one `plays`, for men of
 * these `scales`. Hidden until they play.
 */
export function buildInstruments(places: Place[], scales: number[]): Instruments {
  const g = new Group();
  g.name = 'leviim:instruments';
  g.visible = false;
  const up = new Vector3(0, 1, 0);
  const standing = (i: number) => {
    const p = places[i];
    return new Matrix4().compose(new Vector3(p.x, p.y, p.z), new Quaternion().setFromAxisAngle(up, (p.yaw * Math.PI) / 180), new Vector3().setScalar(scales[i]));
  };
  let update = () => {};
  for (const kind of INSTRUMENTS) {
    const men = places.map((_, i) => i).filter((i) => places[i].plays === kind).map(standing);
    if (!men.length) continue;
    const mesh = new InstancedMesh(BUILD[kind](), MATS[kind], men.length * (kind === 'tziltzal' ? 2 : 1));
    mesh.name = `instrument:${kind}`;
    mesh.castShadow = true;
    if (kind === 'tziltzal') {
      const m = new Matrix4();
      const v = new Vector3();
      const w = new Vector3();
      let shown = -1;
      update = () => {
        const t = strikeTime();
        if (t === shown) return;
        shown = t;
        men.forEach((man, i) => {
          for (const side of [-1, 1] as const) {
            // as his hands go: straight from one baked frame to the next
            const f = Math.floor(t * VAT_FPS);
            cymbalAt(side, f / VAT_FPS, v).lerp(cymbalAt(side, (f + 1) / VAT_FPS, w), t * VAT_FPS - f);
            m.makeRotationY(side < 0 ? Math.PI : 0).setPosition(v); // each boss to its own hand
            mesh.setMatrixAt(i * 2 + (side < 0 ? 0 : 1), m.premultiply(man));
          }
        });
        mesh.instanceMatrix.needsUpdate = true;
      };
      update();
    } else men.forEach((man, i) => mesh.setMatrixAt(i, man.multiply(HELD[kind])));
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 0.6; // the cymbals open wider in a stroke
    g.add(mesh);
  }
  return { group: g, update };
}
