import { Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import type { Experience } from '../engine/experience';
import type { CharacterState } from '../engine/physics/world';
import type { Person } from '../world/people';

/**
 * The two who go with the Kohen Gadol all through Yom Kippur: the segan at his right and the head of the beit
 * av at his left (Yoma 3:9; 4:1; Tamid 7:3). They walk behind you where you walked, and stand beside you when
 * you stop. Into the Heichal, and up to the roof where you immerse, they don't come: they wait where you left
 * them. For a while each can have a place of his own (`post`), or be handed over to a scene (`lend`).
 */
interface XZ {
  x: number;
  z: number;
}
const dist = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
const WALK = 4.6;
const HURRY = 7;
const BODY = { radius: 0.5, height: 3.7, maxStep: 1.2, maxDrop: 1.3 };
/** From how near a man goes to the place that waits for him, straight ahead. */
const NEAR = 15;
/** Nearer than this to your middle he doesn't come: he goes round you. */
const ROOM = 1.4;

interface Man {
  p: Person;
  /** +1: at your right, -1: at your left. */
  side: 1 | -1;
  /** How far behind you he walks, and how far along your way he has come. */
  gap: number;
  s: number;
  /** Beside the way, when you stand still. */
  off: Vector3;
  /** Where he stands beside you now. */
  by: Vector3 | null;
  post: { at: XZ; face: XZ } | null;
  /** He is on his way to his post or stands there. */
  posted: boolean;
  stuck: number;
  /** The way he goes round you now (0: not going round). */
  round: 1 | -1 | 0;
  lent: boolean;
}

export class Attendants {
  private men: Man[] = [];
  /** Where you walked (your feet), and how far along each point is. */
  private way: { at: Vector3; s: number }[] = [];
  private still = 0;
  private last = new Vector3();
  private heading = new Vector3(1, 0, 0);

  /**
   * `make`: one of the two; `closed`: places they don't follow you to; `outside`: where they wait
   * when you were taken into such a place at once.
   */
  constructor(private life: Experience, private make: (who: 'segan' | 'rosh') => Person, private closed: (feet: Vector3) => boolean, private outside: () => Vector3) {}

  get segan(): Person | null {
    return this.men[0]?.p ?? null;
  }
  get rosh(): Person | null {
    return this.men[1]?.p ?? null;
  }

  /** They are with you from now on. */
  come(): void {
    if (this.men.length) return;
    const man = (who: 'segan' | 'rosh', side: 1 | -1, gap: number): Man => {
      const p = this.make(who);
      p.looksAtYou = false;
      return { p, side, gap, s: 0, off: new Vector3(), by: null, post: null, posted: false, stuck: 0, round: 0, lent: false };
    };
    this.men = [man('segan', 1, 2.5), man('rosh', -1, 3.9)];
    this.begin(this.feet());
  }

  leave(): void {
    for (const m of this.men) m.p.remove();
    this.men = [];
    this.way = [];
  }

  /** He goes to `at` as soon as you come near it, and stands there facing `face` until the returned function is called. */
  post(p: Person | null, at: XZ, face: XZ): () => void {
    const m = this.men.find((x) => x.p === p);
    if (!m) return () => undefined;
    const post = (m.post = { at, face });
    m.stuck = 0;
    return () => {
      if (m.post !== post) return;
      m.post = null;
      if (m.posted) this.rejoin(m);
    };
  }
  /** Is he standing at the place that was given him? */
  inPlace(p: Person | null): boolean {
    const m = this.men.find((x) => x.p === p);
    return !m || (!!m.post && m.posted && dist(m.p.root.position, m.post.at) < 0.3);
  }

  /** A scene moves him from now on, until the returned function is called. */
  lend(p: Person | null): () => void {
    const m = this.men.find((x) => x.p === p);
    if (!m) return () => undefined;
    m.lent = true;
    m.p.root.visible = true;
    return () => {
      if (!m.lent) return;
      m.lent = false;
      m.post = null;
      if (this.men.includes(m)) this.rejoin(m);
    };
  }

  private feet(): Vector3 {
    return this.life.feet.clone(); // (yourself, not a camera that shows a scene from the side)
  }

  /** You were moved at once: they are beside you there already (or wait outside). */
  private begin(feet: Vector3): void {
    const at = this.closed(feet) ? this.outside() : feet;
    const f = this.life.facing;
    if (f.lengthSq() > 0.5) this.heading.copy(f);
    this.way = [{ at: at.clone(), s: 0 }];
    this.last.copy(feet);
    this.still = 1;
    for (const m of this.men) {
      if (m.lent) continue;
      m.s = 0;
      m.posted = false;
      m.off.copy(this.beside(m, at));
      const to = at.clone().add(m.off);
      m.p.place(to.x, this.floor(to, at.y) ?? at.y, to.z, 0);
      if (m.post && dist(at, m.post.at) < NEAR) {
        m.posted = true;
        m.p.place(m.post.at.x, this.floor(new Vector3(m.post.at.x, 0, m.post.at.z), at.y) ?? at.y, m.post.at.z, 0);
        m.p.faceTowards(m.post.face.x, m.post.face.z);
      } else m.p.faceTowards(feet.x, feet.z);
    }
  }

  private floor(p: XZ, near: number): number | null {
    const g = this.life.physics.groundAt(p.x, p.z, near + 0.8);
    return Number.isFinite(g) && Math.abs(g - near) < 0.9 ? g : null;
  }

  /** The place beside you for him: at his side of you and a little behind, if one can stand there. */
  private beside(m: Man, at: Vector3): Vector3 {
    const f = this.heading;
    const r = new Vector3(-f.z, 0, f.x).multiplyScalar(m.side);
    for (const [side, back] of [[2.1, 1.1], [1.6, 2.2], [2.6, -0.4], [0.9, 3]]) {
      const off = r.clone().multiplyScalar(side).addScaledVector(f, -back);
      const len = off.length();
      if (this.floor(at.clone().add(off), at.y) === null) continue;
      if (this.life.physics.wallAhead(at.clone().setY(at.y + 1.6), off.clone().divideScalar(len), len + 0.6)) continue;
      return off;
    }
    return f.clone().multiplyScalar(-1.8 - (m.side < 0 ? 1 : 0));
  }

  private end(): number {
    return this.way[this.way.length - 1].s;
  }
  private along(s: number): Vector3 {
    const w = this.way;
    if (s <= w[0].s) return w[0].at.clone();
    for (let i = w.length - 1; i > 0; i--) {
      const [a, b] = [w[i - 1], w[i]];
      if (s >= a.s) return a.at.clone().lerp(b.at, Math.min(1, (s - a.s) / (b.s - a.s || 1)));
    }
    return w[0].at.clone();
  }

  /** From where he is back to your way, at the point of it nearest to him. */
  private rejoin(m: Man): void {
    m.posted = false;
    m.stuck = 0;
    const p = m.p.root.position;
    let best = Infinity;
    for (const w of this.way) {
      const d = dist(w.at, p) + Math.abs(w.at.y - p.y) * 3;
      if (d < best) {
        best = d;
        m.s = w.s;
      }
    }
    m.off.copy(p).sub(this.along(m.s)).setY(0);
  }

  update(dt: number): void {
    if (!this.men.length || dt <= 0) return;
    const feet = this.feet();
    const closed = this.closed(feet);
    if (feet.distanceTo(this.last) > 5) this.begin(feet);
    const moved = feet.clone().sub(this.last).setY(0);
    this.last.copy(feet);
    if (moved.length() > 0.4 * dt) this.still = 0;
    else this.still += dt;
    if (!closed) {
      const end = this.way[this.way.length - 1];
      const d = feet.clone().sub(end.at);
      if (d.length() > 0.5) {
        this.way.push({ at: feet.clone(), s: end.s + d.length() });
        if (moved.lengthSq() > 1e-6) this.heading.lerp(d.setY(0).normalize(), 0.4).normalize();
        while (this.way.length > 400) this.way.shift();
      } else end.at.y = feet.y; // (you come down onto the floor a moment after you were moved)
    }
    for (const m of this.men) {
      if (m.lent) continue;
      // your eyes come right up to him as you bend down, or a scene is seen from beside him: he is not to fill the view
      m.p.root.visible = !(cinema.active && dist(this.life.eye, m.p.root.position) < (cinema.own ? 1.6 : 3.2));
      if (!m.p.isProne) this.step(m, feet, closed, dt);
    }
  }

  private step(m: Man, feet: Vector3, closed: boolean, dt: number): void {
    const p = m.p.root.position;
    if (m.post && !m.posted && dist(feet, m.post.at) < NEAR && Math.abs(feet.y - p.y) < 1.5) m.posted = true;
    if (m.post && m.posted) return this.toPost(m, dt);

    const lag = this.end() - m.gap - m.s;
    const waits = this.still > 0.7 || closed;
    const speed = Math.min(lag > 6 ? HURRY : WALK, 0.8 + lag * 3);
    if (lag > 0.05) m.s = Math.min(this.end() - m.gap, m.s + Math.max(0, speed) * dt);
    const base = this.along(m.s);
    // he stands beside you when you stop; and walks in your way again when you go on
    let want = new Vector3();
    if (waits && lag < 0.5) {
      const by = closed ? this.way[this.way.length - 1].at : feet;
      m.by ??= this.beside(m, by).add(by);
      want = m.by.clone().sub(base).setY(0);
    } else m.by = null;
    // not where you are walking now
    if (!waits && dist(feet, p) < 1.3) want = new Vector3(-this.heading.z, 0, this.heading.x).multiplyScalar(m.side * 1.7);
    const goal = base.clone().add(want);
    const d = want.sub(m.off);
    const left = d.length();
    if (left > 0.01) m.off.addScaledVector(d, Math.min(1, (WALK * 0.75 * dt) / left));
    const to = base.clone().add(m.off);
    if (dist(to, feet) < ROOM && Math.abs(to.y - feet.y) < 2.5) {
      this.round(m, p, goal, feet, dt, to);
      m.off.subVectors(to, base).setY(0);
    } else m.round = 0;
    const y = this.floor(to, base.y);
    to.y = y ?? base.y;
    const go = new Vector3().subVectors(to, p).setY(0);
    if (go.length() > 0.12 * dt + 0.002) {
      m.p.glide(to);
      m.p.faceTowards(p.x + go.x * 100, p.z + go.z * 100);
    } else m.p.faceTowards(feet.x, feet.z);
  }

  /** His way leads through you: from where he is he goes round you, by the shorter side where there is a floor. */
  private round(m: Man, p: Vector3, goal: Vector3, feet: Vector3, dt: number, to: Vector3): void {
    const now = Math.atan2(p.z - feet.z, p.x - feet.x);
    const r = Math.max(dist(p, feet), Math.min(ROOM, dist(p, feet) + WALK * dt));
    let turn = Math.atan2(goal.z - feet.z, goal.x - feet.x) - now;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.round ||= turn < 0 ? -1 : 1;
    const step = Math.min((WALK * 0.75 * dt) / ROOM, Math.abs(turn));
    const at = (way: number) => to.set(feet.x + Math.cos(now + way * step) * r, to.y, feet.z + Math.sin(now + way * step) * r);
    at(m.round);
    if (this.floor(to, feet.y) === null) at((m.round = m.round > 0 ? -1 : 1));
  }

  private toPost(m: Man, dt: number): void {
    const { at, face } = m.post!;
    const p = m.p.root.position;
    const left = dist(p, at);
    if (left < 0.05) return m.p.faceTowards(face.x, face.z);
    const go = Math.min(left, WALK * dt);
    const body: CharacterState = { position: p.clone(), vy: 0, grounded: true, surface: 'stone' };
    this.life.physics.move(body, ((at.x - p.x) / left) * go, ((at.z - p.z) / left) * go, dt, BODY);
    const to = body.position;
    m.stuck = left - dist(to, at) < go * 0.3 ? m.stuck + dt : 0;
    if (m.stuck > 1.5) to.set(at.x, this.floor(at, p.y) ?? p.y, at.z);
    m.p.glide(to);
    m.p.faceTowards(at.x, at.z);
  }
}
