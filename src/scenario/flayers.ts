import { Group, Vector3, type Object3D } from 'three';
import type { Experience } from '../engine/experience';
import type { Person } from '../world/people';
import { holdBowl, letGo } from './blood-row';
import { flayTo } from './flayed';
import { fistPlace } from './hands';
import type { Helpers } from './helpers';
import { LambPose } from './lamb-hold';
import { bundleModel } from './models';
import { knifeModel } from './shechita';
import { Beast } from './yom-kippur';

const UP = new Vector3(0, 1, 0);
const smooth = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

/** Hang an animal head down by its hocks, "he makes a hole at its hock and hangs it by it" (Tamid 4:2), just under `at`. */
export function hangByHocks(b: Beast, pose: LambPose, at: Vector3, yaw: number): void {
  b.place(at.x, at.z, yaw);
  pose.hang();
  b.root.rotateZ(-Math.PI / 2);
  b.root.updateMatrixWorld(true);
  const [l, r] = pose.hocks();
  b.root.position.add(at.clone().addScaledVector(l.clone().add(r), -0.5)).y -= 0.16;
  b.root.updateMatrixWorld(true);
}

/**
 * After the blood is thrown other Kohanim take the animal, hang it on one of the hooks of Beit
 * HaMitbachayim, flay it there and cut it up, and lay the parts on the marble tables (Tamid 4:2–3; Middot
 * 3:5). It goes on by itself in the world, while you do something else or come to see.
 * ASSUMPTION: that two of them do it, and how long it takes.
 */
export class Flayers {
  /** They are at it now. */
  busy = false;
  private t = 0;
  private men: Person[] = [];
  private beasts = new Map<'lamb' | 'ayil', { b: Beast; pose: LambPose }>();
  private now: { b: Beast; pose: LambPose } | null = null;
  private knife = knifeModel();
  private bundles: Group[] = [];
  private stage = 0;
  private done: () => void = () => undefined;
  private carry = new Vector3();
  private readonly hook: Vector3;
  private walk: Promise<unknown> | null = null;
  private there = false;

  /** `hook`: the point of an iron hook, on the south side of a pillar; `table`: the middle of the marble table's top. */
  constructor(private life: Experience, private helpers: Helpers, private props: Object3D, private ground: (x: number, z: number) => number, hook: Vector3, private table: Vector3) {
    this.hook = hook.clone().add(new Vector3(0, 0, 0.12));
    this.knife.traverse((o) => (o.userData.collision = 'none'));
  }

  /** They take the animal that lies at `from`; `onTable` when its parts lie on the table. */
  start(kind: 'lamb' | 'ayil', from: Vector3, onTable: () => void): void {
    this.finish();
    let own = this.beasts.get(kind);
    if (!own) {
      const b = new Beast(kind, this.ground);
      this.props.add(b.root);
      this.beasts.set(kind, (own = { b, pose: new LambPose(b.root.children[0]) }));
    }
    this.now = own;
    own.pose.rest();
    flayTo(own.b.root, 0);
    this.busy = true;
    this.t = 0;
    this.stage = 0;
    this.done = onTable;
    const way = new Vector3(this.hook.x, 0, this.hook.z + 1.2).sub(from).setY(0);
    if (way.lengthSq() < 0.01) way.set(0, 0, -1);
    way.normalize();
    this.men = [0, 1].map((i) => {
      const s = i ? -1 : 1;
      const p = this.helpers.kohen(from.x + way.x * s * 1.15, from.z + way.z * s * 1.15, 0, 640 + i, true);
      p.root.rotation.y = Math.atan2(-way.z, way.x);
      p.looksAtYou = false;
      p.speed = 4;
      return p;
    });
    // one behind the other, the animal between them
    this.there = false;
    const end = new Vector3(this.hook.x, 0, this.hook.z + 1.2);
    void Promise.all(this.men.map((p, i) => p.walkTo(end.x + way.x * (i ? -1.15 : 1.15), end.z + way.z * (i ? -1.15 : 1.15)))).then(() => (this.there = true));
    this.carry.copy(from);
    this.update(0);
  }

  update(dt: number): void {
    if (!this.busy || !this.now) return;
    const { b, pose } = this.now;
    const [a, z] = this.men;
    this.t += dt;
    if (this.stage === 0) {
      // borne between them, on their hands
      this.carry.addVectors(a.root.position, z.root.position).multiplyScalar(0.5);
      const up = smooth(this.t / 0.9);
      const way = a.root.position.clone().sub(z.root.position);
      b.root.visible = true;
      b.root.rotation.set(0, Math.atan2(-way.z, way.x), 0, 'XYZ');
      pose.fold(0.8);
      b.root.position.copy(this.carry).setY(this.carry.y + 0.1 + up * 1.35);
      for (const p of this.men) {
        const to = this.carry.clone().sub(p.root.position).setY(0).normalize();
        const right = new Vector3().crossVectors(new Vector3(Math.cos(p.root.rotation.y), 0, -Math.sin(p.root.rotation.y)), UP);
        for (const s of [1, -1] as const) p.put(s, { at: this.carry.clone().addScaledVector(to, -0.42).addScaledVector(right, 0.17 * s).setY(b.root.position.y + 0.42), fingers: to, palm: UP, pose: 'open' });
      }
      if (this.there) this.next();
      return;
    }
    if (this.stage === 1) {
      // hung on the hook, and flayed from above down
      const k = this.t / 7.5;
      hangByHocks(b, pose, this.hook, 90);
      const at = [new Vector3(this.hook.x + 1.05, 0, this.hook.z + 0.35), new Vector3(this.hook.x - 1.05, 0, this.hook.z + 0.35)];
      this.men.forEach((p, i) => {
        const y = p.root.position.y;
        p.root.position.lerp(at[i].setY(y), 1 - Math.exp(-dt * 5));
        const to = this.hook.clone().sub(p.root.position);
        p.root.rotation.y = Math.atan2(-to.z, to.x);
      });
      const f = smooth((k - 0.12) / 0.8);
      flayTo(b.root, Math.max(0.001, f));
      const floor = this.men[0].root.position.y;
      const line = Math.max(floor + 1.5, this.hook.y + 0.2 - f * 2.1);
      const hand = Math.min(line, floor + 3.7);
      const saw = Math.sin(this.t * 7) * 0.05;
      const blade = new Vector3(-0.8, 0.3, -0.35).normalize();
      this.knife.visible = true;
      this.knife.position.set(this.hook.x + 0.52, hand + saw, this.hook.z + 0.18);
      this.knife.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), blade);
      a.put(1, fistPlace(1, this.knife.position, blade, new Vector3(-1, -0.3, 0)));
      a.put(-1, { at: new Vector3(this.hook.x + 0.24, hand - 0.12, this.hook.z + 0.12), fingers: new Vector3(-1, 0, 0.2), palm: new Vector3(0, 0, -1), pose: 'open' });
      for (const s of [1, -1] as const) z.put(s, { at: new Vector3(this.hook.x - 0.24, hand - 0.1 - (s > 0 ? 0.3 : 0), this.hook.z + 0.05 + s * 0.12), fingers: new Vector3(1, -0.2, 0), palm: new Vector3(0, 0, -s), pose: 'relaxed' });
      if (k >= 1) {
        // cut up: each takes his part of it to the table
        b.hide();
        pose.rest();
        flayTo(b.root, 0);
        this.knife.visible = false;
        this.men.forEach((p) => letGo(p));
        this.bundles.forEach((g) => (g.visible = true));
        this.there = false;
        this.walk = Promise.all(this.men.map((p, i) => p.walkTo(this.table.x + (i ? -1.1 : 1.1), this.table.z - 1.9)));
        const walk = this.walk;
        void walk.then(() => (this.there = this.walk === walk));
        this.next();
      }
      return;
    }
    this.men.forEach((p, i) => {
      const y = p.root.rotation.y;
      const at = p.root.position.clone().add(new Vector3(Math.cos(y) * 0.95, 1.95, -Math.sin(y) * 0.95));
      this.bundles[i].position.copy(at);
      this.bundles[i].rotation.y = y;
      holdBowl(p, at);
    });
    if (this.there) this.finish();
  }

  private next(): void {
    this.stage++;
    this.t = 0;
    if (this.stage !== 1) return;
    this.life.scene.add(this.knife);
    this.bundles = this.men.map(() => {
      const g = bundleModel(1);
      g.visible = false;
      g.traverse((o) => (o.userData.collision = 'none'));
      this.life.scene.add(g);
      return g;
    });
  }

  /** The parts lie on the table, and they go. (Also at once, when they are needed or the step is skipped.) */
  finish(): void {
    if (!this.busy) return;
    this.busy = false;
    this.now?.pose.rest();
    if (this.now) flayTo(this.now.b.root, 0);
    this.now?.b.hide();
    this.now = null;
    this.walk = null;
    this.knife.removeFromParent();
    for (const g of this.bundles) g.removeFromParent();
    this.bundles = [];
    for (const p of this.men) p.remove();
    this.men = [];
    this.done();
  }

  /** The day begins again: gone, with nothing on the table. */
  cancel(): void {
    this.done = () => undefined;
    this.finish();
  }
}
