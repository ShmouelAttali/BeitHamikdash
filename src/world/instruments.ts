import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { playingNow, strikeTime, VAT_FPS, type Look, type Place } from './people';
import { cymbalAt, INSTRUMENTS, pipeAt, type Instrument } from './playing';

/**
 * The Levi'im's instruments, in their hands while they play (Arachin 2:3–5: at least two
 * nevalim, nine kinorot and one tziltzal). Each kind is one instanced mesh for all who hold it.
 *
 *   kinor   a lyre: a sound box below, two arms and a yoke above, held up against the chest
 *   nevel   a bigger harp: a tall sound box, a neck, and longer strings
 *   tziltzal a pair of bronze cymbals, one in each hand
 *   chalil  a pipe of reed, not of bronze, "because its sound is sweet" (Arachin 2:3)
 *
 * How the hands move on them: playing.ts.
 *
 * Sizes in amot, in the figure's own space (it faces +X; a figure is about 3 amot tall). ASSUMPTION: the shapes follow the
 * lyres and harps of the period (as on the Bar Kochba coins); the sources give no measures.
 */

const WOOD = new MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.55, metalness: 0.05 });
const STRING = new MeshStandardMaterial({ color: 0xeee3c8, roughness: 0.4, metalness: 0.2 });
const LEATHER = new MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.8 });
const REED = new MeshStandardMaterial({ color: 0xc2a05e, roughness: 0.6 });
const HOLE = new MeshStandardMaterial({ color: 0x2a1d10, roughness: 1 });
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
function kinor(look: Look): BufferGeometry {
  const wood: BufferGeometry[] = [
    at(new BoxGeometry(0.14, 0.3, 0.52), 0, 0.15, 0), // the sound box
    at(new CylinderGeometry(0.03, 0.035, 0.85, 6), 0, 0.68, -0.2, -0.2, 0, 0), // the arms, spreading a little
    at(new CylinderGeometry(0.03, 0.035, 0.85, 6), 0, 0.68, 0.2, 0.2, 0, 0),
    at(new CylinderGeometry(0.025, 0.025, 0.66, 6), 0, 1.08, 0, Math.PI / 2, 0, 0), // the yoke
  ];
  const s = strings(7, -0.15, 0.15, () => 0.3, () => 1.06);
  return group([mergeGeometries(wood)!, mergeGeometries(s)!, strapFor('kinor', look)]);
}

/** A harp, taller than the kinor (about 1.5 amot), its bottom at y = 0. */
function nevel(look: Look): BufferGeometry {
  const wood: BufferGeometry[] = [
    at(new BoxGeometry(0.16, 1.4, 0.2), 0, 0.7, -0.3, -0.12, 0, 0), // the sound box, a tall column at the back
    at(new CylinderGeometry(0.035, 0.035, 0.75, 6), 0, 1.36, 0.02, Math.PI / 2 - 0.35, 0, 0), // the neck
    at(new CylinderGeometry(0.03, 0.03, 0.5, 6), 0, 0.1, 0.0, Math.PI / 2, 0, 0), // the foot
  ];
  const s = strings(9, -0.18, 0.24, () => 0.1, (z) => 1.36 + (z - 0.02) * 0.365);
  return group([mergeGeometries(wood)!, mergeGeometries(s)!, strapFor('nevel', look)]);
}

/** One cymbal, its middle at the origin; its boss, and the strap his hand is in, toward the right hand (+Z). */
function tziltzal(): BufferGeometry {
  const disc = mergeGeometries([new CylinderGeometry(0.22, 0.22, 0.02, 20), at(new TorusGeometry(0.05, 0.02, 6, 12), 0, 0.02, 0, Math.PI / 2)])!;
  const loop = new CatmullRomCurve3([[0.12, 0], [0.12, 0.13], [0.09, 0.23], [0, 0.26], [-0.09, 0.23], [-0.12, 0.13], [-0.12, 0]].map(([y, z]) => new Vector3(0, y, z)));
  return group([at(disc, 0, 0, 0, Math.PI / 2, 0, 0), new TubeGeometry(loop, 20, 0.016, 5)]);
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

/** A pipe along +X from its mouthpiece at the origin, about 0.85 amah, its holes on the +Y side. */
function chalil(): BufferGeometry {
  const along = (g: BufferGeometry, x: number) => at(g, x, 0, 0, 0, 0, Math.PI / 2);
  const reed: BufferGeometry[] = [along(new CylinderGeometry(0.027, 0.03, 0.78, 8), 0.46), along(new CylinderGeometry(0.02, 0.011, 0.1, 6), 0.04)];
  for (const x of [0.09, 0.4, 0.66, 0.84]) reed.push(along(new CylinderGeometry(0.034, 0.034, 0.018, 8), x)); // the knots of the reed
  const holes = [0.2, 0.26, 0.32, 0.46, 0.52, 0.58].map((x) => at(new CylinderGeometry(0.01, 0.01, 0.006, 6), x, 0.028, 0));
  return group([mergeGeometries(reed)!, mergeGeometries(holes)!]);
}

/**
 * The strap that carries an instrument, in the figure's own space: from its two sides (`ends`, the
 * left and the right) up the chest and round the back of his neck. `drop`: how much lower his shoulders are.
 */
function strap(ends: [Vector3, Vector3], drop: number): BufferGeometry {
  const up = (s: number) => [[0.355, 2.6, 0.12], [0.31, 2.8, 0.17], [0.2, 2.97, 0.21], [-0.04, 3.08, 0.23], [-0.24, 3.05, 0.2], [-0.35, 2.98, 0.1]].map(([x, y, z]) => new Vector3(x - (x < 0 ? 0 : drop * 0.4), y - drop, z * s));
  const path = new CatmullRomCurve3([ends[0], ...up(-1), new Vector3(-0.35, 2.96 - drop, 0), ...up(1).reverse(), ends[1]], false, 'centripetal');
  return new TubeGeometry(path, 72, 0.018, 5);
}

const MATS: Record<Instrument, MeshStandardMaterial[]> = { kinor: [WOOD, STRING, LEATHER], nevel: [WOOD, STRING, LEATHER], tziltzal: [BRONZE, LEATHER], chalil: [REED, HOLE] };
const BUILD: Record<Instrument, (look: Look) => BufferGeometry> = { kinor, nevel, tziltzal, chalil };

/** Who holds what: one tziltzal, a few nevalim, and kinorot for the rest. */
export function whoPlays(n: number): Instrument[] {
  return Array.from({ length: n }, (_, i) => (i === 5 ? 'tziltzal' : i % 6 === 2 ? 'nevel' : 'kinor'));
}

/** Where each is held, in the figure's own space; the hands of playing.ts reach it there. */
const HELD: Record<'kinor' | 'nevel', Matrix4> = {
  // the lyre against his body, a little to his left, its top leaning away from him
  kinor: new Matrix4().compose(new Vector3(0.345, 1.86, -0.12), new Quaternion().setFromEuler(new Euler(0, 0, -0.16)), new Vector3(0.95, 0.95, 0.95)),
  // the harp with its sound box against him and the strings going away from him
  nevel: new Matrix4().compose(new Vector3(0.68, 1.6, -0.02), new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, 0)), new Vector3(0.96, 0.96, 0.96)),
};

/** Where the strap is tied: the lyre's arms, and the sides of the harp's sound box (in the instrument's own space). */
const TIED: Record<'kinor' | 'nevel', [Vector3, Vector3]> = {
  kinor: [new Vector3(-0.02, 0.42, -0.15), new Vector3(-0.02, 0.42, 0.15)],
  nevel: [new Vector3(-0.09, 0.85, -0.32), new Vector3(0.09, 0.85, -0.32)],
};

/** The strap, in the space of the instrument it carries. */
function strapFor(kind: 'kinor' | 'nevel', look: Look): BufferGeometry {
  const [a, b] = TIED[kind];
  return strap([a.clone().applyMatrix4(HELD[kind]), b.clone().applyMatrix4(HELD[kind])], look === 'kohen-young' ? 0.075 : 0).applyMatrix4(HELD[kind].clone().invert());
}

/** One lyre or harp as a man carries it on its strap, in his own space (the Levi'im between the songs). */
export function inHands(kind: 'kinor' | 'nevel', look: Look): Mesh {
  const m = new Mesh(BUILD[kind](look), MATS[kind]);
  HELD[kind].decompose(m.position, m.quaternion, m.scale);
  m.castShadow = true;
  m.userData.collision = 'none';
  return m;
}

export interface Instruments {
  group: Group;
  /** Keep Ben Arza's cymbals in his hands, and the pipes between the lips and the chest (each frame, after the people's own update). */
  update(): void;
}

/**
 * The instruments for the Levi'im at `places` (in the 'play' pose), as each one `plays`, for men of
 * these `scales` and `looks` (whose shoulders the straps lie on). Hidden until they play.
 */
export function buildInstruments(places: Place[], { scales, looks }: { scales: number[]; looks: Look[] }): Instruments {
  const g = new Group();
  g.name = 'leviim:instruments';
  g.visible = false;
  const up = new Vector3(0, 1, 0);
  const standing = (i: number) => {
    const p = places[i];
    return new Matrix4().compose(new Vector3(p.x, p.y, p.z), new Quaternion().setFromAxisAngle(up, (p.yaw * Math.PI) / 180), new Vector3().setScalar(scales[i]));
  };
  const updates: (() => void)[] = [];
  for (const [kind, look] of INSTRUMENTS.flatMap((k) => [...new Set(looks)].map((l) => [k, l] as const))) {
    const men = places.map((_, i) => i).filter((i) => places[i].plays === kind && looks[i] === look).map(standing);
    if (!men.length) continue;
    const mesh = new InstancedMesh(BUILD[kind](look), MATS[kind], men.length * (kind === 'tziltzal' ? 2 : 1));
    mesh.name = `instrument:${kind}`;
    mesh.castShadow = true;
    if (kind === 'tziltzal') {
      const m = new Matrix4();
      const v = new Vector3();
      const w = new Vector3();
      let shown = -1;
      updates.push(() => {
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
      });
    } else if (kind === 'chalil') {
      const rest = pipeAt(look, false);
      const play = pipeAt(look, true);
      const m = new Matrix4();
      const p = new Vector3();
      const d = new Vector3();
      let shown = -1;
      updates.push(() => {
        const w = playingNow();
        if (w === shown) return;
        shown = w;
        p.lerpVectors(rest.at, play.at, w);
        d.lerpVectors(rest.dir, play.dir, w);
        men.forEach((man, i) => mesh.setMatrixAt(i, m.makeRotationZ(Math.atan2(d.y, d.x)).setPosition(p).premultiply(man)));
        mesh.instanceMatrix.needsUpdate = true;
      });
    } else men.forEach((man, i) => mesh.setMatrixAt(i, man.multiply(HELD[kind])));
    for (const f of updates) f();
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 0.6; // the cymbals open wider in a stroke
    g.add(mesh);
  }
  return { group: g, update: () => updates.forEach((f) => f()) };
}
