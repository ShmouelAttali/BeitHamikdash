import { Box3, Group, CylinderGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import { SmokeColumn } from '../engine/fx/fire';
import type { Label } from '../engine/interact';
import { PLAIN } from '../engine/player-body';
import { lang } from '../ui/i18n';
import { avtinasRoom, OWN_HOLD, pestleAt, pestleModel, SCOOP } from '../world/avtinas';
import { Heap, pieceOf, SPICES, today, type Spice } from '../world/spices';
import { addPerson, Person, type Look } from '../world/people';
import { workersAway } from '../world/workers';
import { liquid } from './blood';
import { holdBowl, letGo } from './blood-row';
import { fistAt, ownHand, palmAt } from './hands';
import type { MoreKit } from './more-steps';
import { ease, ownScene, tweens } from './own-scene';
import { besideCard } from './pesach-tamid';
import type { Choice, Ctx, StepDef } from './runner';
import { sprinkleSalt } from './salt';
import type { Line } from './talk';

/**
 * Scenario 5: one of the house of Avtinas makes the ketoret of the whole year (the room: world/avtinas.ts).
 *
 *  - the megillah of the spices, which the family taught to nobody else (Yoma 38a);
 *  - the tziporen is rubbed with nine kabin of borit karshina and then soaked in twenty-one kabin of wine of
 *    Kafrisin (Rambam, Klei HaMikdash 2:5; Keritot 6a);
 *  - eleven spices are weighed, 368 maneh in all (Keritot 6a; Rambam 2:3): each is taken from its store with a scoop,
 *    poured on the balance until it stands level, and put in a bowl of its own;
 *  - each is ground by itself, and he who grinds says "hadek heitev, heitev hadek" (Keritot 6b; Rambam 2:5);
 *    and goes from the mortar into the great basin;
 *  - all is mixed, with a quarter kav of salt of Sedom, a little kippat haYarden and a little of the plant that
 *    makes the smoke rise (Rambam 2:3); honey would make it unfit (Keritot 6a; Rambam 2:8);
 *  - 365 maneh for the days of the year, half in the morning and half in the afternoon, and three from which the Kohen
 *    Gadol fills his hands on Yom Kippur, ground again on its eve (Keritot 6a-b; Rambam 2:3).
 *
 * ASSUMPTIONS: how the work was shared out (you weigh it all, grind two of the spices, and the family grinds the
 * others), that the weighing comes after the soaking, how long the tziporen was soaked, and the plain white clothes
 * (making the ketoret is not avodah at the Mizbeach).
 */
const UP = new Vector3(0, 1, 0);
/** Where each stone lies on the pan. */
const SLOTS: [number, number][] = [[-0.24, 0], [0.36, 0.05], [0.08, 0.46], [0.02, -0.5], [0.42, -0.4], [0.45, 0.4], [-0.42, 0.45]];
/** The two you grind yourself. */
const YOURS = [0, 10];
const POUNDS = 7;

export function avtinas(o: { k: MoreKit }): { steps: StepDef[]; reset: () => void; update: (dt: number) => void } {
  const { k } = o;
  const { life, L, S, y0, find } = k;
  const ground = k.ground ?? k.w.ground;
  const found = avtinasRoom();
  if (!found) return { steps: [], reset: () => undefined, update: () => undefined };
  const R = found;
  const at = (x: number, z: number, y = 0) => new Vector3(R.at.x + x, R.at.y + y, R.at.z + z);
  const spot = (x: number, z: number, yaw: number) => ({ ...S(R.at.x + x, R.at.z + z, yaw, y0), exact: true });
  const inside = spot(0, -3.9, 180);
  const byScale = spot(-1.6, 0.75, 0);
  const pans = R.scale.pans;
  /** By the pan of the stones, and by the pan of the spices. */
  const byStones = spot(pans.west.x, pans.west.z + 0.98, 0);
  const bySpice = spot(pans.east.x, pans.east.z + 0.98, 0);
  const byTable = spot(4.2, -0.65, 270);
  const byMortar = spot(R.mortar.at.x, R.mortar.at.z + 1.18, 0);
  const byMix = spot(R.mix.at.x, R.mix.at.z + 1.32, 0);
  /** Between the mortar and the great basin. */
  const between = spot((R.mortar.at.x + R.mix.at.x) / 2, R.mix.at.z + 1.32, 0);
  /** At the ledge, before one of the spices. */
  const ledgeAt = R.vessels.map((v) => v.position.x);
  const byLedge = (i: number) => spot(ledgeAt[i], 4.08, 180);

  // ---------- how far the work has come ----------
  const homes = new Map<Object3D, { parent: Object3D; at: Vector3; turn: Quaternion }>();
  for (const v of [R.borit, R.jug, R.soak, R.salt, R.kippah, R.smoke, R.bowl, R.mix.scoop, R.mix.paddle, ...R.vessels, ...R.bins.map((b) => b.scoop), ...R.stones.map((s) => s.model)]) homes.set(v, { parent: v.parent!, at: v.position.clone(), turn: v.quaternion.clone() });
  const home = (v: Object3D) => {
    const h = homes.get(v)!;
    h.parent.add(v);
    v.position.copy(h.at);
    v.quaternion.copy(h.turn);
  };
  const ALL = SPICES.reduce((a, s) => a + s.maneh, 0);
  /** What was ground and poured into the great basin, and one that is on its way there (`x` of it). */
  const inBasin = (done: number[], x = 1) => {
    const n = done.reduce((a, i, k) => a + SPICES[i].maneh * (k === done.length - 1 ? x : 1), 0) / ALL;
    R.mix.bed.put(done.map((i) => SPICES[i]), n);
  };
  const lidOf = (v: Object3D) => v.getObjectByName('lid')!;
  const OPEN = -1.85;
  const weighed = new Set<number>();
  const drawScroll = () => {
    const he = lang() === 'he';
    R.scroll.draw(SPICES.map((s, i) => ({ text: he ? s.he : s.en.replace(/ \(.*/, ''), amount: he ? `${s.maneh} מנה, ${today(s.maneh).he}` : `${s.maneh} maneh, ${today(s.maneh).en.replace('about ', '~')}`, done: weighed.has(i) })), he ? 'סממני הקטורת' : 'The spices of the ketoret', he);
  };
  const full = (v: Group, on: boolean) => {
    const f = v.getObjectByName('inside');
    if (f) f.visible = on;
  };
  /** Things of a step that is over. */
  const things = new Set<Object3D>();
  const clear = () => {
    for (const t of things) t.removeFromParent();
    things.clear();
  };
  /**
   * The room as it is after so many steps: 0 before the work, 1 the megillah read, 2 the tziporen ready, 3 all
   * weighed, 4 all ground, 5 mixed, 6 put away. null: as it is when nobody plays here, work going on.
   */
  const show = (stage: number | null) => {
    clear();
    for (const v of homes.keys()) home(v);
    const n = stage ?? 0;
    weighed.clear();
    if (n >= 3) SPICES.forEach((_, i) => weighed.add(i));
    R.vessels.forEach((v, i) => {
      v.heap.ground(0);
      v.heap.clean(true);
      v.fill(stage === null || n === 3 ? 1 : 0);
      R.bins[i].heap.clean(true);
      R.bins[i].heap.store(stage !== null && n < 2 && i === 1 ? 0 : 1);
    });
    // before it is ready the tziporen waits in the basin on the table
    R.soak.heap.clean(false);
    R.soak.fill(stage !== null && n < 2 ? 1 : 0);
    R.soak.wine.visible = false;
    full(R.borit, n < 2);
    full(R.salt, stage === null || n < 5);
    full(R.kippah, stage === null || n < 5);
    R.bowl.load.visible = false;
    R.mortarFill.visible = stage === null;
    R.mix.bed.smooth();
    if (stage === null || n >= 4) inBasin(SPICES.map((_, i) => i));
    else R.mix.bed.put([], 0);
    if (n >= 6) R.mix.bed.put([], 0);
    R.mix.bed.blend(stage === null || n >= 5 ? 1 : 0);
    weigh.stones = weigh.spice = 0;
    R.scale.tilt((weigh.tilt = 0));
    for (const v of [R.store.year, R.store.kippur]) lidOf(v).rotation.z = stage === null || n >= 6 ? 0 : OPEN;
    lidOf(R.smoke).rotation.z = 0;
    drawScroll();
  };
  /** What lies in the two pans, in maneh. The beam goes down to the heavier. */
  const weigh = { stones: 0, spice: 0, tilt: 0 };

  // ---------- the family ----------
  const folk: { elder?: Person; brother?: Person; young?: Person } = {};
  const extra: Person[] = [];
  const person = (x: number, z: number, look: Look, seed: number): Person => {
    const p = addPerson(new Person('levi', seed, false, look, PLAIN));
    p.ground = ground;
    const w = at(x, z);
    p.place(w.x, w.y, w.z, 0);
    life.scene.add(p.root);
    extra.push(p);
    return p;
  };
  const places = { elder: [2.9, -2.3], brother: [R.mortar.at.x, R.mortar.at.z - 1.5], young: [1.9, -4.7] } as const;
  const family = () => {
    workersAway.in = new Box3(at(-7, -7, -1), at(7, 7, 8));
    if (folk.elder) return;
    folk.elder = person(...places.elder, 'kohen-elder', 801);
    folk.brother = person(...places.brother, 'kohen-mid', 802);
    folk.young = person(...places.young, 'kohen-young', 803);
    for (const p of [folk.elder, folk.brother, folk.young]) p.faceTowards(life.eye.x, life.eye.z);
  };
  /** Who is walking now: the others turn to you, wherever you are at work. */
  const walking = new Set<Person>();
  const turnToYou = (dt: number) => {
    const you = life.feet;
    for (const p of extra) {
      const d = you.clone().sub(p.root.position).setY(0);
      if (walking.has(p) || d.length() < 0.7) continue;
      const now = p.root.rotation.y;
      const by = Math.atan2(-d.z, d.x) - now;
      const off = Math.atan2(Math.sin(by), Math.cos(by));
      if (Math.abs(off) > 0.5) turning.add(p);
      if (Math.abs(off) < 0.04) turning.delete(p);
      if (turning.has(p)) p.face(((now + Math.sign(off) * Math.min(Math.abs(off), dt * 2.6)) * 180) / Math.PI);
    }
  };
  const turning = new Set<Person>();
  const ELDER = L('זקן בית אבטינס', 'The elder of Beit Avtinas');
  const elder = (text: Label): Line => ({ who: ELDER, by: folk.elder, icon: '🧓', text });
  const brother = (text: Label): Line => ({ who: L('אחיכם', 'Your brother'), by: folk.brother, icon: '🧔', text });
  const young = (text: Label): Line => ({ who: L('הצעיר במשפחה', 'The youngest of the family'), by: folk.young, icon: '👦', text });

  // ---------- doing things ----------
  const add = <T extends Object3D>(t: T): T => {
    t.traverse((x) => (x.userData.collision = 'none'));
    life.scene.add(t);
    things.add(t);
    return t;
  };
  const gone = (t: Object3D) => {
    t.removeFromParent();
    things.delete(t);
  };
  type XZ = { x: number; z: number };
  /** Level, the way you look; and your right. */
  const facing = () => {
    const g = life.gaze.setY(0);
    return g.lengthSq() < 1e-6 ? new Vector3(0, 0, -1) : g.normalize();
  };
  const rightOf = (g: Vector3) => g.clone().cross(UP).normalize();
  /** Where you hold a thing before you as you walk. */
  const before = (down = 1.42, ahead = 0.74) => life.eye.addScaledVector(facing(), ahead).setY(life.eye.y - down);
  /** The nearest place to `p` that your arms reach. */
  const reach = (p: Vector3, far = 0.87) => {
    const d = p.clone().sub(life.eye).setY(0);
    return life.eye.add(d.setLength(Math.min(d.length(), far) || 0.01)).setY(Math.min(life.eye.y - 0.8, Math.max(life.eye.y - 1.5, p.y)));
  };

  /** While your hands are at work your feet stay where the work puts them. */
  let atWork = 0;
  const still = (c: Ctx) => {
    atWork++;
    life.standStill(true);
    let over = false;
    const off = () => {
      if (over) return;
      over = true;
      if (!--atWork) life.standStill(false);
    };
    c.onEnd(off);
    return off;
  };

  // the way through the room, round the mortar, the basins and the tables
  const CELL = 0.2;
  const N = Math.round(12.4 / CELL);
  const free = (x: number, z: number, wide = 0.27) =>
    Math.abs(x) < 6.2 && Math.abs(z) < 6.2 &&
    !R.solid.round.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r + wide) ** 2) &&
    !R.solid.box.some(([x0, x1, z0, z1]) => x > x0 - wide && x < x1 + wide && z > z0 - wide && z < z1 + wide) &&
    !extra.some((p) => Math.hypot(p.root.position.x - R.at.x - x, p.root.position.z - R.at.z - z) < 0.75 + wide);
  const clearWay = (a: XZ, b: XZ) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.12);
    for (let i = 1; i < n; i++) if (!free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, 0.2)) return false;
    return true;
  };
  /** In the room's own measures. The ends may be nearer to a table than one walks past it. */
  const route = (from: XZ, to: XZ): XZ[] => {
    if (clearWay(from, to)) return [to];
    const cell = (p: XZ) => {
      let best = 0;
      let least = Infinity;
      for (let i = 0; i < N * N; i++) {
        const q = mid(i);
        const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
        if (d < least && free(q.x, q.z)) [least, best] = [d, i];
      }
      return best;
    };
    const mid = (i: number): XZ => ({ x: -6.2 + ((i % N) + 0.5) * CELL, z: -6.2 + (Math.floor(i / N) + 0.5) * CELL });
    const [a, b] = [cell(from), cell(to)];
    const cost = new Map<number, number>([[a, 0]]);
    const came = new Map<number, number>();
    const open = new Set([a]);
    const goal = mid(b);
    while (open.size) {
      let i = -1;
      let least = Infinity;
      for (const o of open) {
        const q = mid(o);
        const f = cost.get(o)! + Math.hypot(q.x - goal.x, q.z - goal.z);
        if (f < least) [least, i] = [f, o];
      }
      if (i === b) break;
      open.delete(i);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [x, z] = [(i % N) + dx, Math.floor(i / N) + dz];
        if (x < 0 || z < 0 || x >= N || z >= N) continue;
        const j = z * N + x;
        const q = mid(j);
        const g = cost.get(i)! + Math.hypot(dx, dz) * CELL;
        if (g >= (cost.get(j) ?? Infinity) || !free(q.x, q.z)) continue;
        cost.set(j, g);
        came.set(j, i);
        open.add(j);
      }
    }
    const all: XZ[] = [to];
    for (let i: number | undefined = b; i !== undefined; i = came.get(i)) all.unshift(mid(i));
    all.unshift(from);
    // only the corners that are needed
    const out: XZ[] = [];
    for (let i = 0; i < all.length - 1; ) {
      let j = all.length - 1;
      while (j > i + 1 && !clearWay(all[i], all[j])) j--;
      out.push(all[(i = j)]);
    }
    return out;
  };
  /** You walk there, round what stands in the way, and turn to look at your work. */
  const walk = async (c: Ctx, to: XZ, look: Vector3, speed = 5.6) => {
    const free0 = still(c);
    const start = { x: life.feet.x, z: life.feet.z };
    const mine = (p: XZ): XZ => ({ x: p.x - R.at.x, z: p.z - R.at.z });
    const pts = [start, ...route(mine(start), mine(to)).map((p) => ({ x: p.x + R.at.x, z: p.z + R.at.z }))];
    const curve: XZ[] = [];
    // the corners are rounded
    pts.forEach((p, i) => {
      if (!i || i === pts.length - 1) return void curve.push(p);
      const [a, b] = [pts[i - 1], pts[i + 1]];
      const cut = (q: XZ) => {
        const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        const k = Math.min(0.45, 0.3 / l);
        return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k };
      };
      const [u, v] = [cut(a), cut(b)];
      for (const t of [0, 0.33, 0.67, 1]) curve.push({ x: (1 - t) ** 2 * u.x + 2 * t * (1 - t) * p.x + t * t * v.x, z: (1 - t) ** 2 * u.z + 2 * t * (1 - t) * p.z + t * t * v.z });
    });
    const len = curve.map((p, i) => (i ? Math.hypot(p.x - curve[i - 1].x, p.z - curve[i - 1].z) : 0));
    const total = len.reduce((a, b) => a + b, 0);
    const from = life.gaze;
    const yaw0 = Math.atan2(from.x, from.z);
    const pitch0 = Math.asin(from.y);
    const end = look.clone().sub(new Vector3(to.x, life.eye.y, to.z));
    const yaw1 = Math.atan2(end.x, end.z);
    const by = Math.atan2(Math.sin(yaw1 - yaw0), Math.cos(yaw1 - yaw0));
    const pitch1 = Math.atan2(end.y, Math.hypot(end.x, end.z));
    const ms = Math.max(200 + Math.abs(by) * 230, (total / speed) * 1000 + (total > 0.2 ? 180 : 0), Math.abs(pitch1 - pitch0) * 400);
    await tweens(life, c)(ms, (t) => {
      let d = ease(t) * total;
      let i = 1;
      while (i < curve.length - 1 && d > len[i]) d -= len[i++];
      if (curve.length > 1) {
        const k = len[i] ? Math.min(1, d / len[i]) : 1;
        life.step(curve[i - 1].x + (curve[i].x - curve[i - 1].x) * k, curve[i - 1].z + (curve[i].z - curve[i - 1].z) * k);
      }
      const e = ease(t);
      const [y, q] = [yaw0 + by * e, pitch0 + (pitch1 - pitch0) * e];
      life.look(new Vector3(life.feet.x, life.eye.y, life.feet.z).add(new Vector3(Math.sin(y) * Math.cos(q), Math.sin(q), Math.cos(y) * Math.cos(q)).multiplyScalar(5)));
    });
    free0();
  };

  /** Two hands at the two sides of a thing `r` wide, `up` above its foot; you look toward -Z. */
  const underneath = (r: number, up: number) => {
    const g = new Group();
    for (const s of [1, -1] as const) {
      const h = ownHand(s, 'open');
      palmAt(h, new Vector3(s * r * 0.9, up, 0.06), new Vector3(-0.3 * s, 0.05, -1), new Vector3(-s, 0.55, 0));
      g.add(h);
    }
    return g;
  };
  /** By its handle at its back, and the other hand on its side: the jug, tipped to your left. */
  const byJug = () => {
    const g = new Group();
    const h = ownHand(1, 'grip');
    fistAt(h, 1, new Vector3(0.34, 0.5, 0), UP, new Vector3(-0.7, 0.1, -0.7));
    h.round = true;
    const l = ownHand(-1, 'open');
    palmAt(l, new Vector3(-0.02, 0.24, 0.24), new Vector3(0.75, -0.1, -0.35), new Vector3(0.05, 0.25, -1));
    g.add(h, l);
    return g;
  };
  /**
   * A thing in your hands: they go out to it where it stands (`take`), it goes with you as you walk, and they set it
   * down again (`put`). Nothing moves without a hand on it.
   */
  interface Held {
    thing: Object3D;
    /** The way it is tipped now. */
    tilt: Quaternion;
    /** Move it by hand to a place in the world. */
    to(p: Vector3, ms: number, arc?: number): Promise<void>;
    /** To where you hold it as you walk. */
    up(ms?: number): Promise<void>;
    put(): Promise<void>;
    /** It stands where it is now, and your hands leave it. */
    leave(): Promise<void>;
  }
  const take = async (c: Ctx, thing: Object3D, r: number, up: number, o: { hands?: Group; pace?: number; down?: number } = {}): Promise<Held> => {
    const tween = tweens(life, c);
    const pace = o.pace ?? 1;
    const hands = o.hands ?? underneath(r, up);
    const places = hands.children.map((h) => ({ h, at: h.position.clone() }));
    add(hands);
    const free0 = still(c);
    let reached = 0; // the hands: 0 by your body .. 1 on it
    let carried = false; // it goes with you
    const tilt = new Quaternion();
    const was = thing.quaternion.clone();
    const turn = new Quaternion();
    const follow = life.addUpdatable({
      update: () => {
        if (carried) thing.position.copy(before(o.down));
        if (thing.parent === life.scene) thing.quaternion.copy(tilt).multiply(was);
        const g = facing();
        thing.getWorldPosition(hands.position);
        hands.quaternion.copy(tilt).multiply(turn.setFromAxisAngle(UP, Math.atan2(-g.x, -g.z)));
        // while they are on their way they come from below, by your sides
        const k = ease(reached);
        for (const { h, at } of places) {
          h.position.copy(at);
          if (k >= 1) continue;
          const me = hands.worldToLocal(before(1.75, 0.35));
          me.x += Math.sign(at.x || 1) * 0.35;
          hands.updateMatrixWorld();
          h.position.lerpVectors(me, at, k);
        }
      },
    });
    const drop = () => {
      free0();
      follow();
      gone(hands);
    };
    c.onEnd(drop);
    await tween(330 * pace, (x) => (reached = x));
    c.chime(0.2, 'take');
    life.scene.attach(thing);
    was.copy(thing.quaternion);
    const held: Held = {
      thing, tilt,
      to: (p, ms, arc = 0) => {
        carried = false;
        const from = thing.position.clone();
        return tween(ms * pace, (x) => void (thing.position.lerpVectors(from, p, ease(x)).y += arc * Math.sin(Math.PI * x)));
      },
      up: async (ms = 340) => {
        const from = thing.position.clone();
        carried = false;
        await tween(ms * pace, (x) => void thing.position.lerpVectors(from, before(o.down), ease(x)));
        carried = true;
      },
      put: async () => {
        const h = homes.get(thing);
        if (h) await held.to(h.parent.localToWorld(h.at.clone()), 380, 0.12);
        if (h) home(thing);
        await held.leave();
      },
      leave: async () => {
        carried = false;
        c.chime(0.25, 'place');
        await tween(230 * pace, (x) => (reached = 1 - x));
        drop();
      },
    };
    return held;
  };
  /** Tipped away from you by `a`. */
  const tipped = (h: Held, away: Vector3, a: number) => h.tilt.setFromAxisAngle(away.clone().cross(UP).negate(), -a);

  /** Pieces of a spice (whole or ground) or grains run down from `from()` to `to` for `ms`. */
  const run = (from: () => Vector3, to: Vector3 | (() => Vector3), what: { spice?: Spice; color?: number }, ms: number, wide = 0.1): Promise<void> => {
    const whole = what.spice && pieceOf(what.spice);
    const n = whole ? Math.round(Math.min(150, (30 + 900 * wide * wide) * (0.14 / whole.size) ** 1.2 * (ms / 900))) : 420;
    const m = add(new InstancedMesh(whole ? whole.geo : new SphereGeometry(0.0085, 5, 4), whole ? whole.mat : new MeshStandardMaterial({ color: what.color ?? 0x7a4a2a, roughness: 1 }), n));
    m.frustumCulled = false;
    m.castShadow = true;
    const FALL = 330;
    const bits = Array.from({ length: n }, (_, i) => ({ t: (i / n) * (ms - FALL), a: Math.random() * 6.28, r: Math.sqrt(Math.random()) * wide, q: new Quaternion().random(), spin: new Vector3().randomDirection(), size: whole ? whole.size * (0.7 + 0.5 * Math.random()) : 0.6 + Math.random(), at: null as Vector3 | null }));
    const mat = new Matrix4();
    const [v, s, q] = [new Vector3(), new Vector3(), new Quaternion()];
    return new Promise((done) => {
      let t = 0;
      const draw = () => {
        const end = typeof to === 'function' ? to() : to;
        bits.forEach((b, i) => {
          const x = (t - b.t) / FALL;
          if (x < 0 || x > 1) return m.setMatrixAt(i, mat.makeScale(0, 0, 0));
          b.at ??= from().clone().add(new Vector3(Math.cos(b.a), 0, Math.sin(b.a)).multiplyScalar(b.r * 0.6));
          v.set(b.at.x + (end.x + Math.cos(b.a) * b.r - b.at.x) * x, b.at.y + (end.y - b.at.y) * x * x, b.at.z + (end.z + Math.sin(b.a) * b.r - b.at.z) * x);
          m.setMatrixAt(i, mat.compose(v, q.setFromAxisAngle(b.spin, x * 4).multiply(b.q), s.setScalar(b.size)));
        });
      };
      draw();
      const stop = life.addUpdatable({
        update: (dt: number) => {
          t += dt * 1000;
          draw();
          m.instanceMatrix.needsUpdate = true;
          if (t < ms) return;
          stop();
          gone(m);
          m.dispose();
          done();
        },
      });
    });
  };

  /**
   * With a scoop, `times` times, from one place to another: your hand goes to its handle, it digs in, comes over and
   * is turned out, and is put back where it was.
   */
  const scooping = async (c: Ctx, sc: Object3D, o: { from: Vector3; to: Vector3; times: number; spice: Spice; ground?: boolean; pace?: number; took?: (x: number) => void; gave: (x: number) => void }) => {
    const tween = tweens(life, c);
    const pace = o.pace ?? 1;
    const free0 = still(c);
    const load = new Heap(o.spice, SCOOP.r * 0.9, 77);
    load.position.y = 0.045;
    load.ground(o.ground ? 1 : 0);
    load.visible = false;
    const h0 = homes.get(sc)!;
    const rest = { at: h0.parent.localToWorld(h0.at.clone()), turn: sc.getWorldQuaternion(new Quaternion()) };
    // your hand goes to the handle
    const grip = () => {
      const h = ownHand(1, 'grip');
      fistAt(h, 1, new Vector3(0, 0.175, SCOOP.hold), new Vector3(0, -0.12, -1), new Vector3(-0.75, 0.55, -0.1));
      h.round = true;
      return h;
    };
    const hand = grip();
    sc.add(hand);
    sc.updateWorldMatrix(true, true);
    const goal = { at: hand.position.clone() };
    c.onEnd(() => {
      hand.removeFromParent();
      load.removeFromParent();
      home(sc);
    });
    const come = (k: number) => hand.position.lerpVectors(sc.worldToLocal(before(1.7, 0.3).addScaledVector(rightOf(facing()), 0.4)), goal.at, ease(k));
    come(0);
    await tween(280 * pace, come);
    life.scene.attach(sc);
    sc.add(load);
    // the handle always comes toward your right shoulder
    const turn = new Quaternion();
    const aim = (p: Vector3, pitch: number, roll: number) => {
      const s = life.eye.addScaledVector(rightOf(facing()), 0.32).sub(p);
      return turn.setFromAxisAngle(UP, Math.atan2(s.x, s.z)).clone()
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll));
    };
    type At = [Vector3, number, number];
    const move = async (to: At, ms: number, arc = 0) => {
      const [p, q] = [sc.position.clone(), sc.quaternion.clone()];
      const end = aim(...to);
      await tween(ms * pace, (x) => {
        const e = ease(x);
        sc.position.lerpVectors(p, to[0], e).y += arc * Math.sin(Math.PI * x);
        sc.quaternion.slerpQuaternions(q, end, e);
      });
    };
    const up = (p: Vector3, y: number) => p.clone().setY(p.y + y);
    const side = Math.sign(o.to.clone().sub(o.from).dot(rightOf(facing()))) || 1;
    for (let n = 0; n < o.times; n++) {
      await move([up(o.from, 0.16), -0.75, 0], n ? 260 : 220);
      await move([up(o.from, -0.07), -0.45, 0], 170);
      c.chime(0.16, 'ash');
      load.visible = true;
      o.took?.((n + 1) / o.times);
      await move([up(o.from, 0.24), -0.05, 0], 230);
      await move([up(o.to, 0.3), -0.05, 0], 300, 0.1);
      const over = sc.position.clone();
      const end = aim(over, -0.1, -side * 2.1);
      const start = sc.quaternion.clone();
      let poured = false;
      await tween(330 * pace, (x) => {
        sc.quaternion.slerpQuaternions(start, end, ease(x));
        if (x > 0.45 && !poured) {
          poured = true;
          load.visible = false;
          c.chime(0.14, 'ash');
          void run(() => sc.position, o.to, o.ground ? { color: o.spice.color } : { spice: o.spice }, 420, 0.13);
        }
        if (x > 0.45) o.gave((n + (x - 0.45) / 0.55) / o.times);
      });
    }
    load.removeFromParent();
    // and it goes back to its place
    const [p, q] = [sc.position.clone(), sc.quaternion.clone()];
    await tween(330 * pace, (x) => {
      sc.position.lerpVectors(p, rest.at, ease(x)).y += 0.15 * Math.sin(Math.PI * x);
      sc.quaternion.slerpQuaternions(q, rest.turn, ease(x));
    });
    home(sc);
    await tween(180 * pace, (x) => come(1 - x));
    hand.removeFromParent();
    free0();
  };

  /** What is in the thing you hold is poured out over `into`, away from you: `fill` gets how much has run down. */
  const pourOut = async (c: Ctx, h: Held, r: number, high: number, into: Vector3, what: { spice?: Spice; color?: number }, o: { ms?: number; pace?: number; wide?: number; fill: (x: number) => void }) => {
    const tween = tweens(life, c);
    const pace = o.pace ?? 1;
    const away = into.clone().sub(life.eye).setY(0).normalize();
    // its lip comes over the middle of what it is poured into
    const over = reach(into.clone().addScaledVector(away, -r * 0.75).setY(into.y + 0.32 + r * 0.55));
    await h.to(over, 340);
    await tween(330 * pace, (x) => void tipped(h, away, 1.35 * ease(x)));
    c.chime(0.22, 'ash');
    const ms = (o.ms ?? 900) * pace;
    const lip = () => new Vector3(0, high * 0.8, 0).applyQuaternion(h.tilt).add(h.thing.position).addScaledVector(away, r * 0.35).addScaledVector(UP, -r * 0.35);
    void run(lip, into, what, ms + 200, o.wide ?? r * 0.5);
    await tween(ms, o.fill);
    await tween(280 * pace, (x) => void tipped(h, away, 1.35 * (1 - ease(x))));
  };
  /** A small vessel on the side table: you take it, shake it out over the great basin and put it back. */
  const addToMix = async (c: Ctx, v: Group, r: number, color: number, during?: () => void) => {
    const from = v.getWorldPosition(new Vector3());
    await walk(c, { x: R.at.x + 4.72, z: from.z + 0.12 }, from);
    const lid = v.getObjectByName('lid');
    const h = await take(c, v, r, r * 0.55);
    await h.up();
    const top = at(R.mix.at.x, R.mix.at.z, R.mix.bed.top + 0.15);
    await walk(c, byMix, top);
    if (lid) await tweens(life, c)(260, (x) => (lid.rotation.z = OPEN * ease(x)));
    during?.();
    await pourOut(c, h, r, r * 0.9, top, { color }, { ms: 800, wide: 0.22, fill: (x) => x > 0.3 && full(v, false) });
    if (lid) await tweens(life, c)(220, (x) => (lid.rotation.z = OPEN * (1 - ease(x))));
    await h.up(260);
    await walk(c, { x: R.at.x + 4.72, z: from.z + 0.12 }, from);
    await h.put();
    await walk(c, byMix, top);
  };

  /** The hours pass: the picture goes dark for a moment, and `during` changes the room. */
  const hours = async (c: Ctx, text: Label, during: () => void) => {
    const v = document.createElement('div');
    v.style.cssText = 'position:fixed;inset:0;background:#0b0705;opacity:0;transition:opacity .8s;z-index:15;pointer-events:none;display:flex;align-items:center;justify-content:center;color:#ecd9b0;font-size:1.6rem;text-align:center;padding:2rem';
    v.textContent = text[lang()];
    document.body.append(v);
    requestAnimationFrame(() => (v.style.opacity = '1'));
    try {
      await c.sleep(1000);
      during();
      await c.sleep(1900);
    } finally {
      v.style.opacity = '0';
      window.setTimeout(() => v.remove(), 900);
    }
  };

  const begin = (stage: number) => {
    family();
    show(stage);
  };

  // ---------- the weighing ----------
  const mishkal = async (c: Ctx) => {
    const tween = tweens(life, c);
    const on = new Set<number>();
    const west = R.scale.west.getObjectByName('load')!;
    const east = R.scale.east.getObjectByName('load')!;
    c.onEnd(() => east.clear());
    const sum = () => [...on].reduce((a, i) => a + R.stones[i].maneh, 0);
    let wrong = 0;
    const hint = (): Label => {
      const n = sum();
      const w = weighed.size;
      const next = SPICES.findIndex((_, i) => !weighed.has(i));
      if (!w && !n) return L('הביטו במשקולת ולחצו E: היא עולה על הכף השמאלית. הצרי שוקל 70 מנה: 50 ועוד 20', 'Look at a stone and press E: it goes on the left pan. The tzori weighs 70 maneh: 50 and 20');
      if (wrong > 1) {
        const s = SPICES[next];
        return L(`${s.he}: ${s.maneh} מנה. על הכף יש עכשיו ${n}`, `${s.en}: ${s.maneh} maneh. On the pan now: ${n}`);
      }
      return L(`נשקלו ${w} מתוך 11. על הכף: ${n} מנה. בחרו מן המאגר סממן שזה משקלו לפי המגילה, או החליפו משקולות`, `${w} of 11 weighed. On the pan: ${n} maneh. Choose from the store a spice of that weight in the megillah, or change the stones`);
    };
    while (weighed.size < SPICES.length) {
      const choices: Choice[] = R.stones.map((s, i) => ({
        id: `s${i}`,
        object: s.model,
        range: 14,
        label: on.has(i) ? L(`להוריד את המשקולת של ${s.maneh} מנה (${today(s.maneh).he})`, `Take off the ${s.maneh} maneh stone (${today(s.maneh).en})`) : L(`לשים משקולת של ${s.maneh} מנה (${today(s.maneh).he})`, `Put on the ${s.maneh} maneh stone (${today(s.maneh).en})`),
        hit: [0.35, 0.45, 0.35],
      }));
      SPICES.forEach((s, i) => {
        if (weighed.has(i)) return;
        const label = L(`לשקול ${s.he}`, `Weigh the ${s.en}`);
        // the store, and the bowl before it
        choices.push({ id: `b${i}`, object: R.bins[i].box, range: 15, enabled: () => on.size > 0, label, hit: [1.1, 0.9, 1] });
        choices.push({ id: `b${i}`, object: R.vessels[i], range: 15, enabled: () => on.size > 0, label, hit: [1.05, 0.6, 0.9] });
      });
      const id = await c.choose(choices, { where: byScale, hint });
      const i = Number(id.slice(1));
      if (id[0] === 's') {
        const s = R.stones[i];
        const r = 0.1 * Math.cbrt(s.maneh) + 0.02;
        const slot = () => west.localToWorld(new Vector3(SLOTS[i][0], 0, SLOTS[i][1]));
        const onBench = homes.get(s.model)!.parent.localToWorld(s.home.clone());
        const byBench = { x: onBench.x + 1.12, z: onBench.z };
        if (on.has(i)) {
          await walk(c, byStones, slot());
          const h = await take(c, s.model, r, r * 0.6, { pace: 0.8 });
          on.delete(i);
          weigh.stones = sum();
          await h.up();
          await walk(c, byBench, onBench);
          await h.put();
        } else {
          await walk(c, byBench, onBench);
          const h = await take(c, s.model, r, r * 0.6, { pace: 0.8 });
          await h.up();
          await walk(c, byStones, slot());
          await h.to(slot().add(new Vector3(0, 0.02, 0)), 330, 0.1);
          west.add(s.model);
          s.model.position.set(SLOTS[i][0], 0, SLOTS[i][1]);
          s.model.quaternion.copy(homes.get(s.model)!.turn);
          on.add(i);
          weigh.stones = sum();
          await h.leave();
        }
        continue;
      }
      const s = SPICES[i];
      if (sum() !== s.maneh) {
        // nothing is poured by a wrong weight
        wrong++;
        await c.talk(sum() < s.maneh
          ? elder(L('המשקולות קלות מדי לסממן הזה. הסתכלו במגילה.', 'The stones are too light for this spice. Look in the megillah.'))
          : elder(L('המשקולות כבדות מדי לסממן הזה. הסתכלו במגילה.', 'The stones are too heavy for this spice. Look in the megillah.')));
        continue;
      }
      wrong = 0;
      const pace = weighed.size < 2 ? 1 : 0.78;
      const v = R.vessels[i];
      const place = v.getWorldPosition(new Vector3());
      // from the store into its bowl
      await walk(c, byLedge(i), place.clone().add(new Vector3(0, 0.35, 0.3)), 5.6 / pace);
      await scooping(c, R.bins[i].scoop, {
        from: R.bins[i].box.getWorldPosition(new Vector3()).add(new Vector3(0, 0.12, -0.12)),
        to: place.clone().add(new Vector3(0, v.h * 0.8, 0)),
        times: s.maneh === 70 ? 3 : s.maneh > 9 ? 2 : 1, spice: s, pace, gave: (x) => v.fill(x),
      });
      const h = await take(c, v, v.r, v.h * 0.72, { pace });
      await h.up();
      // it runs down onto the other pan until the beam stands level
      const heap = new Heap(s, 0.6 * Math.cbrt(s.maneh / 70), i + 31);
      heap.clean(true);
      heap.amount(0);
      east.add(heap);
      const pan = () => east.getWorldPosition(new Vector3());
      await walk(c, bySpice, pan(), 5.6 / pace);
      await pourOut(c, h, v.r, v.h, pan().add(new Vector3(0, 0.12, 0)), { spice: s }, { pace, fill: (x) => {
        v.fill(1 - x);
        heap.amount(x);
        weigh.spice = x * s.maneh;
      } });
      weigh.spice = s.maneh;
      weighed.add(i);
      drawScroll();
      c.chime(0.3, 'place');
      c.say(L(`⚖️ ${s.he}: ${s.maneh} מנה, ${today(s.maneh).he}`, `⚖️ ${s.en}: ${s.maneh} maneh, ${today(s.maneh).en}`), 'done');
      await h.up(300);
      await c.sleep(900); // it stands level
      // and what was weighed goes off the pan into its bowl
      const lower = reach(pan().add(new Vector3(0, -0.42, 0.62)));
      await h.to(lower, 260);
      c.chime(0.2, 'ash');
      void run(() => pan().add(new Vector3(0, 0.12, 0.45)), () => v.position.clone().add(new Vector3(0, v.h * 0.6, 0)), { spice: s }, 620 * pace, v.r * 0.55);
      await tween(620 * pace, (x) => {
        heap.amount(1 - x);
        weigh.spice = (1 - x) * s.maneh;
        v.fill(x);
      });
      heap.removeFromParent();
      weigh.spice = 0;
      await h.up(260);
      await walk(c, byLedge(i), place, 5.6 / pace);
      await h.put();
    }
    for (const i of on) home(R.stones[i].model);
    on.clear();
    weigh.stones = 0;
  };

  // ---------- the grinding ----------
  const pestle = pestleModel();
  const grind = async (c: Ctx, i: number, done: number[]) => {
    const tween = tweens(life, c);
    const s = SPICES[i];
    const v = R.vessels[i];
    const m = at(R.mortar.at.x, R.mortar.at.z);
    const work = m.clone().add(new Vector3(0, 0.85, 0));
    const toYou = new Vector3(byMortar.x, m.y, byMortar.z).sub(m).normalize();
    /** The pestle stands in the mortar, leaning away from you till you take hold of it. */
    let up = 0;
    let lean = -0.3;
    const place = () => pestleAt(pestle, m, toYou, up, lean);
    add(pestle);
    place();
    // from the bowl of what was weighed
    const spotOf = v.getWorldPosition(new Vector3());
    await c.press(v, L(`לקחת את ה${s.he}`, `Take the ${s.en}`), L(`קחו מן המדף את הכלי של ה${s.he} השקול, ולחצו E`, `Take the bowl of weighed ${s.en} from the ledge, and press E`), { where: byLedge(i), hit: [1.05, 0.7, 0.9], range: 14 });
    await walk(c, byLedge(i), spotOf);
    const h = await take(c, v, v.r, v.h * 0.72);
    await h.up();
    await walk(c, byMortar, work);
    const heap = add(new Heap(s, 0.6, i + 90));
    const size = s.maneh === 70 ? 1 : 0.6;
    heap.position.copy(m).add(new Vector3(0, 0.5, 0));
    heap.clean(true);
    heap.amount(0);
    await pourOut(c, h, v.r, v.h, m.clone().add(new Vector3(0, 0.72, 0)), { spice: s }, { fill: (x) => {
      v.fill(1 - x);
      heap.amount(x, 0.58 * size * Math.cbrt(x), 0.3 * size * Math.cbrt(x));
    } });
    await h.up(260);
    await walk(c, byLedge(i), spotOf);
    await h.put();
    await walk(c, byMortar, work);
    const free0 = still(c);
    // your hands go to the pestle, and it comes to you
    const hands = ([[1, OWN_HOLD.right], [-1, OWN_HOLD.left]] as const).map(([side, y]) => {
      const hand = ownHand(side, 'grip');
      fistAt(hand, side, new Vector3(0, y, 0), UP, new Vector3(0.8, 0.1, -side * 0.5));
      hand.round = true;
      return { hand, at: hand.position.clone(), side };
    });
    pestle.add(...hands.map((x) => x.hand));
    const come = (k: number) => {
      pestle.updateMatrixWorld();
      for (const x of hands) x.hand.position.lerpVectors(pestle.worldToLocal(before(1.6, 0.35).addScaledVector(rightOf(facing()), 0.35 * x.side)), x.at, ease(k));
    };
    come(0);
    c.onEnd(() => {
      for (const x of hands) x.hand.removeFromParent();
      gone(pestle);
    });
    await tween(320, come);
    await tween(420, (x) => {
      lean = -0.3 + 0.57 * ease(x);
      up = ease(x);
      place();
    });
    const target = c.spot(m.x, m.y, m.z, [1.9, 2.4, 1.9]);
    for (let n = 0; n < POUNDS; n++) {
      await c.press(target, L('לשחוק', 'Pound'), L(`${s.he}: לחצו E כדי לשחוק הדק היטב (${n} מתוך ${POUNDS})`, `${s.en}: press E to grind it well and fine (${n} of ${POUNDS})`), { where: byMortar, look: work, range: 9 });
      await tween(110, (x) => ((up = 1 - x * x), place()));
      life.audio.play('mortar', 0.5);
      c.feel('place');
      const k0 = n / POUNDS;
      await tween(330, (x) => {
        up = ease(x);
        place();
        const k = k0 + x / POUNDS;
        heap.spread(0.58 * size * (1 + 0.04 * k), 0.3 * size * (1 - 0.55 * k));
        heap.ground(Math.min(1, k * 1.001));
      });
      if (n === 2) void c.talk(brother(L('הדק היטב, היטב הדק!', 'Fine and well, well and fine!'))).catch(() => undefined);
    }
    heap.ground(1);
    await tween(420, (x) => {
      lean = 0.27 - 0.57 * ease(x);
      up = 1 - ease(x);
      place();
    });
    await tween(200, (x) => come(1 - x));
    free0();
    for (const x of hands) x.hand.removeFromParent();
    c.say(L(`✨ ${s.he} שחוק הדק`, `✨ The ${s.en} is ground fine`), 'done');
    // out of the mortar, into the great basin
    await c.press(target, L('להעביר לקערה הגדולה', 'Move it to the great basin'), L(`עכשיו מעבירים את ה${s.he} השחוק אל הקערה הגדולה, קערת התערובת. לחצו E`, `Now the ground ${s.en} goes into the great basin, where all of them are mixed. Press E`), { where: between, look: work, range: 9 });
    await walk(c, between, at((R.mortar.at.x + R.mix.at.x) / 2, R.mix.at.z + 0.1, 0.75));
    const near = new Vector3(0, 0, 0.3);
    const all = [...done, i];
    const before0 = done.reduce((a, k) => a + SPICES[k].maneh, 0);
    await scooping(c, R.mix.scoop, {
      from: m.clone().add(new Vector3(0.12, 0.62, 0)).add(near),
      to: at(R.mix.at.x, R.mix.at.z, 0.45 + (before0 ? 0.1 : 0)).add(new Vector3(-0.25, 0, 0.3)),
      times: s.maneh === 70 ? 3 : 2, spice: s, ground: true,
      took: (x) => heap.spread(0.6 * size * (1 - 0.55 * x), Math.max(0.01, 0.13 * size * (1 - x))),
      gave: (x) => inBasin(all, x),
    });
    gone(heap);
    gone(pestle);
  };

  // ---------- the mixing ----------
  const mixing = async (c: Ctx) => {
    const tween = tweens(life, c);
    const { bed, paddle } = R.mix;
    const mid = at(R.mix.at.x, R.mix.at.z, bed.top);
    const free0 = still(c);
    const stands = paddle.getWorldPosition(new Vector3());
    await walk(c, { x: R.at.x + 4.62, z: R.at.z + 3.45 }, stands.clone().add(new Vector3(0.4, 1.9, 0)));
    // it stands by the wall: your hands go to it, and it comes with you
    const rest = { at: stands.clone(), turn: paddle.getWorldQuaternion(new Quaternion()) };
    const hands = ([1, -1] as const).map((side) => {
      const h = ownHand(side, 'grip');
      h.round = true;
      return { h, side };
    });
    life.scene.attach(paddle);
    paddle.add(...hands.map((x) => x.h));
    c.onEnd(() => {
      for (const x of hands) x.h.removeFromParent();
      home(paddle);
    });
    const [Yv, Xv, Zv, M] = [new Vector3(), new Vector3(), new Vector3(), new Matrix4()];
    /** Its blade at `foot`, and its handle through a point before your chest; the hands hold it there. */
    const through = () => life.eye.addScaledVector(facing(), 0.5).addScaledVector(rightOf(facing()), 0.1).addScaledVector(UP, -1.2);
    const pose = (foot: Vector3) => {
      const g = facing();
      Yv.copy(through()).sub(foot).normalize();
      Xv.copy(g).addScaledVector(Yv, -g.dot(Yv)).normalize();
      Zv.crossVectors(Xv, Yv);
      return { at: foot.clone(), turn: new Quaternion().setFromRotationMatrix(M.makeBasis(Xv, Yv, Zv)) };
    };
    const hold = (k = 1) => {
      // the right hand above, the left under it
      paddle.updateMatrixWorld();
      const far = Math.min(2.18, Math.max(0.9, paddle.worldToLocal(through()).y));
      for (const { h, side } of hands) {
        fistAt(h, side, new Vector3(0, far + (side > 0 ? 0.17 : -0.2), 0), UP, new Vector3(0.8, 0.1, -side * 0.5));
        if (k < 1) h.position.lerpVectors(paddle.worldToLocal(before(1.6, 0.35).addScaledVector(rightOf(facing()), 0.35 * side)), h.position, ease(k));
      }
    };
    await tween(330, hold);
    const go = async (to: () => { at: Vector3; turn: Quaternion }, ms: number) => {
      const [p, q] = [paddle.position.clone(), paddle.quaternion.clone()];
      await tween(ms, (x) => {
        const e = to();
        paddle.position.lerpVectors(p, e.at, ease(x)).y += 0.25 * Math.sin(Math.PI * x);
        paddle.quaternion.slerpQuaternions(q, e.turn, ease(x));
        hold();
      });
    };
    const ahead = () => pose(life.eye.addScaledVector(facing(), 0.95).setY(life.eye.y - 2.3));
    await go(ahead, 420);
    const carry = life.addUpdatable({ update: () => {
      const e = ahead();
      paddle.position.copy(e.at);
      paddle.quaternion.copy(e.turn);
      hold();
    } });
    c.onEnd(carry);
    // a little back from it: you see all of it over your hands
    await walk(c, { x: byMix.x, z: byMix.z + 0.4 }, mid);
    carry();
    // round and round, wide and near, till no colour is seen by itself
    const path = (t: number) => {
      const r = 0.42 + 0.17 * Math.sin(t * 0.83);
      return new Vector3(Math.sin(t) * r * 1.1, 0, Math.cos(t) * r);
    };
    const foot = (t: number) => path(t).add(mid).setY(R.at.y + bed.top - 0.06);
    await go(() => pose(foot(0)), 480);
    const LONG = 11;
    let t = 0;
    let last = 0;
    let next = 0;
    await tween(LONG * 1000, (x) => {
      const now = x * LONG;
      const dt = now - last;
      last = now;
      // it starts slowly, and ends slowly
      const w = 2.9 * Math.min(1, now / 1.1, (LONG - now) / 0.9);
      const turn = Math.max(0, w * dt);
      t += turn;
      const e = pose(foot(t));
      paddle.position.copy(e.at);
      paddle.quaternion.copy(e.turn);
      hold();
      const p = path(t);
      bed.stir(p.x, p.z, -turn, dt); // (seen from above it goes from the south to the east)
      bed.blend(Math.max(0, Math.min(1, (x - 0.22) / 0.68)));
      if (now > next && w > 1) {
        next += 0.72;
        c.chime(0.2, 'ash');
      }
    });
    bed.blend(1);
    await go(ahead, 420);
    const again = life.addUpdatable({ update: () => {
      const e = ahead();
      paddle.position.copy(e.at);
      paddle.quaternion.copy(e.turn);
      hold();
    } });
    c.onEnd(again);
    await walk(c, { x: R.at.x + 4.62, z: R.at.z + 3.45 }, stands.clone().add(new Vector3(0.4, 1.9, 0)));
    again();
    await go(() => rest, 460);
    await tween(200, (x) => hold(1 - x));
    for (const x of hands) x.h.removeFromParent();
    home(paddle);
    await walk(c, byMix, mid);
    free0();
  };

  const rim = () => at(R.mix.at.x, R.mix.at.z, 0.95);

  const steps: StepDef[] = [
    {
      id: 'av-megillah', plain: true,
      title: L('מגילת הסממנים', 'The megillah of the spices'),
      about: L(
        'משפחת אבטינס הייתה בקיאה בהכנת הקטורת, ולא לימדה את הסוד לאחרים. הם חששו שאדם לא הגון ילמד אותו ויעבוד בו עבודה זרה. המשקל של כל סממן היה כתוב אצלם במגילה.',
        'The Avtinas family were masters of making the ketoret, and did not teach the secret to others. They feared that an unworthy person would learn it and use it for idol worship. The weight of each spice was written in a megillah they kept.',
      ),
      source: L('יומא לח ע"א; כריתות ו ע"א', 'Yoma 38a; Keritot 6a'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(1),
      serve: async (c) => {
        begin(0);
        await c.go(inside, L('היכנסו לבית אבטינס. שם מכינים את הקטורת', 'Go into Beit Avtinas. The ketoret is made there'), 2.4);
        await c.talk([
          elder(L('ברוכים הבאים. היום מפטמים את הקטורת לשנה שלמה, שלוש מאות שישים ושמונה מנה.', 'Welcome. Today we make the ketoret for a whole year: three hundred and sixty-eight maneh.')),
          elder(L('הנה מגילת הסממנים. אחד עשר סממנים, ולכל אחד המשקל שלו. אסור שיחסר אפילו אחד מהם.', 'Here is the megillah of the spices. Eleven spices, each with its own weight. Not even one of them may be missing.')),
        ]);
        await c.press(R.scroll.model, L('לקרוא במגילה', 'Read the megillah'), L('המגילה עומדת ליד הקיר הצפוני, ליד הפתח. הביטו בה ולחצו E', 'The megillah stands by the north wall, beside the door. Look at it and press E'), { where: spot(-3.4, -3.75, 12), look: at(-3.95, -5.9, 2.75), range: 8 });
        c.chime(0.2, 'take');
        await c.talk(elder(L('ארבעה סממנים של שבעים מנה, ארבעה של שישה עשר, ועוד שלושה קטנים. שמרו את המגילה. אנחנו לא מלמדים אותה לאחרים, כדי שלא תגיע לאדם שאינו הגון.', 'Four spices of seventy maneh, four of sixteen, and three smaller ones. Guard the megillah. We do not teach it to others, so that it does not reach an unworthy person.')));
      },
    },
    {
      id: 'av-tziporen', plain: true,
      title: L('מכינים את הציפורן', 'Preparing the tziporen'),
      about: L(
        'לפני השחיקה הציפורן צריכה הכנה. שפים אותה בתשעה קבין של בורית כרשינה, כדי שתהיה נאה, ואחר כך שורים אותה בעשרים ואחד קבין של יין קפריסין, כדי שתהיה עזה, כלומר שיהיה לה ריח חזק.',
        'Before it is ground the tziporen must be prepared. It is rubbed with nine kabin of borit karshina, to make it beautiful, and then soaked in twenty-one kabin of wine of Kafrisin, to make its smell strong.',
      ),
      source: L('כריתות ו ע"א ורש"י שם; רמב"ם כלי המקדש ב, ה', 'Keritot 6a and Rashi there; Rambam Klei HaMikdash 2:5'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(2),
      serve: async (c) => {
        begin(1);
        const basin = R.soak.getWorldPosition(new Vector3()).add(new Vector3(0, 0.34, 0));
        const stay = () => walk(c, byTable, basin);
        await c.go(byTable, L('לכו אל השולחן שליד הקיר המזרחי. שם הציפורן', 'Go to the table by the east wall. The tziporen is there'), 1.8);
        await c.talk(elder(L('מתחילים בציפורן. שפים אותה בבורית כרשינה, תשעה קבין, כדי שתהיה נאה.', 'We begin with the tziporen. It is rubbed with borit karshina, nine kabin, to make it beautiful.')));
        await c.press(R.borit, L('לשפוך את הבורית', 'Pour the borit karshina'), L('קחו את הבורית שמשמאל, ולחצו E כדי לשפוך אותה על הציפורן', 'Take the borit karshina, on the left, and press E to pour it on the tziporen'), { where: byTable, hit: [0.7, 0.6, 0.7] });
        {
          const from = R.borit.getWorldPosition(new Vector3());
          await walk(c, { x: byTable.x, z: from.z }, from);
          const h = await take(c, R.borit, 0.3, 0.16);
          await h.up();
          await stay();
          await pourOut(c, h, 0.3, 0.26, basin, { color: 0xb9b49a }, { ms: 1200, wide: 0.26, fill: (x) => x > 0.35 && full(R.borit, false) });
          await h.up(260);
          await walk(c, { x: byTable.x, z: from.z }, from);
          await h.put();
          await stay();
        }
        await c.press(R.soak, L('לשוף את הציפורן', 'Rub the tziporen'), L('עכשיו שפים. הביטו בקערה ולחצו E', 'Now rub it. Look at the basin and press E'), { where: byTable });
        {
          const toMe = life.eye.clone().sub(basin).setY(0).normalize();
          const right = toMe.clone().negate().cross(UP);
          const g = add(new Group());
          const hands = ([1, -1] as const).map((s) => ({ s, h: ownHand(s, 'relaxed') }));
          g.add(...hands.map((x) => x.h));
          c.onEnd(() => gone(g));
          const pose = (t: number, k: number) => {
            for (const { s, h } of hands) {
              const p = basin.clone().addScaledVector(right, s * (0.15 + 0.03 * Math.cos(t * 5))).addScaledVector(toMe, 0.05 + 0.1 * Math.sin(t * 5 + (s > 0 ? 0 : Math.PI))).addScaledVector(UP, 0.02 + (1 - k) * 0.4);
              palmAt(h, p, toMe.clone().negate().addScaledVector(UP, -0.45).addScaledVector(right, -s * 0.5), UP.clone().negate().addScaledVector(right, -s * 0.5));
            }
          };
          pose(0, 0);
          await ownScene(life, c, basin.clone().addScaledVector(toMe, 0.85).addScaledVector(UP, 1.25), basin.clone().addScaledVector(toMe, 0.05), async (tween) => {
            let next = 0;
            await tween(4200, (x) => {
              const t = x * 4.2;
              if (t > next) {
                next += 0.85;
                c.chime(0.2, 'ash');
              }
              pose(t, Math.min(1, x * 8));
              if (x > 0.6) R.soak.heap.clean(true);
            });
          });
          gone(g);
        }
        c.say(L('✨ הציפורן נקייה ונאה', '✨ The tziporen is clean and beautiful'), 'done');
        await c.talk(elder(L('ועכשיו שורים אותה ביין קפריסין, עשרים ואחד קבין, כדי שתהיה עזה, כלומר שיהיה לה ריח חזק.', 'And now it is soaked in wine of Kafrisin, twenty-one kabin, to make its smell strong.')));
        await c.press(R.jug, L('לשפוך את היין', 'Pour the wine'), L('קחו את כד היין, ולחצו E כדי לשפוך אותו על הציפורן', 'Take the jug of wine, and press E to pour it on the tziporen'), { where: byTable, hit: [0.6, 0.9, 0.6] });
        {
          const from = R.jug.getWorldPosition(new Vector3());
          const bySide = { x: byTable.x, z: byTable.z + 0.5 };
          await walk(c, { x: byTable.x, z: from.z }, from);
          const h = await take(c, R.jug, 0.2, 0.3, { hands: byJug(), down: 1.5 });
          await h.up();
          await walk(c, bySide, basin);
          // it stays at your right hand, and only its mouth comes over the basin's edge: you see the wine run in
          const south = new Vector3(0, 0, 1);
          const mouth = new Vector3(0, 0.74, -0.1);
          const over = basin.clone().add(new Vector3(-0.12, 0.48, 0.32));
          const tween = tweens(life, c);
          const held = (a: number) => {
            h.tilt.setFromAxisAngle(new Vector3(1, 0, 0), -a);
            return over.clone().sub(mouth.clone().applyQuaternion(h.tilt));
          };
          const first = held(0.35);
          h.tilt.identity();
          await h.to(first, 420);
          await tween(420, (x) => void h.thing.position.lerpVectors(first, held(1.62 * ease(x)), ease(x)));
          const wine = R.soak.wine;
          wine.visible = true;
          c.chime(0.3, 'pour');
          const fill = tween(2600, (x) => {
            wine.position.y = R.soak.h * (0.2 + 0.54 * x);
            wine.scale.set(0.72 + 0.28 * Math.min(1, x * 1.5), 1, 0.72 + 0.28 * Math.min(1, x * 1.5));
          });
          await liquid(life, over.clone().addScaledVector(south, -0.02), basin.clone().add(new Vector3(-0.05, -0.08, 0.05)), { color: 0x64101f, ms: 220, arc: 0.03, width: 0.034, hold: 2300, drops: 4, splash: 8, normal: UP.clone(), opacity: 0.94 });
          await fill;
          await tween(420, (x) => void h.thing.position.copy(held(1.62 * (1 - ease(x)))));
          await h.up(320);
          await walk(c, { x: byTable.x, z: from.z }, from);
          await h.put();
          await stay();
        }
        await c.sleep(700);
        await hours(c, L('הציפורן נשרית ביין…', 'The tziporen soaks in the wine…'), () => {
          R.soak.wine.visible = false;
          R.soak.heap.clean(true);
        });
        // it is taken out of the basin to its place in the store
        await c.press(R.soak, L('לקחת את הציפורן', 'Take the tziporen'), L('הציפורן מוכנה. קחו אותה אל מקומה במאגר הסממנים, ולחצו E', 'The tziporen is ready. Take it to its place in the store of the spices, and press E'), { where: byTable });
        {
          await stay();
          const h = await take(c, R.soak, R.soak.r, R.soak.h * 0.72);
          await h.up();
          const bin = R.bins[1];
          const top = bin.box.getWorldPosition(new Vector3()).add(new Vector3(0, 0.1, -0.1));
          await walk(c, byLedge(1), top);
          bin.heap.clean(true);
          await pourOut(c, h, R.soak.r, R.soak.h, top, { spice: SPICES[1] }, { ms: 1100, wide: 0.3, fill: (x) => {
            R.soak.fill(1 - x);
            bin.heap.store(x);
          } });
          c.say(L('🍷 הציפורן מוכנה, והיא במקומה בין הסממנים', '🍷 The tziporen is ready, and in its place among the spices'), 'done');
          await h.up(260);
          await stay();
          await h.put();
        }
      },
    },
    {
      id: 'av-mishkal', plain: true,
      title: L('שוקלים אחד עשר סממנים', 'Weighing the eleven spices'),
      about: L(
        'צרי, ציפורן, חלבנה ולבונה, שבעים מנה מכל אחד. מור, קציעה, שיבולת נרד וכרכום, שישה עשר מנה מכל אחד. קושט שנים עשר, קילופה שלושה וקינמון תשעה. יחד הם שלוש מאות שישים ושמונה מנה.',
        'Tzori, tziporen, chelbenah and levonah, seventy maneh of each. Mor, ketziah, shibolet nerd and karkom, sixteen maneh of each. Twelve of kosht, three of kilufah and nine of kinamon. Together they are three hundred and sixty-eight maneh.',
      ),
      source: L('כריתות ו ע"א; רמב"ם כלי המקדש ב, ג', 'Keritot 6a; Rambam Klei HaMikdash 2:3'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(3),
      serve: async (c) => {
        begin(2);
        await c.go(byScale, L('עמדו מול המאזניים', 'Stand before the balance'), 1.6);
        await c.talk(elder(L('עכשיו שוקלים. שימו משקולות על כף אחת, לפי מה שכתוב במגילה, ושפכו מן הסממן על הכף השנייה, עד שהמאזניים עומדים ישר.', 'Now we weigh. Put stones on one pan, by what is written in the megillah, and pour of the spice onto the other pan, until the beam stands level.')));
        await mishkal(c);
        c.say(L(`⚖️ הכול יחד: 368 מנה, ${today(368).he}`, `⚖️ All together: 368 maneh, ${today(368).en}`), 'done');
        await c.talk(elder(L('שלוש מאות שישים ושמונה מנה. לא פחות, ולא יותר.', 'Three hundred and sixty-eight maneh. No less, and no more.')));
      },
    },
    {
      id: 'av-shechikah', plain: true,
      title: L('הדק היטב, היטב הדק', 'Fine and well, well and fine'),
      about: L(
        'שוחקים כל סממן לבדו במכתשת של נחושת, שהייתה במקדש מימות משה. בזמן השחיקה אומרים "הדק היטב, היטב הדק", כי הקול יפה לבשמים.',
        'Each spice is ground by itself, in a mortar of bronze that was in the Mikdash from the days of Moshe. While grinding they say "fine and well, well and fine", because the voice is good for the spices.',
      ),
      source: L('כריתות ו ע"ב; ערכין י ע"ב; רמב"ם כלי המקדש ב, ה', 'Keritot 6b; Arachin 10b; Rambam Klei HaMikdash 2:5'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(4),
      serve: async (c) => {
        begin(3);
        await c.go(byMortar, L('לכו אל מכתשת הנחושת', 'Go to the mortar of bronze'), 1.3);
        await c.talk(elder(L('שוחקים כל סממן לבדו, דק מאוד. ובזמן השחיקה אומרים, הדק היטב, היטב הדק. הקול יפה לבשמים.', 'Each spice is ground by itself, very fine. And while grinding we say: fine and well, well and fine. The voice is good for the spices.')));
        for (const [n, i] of YOURS.entries()) await grind(c, i, YOURS.slice(0, n));
        await hours(c, L('המשפחה שוחקת את שאר הסממנים, כל אחד לבדו, ומעבירה כל אחד לקערה הגדולה…', 'The family grinds the other spices, each by itself, and moves each into the great basin…'), () => show(4));
      },
    },
    {
      id: 'av-iruv', plain: true,
      title: L('מערבים את הכול', 'Mixing it all'),
      about: L(
        'אחרי השחיקה מערבים את כל הסממנים יחד. מוסיפים רובע הקב של מלח סדומית, ומעט כיפת הירדן ומעלה עשן. דבש לא מוסיפים, גם לא מעט, כי הוא פוסל את הקטורת.',
        'After the grinding all the spices are mixed together. A quarter kav of salt of Sedom is added, and a little kippat haYarden and maaleh ashan. No honey is added, not even a little, because it makes the ketoret unfit.',
      ),
      source: L('רמב"ם כלי המקדש ב, ג; ב, ה; ב, ח; כריתות ו ע"א', 'Rambam Klei HaMikdash 2:3, 2:5, 2:8; Keritot 6a'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(5),
      serve: async (c) => {
        begin(4);
        const target = c.spot(rim().x, R.at.y, rim().z, [2.2, 1.6, 2.2]);
        const look = rim();
        await c.go(byMix, L('לכו אל הקערה הגדולה', 'Go to the great basin'), 1.5);
        await c.talk(elder(L('ועכשיו מה שמוסיפים בלי לשקול. רובע הקב מלח סדומית, מעט כיפת הירדן, ומעט מן העשב שמעלה עשן.', 'And now what is added without weighing: a quarter kav of salt of Sedom, a little kippat haYarden, and a little of the plant that makes the smoke rise.')));
        const heapTop = at(R.mix.at.x, R.mix.at.z, R.mix.bed.top + 0.12);
        await c.press(R.salt, L('להוסיף מלח סדומית', 'Add salt of Sedom'), L('המלח בכלי הכסף שעל השולחן. לחצו E', 'The salt is in the silver vessel on the table. Press E'), { where: byMix, hit: [0.5, 0.5, 0.5] });
        await addToMix(c, R.salt, 0.16, 0xf4f2ea, () => void sprinkleSalt(life, () => heapTop, { spread: 0.4, height: 0.6, ms: 2000 }));
        await c.press(R.kippah, L('להוסיף כיפת הירדן', 'Add kippat haYarden'), L('עכשיו מעט כיפת הירדן, מן הכלי הקטן. לחצו E', 'Now a little kippat haYarden, from the small vessel. Press E'), { where: byMix, hit: [0.36, 0.5, 0.36] });
        await addToMix(c, R.kippah, 0.11, 0xc9a83a);
        await c.press(R.smoke, L('להוסיף מעלה עשן', 'Add maaleh ashan'), L('ומעט מעלה עשן, מתיבת הזהב הסגורה. לחצו E', 'And a little maaleh ashan, from the closed golden box. Press E'), { where: byMix, hit: [0.4, 0.6, 0.4] });
        await addToMix(c, R.smoke, 0.14, 0x7a8a4a);
        await c.talk(elder(L('העשב הזה הוא הסוד שלנו. בזכותו העשן עולה ישר כמו מקל.', 'This plant is our secret. Because of it the smoke goes up straight as a stick.')));
        // the honey
        const y = folk.young!;
        const near = at(R.mix.at.x, 0.55);
        walking.add(y);
        const jar = add(new Group());
        jar.add(new Mesh(new LatheGeometry([[0, -0.2], [0.13, -0.2], [0.21, -0.05], [0.2, 0.08], [0.13, 0.17], [0.16, 0.23], [0.13, 0.23], [0.1, 0.16], [0, 0.14]].map(([a, b]) => new Vector2(a, b)), 28), new MeshStandardMaterial({ color: 0x9c5a38, roughness: 0.85 })));
        const honey = new Mesh(new CylinderGeometry(0.12, 0.12, 0.01, 20), new MeshStandardMaterial({ color: 0xc27a12, roughness: 0.1 }));
        honey.position.y = 0.2;
        jar.add(honey);
        const stop = life.addUpdatable({
          update: () => {
            const a = y.root.rotation.y;
            jar.position.copy(y.root.position).add(new Vector3(Math.cos(a) * 0.8, 2.05, -Math.sin(a) * 0.8));
            holdBowl(y, jar.position);
          },
        });
        const noHoney = () => {
          stop();
          letGo(y);
          gone(jar);
        };
        c.onEnd(noHoney);
        await y.walkTo(near.x, near.z);
        y.faceTowards(life.eye.x, life.eye.z);
        await walk(c, byMix, y.root.position.clone().add(new Vector3(0, 2.7, 0)));
        const answer = await c.ask(young(L('אולי נוסיף גם קצת דבש? הריח יהיה כל כך טוב, שאף אחד לא יוכל לעמוד בפניו!', 'Shall we add a little honey too? It would smell so good that nobody could resist it!')), [
          { id: 'no', label: L('לא. דבש פוסל את הקטורת', 'No. Honey makes the ketoret unfit') },
          { id: 'yes', label: L('כן, רק קצת', 'Yes, just a little') },
        ]);
        await c.talk(answer === 'no'
          ? elder(L('נכון מאוד. התורה אמרה, כי כל שאור וכל דבש לא תקטירו. אפילו מעט דבש פוסל את הכול.', 'Quite right. The Torah said: no leaven and no honey shall you burn. Even a little honey makes all of it unfit.'))
          : elder(L('עצרו! התורה אמרה, כי כל שאור וכל דבש לא תקטירו. אפילו מעט דבש היה פוסל את כל העבודה שלנו.', 'Stop! The Torah said: no leaven and no honey shall you burn. Even a little honey would make all our work unfit.')));
        noHoney();
        const b = at(...places.young);
        void Promise.resolve(y.walkTo(b.x, b.z)).then(() => walking.delete(y)).catch(() => undefined);
        await c.press(target, L('לערבב', 'Mix'), L('עכשיו מערבבים היטב. הביטו בקערה ולחצו E', 'Now mix it well. Look at the basin and press E'), { where: byMix, look, range: 9 });
        await mixing(c);
        c.say(L('🌿 הקטורת מעורבת היטב', '🌿 The ketoret is well mixed'), 'done');
        await c.sleep(900);
      },
    },
    {
      id: 'av-siyum', plain: true,
      title: L('מנה לכל יום', 'A maneh for every day'),
      about: L(
        'שלוש מאות שישים וחמישה מנה הם כנגד ימות השנה, מנה לכל יום. חצי מנה מקטירים בבוקר וחצי בין הערביים. משלושת המנים הנותרים הכהן הגדול ממלא את חופניו ביום הכיפורים.',
        'Three hundred and sixty-five maneh are for the days of the year, a maneh for each day. Half a maneh is offered in the morning and half in the afternoon. From the three that are left the Kohen Gadol fills his hands on Yom Kippur.',
      ),
      source: L('כריתות ו ע"א-ע"ב; רמב"ם כלי המקדש ב, ג; יומא לח ע"א', 'Keritot 6a-b; Rambam Klei HaMikdash 2:3; Yoma 38a'),
      garments: L('בגדים לבנים פשוטים', 'Plain white clothes'),
      result: () => show(6),
      serve: async (c) => {
        begin(5);
        const mid = at(R.mix.at.x, R.mix.at.z, R.mix.bed.top);
        /** From the great basin you bring it in a bowl: `left` of it stays there. */
        const bring = async (jar: Group, r: number, h: number, left: number) => {
          const b = R.bowl;
          const from = b.getWorldPosition(new Vector3());
          const load = left > 0 ? 1 : 0.55;
          const spot0 = { x: R.at.x + 4.72, z: from.z };
          await walk(c, spot0, from);
          const held = await take(c, b, 0.42, 0.22);
          await held.up();
          await walk(c, byMix, mid);
          const tween = tweens(life, c);
          const away = mid.clone().sub(life.eye).setY(0).normalize();
          // it digs in, and comes up full
          const dig = reach(at(R.mix.at.x, R.mix.at.z + 0.35, R.mix.bed.top + 0.1));
          const start = b.position.clone();
          await held.to(dig.clone().add(new Vector3(0, 0.12, 0)), 360);
          await tween(380, (x) => void tipped(held, away, 0.75 * Math.sin(Math.PI * x)));
          c.chime(0.24, 'ash');
          b.load.visible = true;
          const full0 = left > 0 ? 1 : 0.1;
          await tween(380, (x) => {
            b.load.scale.setScalar(load * (0.4 + 0.6 * x));
            R.mix.bed.put(SPICES, full0 + (left - full0) * x);
          });
          await held.to(start, 260);
          await held.up(160);
          const mouth = jar.localToWorld(new Vector3(0, h, 0));
          await walk(c, { x: R.at.x + 4.6, z: mouth.z }, mouth);
          await pourOut(c, held, 0.42, 0.3, mouth.clone().add(new Vector3(-0.12, 0.05, 0)), { color: 0x7a4a2a }, { ms: 1200, wide: r * 0.45, fill: (x) => {
            b.load.scale.setScalar(load * (1 - x * 0.98));
            if (x >= 1) b.load.visible = false;
          } });
          // and you close its lid: it lies on its hinge
          const lid = lidOf(jar);
          await held.up(260);
          await tween(420, (x) => (lid.rotation.z = OPEN * (1 - x * x)));
          c.chime(0.3, 'place');
          return async () => {
            await walk(c, spot0, from);
            await held.put();
          };
        };
        await c.go(byMix, L('לכו אל הקערה הגדולה', 'Go to the great basin'), 1.5);
        const target = c.spot(rim().x, R.at.y, rim().z, [2.2, 1.6, 2.2]);
        await c.press(target, L(`למלא 365 מנה (${today(365).he})`, `Fill in 365 maneh (${today(365).en})`), L('מלאו קערה מן הקטורת, ושאו אותה אל כלי הכסף הגדול שליד הדלת. לחצו E', 'Fill a bowl with the ketoret, and carry it to the great silver vessel by the door. Press E'), { where: byMix, look: mid, range: 9 });
        await (await bring(R.store.year, 0.6, 1.35, 0.1))();
        await walk(c, byMix, folk.elder!.root.position.clone().add(new Vector3(0, 3, 0)));
        await c.talk(elder(L('שלוש מאות שישים וחמישה מנה לימות השנה, מנה לכל יום. חצי בבוקר, וחצי בין הערביים.', 'Three hundred and sixty-five maneh for the days of the year, a maneh for each day. Half in the morning, and half in the afternoon.')));
        await c.press(target, L(`למלא 3 מנים (${today(3).he})`, `Fill in 3 maneh (${today(3).en})`), L('נשארו שלושה מנים. מלאו מהם את כלי הזהב הקטן שליד הדלת, ולחצו E', 'Three maneh are left. Fill the small golden vessel by the door with them, and press E'), { where: byMix, look: mid, range: 9 });
        const back = await bring(R.store.kippur, 0.26, 0.6, 0);
        await back();
        await walk(c, byMix, folk.elder!.root.position.clone().add(new Vector3(0, 3, 0)));
        await c.talk(elder(L('ושלושה מנים לכהן הגדול, ליום הכיפורים. בערב יום הכיפורים שוחקים אותם שוב, כדי שהקטורת תהיה דקה מן הדקה.', 'And three maneh for the Kohen Gadol, for Yom Kippur. On the eve of Yom Kippur they are ground again, so that the ketoret is the finest of the fine.')));
        // and in the Heichal: straight up from the golden Mizbeach
        const anchor = find('anchor:ketoret-smoke');
        if (anchor) {
          const top = anchor.getWorldPosition(new Vector3());
          const column = add(new SmokeColumn(0.22, 0.22, 26, true));
          column.position.copy(top);
          column.update(9); // (it has been rising for a while)
          const stop = life.addUpdatable(column);
          const end = () => {
            stop();
            gone(column);
            cinema.stop();
          };
          c.onEnd(end);
          void cinema.play((t, cam) => {
            const x = ease(Math.min(1, t / 11));
            cam.position.set(top.x + 8 - x, top.y + 0.6 + x * 0.8, top.z + 2.2);
            cam.lookAt(top.x, top.y + 2.2 + x * 1.8, top.z);
            besideCard(cam);
          }, Infinity);
          await c.sleep(1200);
          await c.talk(elder(L('ראו את הקטורת שלנו על מזבח הזהב. העשן עולה ישר כמו מקל, ולא מתפזר לכאן ולכאן.', 'See our ketoret on the golden Mizbeach. The smoke goes up straight as a stick, and does not scatter here and there.')));
          await c.sleep(1200);
          end();
        }
        await c.talk(elder(L('ועוד דבר נוהגים במשפחה שלנו. מעולם לא יצאה כלה מבושמת מן הבתים שלנו, כדי שלא יאמרו, ממעשה הקטורת היא מתבשמת.', 'And one more custom our family has. Never did a bride go out perfumed from our homes, so that nobody should say: she perfumes herself with what is made for the ketoret.')));
      },
    },
  ];

  let far = false;
  let fine = true;
  return {
    steps,
    reset: () => {
      for (const p of extra.splice(0)) p.remove();
      folk.elder = folk.brother = folk.young = undefined;
      workersAway.in = null;
      show(null);
    },
    update: (dt) => {
      // the small things aren't drawn from far away
      const d = life.eye.distanceToSquared(R.at);
      const away = d > 60 * 60;
      if (d < 24 * 24 !== fine) {
        fine = !fine;
        for (const h of [...R.bins.map((b) => b.heap), ...R.vessels.map((v) => v.heap)]) h.detail(fine);
      }
      if (away !== far) R.small.visible = !(far = away);
      if (away) return;
      turnToYou(dt);
      const [w, e] = [weigh.stones, weigh.spice];
      const goal = Math.max(-1, Math.min(1, ((w - e) / Math.max(w, e, 1)) * 1.6)) * 0.13;
      if (Math.abs(goal - weigh.tilt) > 0.0004) R.scale.tilt((weigh.tilt += (goal - weigh.tilt) * Math.min(1, dt * 5)));
    },
  };
}
