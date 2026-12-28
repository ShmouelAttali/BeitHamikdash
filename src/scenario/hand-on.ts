import { Group, Vector3 } from 'three';
import type { Person } from '../world/people';
import { fistAt, ownHand, palmAt, type OwnHand } from './hands';
import type { SeferTorah } from './sefer-torah';

/**
 * The Sefer Torah going from hand to hand (Yoma 7:1). It is wrapped in its cloth, and held upright by
 * its two sides. The one who gives holds it out; the one who takes puts his hands on it, higher up, and
 * for a moment both hold it; only then the giver lets go. All in amot.
 */
const AHEAD = 0.62; // before the chest of him who holds it
const HIGH = 2.4;
const OUT = 0.34; // half the wrapped scroll's width
const LOW_GRIP = -0.18;
const HIGH_GRIP = 0.2;
/** How far apart two who hand it on stand. */
export const APART = 1.85;

const ease = (k: number) => k * k * (3 - 2 * k);
const way = (yaw: number, ahead: number, right: number) => new Vector3(Math.cos(yaw) * ahead + Math.sin(yaw) * right, 0, -Math.sin(yaw) * ahead + Math.cos(yaw) * right);

interface Hold {
  p: Person;
  grip: number;
  on: boolean;
}

export class ScrollPass {
  private holds: Hold[] = [];
  /** Who has it, who is taking it, and how far it is between them (0..1). */
  private from: Person;
  private to: (() => Vector3) | null = null;
  private k = 0;
  /** It is in the player's hands: here only the hands still on it are kept there. */
  private free = false;

  constructor(readonly torah: SeferTorah, first: Person, private sleep: (ms: number) => Promise<void>) {
    this.from = first;
    first.holdBoth(true, 0);
    this.grip(first, LOW_GRIP);
  }

  /** Each frame, before the people are drawn. */
  update(): void {
    const { root } = this.torah;
    if (!this.free) {
      root.position.copy(this.before(this.from));
      if (this.to) root.position.lerp(this.to(), this.k);
      root.rotation.set(0, this.from.root.rotation.y - Math.PI / 2, 0);
    }
    root.updateWorldMatrix(true, false);
    const middle = root.getWorldPosition(new Vector3());
    for (const h of this.holds) {
      if (!h.on) continue;
      const yaw = h.p.root.rotation.y;
      for (const side of [-1, 1] as const) {
        h.p.put(side, {
          at: way(yaw, 0, side * OUT).add(middle).setY(middle.y + h.grip),
          fingers: way(yaw, 0.92, -side * 0.3).setY(0.12).normalize(),
          palm: way(yaw, 0, -side),
          pose: 'relaxed',
        });
      }
    }
  }

  private before(p: Person): Vector3 {
    return way(p.root.rotation.y, AHEAD, 0).add(p.root.position).setY(p.root.position.y + HIGH);
  }

  private grip(p: Person, grip: number): Hold {
    const h = { p, grip, on: true };
    this.holds.push(h);
    return h;
  }

  private letGo(p: Person): void {
    this.holds = this.holds.filter((h) => h.p !== p);
    p.put(1, null);
    p.put(-1, null);
    p.holdBoth(false);
  }

  private async over(ms: number, f: (k: number) => void): Promise<void> {
    const t0 = performance.now();
    for (;;) {
      const k = Math.min(1, (performance.now() - t0) / ms);
      f(ease(k));
      if (k >= 1) return;
      await this.sleep(16);
    }
  }

  /** He turns round where he stands, to face (x, z). */
  async turn(p: Person, x: number, z: number, ms = 900): Promise<void> {
    const a = (p.root.rotation.y * 180) / Math.PI;
    const b = (Math.atan2(-(z - p.root.position.z), x - p.root.position.x) * 180) / Math.PI;
    const by = ((((b - a) % 360) + 540) % 360) - 180;
    if (Math.abs(by) < 1) return;
    await this.over(ms, (k) => p.face(a + by * k));
  }

  /** From his hands into those of `taker`, who stands facing him. */
  async pass(taker: Person): Promise<void> {
    const giver = this.from;
    const eyes = (p: Person) => p.root.position.clone().setY(p.root.position.y + 3.25);
    giver.lookAt = eyes(taker);
    taker.lookAt = eyes(giver);
    await this.sleep(450);
    this.to = () => this.before(taker);
    taker.holdBoth(true, 0.6);
    const hold = this.grip(taker, HIGH_GRIP);
    await this.over(850, (k) => (this.k = k * 0.5));
    // both look at what is in their hands, and both hold it
    giver.lookAt = taker.lookAt = this.torah.root.position.clone();
    await this.sleep(550);
    this.letGo(giver);
    await this.over(800, (k) => (this.k = 0.5 + k * 0.5));
    this.from = taker;
    this.to = null;
    this.k = 0;
    giver.lookAt = eyes(taker);
    await this.over(350, (k) => (hold.grip = HIGH_GRIP + (LOW_GRIP - HIGH_GRIP) * k));
    taker.lookAt = null;
  }

  /** He who has it holds it out to where `to` says. */
  async offer(to: () => Vector3): Promise<void> {
    this.to = to;
    await this.over(800, (k) => (this.k = k * 0.45));
  }

  /** Into the player's hands: from now on it is where they are; the giver holds it with them until `done`. */
  taken(): { done(): void } {
    this.free = true;
    return { done: () => this.letGo(this.from) };
  }

  end(): void {
    for (const h of [...this.holds]) this.letGo(h.p);
  }
}

/** The scroll in your own two hands: first round its sides, in its cloth; then by the handles of its atzei chaim. */
export class InYourHands {
  readonly root = new Group();
  private hands: [OwnHand, OwnHand] = [ownHand(-1, 'relaxed'), ownHand(1, 'relaxed')];
  /** 0: round the sides; 1: at the handles. */
  down = 0;

  constructor(private torah: SeferTorah) {
    this.root.add(torah.root, ...this.hands);
    torah.root.position.set(0, 0, 0);
    torah.root.rotation.set(0, 0, 0);
    this.lay();
  }

  lay(): void {
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
    for (const h of this.hands) {
      const s = h.side;
      h.pose = this.down < 0.5 ? 'relaxed' : 'grip';
      palmAt(h, v(s * OUT, HIGH_GRIP - 0.1, 0.02), v(-s * 0.3, 0.2, -0.92), v(-s, 0, 0));
      const at = h.position.clone();
      const turn = h.quaternion.clone();
      fistAt(h, s, v(s * this.torah.apart, -this.torah.handle, 0), v(0, 1, 0), v(-s * 0.35, 0, -0.93));
      h.position.lerp(at, 1 - this.down);
      h.quaternion.slerp(turn, 1 - this.down);
    }
  }
}
