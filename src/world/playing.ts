import { MathUtils, Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';
import { CYMBAL_LEAD } from '../engine/audio/music';
import { bonePlace, reachTo, turnBy } from './prostration';

/**
 * How the Levi'im play (instruments.ts has the instruments themselves). All in amot, in the figure's
 * own space: it faces +X, +Z is to its right, its feet are on y = 0.
 *
 *   kinor     the right hand sweeps across the strings from before them, and back more lightly; the
 *             left is behind them, its fingers touching one string and another
 *   nevel     a hand on each side of the strings, plucking by turns
 *   tziltzal  held apart; Ben Arza opens his arms, strikes them together and lets them ring
 *
 * Each has a resting pose too, for the pauses, when the trumpets blow and the people bow.
 * ASSUMPTION: the sources do not say how the hands moved; this is how lyres and harps are played.
 */

export type Instrument = 'kinor' | 'nevel' | 'tziltzal';
export const INSTRUMENTS: Instrument[] = ['kinor', 'nevel', 'tziltzal'];

/** One pluck of the strings and back (s); two of them are one breath of the idle motion under it. */
export const PLUCK_SECONDS = 1.25;
/** Ben Arza's stroke: how long before the sound his arms begin to open, and the whole of it. */
const STRIKE_LEAD = CYMBAL_LEAD;
export const STRIKE_SECONDS = 2.5;

/** One hand: the wrist, the way the fingers point and the way the palm faces. */
interface HandAt {
  at: Vector3;
  fingers: Vector3;
  palm: Vector3;
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A value through (time, value) keys, easing between them. */
function through(t: number, keys: [number, number][]): number {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i];
  const [t1, b] = keys[i + 1];
  return MathUtils.lerp(a, b, MathUtils.smoothstep(t, t0, t1));
}

/** How far each cymbal is from the middle, through a stroke. */
const apart = (t: number) =>
  through(t, [[0, 0.2], [STRIKE_LEAD * 0.62, 0.42], [STRIKE_LEAD, 0.012], [STRIKE_LEAD + 0.09, 0.03], [STRIKE_LEAD + 0.5, 0.36], [1.7, 0.32], [STRIKE_SECONDS, 0.2]]);
const raised = (t: number) => through(t, [[0, 0], [STRIKE_LEAD, 0.06], [STRIKE_LEAD + 0.55, 0.26], [1.6, 0.2], [STRIKE_SECONDS, 0]]);

/** The middle of one cymbal (side: -1 left, 1 right), `t` seconds into a stroke; 0 = held ready. */
export function cymbalAt(side: 1 | -1, t: number, out = new Vector3()): Vector3 {
  return out.set(0.78, 2.42 + raised(t), side * apart(t));
}

/** Where the hands are, `t` seconds into the motion (null: resting on the instrument). */
function handsAt(kind: Instrument, t: number | null): { left: HandAt; right: HandAt } {
  if (kind === 'tziltzal') {
    const hand = (side: 1 | -1): HandAt => {
      const fingers = v(0.95, 0.3, side * 0.3).normalize();
      // the hand behind its cymbal, on the outer side
      return { at: cymbalAt(side, t ?? 0).addScaledVector(fingers, -0.2).add(v(0, -0.12, side * 0.13)), fingers, palm: v(0.3, 0, -side).normalize() };
    };
    return { left: hand(-1), right: hand(1) };
  }
  const k = t === null ? 0 : (t / PLUCK_SECONDS) % 1;
  const on = t === null ? 0 : 1;
  if (kind === 'kinor') {
    // across the strings and down, away from them, and back the other way
    const across = t === null ? 0.3 : through(k, [[0, 0], [0.24, 1], [0.5, 0.85], [0.72, 0.1], [1, 0]]);
    const off = t === null ? 0 : through(k, [[0, 0], [0.24, 0], [0.38, 1], [0.52, 0.15], [0.72, 0.15], [0.86, 0.8], [1, 0]]);
    const touch = on * Math.sin(k * Math.PI * 2);
    return {
      right: {
        at: v(0.66 + off * 0.09, 2.5 - across * 0.14 + off * 0.05, 0.42 - across * 0.3),
        fingers: v(-0.12, 0.1 - across * 0.3, -1).normalize(),
        palm: v(-1, -0.15, 0.1).normalize(),
      },
      left: { at: v(0.4, 2.2 + touch * 0.035, -0.26 + touch * 0.03), fingers: v(0.12, 1, 0.3 + touch * 0.16).normalize(), palm: v(1, -0.1, 0.1).normalize() },
    };
  }
  // the nevel: one hand draws its strings toward him while the other goes out to the next
  const hand = (side: 1 | -1): HandAt => {
    const p = (k + (side > 0 ? 0 : 0.5)) % 1;
    const pull = t === null ? 0.4 : through(p, [[0, 0], [0.22, 1], [0.6, 0.75], [1, 0]]);
    const off = t === null ? 0 : through(p, [[0, 0], [0.2, 0.1], [0.4, 1], [0.8, 0.8], [1, 0]]);
    return {
      at: v(0.58 - pull * 0.12, (side > 0 ? 2.36 : 2.14) + pull * 0.05, -0.02 + side * (0.13 + off * 0.07)),
      fingers: v(1, 0.25 + pull * 0.35, -side * (0.3 - off * 0.15)).normalize(),
      palm: v(0.1, -0.1, -side).normalize(),
    };
  };
  return { left: hand(-1), right: hand(1) };
}

const Z = new Vector3(0, 0, 1);
const X = new Vector3(1, 0, 0);

/** Turn a hand so that its fingers and palm face as asked; part of the roll is the forearm's. */
function turnHand(fore: Bone, hand: Bone, own: { fingers: Vector3; palm: Vector3 }, want: HandAt): void {
  const palm = want.palm.clone().addScaledVector(want.fingers, -want.palm.dot(want.fingers)).normalize();
  const goal = () => {
    const now = new Matrix4().makeBasis(own.fingers, own.palm, own.fingers.clone().cross(own.palm));
    const to = new Matrix4().makeBasis(want.fingers, palm, want.fingers.clone().cross(palm));
    return new Quaternion().setFromRotationMatrix(to.multiply(now.invert())).multiply(hand.getWorldQuaternion(new Quaternion()).invert());
  };
  const axis = bonePlace(hand).sub(bonePlace(fore)).normalize();
  const g = goal();
  const roll = 2 * Math.atan2(g.x * axis.x + g.y * axis.y + g.z * axis.z, g.w);
  turnBy(fore, new Quaternion().setFromAxisAngle(axis, Math.atan2(Math.sin(roll), Math.cos(roll)) * 0.6));
  turnBy(hand, goal());
}

/** Bend a rig, standing with its arms down, to play: `t` seconds into the motion, or resting (null). */
export function playingPose(root: Object3D, bones: Record<string, Bone>, kind: Instrument, t: number | null): void {
  root.updateMatrixWorld(true);
  // which way the fingers and the palm are, in each hand's own space, from the arms hanging down
  const arms = ([['Left', -1], ['Right', 1]] as const).map(([s, side]) => {
    const hand = bones[`${s}Hand`];
    const fingers = bonePlace(hand).sub(bonePlace(bones[`${s}ForeArm`])).normalize();
    const palm = new Vector3(0, 0, -side);
    palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
    const inv = hand.getWorldQuaternion(new Quaternion()).invert();
    return { s, side, own: { fingers: fingers.applyQuaternion(inv), palm: palm.applyQuaternion(inv) } };
  });
  // he sways a little with the music, his head bent to the strings
  const strings = kind !== 'tziltzal';
  const beat = strings && t !== null ? Math.sin((t / PLUCK_SECONDS) * Math.PI * 2) : 0;
  const slow = strings && t !== null ? Math.sin((t / PLUCK_SECONDS) * Math.PI) : 0;
  const q = new Quaternion();
  if (bones.Spine01) turnBy(bones.Spine01, q.setFromAxisAngle(X, slow * 0.035));
  if (bones.Head) turnBy(bones.Head, q.setFromAxisAngle(Z, strings ? -0.14 - beat * 0.05 : 0));
  const to = handsAt(kind, t);
  for (const { s, side, own } of arms) {
    const want = side < 0 ? to.left : to.right;
    const [upper, fore, hand] = [bones[`${s}Arm`], bones[`${s}ForeArm`], bones[`${s}Hand`]];
    reachTo(upper, fore, hand, want.at.clone(), v(-0.35, -0.75, side * 0.6));
    turnHand(fore, hand, own, want);
  }
}

/** The bones it needs. */
export const PLAYING_BONES = ['Left', 'Right'].flatMap((s) => ['Arm', 'ForeArm', 'Hand'].map((b) => s + b));
