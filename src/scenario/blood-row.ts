import { Vector3, type Object3D } from 'three';
import type { Experience } from '../engine/experience';
import type { Person } from '../world/people';
import { liquid } from './blood';
import { fistPlace } from './hands';
import { knifeModel, layOnSide } from './shechita';
import type { Beast } from './yom-kippur';

/**
 * Erev Pesach in the Azara: a row of Kohanim who pass the mizrakim from one to another, "he receives the
 * full one and gives back the empty one", up to the one by the Mizbeach, who pours (Pesachim 5:6); and the
 * others who slaughter their Pesach round about, a Kohen receiving the blood of each.
 */

const UP = new Vector3(0, 1, 0);
const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = (k: number) => Math.max(0, Math.min(1, k));
const aheadOf = (p: Person) => new Vector3(Math.cos(p.root.rotation.y), 0, -Math.sin(p.root.rotation.y));

/** How far a man comes down when he kneels (his robe is spread on the floor, so only its upper part is seen). */
export const KNEEL = 1.3;

/** Both his hands round a bowl whose bottom is at `at`; `bend` (0..1): how far he stoops to it. */
export function holdBowl(p: Person, at: Vector3, bend = 0): void {
  const ahead = aheadOf(p);
  const right = new Vector3().crossVectors(ahead, UP);
  const lean = 0.75 * bend;
  p.gesture([['Spine', lean / 3], ['Spine01', lean / 3], ['Spine02', lean / 3]]);
  for (const s of [1, -1] as const) {
    p.put(s, {
      at: at.clone().addScaledVector(right, 0.2 * s).addScaledVector(ahead, -0.04).addScaledVector(UP, 0.07),
      fingers: ahead.clone().addScaledVector(right, -0.4 * s).addScaledVector(UP, -0.4 * bend),
      palm: right.clone().multiplyScalar(-s).addScaledVector(UP, 0.45),
      pose: 'open',
    });
  }
}
export function letGo(p: Person): void {
  p.put(1, null);
  p.put(-1, null);
  p.gesture(null);
}

/** One man's half of a round: from one neighbour to the other (s). */
const HALF = 1.35;
export const ROW_GAP = 1.5;

export interface RowOptions {
  life: Experience;
  /** The one by the Mizbeach first; the last one receives from those who slaughter. All in a line to the north. */
  people: Person[];
  bowls: Object3D[];
  /** Where the first pours. */
  pour: Vector3;
  onPour: () => void;
}

export class BloodRow {
  /** They pass from hand to hand now; else they stand holding their empty mizrakim. */
  private going = false;
  /** The last of them goes on receiving: the row doesn't end after one full mizrak. */
  auto = false;
  /** Someone in the row does something else now (receives at the shechita). */
  away: Person | null = null;
  private t = 0;
  private half = -1;
  private poured = false;
  private readonly home: Vector3[];
  private at: Vector3[];

  constructor(private o: RowOptions) {
    this.home = o.people.map((p) => p.root.position.clone());
    this.at = o.people.map((_, i) => this.rest(i));
    o.people.forEach((p) => {
      p.looksAtYou = false;
      p.play('Idle_Loop', 0);
    });
    o.bowls.forEach((b) => o.life.scene.add(b));
  }

  private rest(i: number): Vector3 {
    return this.home[i].clone().add(new Vector3(0.85, 2.05, 0));
  }
  private blood(i: number): Object3D {
    return this.o.bowls[i].getObjectByName('blood')!;
  }

  /** The full mizrak that is on its way, or null when none is. */
  full(): Object3D | null {
    return this.o.bowls.find((b) => b.getObjectByName('blood')!.visible) ?? null;
  }

  start(): void {
    this.going = true;
    this.t = 0;
    this.half = 0;
  }
  /** As if they have been at it for a while: every other mizrak is full already. */
  startFull(): void {
    this.auto = true;
    this.start();
    this.o.people.forEach((_, i) => (this.blood(i).visible = this.forward(i)));
  }

  /** Is he taking a full one toward the Mizbeach in this half (else bringing an empty one back)? */
  private forward(i: number): boolean {
    return (this.half + i + this.o.people.length - 1) % 2 === 0;
  }

  update(dt: number): void {
    const { people, bowls, pour, life } = this.o;
    const n = people.length - 1;
    if (this.going) {
      this.t += dt;
      if (this.t >= HALF) {
        this.t -= HALF;
        // each gives to one neighbour and takes from him what he holds
        for (let i = 1; i <= n; i++) {
          if (!this.forward(i)) continue;
          [bowls[i], bowls[i - 1]] = [bowls[i - 1], bowls[i]];
          [this.at[i], this.at[i - 1]] = [this.at[i - 1], this.at[i]];
        }
        this.half++;
        if (this.forward(0)) this.poured = false;
        if (!this.auto && !this.full()) this.going = false;
      }
    }
    const f = clamp(this.t / HALF);
    people.forEach((p, i) => {
      if (p === this.away) return;
      const to = this.rest(i);
      let yaw = 0;
      let tip = 0;
      let bend = 0;
      let down = 0;
      if (this.going) {
        const fwd = this.forward(i);
        const k = ease(clamp((f - 0.12) / 0.76));
        const s = fwd ? k * 2 - 1 : 1 - k * 2; // -1: at the northern neighbour, 1: at the southern
        // the full one passes a little nearer to them than the empty one
        to.set(this.home[i].x + (fwd ? 0.98 : 0.74), this.home[i].y + 2.05 + 0.1 * (1 - s * s), this.home[i].z + s * (ROW_GAP / 2 - 0.02));
        yaw = -s * 0.5;
        if (i === 0) {
          // by the Mizbeach he turns to it, pours, and turns back
          const c = (fwd ? f : 1 + f) / 2; // over both halves
          const turn = ease(clamp(c / 0.28)) * (1 - ease(clamp((c - 0.72) / 0.28)));
          yaw = 0.5 - turn * (0.5 + Math.PI / 2);
          const a = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
          to.copy(this.home[0]).addScaledVector(a, 0.95).setY(this.home[0].y + 2.15);
          if (turn < 0.2) to.z -= 0.35 * (1 - turn / 0.2);
          tip = ease(clamp((c - 0.3) / 0.1)) * (1 - ease(clamp((c - 0.62) / 0.1)));
          if (c > 0.36 && !this.poured && this.blood(0).visible) {
            this.poured = true;
            const blood = this.blood(0);
            const from = bowls[0].position.clone().add(new Vector3(0, 0.16, 0.24));
            void liquid(life, from, pour, { color: 0x5a0709, ms: 330, arc: 0.12, width: 0.045, hold: 520, drops: 8, splash: 14, normal: new Vector3(0, 0, -1), onLand: () => this.o.onPour() });
            setTimeout(() => (blood.visible = false), 650);
          }
        }
        if (i === n && this.auto) {
          // the last one kneels to those who slaughter beside him, and comes up with a full one
          const c = (fwd ? 1 + f : f) / 2;
          down = ease(clamp((c - 0.12) / 0.25)) * (1 - ease(clamp((c - 0.62) / 0.25)));
          yaw = yaw * (1 - down) + down * 0.6;
          bend = down;
          const a = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
          to.lerp(this.home[i].clone().addScaledVector(a, 1.15).setY(this.home[i].y + 0.3), down);
          if (fwd && f > 0.05) this.blood(i).visible = true;
        }
      }
      const q = 1 - Math.exp(-dt * 12);
      this.at[i].lerp(to, q);
      p.root.position.set(this.home[i].x, this.home[i].y - KNEEL * down, this.home[i].z);
      p.root.rotation.y += (yaw - p.root.rotation.y) * (1 - Math.exp(-dt * 7));
      const b = bowls[i];
      b.position.copy(this.at[i]);
      b.rotation.set(tip * 1.25, 0, 0);
      holdBowl(p, b.position, bend);
    });
  }

  /** His place in the row, and his mizrak. */
  place(i: number): Vector3 {
    return this.home[i].clone();
  }
  bowl(i: number): Object3D {
    return this.o.bowls[i];
  }
  giveBowl(i: number, b: Object3D): void {
    this.o.bowls[i].removeFromParent();
    this.o.bowls[i] = b;
    this.at[i].copy(b.position);
  }

  remove(): void {
    for (const b of this.o.bowls) b.removeFromParent();
  }
}

export interface StationPlace {
  x: number;
  z: number;
  /** Which way the animal's head is, degrees (0 east, 90 north). */
  yaw: number;
}

/** Someone else slaughtering his Pesach: he kneels at its neck, and a Kohen kneels at its head and receives. */
export class Station {
  private t = 0;
  private knife = knifeModel();
  private neck = new Vector3();
  private side = new Vector3();
  private bowlLow = new Vector3();
  private kohenAt = new Vector3();
  private filled = false;

  /** He slaughters `after` seconds from now. */
  constructor(private life: Experience, private lamb: Beast, private man: Person, private kohen: Person, private bowl: Object3D, at: StationPlace, private floor: number, private after: number) {
    const a = (at.yaw * Math.PI) / 180;
    const head = new Vector3(Math.cos(a), 0, -Math.sin(a));
    lamb.place(at.x, at.z, at.yaw);
    layOnSide(lamb.root, floor); // its legs to its own +Z
    this.side.set(Math.sin(a), 0, Math.cos(a));
    this.neck.set(at.x, floor + 0.42, at.z).addScaledVector(head, 0.62);
    lamb.root.traverse((o) => {
      if (/^neck_?0?[24]?/.test(o.name) && (o as { isBone?: boolean }).isBone) o.getWorldPosition(this.neck);
    });
    this.neck.y = Math.max(this.neck.y, floor + 0.3);
    const m = this.neck.clone().addScaledVector(this.side, 1.25);
    man.place(m.x, floor - KNEEL, m.z, 0);
    man.root.rotation.y = Math.atan2(this.side.z, -this.side.x);
    this.kohenAt.copy(this.neck).addScaledVector(head, 1.35).addScaledVector(this.side, 0.35).setY(floor);
    this.bowlLow.copy(this.neck).addScaledVector(this.side, 0.42).addScaledVector(head, 0.12).setY(floor + 0.15);
    kohen.place(this.kohenAt.x, floor - KNEEL, this.kohenAt.z, 0);
    const d = this.bowlLow.clone().sub(this.kohenAt);
    kohen.root.rotation.y = Math.atan2(-d.z, d.x);
    for (const p of [man, kohen]) {
      p.looksAtYou = false;
      p.ground = null;
      p.play('Idle_Loop', 0);
    }
    this.knife.traverse((o) => (o.userData.collision = 'none'));
    bowl.getObjectByName('blood')!.visible = false;
    life.scene.add(this.knife, bowl);
    this.update(0);
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t - this.after;
    const { man, kohen, side, neck, knife } = this;
    // the knife over the neck, forward and back once, and away
    const on = ease(clamp((t + 1.2) / 1.2)) * (1 - ease(clamp((t - 1.9) / 0.8)));
    const s = t > 0 && t < 1.8 ? 0.5 - 0.5 * Math.cos((t / 1.8) * Math.PI * 2) : 0;
    const right = new Vector3().crossVectors(side.clone().negate(), UP);
    const point = side.clone().multiplyScalar(-0.9).addScaledVector(right, -0.3).addScaledVector(UP, 0.25).normalize();
    const over = neck.clone().addScaledVector(UP, 0.2 - 0.06 * clamp(t * 2)).addScaledVector(point, -0.42 + s * 0.36);
    const off = neck.clone().addScaledVector(side, 0.62).addScaledVector(right, 0.42).addScaledVector(UP, 0.42);
    knife.position.lerpVectors(off, over, on);
    knife.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), point);
    man.gesture([['Spine', 0.24], ['Spine01', 0.24], ['Spine02', 0.24]]);
    man.put(1, fistPlace(1, knife.position.clone().addScaledVector(point, -0.03), point, new Vector3(0, -1, 0).addScaledVector(side, -0.4)), true);
    const headAt = neck.clone().addScaledVector(right, -0.3).addScaledVector(UP, 0.2);
    man.put(-1, { at: headAt, fingers: side.clone().negate().addScaledVector(UP, -0.3), palm: UP.clone().negate(), pose: 'open' }, true);
    if (t > 1 && !this.filled) {
      this.filled = true;
      void liquid(this.life, neck.clone().addScaledVector(side, 0.12), this.bowlLow.clone().addScaledVector(UP, 0.14), { color: 0x5a0709, ms: 240, arc: 0.05, width: 0.022, hold: 1500, drops: 3, splash: 4, normal: UP });
    }
    if (t > 1.8) this.bowl.getObjectByName('blood')!.visible = true;
    // the Kohen gets up with it
    const up = ease(clamp((t - 3.4) / 1.3));
    kohen.root.position.y = this.floor - KNEEL * (1 - up);
    const chest = this.kohenAt.clone().addScaledVector(aheadOf(kohen), 0.9).setY(this.floor + 2.05);
    this.bowl.position.lerpVectors(this.bowlLow, chest, up);
    holdBowl(kohen, this.bowl.position, 1 - up);
  }

  remove(): void {
    this.knife.removeFromParent();
    this.bowl.removeFromParent();
    this.lamb.hide();
  }
}
