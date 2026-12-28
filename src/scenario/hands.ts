import { Box3, BufferAttribute, BufferGeometry, type Color, CylinderGeometry, Group, type InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, Vector3, Object3D, Quaternion } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Experience } from '../engine/experience';
import { model } from '../world/models';

/**
 * Your own hands, seen in first person: holding out a finger for the payis
 * (Yoma 22a) and raised for Birkat Kohanim (Sotah 7:6). Sizes are in amot
 * (a hand is about 0.38 amah long). The hands are made in Blender, one for each pose
 * (scripts/hands.py); the ones built in code here stand in if that file is missing.
 *
 * Local frame of one hand: fingers point to -Z, palm faces -Y (down),
 * the thumb is on the inner side (toward the middle of the view).
 */

const skin = new MeshPhysicalMaterial({ color: 0xd8a184, roughness: 0.55, sheen: 0.4, sheenColor: 0xffc9b0, sheenRoughness: 0.6 });
const ownSkin = new MeshPhysicalMaterial({ color: 0xe2ad90, roughness: 0.55, sheen: 0.4, sheenColor: 0xffc9b0, sheenRoughness: 0.6, vertexColors: true });
const nail = new MeshStandardMaterial({ color: 0xf0c8b8, roughness: 0.3 });
const linen = new MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.95 });

/** The hands here that aren't the body's own arms (holding a bird, in VR) take its skin and the cloth of its sleeves. */
export function wearOwn(skinOf: Color, sleeve: number): void {
  ownSkin.color.copy(skinOf);
  skin.color.copy(skinOf);
  linen.color.set(sleeve);
}

/** 'relaxed': fingers a little curled, as a hand hangs at rest; 'grip': closed round a stick (the people's hands). */
export type HandPose = 'point' | 'bless' | 'open' | 'relaxed' | 'grip';

/**
 * The hand made in Blender, in the frame above (the wrist at the origin), its colours only light
 * and shade over the skin colour. The left hand is the right one mirrored. Null if it didn't load.
 */
const made = new Map<string, BufferGeometry>();
export function handGeometry(side: 1 | -1, pose: HandPose): BufferGeometry | null {
  const key = `${side}:${pose}`;
  const known = made.get(key);
  if (known) return known;
  const all = model('hands');
  if (!all) return null;
  all.updateMatrixWorld(true);
  let src: Mesh | null = null;
  all.traverse((o) => {
    if ((o as Mesh).isMesh && (o.userData.pose ?? o.parent?.userData.pose) === pose) src = o as Mesh;
  });
  if (!src) return null;
  const { geometry: from, matrixWorld } = src as Mesh;
  const { position: p, normal: n, color: c } = from.attributes;
  const pos = new Float32Array(p.count * 3); // (the file keeps them as small whole numbers)
  const nor = new Float32Array(p.count * 3);
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(matrixWorld);
    pos.set([v.x * side, v.y, v.z], i * 3);
    v.fromBufferAttribute(n, i).transformDirection(matrixWorld);
    nor.set([v.x * side, v.y, v.z], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('color', c);
  const idx = Array.from(from.index!.array);
  if (side === -1) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  g.setIndex(idx);
  made.set(key, g);
  return g;
}


/** A tapering segment along -Z from its base: radius r0 at the base, r1 at the tip. */
const taper = (r0: number, r1: number, len: number) => {
  const g = new CylinderGeometry(r1, r0, len, 12, 1);
  g.rotateX(-Math.PI / 2); // along -Z, the tip end (r1) at -Z
  g.translate(0, 0, -len / 2);
  return g;
};

/**
 * One finger: three joints that curl toward the palm, each a little thinner than the one
 * before, with rounded knuckles and a nail on the back of the last one.
 */
function finger(len: number, r: number, curl: number, splay: number): Group {
  const root = new Group();
  root.rotation.y = splay;
  root.rotation.x = -curl * 0.8;
  const lens = [len * 0.46, len * 0.3, len * 0.24];
  const radii = [r, r * 0.9, r * 0.8, r * 0.7];
  let parent: Group = root;
  for (let k = 0; k < 3; k++) {
    const knuckle = new Mesh(new SphereGeometry(radii[k] * 1.04, 12, 8), skin);
    parent.add(knuckle);
    parent.add(new Mesh(taper(radii[k], radii[k + 1], lens[k]), skin));
    const j = new Group();
    j.position.z = -lens[k];
    if (k < 2) j.rotation.x = -curl * (k === 0 ? 1.1 : 0.8);
    parent.add(j);
    parent = j;
  }
  // the rounded fingertip and its nail
  const tip = new Mesh(new SphereGeometry(radii[3], 12, 8), skin);
  tip.scale.set(1, 0.9, 1.1);
  parent.add(tip);
  const n = new Mesh(new SphereGeometry(radii[3] * 0.95, 10, 6), nail);
  n.scale.set(1, 0.3, 1.5);
  n.position.set(0, radii[3] * 0.62, lens[2] * 0.3);
  parent.add(n);
  return root;
}

/** One hand with its linen sleeve. side = 1 for the right hand, -1 for the left. */
export function handModel(side: 1 | -1, pose: HandPose, sleeveLen = 0.5): Group {
  const g = new Group();
  const real = handGeometry(side, pose);
  if (real) g.add(new Mesh(real, ownSkin));
  else codeHand(g, side, pose);
  // the sleeve (the ketonet's sleeve reached the wrist)
  const sleeve = new Mesh(new CylinderGeometry(0.066, 0.083, sleeveLen, 18, 1, true), linen);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.z = 0.08 + sleeveLen / 2;
  sleeve.material.side = 2;
  g.add(sleeve);
  g.traverse((o) => {
    o.userData.collision = 'none';
    (o as Mesh).castShadow = false;
  });
  return g;
}

/**
 * Where one of the player's own hands is to be, in the frame above (the wrist at its origin): no hand of its
 * own, only a place. As long as it is seen in the world the player's body bends its arm to it
 * (engine/player-body.ts), so the hand, the sleeve and the arm are always his own, whatever he wears.
 */
export class OwnHand extends Group {
  /**
   * What this hand holds, in the same group as the hand's place. If the arm doesn't get the whole way to the
   * place, it is moved to where the hand really is: nothing is ever seen beside the hand that holds it.
   */
  carries: Object3D | null = null;
  /** A fist round a stick (a knife's handle): it may turn round it, so that the wrist is straight. */
  round = false;
  /** Part of a vessel that also stands by itself: a hand is there only while you carry it (in tools.ts' `hands`). */
  carried = false;
  /** Where the hand really is and how it is turned, in the world (its wrist, as this place's own frame), after each frame. */
  readonly real = { at: new Vector3(), turn: new Quaternion() };
  constructor(readonly side: 1 | -1, public pose: HandPose) {
    super();
    this.userData.collision = 'none';
    ownHands.add(this);
  }
}
/** In a hand's own frame: the hollow of the palm, and the middle of what the closed fingers hold (personHands.ts). */
export const PALM = new Vector3(0, -0.045, -0.13);
export const FIST = new Vector3(0, -0.066, -0.155);
/** Lay a hand with its palm at `at`, the fingers pointing and the palm facing as given. */
export function palmAt(h: Object3D, at: Vector3, fingers: Vector3, palm: Vector3): void {
  lay(h, at, PALM, fingers.clone().normalize(), palm);
}
function lay(h: Object3D, at: Vector3, point: Vector3, fingers: Vector3, palm: Vector3): void {
  const z = fingers.clone().negate();
  const y = palm.clone().negate();
  y.addScaledVector(z, -y.dot(z)).normalize();
  h.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z));
  h.position.copy(at).sub(point.clone().applyQuaternion(h.quaternion));
}
/** Close a fist round a stick or rope at `at`: it comes out along `thumb` at the thumb's side, and the hand goes on along `fingers`. */
export function fistAt(h: Object3D, side: 1 | -1, at: Vector3, thumb: Vector3, fingers: Vector3): void {
  const x = thumb.clone().normalize().multiplyScalar(-side);
  const f = fingers.clone().addScaledVector(x, -fingers.dot(x)).normalize();
  // y = z × x, and the palm is -y
  lay(h, at, FIST, f, x.clone().cross(f).negate());
}
const _frame = new Object3D();
/** The same fist, as a place for another person's hand (Person.put). */
export function fistPlace(side: 1 | -1, at: Vector3, thumb: Vector3, fingers: Vector3): { at: Vector3; fingers: Vector3; palm: Vector3; pose: HandPose } {
  fistAt(_frame, side, at, thumb, fingers);
  const q = _frame.quaternion;
  return { at: PALM.clone().applyQuaternion(q).add(_frame.position), fingers: new Vector3(0, 0, -1).applyQuaternion(q), palm: new Vector3(0, -1, 0).applyQuaternion(q), pose: 'grip' };
}

/** All of them; the newest for each side that is in the scene counts. */
export const ownHands = new Set<OwnHand>();
export const ownHand = (side: 1 | -1, pose: HandPose): OwnHand => new OwnHand(side, pose);

/**
 * A vessel with a handle toward +X, closed in your fist as long as you carry it: the hand is `x` along the handle,
 * wherever the handle is there, with the thumb toward the pan.
 */
export function byHandle<T extends Object3D>(vessel: T, side: 1 | -1, x: number): T {
  vessel.updateMatrixWorld(true);
  const inv = vessel.matrixWorld.clone().invert();
  const v = new Vector3();
  // the middle of the handle on both sides of the fist: it may slant
  const middle = (from: number, to: number) => {
    const box = new Box3();
    vessel.traverse((o) => {
      const p = (o as Mesh).geometry?.attributes.position;
      if (!p || (o as InstancedMesh).isInstancedMesh) return;
      const m = inv.clone().multiply(o.matrixWorld);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m);
        if (v.x >= from && v.x <= to) box.expandByPoint(v);
      }
    });
    return box.isEmpty() ? null : box.getCenter(new Vector3());
  };
  const a = middle(x - 0.16, x - 0.02);
  const b = middle(x + 0.02, x + 0.16);
  const along = a && b ? b.clone().sub(a).normalize() : new Vector3(1, 0, 0);
  const at = a && b ? a.clone().lerp(b, 0.5) : (a ?? b ?? new Vector3(x, 0.08, 0));
  const held = new Group();
  held.add(...vessel.children);
  const h = ownHand(side, 'grip');
  // the forearm comes up to it from below and from your side
  fistAt(h, side, at, along.negate(), new Vector3(0, 0.75, side * 0.65));
  h.round = true;
  h.carried = true;
  h.carries = held;
  vessel.add(held, h);
  return vessel;
}

/** The simple hand built in code. */
function codeHand(g: Group, side: 1 | -1, pose: HandPose): void {
  const w = 0.17;
  const palmLen = 0.19;
  // the palm: a flat rounded slab, a little wider at the knuckles than at the wrist
  const palmGeo = new RoundedBoxGeometry(w, 0.06, palmLen, 4, 0.028);
  const pos = palmGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = (pos.getZ(i) + palmLen / 2) / palmLen; // 0 at the knuckles, 1 at the wrist
    pos.setX(i, pos.getX(i) * (1 - 0.14 * k));
    pos.setY(i, pos.getY(i) * (1 + 0.15 * k) - (pos.getY(i) < 0 ? 0.004 * Math.sin(Math.PI * k) : 0));
  }
  palmGeo.computeVertexNormals();
  const palm = new Mesh(palmGeo, skin);
  palm.position.z = -palmLen / 2;
  g.add(palm);
  // fingers: index, middle, ring, little
  const x = (i: number) => side * (-0.062 + i * 0.041);
  const lens = [0.16, 0.175, 0.165, 0.13];
  const r = [0.0205, 0.021, 0.02, 0.0175];
  const curls =
    pose === 'point' ? [0, 1.25, 1.3, 1.3] : pose === 'bless' ? [0.03, 0.03, 0.03, 0.03] : pose === 'relaxed' ? [0.4, 0.48, 0.55, 0.62] : [0.1, 0.1, 0.12, 0.14];
  // Birkat Kohanim: index and middle together, a wide gap, ring and little together
  const splays = pose === 'bless' ? [0.13, 0.13, -0.15, -0.15] : pose === 'open' ? [0.12, 0.03, -0.05, -0.13] : pose === 'relaxed' ? [0.04, 0.01, -0.02, -0.06] : [0.02, 0, -0.02, -0.04];
  for (let i = 0; i < 4; i++) {
    const f = finger(lens[i], r[i], curls[i], splays[i] * side);
    // the pairs pressed together (no gap inside a pair)
    const pair = pose === 'bless' ? side * (i === 0 ? 0.001 : i === 1 ? -0.001 : i === 2 ? 0.001 : -0.002) : 0;
    f.position.set(x(i) + pair, 0, -palmLen + 0.012);
    g.add(f);
  }
  // the thumb, from the inner side of the palm
  const thumb = finger(pose === 'bless' ? 0.11 : 0.12, 0.025, pose === 'point' ? 0.9 : 0.1, 0);
  thumb.position.set(-side * (w / 2 - 0.012), -0.014, pose === 'bless' ? -0.035 : -0.05);
  if (pose === 'point') thumb.rotation.set(-0.4, side * 0.35, side * 0.6);
  else if (pose === 'bless') thumb.rotation.set(0.05, side * 1.2, 0); // out from the index finger, across to the other thumb
  else thumb.rotation.set(0, side * 0.75, side * 0.6);
  g.add(thumb);
  const wrist = new Mesh(new CylinderGeometry(0.045, 0.05, 0.12, 14), skin);
  wrist.rotation.x = Math.PI / 2;
  wrist.scale.set(1.3, 1, 0.8);
  wrist.position.z = 0.04;
  g.add(wrist);
}

/** Your hand reaching into the middle of the payis circle with one finger out. */
export function payisHand(): Group {
  const g = new Group();
  const h = ownHand(1, 'point');
  h.rotation.order = 'YXZ';
  h.rotation.set(0.3, 0.5, -0.25); // the arm comes up from the lower right and reaches in
  g.add(h);
  return g;
}

/**
 * Both hands raised for Birkat Kohanim, palms out, thumbs side by side. In the Mikdash the
 * Kohanim raised their hands above their heads (Sotah 7:6), so they sit at the top of the view.
 */
export function blessingHands(): Group {
  const g = new Group();
  for (const side of [1, -1] as const) {
    const h = ownHand(side, 'bless');
    h.rotation.order = 'ZXY';
    h.rotation.x = Math.PI / 2 - 0.1; // fingers up, palm facing out
    h.rotation.z = side * 0.06; // the hands upright and side by side, the thumbs meeting
    h.position.x = side * 0.172;
    g.add(h);
  }
  return g;
}

/** Slide a held group in from below over `ms` (it starts `by` amot lower). */
export function raiseIn(life: Experience, o: Group, by = 0.35, ms = 450): void {
  const y1 = o.position.y;
  o.position.y = y1 - by;
  let t = 0;
  const stop = life.addUpdatable({
    update: (dt: number) => {
      t += dt * 1000;
      const k = Math.min(1, t / ms);
      o.position.y = y1 - by * (1 - k) * (1 - k);
      if (k >= 1) stop();
    },
  });
}
