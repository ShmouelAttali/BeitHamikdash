import { Box3, CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, Quaternion, TorusGeometry, TubeGeometry, Vector3, type Object3D } from 'three';
import { cinema } from '../engine/cinema';
import type { Experience } from '../engine/experience';
import { walkCycle } from '../world/models';
import { fistAt, ownHand } from './hands';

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
  /** The tip of its snout, in the frame of the joint of its head. */
  private snout: Vector3 | null = null;

  constructor(private root: Object3D) {
    root.traverse((o) => {
      if ((o as { isBone?: boolean }).isBone) this.bones.set(o.name.replace(/\./g, ''), { bone: o, rest: o.quaternion.clone() });
    });
    root.updateMatrixWorld(true);
    // (measured on the model, whose head is turned a little to its left)
    const head = this.bones.get('head')?.bone;
    if (head) this.snout = head.worldToLocal(root.worldToLocal(head.getWorldPosition(new Vector3())).add(new Vector3(0.08, -0.07, -0.2)).applyMatrix4(root.matrixWorld));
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

  /**
   * Lying on its side, its head on its way through the ring: the head lies down by `down` radians toward the
   * floor, and the ears are laid back along the neck by `ears` (0 as they are .. 1).
   */
  slip(down: number, ears: number): void {
    this.stretch(1);
    const floor = new Vector3(0, 1, 0).transformDirection(this.root.matrixWorld); // its back's side
    for (const n of ['neck_01', 'neck_02', 'neck1', 'neck_04']) this.turnBone(n, new Quaternion().setFromAxisAngle(floor, down / 4));
    if (!ears) return;
    const back = this.neck().dir.negate();
    for (const s of ['L', 'R']) {
      const from = this.bones.get(`ear${s}_01`)?.bone.getWorldPosition(new Vector3());
      const tip = this.bones.get(`ear${s}`)?.bone.getWorldPosition(new Vector3());
      if (from && tip) this.turnBone(`ear${s}_01`, new Quaternion().slerp(new Quaternion().setFromUnitVectors(tip.sub(from).normalize(), back), ears));
    }
  }

  /** Turn one joint, and all that is after it, by `turn` in the world. */
  private turnBone(name: string, turn: Quaternion): void {
    const bone = this.bones.get(name)?.bone;
    if (!bone) return;
    const parent = bone.parent!.getWorldQuaternion(new Quaternion());
    bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
    bone.updateMatrixWorld(true);
  }

  /** The head let down to drink from a cup held before it, by k (0 as it stands .. 1). */
  drink(k: number): void {
    this.bend([['neck_01', -0.2 * k], ['neck_02', -0.2 * k]]);
    // the face itself turned down, whichever way it looks: the snout goes down into the cup
    const across = this.mouth().dir.cross(new Vector3(0, 1, 0)).normalize();
    for (const [n, a] of [['neck_06', 0.28], ['head', 0.52]] as const) this.turnBone(n, new Quaternion().setFromAxisAngle(across, -a * k));
  }

  /** The middle of its head, in the world. */
  skull(): Vector3 {
    const { at, dir } = this.neck();
    return this.bones.get('head')?.bone.getWorldPosition(new Vector3()) ?? at.addScaledVector(dir, 0.3);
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

  /** Hanging by its hind legs: they are drawn out behind it, the forelegs fall toward its head. */
  hang(): void {
    const t: [string, number][] = [];
    for (const s of ['L', 'R']) t.push([`rearUpr${s}`, -1.05], [`rearLwr${s}`, -0.2], [`frontUpr${s}`, 0.95], [`frontLwr${s}`, 0.3]);
    this.bend([...t, ['neck_01', -0.2], ['neck_02', -0.2]]);
  }
  /** The hocks (its hind legs' upper joints from the ground), in the world. */
  hocks(): Vector3[] {
    return ['L', 'R'].map((s) => this.bones.get(`rearHorselink${s}`)?.bone.getWorldPosition(new Vector3()) ?? this.root.localToWorld(new Vector3(-0.6, 0.7, s === 'L' ? -0.15 : 0.15)));
  }

  /** Its mouth, in the world, and the way its face looks (flat). */
  mouth(): { at: Vector3; dir: Vector3 } {
    const { at, dir } = this.neck();
    const head = this.bones.get('head')?.bone;
    if (!head || !this.snout) return { at: at.clone().addScaledVector(dir, 0.35), dir: dir.setY(0).normalize() };
    const tip = head.localToWorld(this.snout.clone());
    return { at: tip, dir: tip.clone().sub(head.getWorldPosition(new Vector3())).setY(0).normalize() };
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
      const h = ownHand(side, 'open');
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
    // (a scene shot from elsewhere: it isn't before the camera then)
    this.lamb.visible = !cinema.active || cinema.own;
    if (!this.lamb.visible) {
      this.arms.visible = false;
      return;
    }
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

/**
 * The lamb pulled after you on a rope: "whoever won the Tamid pulls it and goes to Beit
 * HaMitbachayim" (Tamid 3:5). ASSUMPTION: the rope and its loop round the neck; the Mishnah only
 * says that he pulls it. It walks where you walked, so it comes through the doors behind you.
 */
export class LambOnRope {
  held = false;
  private static readonly LENGTH = 2.6; // how far behind you it comes, in amot
  private gait: ReturnType<typeof walkCycle>;
  /** Where you walked, the oldest first. */
  private trail: Vector3[] = [];
  private goal: { at: Vector3; yaw: number; done: () => void } | null = null;
  private things = new Group();
  private hand = ownHand(1, 'grip');
  private rope: Mesh;
  private loop: Mesh;
  private yaw = 0;
  /** Which side of its neck the rope is tied on (moved over little by little). */
  private knot = 1;
  private knotAt = 1;

  constructor(private life: Experience, private lamb: Object3D, private pose: LambPose, private ground: (x: number, z: number) => number) {
    this.gait = walkCycle('lamb', lamb, 1.2, { restWhenStill: true });
    const hemp = new MeshStandardMaterial({ color: 0xa98a5a, roughness: 1 });
    this.rope = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(), new Vector3(0, 0, 1)]), 2, 0.022, 6), hemp);
    this.loop = new Mesh(new TorusGeometry(0.25, 0.03, 8, 28), hemp);
    this.rope.frustumCulled = false;
    this.rope.castShadow = this.loop.castShadow = true;
    this.hand.rotation.order = 'YXZ';
    this.things.add(this.rope, this.loop, this.hand);
    this.things.traverse((o) => (o.userData.collision = 'none'));
    this.things.name = 'lamb-rope';
    this.things.visible = false;
    life.scene.add(this.things);
  }

  /** Take the rope: from now it comes after you. */
  take(): void {
    this.held = true;
    this.goal = null;
    this.trail = [this.feet()];
    this.lamb.visible = true;
    this.lamb.rotation.set(0, this.lamb.rotation.y, 0, 'XYZ');
    this.update(0);
  }

  /** Let go of the rope; it stays where it stands. */
  release(): void {
    this.held = false;
    this.things.visible = false;
    this.gait?.set(0);
    this.goal?.done();
    this.goal = null;
  }

  /** Let go, and it walks the last steps to (x, z) by itself and stands facing `yaw` (radians). */
  sendTo(x: number, z: number, yaw: number): Promise<void> {
    this.release();
    return new Promise((done) => (this.goal = { at: new Vector3(x, 0, z), yaw, done }));
  }

  private feet(): Vector3 {
    const e = this.life.eye;
    return e.setY(e.y - 3.35);
  }

  /** Move it toward a point; true when it is there. */
  private step(to: Vector3, pace: number, dt: number): boolean {
    const p = this.lamb.position;
    const dx = to.x - p.x;
    const dz = to.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.02) return true;
    const s = Math.min(d, pace * dt);
    p.x += (dx / d) * s;
    p.z += (dz / d) * s;
    this.turn(Math.atan2(-dz, dx), dt);
    return s >= d;
  }

  private turn(yaw: number, dt: number): number {
    const a = yaw - this.lamb.rotation.y;
    const off = Math.atan2(Math.sin(a), Math.cos(a));
    this.lamb.rotation.y += off * Math.min(1, dt * 7);
    return Math.abs(off);
  }

  /** Every frame, after the player has moved. */
  update(dt: number): void {
    if (!this.held && !this.goal) return;
    const p = this.lamb.position;
    const was = p.clone();
    if (this.goal) {
      if (this.step(this.goal.at, 2.4, dt) && this.turn(this.goal.yaw, dt) < 0.05) {
        const { done } = this.goal;
        this.goal = null;
        done();
      }
    } else this.follow(dt);
    const y = this.ground(p.x, p.z);
    // (the ground under a doorway or a floor above can be another one: only a step up or down)
    if (!Number.isNaN(y) && (this.goal || Math.abs(y - this.feet().y) < 3)) p.y = y;
    this.gait?.set(dt > 0 ? Math.min(6, Math.hypot(p.x - was.x, p.z - was.z) / dt) : 0);
    if (this.held) this.drawRope(dt);
  }

  private follow(dt: number): void {
    const me = this.feet();
    const last = this.trail[this.trail.length - 1];
    const gap = Math.hypot(me.x - last.x, me.z - last.z);
    if (gap > 8) {
      // you were taken to a new place: it stands there behind you
      const g = this.life.gaze;
      const n = Math.hypot(g.x, g.z) || 1;
      this.trail = [me];
      this.lamb.position.set(me.x - (g.x / n) * LambOnRope.LENGTH, me.y, me.z - (g.z / n) * LambOnRope.LENGTH);
      this.lamb.rotation.y = Math.atan2(-g.z, g.x);
      return;
    }
    if (gap > 0.3) this.trail.push(me);
    // how much rope is out, along the way you went
    let out = Math.hypot(me.x - last.x, me.z - last.z);
    let from = this.lamb.position;
    for (const t of this.trail) {
      out += Math.hypot(t.x - from.x, t.z - from.z);
      from = t;
    }
    let go = Math.min(out - LambOnRope.LENGTH, dt * Math.max(2.5, (out - LambOnRope.LENGTH) * 6));
    while (go > 1e-4) {
      const to = this.trail[0] ?? me;
      const d = Math.hypot(to.x - this.lamb.position.x, to.z - this.lamb.position.z);
      this.step(to, Math.min(go, d) / Math.max(dt, 1e-3), dt);
      go -= d;
      if (go > -1e-4 && this.trail.length > 1) this.trail.shift();
      else break;
    }
  }

  /** From your right hand, sagging a little, to the loop round its neck. */
  private drawRope(dt: number): void {
    this.things.visible = true;
    const up = new Vector3(0, 1, 0);
    const g = this.life.gaze;
    if (Math.hypot(g.x, g.z) > 0.05) {
      const t = Math.atan2(-g.x, -g.z) - this.yaw;
      this.yaw += Math.atan2(Math.sin(t), Math.cos(t)) * (dt ? 1 - Math.exp(-dt * 14) : 1);
    }
    this.lamb.updateMatrixWorld(true);
    const { at, dir } = this.pose.neck();
    this.loop.position.copy(at);
    this.loop.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), dir);
    // your fist, low at your right side: the rope goes back from it, and its loose end hangs before it
    const turned = (x: number, y: number, z: number) => new Vector3(x, y, z).applyAxisAngle(up, this.yaw);
    const fist = turned(0.5, -1.42, -0.62).add(this.life.eye);
    fistAt(this.hand, 1, fist, turned(-0.25, 0.35, -1), turned(-0.1, -0.75, -0.7));
    // it is tied at the side of the neck, on the side you are, and comes past the head, not through it
    const flat = dir.clone().setY(0).normalize();
    const beside = new Vector3().crossVectors(flat, up).normalize();
    const lean = fist.clone().sub(at).setY(0).normalize().dot(beside);
    if (Math.abs(lean) > 0.25) this.knot = lean > 0 ? 1 : -1;
    this.knotAt += (this.knot - this.knotAt) * (dt ? 1 - Math.exp(-dt * 6) : 1);
    const round = new Vector3().addScaledVector(beside, this.knotAt).addScaledVector(up, 0.5 * (1 - Math.abs(this.knotAt)) - 0.1).normalize();
    const end = at.clone().addScaledVector(round, 0.25);
    const past = at.clone().addScaledVector(round, 0.44).addScaledVector(flat, 0.5);
    const behind = Math.abs(Math.atan2(Math.sin(Math.atan2(-(end.x - fist.x), -(end.z - fist.z)) - this.yaw), Math.cos(Math.atan2(-(end.x - fist.x), -(end.z - fist.z)) - this.yaw))) > 1.6;
    const side = turned(0.66, -1.55, 0).add(this.life.eye);
    const mid = past.clone().add(behind ? side : fist).multiplyScalar(0.5);
    mid.y -= 0.12;
    const loose = turned(-0.05, -0.34, -0.12).add(fist);
    const pts = behind ? [loose, fist, side, mid, past, end] : [loose, fist, mid, past, end];
    this.rope.geometry.dispose();
    this.rope.geometry = new TubeGeometry(new CatmullRomCurve3(pts, false, 'centripetal'), 40, 0.022, 6);
  }
}
