import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack, type Bone, type KeyframeTrack } from 'three';
import { peopleClip, type ModelName } from './models';

/**
 * How one person walks. All the walks come from the same two motions, so without this a few people
 * walking side by side moved like one man: the same foot, the same arm, at the same moment.
 */
export interface Gait {
  /** Where in the cycle his first step begins (0..1). */
  phase: number;
  /** The length of his steps against others of his height. */
  stride: number;
  /** Between the formal walk (0) and the easy one (1). */
  ease: number;
  /** How far his arms swing. */
  arms: number;
  /** How far he leans forward (radians). */
  lean: number;
  /** How quickly he sets off and stops (1/s). */
  quick: number;
}

const spread = (seed: number, by: number) => (((seed * by) % 1) + 1) % 1;

/** A gait by the seed: seeds that follow each other fall far apart, so those made together differ most. */
export function gaitOf(seed: number): Gait {
  const at = (by: number, lo: number, hi: number) => lo + spread(seed, by) * (hi - lo);
  return {
    phase: spread(seed, 0.6180339887),
    stride: at(0.7548776662, 0.92, 1.08),
    ease: at(0.5698402910, 0, 0.8),
    arms: at(0.8191725134, 0.65, 1.15),
    lean: at(0.6710436067, -0.02, 0.05),
    quick: at(0.5497004779, 4, 5.5),
  };
}

/** Shorter and longer steps than the motion's own: the two walks a person's walk is mixed from. */
export const SHORT = 0.8;
export const LONG = 1.3;

/** A turn made `k` times as large. */
function scaled(q: Quaternion, k: number): Quaternion {
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const half = Math.acos(Math.min(1, q.w));
  if (half < 1e-5) return q;
  const s = Math.sin(half * k) / Math.sin(half);
  return q.set(q.x * s, q.y * s, q.z * s, Math.cos(half * k));
}

/** How much larger each bone's swing about its middle becomes, with steps `step` times as long. */
function swingOf(bone: string, step: number, g: Gait): number {
  if (/UpLeg$/.test(bone)) return step;
  if (/(Left|Right)Leg$/.test(bone)) return 1 + (step - 1) * 0.3;
  if (/(Arm|ForeArm)$/.test(bone)) return g.arms * (1 + (step - 1) * 0.6);
  return 1;
}

/**
 * The walk of this gait for a model, with steps `step` times as long as the motion's own. `bones`
 * are the body's own: they are posed to find where the feet come, then put back.
 */
export function gaitClip(g: Gait, step: number, who: ModelName, bones: Record<string, Bone>): AnimationClip | null {
  const formal = peopleClip('Walk_Formal_Loop', who);
  if (!formal) return null;
  const easy = peopleClip('Walk_Loop', who);
  const tracks: KeyframeTrack[] = [];
  const legs: { bone: Bone; was: Quaternion; from: Quaternion[]; to: Quaternion[] }[] = [];
  let hips: KeyframeTrack | null = null;
  for (const t of formal.tracks) {
    if (t.name === 'Hips.position') {
      hips = t;
      continue;
    }
    const bone = t.name.split('.')[0];
    const other = easy?.tracks.find((o) => o.name === t.name && o.times.length === t.times.length);
    const frames = Array.from(t.times, (_, i) => {
      const q = new Quaternion().fromArray(t.values, i * 4);
      return other ? q.slerp(new Quaternion().fromArray(other.values, i * 4), g.ease) : q;
    });
    const mid = new Quaternion(0, 0, 0, 0);
    for (const q of frames) {
      const s = q.dot(frames[0]) < 0 ? -1 : 1;
      mid.set(mid.x + q.x * s, mid.y + q.y * s, mid.z + q.z * s, mid.w + q.w * s);
    }
    mid.normalize();
    const back = mid.clone().invert();
    const k = swingOf(bone, step, g);
    const out = frames.map((q) => (k === 1 ? q.clone() : mid.clone().multiply(scaled(back.clone().multiply(q), k))));
    if (bone === 'Spine02') {
      const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), g.lean);
      for (const q of out) q.multiply(lean);
    }
    if (bones[bone] && /^(Hips|(Left|Right)(UpLeg|Leg|Foot|ToeBase))$/.test(bone)) legs.push({ bone: bones[bone], was: bones[bone].quaternion.clone(), from: frames, to: out });
    tracks.push(new QuaternionKeyframeTrack(t.name, t.times, out.flatMap((q) => q.toArray())));
  }
  const body = bones.Hips;
  if (hips && body?.parent) {
    // with longer steps the hips come lower, with shorter ones higher: as much as keeps the feet on the ground
    const feet = ['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase'].flatMap((n) => bones[n] ?? []);
    const v = new Vector3();
    const lowest = (i: number, which: 'from' | 'to') => {
      for (const l of legs) l.bone.quaternion.copy(l[which][i]);
      body.updateMatrixWorld(true);
      return Math.min(...feet.map((b) => v.setFromMatrixPosition(b.matrixWorld).y));
    };
    body.updateWorldMatrix(true, false);
    const unit = body.parent.getWorldScale(v).y || 1;
    const values = Array.from(hips.values);
    if (feet.length) for (let i = 0; i < hips.times.length; i++) values[i * 3 + 1] += (lowest(i, 'from') - lowest(i, 'to')) / unit;
    for (const l of legs) l.bone.quaternion.copy(l.was);
    body.updateMatrixWorld(true);
    tracks.push(new VectorKeyframeTrack(hips.name, hips.times, values));
  }
  return new AnimationClip(`walk-${step}`, formal.duration, tracks);
}

/** Amot a second over the ground that the motion's own steps cover, for each amah of height (measured at the standing foot). */
export const GROUND_SPEED = 0.58;

/** How long the steps are at this many times the motion's own speed: hurrying, people take longer steps as well as quicker ones. */
export const stepFor = (pace: number): number => Math.max(0.85, Math.min(1.25, Math.sqrt(pace)));
