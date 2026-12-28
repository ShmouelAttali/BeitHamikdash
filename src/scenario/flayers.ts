import { Group, Vector3, type Object3D } from 'three';
import type { Experience } from '../engine/experience';
import type { Person } from '../world/people';
import { holdBowl, letGo } from './blood-row';
import { flayTo } from './flayed';
import { fistPlace } from './hands';
import type { Helpers } from './helpers';
import { LambPose } from './lamb-hold';
import { bundleModel, jugModel } from './models';
import { sprinkleSalt } from './salt';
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
 * And then others carry the parts up to the lower half of the kevesh, on its west side, lay them there and salt
 * them; and one brings the wine (Tamid 4:3). So that he who puts them on the fire finds them there.
 */
export interface Onward {
  /** From the table to the foot of the kevesh. */
  way: { x: number; z: number }[];
  /** Where the parts lie, how the kevesh slopes, and where the jug stands. */
  lay: Vector3;
  slope: number;
  wine: Vector3;
  /** Where they stand afterwards. */
  stand: { x: number; z: number };
  /** They have taken them up from the table. */
  offTable: () => void;
  onKevesh: () => void;
}
/** Which of the parts (bundleModel(5)) each of the four carries. */
const LOADS = [[0, 1], [2], [3], [4, 5]];
/** Amot a second: quick, as Kohanim are. */
const BEARERS = 6;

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
  private waiting: Person[] = [];
  /** Done, and standing by until the next time. */
  private rest: Person[] = [];
  private stage = 0;
  private done: () => void = () => undefined;
  private carry = new Vector3();
  private readonly hook: Vector3;
  private walk: Promise<unknown> | null = null;
  private there = false;
  private onward: Onward | null = null;
  /** Those who carry the parts on, each with what he carries and where it will lie. */
  private bearers: { p: Person; load: Group; to: Vector3; at: number; laid: number; from: Vector3 | null }[] = [];
  private salting = false;

  /** `hook`: the point of an iron hook, on the south side of a pillar; `table`: the middle of the marble table's top. */
  constructor(private life: Experience, private helpers: Helpers, private props: Object3D, private ground: (x: number, z: number) => number, hook: Vector3, private table: Vector3) {
    this.hook = hook.clone().add(new Vector3(0, 0, 0.12));
    this.knife.traverse((o) => (o.userData.collision = 'none'));
  }

  /** They take the animal that lies at `from`; `onTable` when its parts lie on the table. */
  start(kind: 'lamb' | 'ayil', from: Vector3, onTable: () => void, onward: Onward | null = null): void {
    this.finish();
    this.sendAway();
    this.onward = onward;
    this.salting = false;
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
    if (onward) {
      // two more wait by the table, and one by the way with the wine
      const { x, z } = this.table;
      const more = [[x - 2.4, z - 1.2], [x + 2.4, z - 1.2], [onward.way[onward.way.length - 1].x + 6, onward.way[onward.way.length - 1].z + 2]];
      this.waiting = more.map(([px, pz], i) => {
        const p = this.helpers.kohen(px, pz, 0, 644 + i, true);
        p.faceTowards(i < 2 ? this.hook.x : onward.lay.x, i < 2 ? this.hook.z : onward.lay.z);
        p.looksAtYou = false;
        return p;
      });
    }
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
      const k = this.t / (this.onward ? 6 : 7.5);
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
    if (this.stage === 3) {
      if (this.t > 1.8) this.takeUp();
      return;
    }
    if (this.stage === 4) return this.bear(dt);
    this.men.forEach((p, i) => {
      const y = p.root.rotation.y;
      const at = p.root.position.clone().add(new Vector3(Math.cos(y) * 0.95, 1.95, -Math.sin(y) * 0.95));
      this.bundles[i].position.copy(at);
      this.bundles[i].rotation.y = y;
      holdBowl(p, at);
    });
    if (!this.there) return;
    if (this.onward) this.pickUp();
    else this.finish();
  }

  /** The parts lay on the table a moment; now they take them up, each his part. */
  private pickUp(): void {
    this.stage = 3;
    this.t = 0;
    for (const g of this.bundles) g.removeFromParent();
    this.bundles = [];
    this.knife.removeFromParent();
    this.men.forEach((p) => letGo(p));
    this.done();
  }
  private takeUp(): void {
    const o = this.onward!;
    this.stage = 4;
    this.t = 0;
    o.offTable();
    const slope = new Vector3(1, 0, 0);
    const all = bundleModel(5);
    const parts = [...all.children];
    const people = [this.men[0], this.waiting[1], this.men[1], this.waiting[0]];
    this.bearers = LOADS.map((of, i) => {
      const load = new Group();
      const mid = of.reduce((a, k) => a.add(parts[k].position), new Vector3()).divideScalar(of.length);
      for (const k of of) {
        parts[k].position.sub(mid);
        load.add(parts[k]);
      }
      return { p: people[i], load, to: mid.applyAxisAngle(slope, o.slope).add(o.lay), at: -1, laid: 0, from: null };
    });
    const jug = jugModel();
    jug.scale.setScalar(0.7);
    const wine = new Group().add(jug);
    this.bearers.push({ p: this.waiting[2], load: wine, to: o.wine.clone(), at: o.way.length - 1, laid: 0, from: null });
    this.men = [];
    this.waiting = [];
    for (const b of this.bearers) {
      b.p.speed = BEARERS;
      b.load.traverse((x) => (x.userData.collision = 'none'));
      this.life.scene.add(b.load);
    }
  }
  private bear(dt: number): void {
    const o = this.onward!;
    this.bearers.forEach((b, i) => {
      const wine = i === 4;
      const yaw = b.p.root.rotation.y;
      const ahead = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const before = b.p.root.position.clone().addScaledVector(ahead, 0.8).add(new Vector3(0, 1.95, 0));
      if (b.from) {
        // he bends and lays it down
        b.laid += dt / 1.1;
        const k = smooth(b.laid);
        b.load.position.lerpVectors(b.from, b.to, k);
        b.load.rotation.set(wine ? 0 : o.slope * k, (Math.PI / 2) * (wine ? 1 - k : 0), 0);
        if (b.laid < 1) holdBowl(b.p, b.load.position, k);
        else if (b.at !== 99) {
          b.at = 99;
          letGo(b.p);
        }
        return;
      }
      b.load.position.copy(before);
      b.load.rotation.y = yaw - Math.PI / 2;
      holdBowl(b.p, before);
      // one after the other, not in one crowd; the one with the wine last
      if (b.at === -1 && this.t > i * 0.9) this.walkOn(b, i);
      if (wine && b.at === o.way.length - 1 && this.bearers[3].at >= b.at) this.walkOn(b, i);
    });
    if (this.salting || this.bearers.some((b) => b.laid < 1.2)) return;
    this.salting = true;
    const at = o.lay.clone().add(new Vector3(0, 1.3, 0));
    const salter = this.bearers[1].p;
    void sprinkleSalt(this.life, () => new Vector3(o.lay.x, o.lay.y + 0.5, o.lay.z), { spread: 1, height: 1.1, ms: 1900 }).then(() => {
      if (this.busy && this.stage === 4) this.finish();
    });
    salter.put(1, { at: at.setX(o.lay.x + 0.15), fingers: new Vector3(0, -0.4, -1), palm: new Vector3(0, -1, 0), pose: 'relaxed' });
  }
  private walkOn(b: Flayers['bearers'][number], i: number): void {
    const o = this.onward!;
    const n = ++b.at;
    const to = n < o.way.length ? o.way[n] : { x: b.to.x + (i === 4 ? 0.3 : 0), z: b.to.z + 0.95 };
    void b.p.walkTo(to.x, to.z).then(() => {
      if (!this.bearers.includes(b) || b.at !== n) return;
      if (n < o.way.length) return this.walkOn(b, i);
      b.p.face(90);
      b.from = b.load.position.clone();
    });
  }
  private sendAway(): void {
    for (const p of this.rest) p.remove();
    this.rest = [];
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
    const { onward, stage } = this;
    this.onward = null;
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
    for (const p of this.waiting) p.remove();
    this.waiting = [];
    const bore = this.bearers;
    this.bearers = [];
    for (const b of bore) b.load.removeFromParent();
    if (stage < 3) this.done();
    if (!onward) return;
    // they go down again and stand by the kevesh
    bore.forEach((b, i) => {
      letGo(b.p);
      this.rest.push(b.p);
      const foot = onward.way[onward.way.length - 1];
      const to = { x: onward.stand.x, z: onward.stand.z + i * 1.5 };
      if (stage < 4 || !this.salted(b)) return void b.p.place(to.x, this.ground(to.x, to.z), to.z, 180);
      void b.p.walkTo(foot.x + i * 0.4, foot.z).then(() => b.p.walkTo(to.x, to.z)).then(() => b.p.face(180));
    });
    onward.onKevesh();
  }
  private salted(b: { laid: number }): boolean {
    return b.laid >= 1;
  }

  /** The day begins again: gone, with nothing on the table. */
  cancel(): void {
    this.done = () => undefined;
    this.onward = null;
    this.finish();
    this.sendAway();
  }
}
