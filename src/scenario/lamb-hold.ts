import { Box3, Group, Quaternion, Vector3, type Object3D } from 'three';
import type { Experience } from '../engine/experience';
import { handModel } from './hands';

/**
 * How the lamb's body is held: lying bound with its neck stretched out, or folded up in your arms.
 * (The generated lamb has bones; the one built from shapes keeps its shape.)
 */

interface Turn {
  bone: Object3D;
  rest: Quaternion;
  angle: number;
}
const acrossLamb = new Vector3(0, 0, 1); // the lamb faces +X, so its joints bend about Z

export class LambPose {
  private bones = new Map<string, { bone: Object3D; rest: Quaternion }>();
  /** Half its width: how high its middle is when it lies on its side. */
  readonly halfWidth: number;

  constructor(private root: Object3D) {
    root.traverse((o) => {
      if ((o as { isBone?: boolean }).isBone) this.bones.set(o.name.replace(/\./g, ''), { bone: o, rest: o.quaternion.clone() });
    });
    root.updateMatrixWorld(true);
    // its body, not its ears: the hips and shoulders are the widest part it lies on
    const box = new Box3().setFromObject(root, true);
    this.halfWidth = Math.min(0.36, (box.max.z - box.min.z) / 2);
  }

  /** Bend joints, each by an angle about the lamb's own side-to-side axis (positive lifts what is ahead of the joint). */
  private bend(turns: [string, number][]): void {
    for (const b of this.bones.values()) b.bone.quaternion.copy(b.rest);
    this.root.updateMatrixWorld(true);
    const rootQ = this.root.getWorldQuaternion(new Quaternion());
    const axis = acrossLamb.clone().applyQuaternion(rootQ);
    const list: Turn[] = [];
    for (const [name, angle] of turns) {
      const b = this.bones.get(name);
      if (b) list.push({ ...b, angle });
    }
    // every joint's axis is taken at rest: they all turn about the same line, so the order doesn't matter
    for (const t of list) {
      const parent = t.bone.parent!.getWorldQuaternion(new Quaternion());
      const local = axis.clone().applyQuaternion(parent.invert());
      t.bone.quaternion.copy(new Quaternion().setFromAxisAngle(local, t.angle)).multiply(t.rest);
    }
    this.root.updateMatrixWorld(true);
  }

  rest(): void {
    this.bend([]);
  }

  /** The neck stretched forward, by k (0 as it stands .. 1). */
  stretch(k: number): void {
    this.bend([['neck_01', -0.25 * k], ['neck_02', -0.25 * k], ['neck1', -0.2 * k], ['neck_04', 0], ['head', 0.2 * k]]);
  }

  /** The legs folded under it, by k (0 standing .. 1 as it lies in your arms). */
  fold(k: number): void {
    const t: [string, number][] = [];
    for (const s of ['L', 'R']) {
      t.push([`frontUpr${s}`, 0.5 * k], [`frontLwr${s}`, 0.5 * k], [`frontHorselink${s}`, -2 * k]);
      t.push([`rearUpr${s}`, 0.5 * k], [`rearLwr${s}`, 0.3 * k], [`rearHorselink${s}`, 0.6 * k]);
    }
    this.bend(t);
  }

  /** The lower neck, behind the ears, and the way it points (toward the head), in the world. */
  neck(): { at: Vector3; dir: Vector3 } {
    const p = (n: string) => this.bones.get(n)?.bone.getWorldPosition(new Vector3());
    const a = p('neck_02');
    const b = p('neck_04');
    if (!a || !b) return { at: this.root.localToWorld(new Vector3(0.45, 0.9, 0)), dir: new Vector3(1, 0, 0).transformDirection(this.root.matrixWorld) };
    return { at: a.clone().add(b).multiplyScalar(0.5), dir: b.sub(a).normalize() };
  }
}

/**
 * The lamb carried in your arms, before your chest, its head to your left. It stays level and
 * at your chest when you look up and down (look down to see it), and turns with you.
 */
export class LambInArms {
  held = false;
  private t = 0;
  private from = { p: new Vector3(), q: new Quaternion() };
  private arms = new Group();
  private yaw = 0;

  constructor(private life: Experience, private lamb: Object3D, private pose: LambPose) {
    for (const side of [1, -1] as const) {
      const h = handModel(side, 'open', 0.9);
      h.rotation.order = 'YXZ';
      h.rotation.set(0.15, side * 0.25, Math.PI); // palms up, under its belly
      h.position.set(side * 0.3, -1.42, -0.8);
      this.arms.add(h);
    }
    this.arms.name = 'arms';
    this.arms.visible = false;
    life.scene.add(this.arms);
  }

  /** Lift it from where it stands (or, `now`, have it in your arms already). */
  lift(now = false): void {
    if (this.held && !now) return;
    this.held = true;
    this.t = now ? 1 : 0;
    this.from.p.copy(this.lamb.position);
    this.from.q.copy(this.lamb.quaternion);
    this.lamb.visible = true;
    this.yaw = this.facing();
    this.update(0);
  }

  /** Out of your arms: it stands on its legs again, for the caller to place. */
  release(): void {
    if (!this.held) return;
    this.held = false;
    this.arms.visible = false;
    this.lamb.rotation.set(0, this.lamb.rotation.y, 0, 'XYZ');
    this.pose.rest();
  }

  private facing(): number {
    const d = this.life.gaze;
    // looking straight down or up has no direction of its own: keep the last one
    return Math.hypot(d.x, d.z) < 0.05 ? this.yaw : Math.atan2(-d.x, -d.z);
  }

  /** Every frame, after the player has moved. */
  update(dt: number): void {
    if (!this.held) return;
    const turn = this.facing() - this.yaw;
    this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (dt ? 1 - Math.exp(-dt * 14) : 1);
    this.t = Math.min(1, this.t + dt / 0.7);
    const k = this.t * this.t * (3 - 2 * this.t);
    const eye = this.life.eye;
    const up = new Vector3(0, 1, 0);
    this.arms.position.copy(eye);
    this.arms.rotation.y = this.yaw;
    this.arms.visible = k > 0.5;
    const at = new Vector3(0.05, -2, -0.95).applyAxisAngle(up, this.yaw).add(eye);
    this.lamb.position.lerpVectors(this.from.p, at, k);
    const q = new Quaternion().setFromAxisAngle(up, this.yaw + Math.PI - 0.15);
    this.lamb.quaternion.slerpQuaternions(this.from.q, q, k);
    this.pose.fold(k);
  }
}
