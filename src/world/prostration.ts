import { Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';

/**
 * Hishtachava'ah as one flowing motion (Rambam, Tefillah 5:13-14: "kneeling is on the knees,
 * prostration is spreading out hands and feet until he lies on his face on the ground"):
 * he bows his head and steps back with one foot, goes down on that knee and then on the other,
 * bends forward until his palms are on the ground, lets himself down on them, and stretches out
 * his hands and feet. Played backwards he gets up the same way: pushes up on his hands, onto his
 * knees, one foot forward, and stands.
 *
 * The keys below say where the hips, the feet and the hands are; the legs and arms are bent to
 * reach there, so that a knee or a palm on the ground stays where it was put.
 */

type P2 = [x: number, y: number];
interface Key {
  t: number;
  /** The hip joints: ahead of where he stood, and above the ground. */
  hip: P2;
  /** The body bent forward at the hips, the back rounded on top of that, and the head bowed (radians). */
  ang: number;
  spine: number;
  neck: number;
  /** Ankles, and how far each foot is turned down (0 = flat on the ground, 2 = the toes pointing back). */
  left: P2;
  leftFoot: number;
  right: P2;
  rightFoot: number;
  /** How far apart the feet are, 0 = as he stood, 1 = spread out. */
  apart: number;
  /** The wrists: ahead, up and out to the side; and how far they have gone there from hanging down (0..1). */
  hand: [x: number, y: number, z: number];
  reach: number;
  /** The palms turned down flat (0..1). */
  palm: number;
}

/** In amot, for a man whose hip joints are HIP above the ground. */
const HIP = 1.95;
const A = 0.27; // the ankle, standing
const KEYS: Key[] = [
  { t: 0, hip: [0, HIP], ang: 0, spine: 0, neck: 0, left: [0, A], leftFoot: 0, right: [0, A], rightFoot: 0, apart: 0, hand: [0.2, 1.5, 0.6], reach: 0, palm: 0 },
  // the head bowed, the weight on the left foot
  { t: 0.35, hip: [-0.06, 1.9], ang: 0.13, spine: 0.12, neck: 0.3, left: [0, A], leftFoot: 0, right: [-0.3, A + 0.12], rightFoot: 0.5, apart: 0, hand: [0.2, 1.5, 0.6], reach: 0.1, palm: 0 },
  { t: 0.7, hip: [-0.42, 1.5], ang: 0.34, spine: 0.2, neck: 0.25, left: [0, A], leftFoot: 0, right: [-1.25, 0.42], rightFoot: 0.8, apart: 0, hand: [0.15, 1.35, 0.5], reach: 0.6, palm: 0.3 },
  // down on the right knee, the left foot still flat before him
  { t: 1.05, hip: [-0.72, 1.06], ang: 0.2, spine: 0.2, neck: 0.25, left: [0, A], leftFoot: 0.1, right: [-1.57, 0.36], rightFoot: 1.1, apart: 0, hand: [-0.02, 1.3, 0.46], reach: 0.9, palm: 0.6 },
  { t: 1.28, hip: [-0.75, 1.07], ang: 0.25, spine: 0.22, neck: 0.25, left: [-0.75, 0.42], leftFoot: 0.8, right: [-1.6, 0.27], rightFoot: 1.7, apart: 0, hand: [-0.02, 1.15, 0.46], reach: 1, palm: 0.7 },
  // on both knees
  { t: 1.5, hip: [-0.8, 1.05], ang: 0.45, spine: 0.35, neck: 0.25, left: [-1.58, 0.24], leftFoot: 1.7, right: [-1.61, 0.18], rightFoot: 2.1, apart: 0, hand: [0.12, 0.7, 0.46], reach: 1, palm: 0.9 },
  // bent over, the palms on the ground before him
  { t: 1.9, hip: [-0.92, 0.98], ang: 1.3, spine: 0.6, neck: 0.1, left: [-1.61, 0.14], leftFoot: 2.2, right: [-1.61, 0.14], rightFoot: 2.2, apart: 0.1, hand: [0.3, 0.13, 0.46], reach: 1, palm: 1 },
  { t: 2.15, hip: [-0.72, 0.92], ang: 1.42, spine: 0.35, neck: 0, left: [-1.61, 0.14], leftFoot: 2.2, right: [-1.61, 0.14], rightFoot: 2.2, apart: 0.2, hand: [0.42, 0.11, 0.5], reach: 1, palm: 1 },
  // letting himself down on his hands
  { t: 2.6, hip: [-0.16, 0.5], ang: 1.52, spine: 0.02, neck: -0.1, left: [-1.63, 0.14], leftFoot: 2.2, right: [-1.63, 0.14], rightFoot: 2.2, apart: 0.5, hand: [0.78, 0.1, 0.62], reach: 1, palm: 1 },
  { t: 2.85, hip: [0.02, 0.3], ang: 1.57, spine: 0, neck: 0, left: [-1.65, 0.14], leftFoot: 2.2, right: [-1.65, 0.14], rightFoot: 2.2, apart: 0.8, hand: [1.25, 0.13, 0.76], reach: 1, palm: 1 },
  // on his face, hands and feet spread out
  { t: 3.25, hip: [0.04, 0.26], ang: 1.57, spine: 0, neck: 0.04, left: [-1.65, 0.14], leftFoot: 2.2, right: [-1.65, 0.14], rightFoot: 2.2, apart: 1, hand: [1.86, 0.15, 0.78], reach: 1, palm: 1 },
];
/** How long he takes to go down. */
export const BOW_SECONDS = KEYS[KEYS.length - 1].t;
/** He turns toward the Heichal in the first moments of it. */
export const BOW_TURN = 0.6;

const flat = (k: Key): number[] => [k.hip[0], k.hip[1], k.ang, k.spine, k.neck, ...k.left, k.leftFoot, ...k.right, k.rightFoot, k.apart, ...k.hand, k.reach, k.palm];
const VALUES = KEYS.map(flat);
/** The slope of each value at each key: through the keys without stopping, and never past them (Fritsch-Carlson). */
const SLOPES = VALUES.map((v, i) =>
  v.map((x, c) => {
    if (i === 0 || i === KEYS.length - 1) return 0;
    const h0 = KEYS[i].t - KEYS[i - 1].t;
    const h1 = KEYS[i + 1].t - KEYS[i].t;
    const d0 = (x - VALUES[i - 1][c]) / h0;
    const d1 = (VALUES[i + 1][c] - x) / h1;
    if (d0 * d1 <= 0) return 0;
    const w0 = 2 * h1 + h0;
    const w1 = h1 + 2 * h0;
    return (w0 + w1) / (w0 / d0 + w1 / d1);
  }),
);
function valuesAt(t: number): number[] {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const h = KEYS[i + 1].t - KEYS[i].t;
  const k = Math.min(1, Math.max(0, (t - KEYS[i].t) / h));
  const k2 = k * k;
  const k3 = k2 * k;
  return VALUES[i].map((a, c) => a * (2 * k3 - 3 * k2 + 1) + SLOPES[i][c] * h * (k3 - 2 * k2 + k) + VALUES[i + 1][c] * (3 * k2 - 2 * k3) + SLOPES[i + 1][c] * h * (k3 - k2));
}

const _q = new Quaternion();
const _pq = new Quaternion();
const _wq = new Quaternion();
const at = (b: Bone) => b.getWorldPosition(new Vector3());
export const bonePlace = at;

/** Turn a bone by a turn given in the world. */
export function turnBy(b: Bone, q: Quaternion): void {
  b.getWorldQuaternion(_wq).premultiply(q);
  b.quaternion.copy(b.parent!.getWorldQuaternion(_pq).invert().multiply(_wq));
  b.updateMatrixWorld(true);
}
const swing = (b: Bone, from: Vector3, to: Vector3) => turnBy(b, _q.setFromUnitVectors(from.normalize(), to.normalize()));

/** Bend a limb of two bones so that its end comes to `to` (or as near as it reaches), its middle joint toward `pole`. */
export function reachTo(a: Bone, b: Bone, end: Bone, to: Vector3, pole: Vector3): void {
  const pa = at(a);
  const l1 = pa.distanceTo(at(b));
  const l2 = at(b).distanceTo(at(end));
  const dir = to.clone().sub(pa);
  const d = Math.min(Math.max(dir.length(), Math.abs(l1 - l2) + 0.02), (l1 + l2) * 0.998);
  dir.normalize();
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const mid = pa.clone().addScaledVector(dir, along).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  swing(a, at(b).sub(pa), mid.clone().sub(pa));
  swing(b, at(end).sub(at(b)), pa.addScaledVector(dir, d).sub(at(b)));
}

const Z = new Vector3(0, 0, 1);

/**
 * Bend a rig, standing (facing +X) with its arms down, `t` seconds into the motion. The hips stay
 * where they are; the returned tip of the whole body (forward about -Z, then moved) brings it to the
 * ground.
 */
export function prostrationPose(root: Object3D, bones: Record<string, Bone>, t: number): { ang: number; x: number; y: number } {
  root.updateMatrixWorld(true);
  const [hx, hy, ang, spine, neck, lx, ly, lf, rx, ry, rf, apart, ax, ay, az, reach, palm] = valuesAt(t);
  const hips = at(bones.LeftUpLeg).add(at(bones.RightUpLeg)).multiplyScalar(0.5);
  const u = hips.y / HIP; // his size
  const x0 = hips.x;
  // the tip: turned about the hip joints, which go to (hx, hy)
  const tip = new Matrix4().makeRotationZ(-ang);
  const moved = hips.clone().applyMatrix4(tip);
  const x = x0 + hx * u - moved.x;
  const y = hy * u - moved.y;
  tip.setPosition(x, y, 0);
  // the ground, as the body not yet tipped sees it
  const back = tip.clone().invert();
  const point = (px: number, py: number, pz: number) => new Vector3(px, py, pz).applyMatrix4(back);
  const way = (dx: number, dy: number, dz: number) => new Vector3(dx, dy, dz).normalize().transformDirection(back);

  // as he stands: the ankles, the feet's own direction, the hands and the way the palms face
  const legs = (['Left', 'Right'] as const).map((s) => {
    const ankle = at(bones[`${s}Foot`]);
    const toe = at(bones[`${s}ToeBase`]).sub(ankle);
    return { s, side: s === 'Left' ? -1 : 1, ankle, toe };
  });
  const arms = legs.map(({ s, side }) => {
    const hand = bones[`${s}Hand`];
    const wrist = at(hand);
    const fingers = wrist.clone().sub(at(bones[`${s}ForeArm`])).normalize();
    const inward = new Vector3(0, 0, -side);
    inward.addScaledVector(fingers, -inward.dot(fingers)).normalize();
    const own = hand.getWorldQuaternion(new Quaternion()).invert();
    return { s, side, wrist, fingers: fingers.applyQuaternion(own), inward: inward.applyQuaternion(own) };
  });

  // the back and the head
  const bend = new Quaternion();
  for (const [n, a] of [['Spine02', spine * 0.3], ['Spine01', spine * 0.35], ['Spine', spine * 0.35], ['neck', neck * 0.5], ['Head', neck * 0.5]] as const) {
    if (bones[n]) turnBy(bones[n], bend.setFromAxisAngle(Z, -a));
  }

  // the legs: the knees forward while he stands, and down on the ground when he kneels
  const kneel = Math.min(1, Math.max(0, (t - 0.5) / 0.8));
  for (const l of legs) {
    const [fx, fy, turn] = l.side < 0 ? [lx, ly, lf] : [rx, ry, rf];
    const z = l.ankle.z + l.side * 0.2 * apart * u;
    // (at the start, just where his foot stands)
    const to = point(l.ankle.x + fx * u, l.ankle.y + (fy - A) * u, z);
    reachTo(bones[`${l.s}UpLeg`], bones[`${l.s}Leg`], bones[`${l.s}Foot`], to, way(1, -kneel, l.side * 0.12));
    const foot = bones[`${l.s}Foot`];
    const c = Math.cos(-turn);
    const s = Math.sin(-turn);
    const dir = new Vector3(l.toe.x * c - l.toe.y * s, l.toe.x * s + l.toe.y * c, l.toe.z).transformDirection(back);
    swing(foot, at(bones[`${l.s}ToeBase`]).sub(at(foot)), dir);
  }

  // the arms: from hanging down to the ground before him, the elbows out and back
  for (const a of arms) {
    if (reach < 0.001) continue;
    const upper = bones[`${a.s}Arm`];
    const fore = bones[`${a.s}ForeArm`];
    const hand = bones[`${a.s}Hand`];
    // where the hand hangs now, with the body bent as it is
    const from = at(hand);
    const to = from.lerp(point(x0 + ax * u, ay * u, a.side * az * u), reach);
    const out = 0.25 + 0.75 * Math.min(1, Math.max(0, (t - 1.9) / 0.6));
    reachTo(upper, fore, hand, to, way(-0.8, 0.3, a.side * out));
    if (palm < 0.001) continue;
    // the hand flat: fingers ahead and a little out, the palm to the ground. The forearm turns with it.
    const fingers = way(1, 0, a.side * 0.18);
    const down = way(0, -1, 0);
    const wq = hand.getWorldQuaternion(new Quaternion());
    const f0 = a.fingers.clone().applyQuaternion(wq);
    const p0 = a.inward.clone().applyQuaternion(wq);
    const level = new Quaternion().setFromUnitVectors(f0, fingers);
    const p1 = p0.clone().applyQuaternion(level);
    const roll = Math.atan2(p1.clone().cross(down).dot(fingers), p1.dot(down));
    const axis = at(hand).sub(at(fore)).normalize();
    turnBy(fore, new Quaternion().setFromAxisAngle(axis, roll * 0.6 * palm));
    wq.copy(hand.getWorldQuaternion(new Quaternion()));
    const now = new Matrix4().makeBasis(a.fingers, a.inward, a.fingers.clone().cross(a.inward));
    const want = new Matrix4().makeBasis(fingers, down, fingers.clone().cross(down));
    const target = new Quaternion().setFromRotationMatrix(want.multiply(now.invert()));
    const goal = wq.clone().slerp(target, palm);
    turnBy(hand, goal.multiply(wq.invert()));
  }
  return { ang, x, y };
}
