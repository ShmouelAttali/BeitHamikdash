import { Box3, Color, Group, CylinderGeometry, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector2, Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import { SmokeColumn } from '../engine/fx/fire';
import type { Label } from '../engine/interact';
import { PLAIN } from '../engine/player-body';
import { lang } from '../ui/i18n';
import { avtinasRoom, BORIT, HALF, LARGE, OWN_HOLD, pestleAt, pestleModel, SCOOP } from '../world/avtinas';
import { Heap, pieceOf, SPICES, today, type Spice, type Vessel } from '../world/spices';
import { addPerson, Person, type Look } from '../world/people';
import { workersAway } from '../world/workers';
import { liquid } from './blood';
import { holdBowl, letGo } from './blood-row';
import { fistAt, fistPlace, ownHand, PALM, palmAt } from './hands';
import type { MoreKit } from './more-steps';
import { ease, ownScene, tweens } from './own-scene';
import { besideCard } from './pesach-tamid';
import type { Choice, Ctx, StepDef } from './runner';
import type { Line } from './talk';

/**
 * Scenario 5: one of the house of Avtinas makes the ketoret of the whole year (the room: world/avtinas.ts).
 *
 *  - the megillah of the spices, which the family taught to nobody else (Yoma 38a);
 *  - the tziporen is rubbed with nine kabin of borit karshina and then soaked in twenty-one kabin of wine of
 *    Kafrisin (Rambam, Klei HaMikdash 2:5; Keritot 6a);
 *  - eleven spices are weighed, 368 maneh in all (Keritot 6a; Rambam 2:3): the pan goes down under the stones, scoops
 *    of the spice go from its store onto the other pan until the beam stands level, and only then all that was weighed
 *    goes into a bowl of its own;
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
const SLOTS: [number, number][] = [[-0.3, -0.08], [0.41, -0.02], [0.05, 0.46], [0.1, -0.5], [0.44, -0.46], [0.46, 0.41], [-0.32, 0.48]];
/** The two you grind yourself. */
const YOURS = [0, 10];
const POUNDS = 7;
/** How far to your right you hold the pestle, and how it leans. */
const SIDE = 0.8;
const HOLD_LEAN = 0.24;
/** How much lower the scoop of the tziporen lies while its bin is empty. */
const SUNK = 0.34;
/** How far a hand on a scoop's handle is turned from straight across it. */
const GRIP = -0.75;
/** Your shoulder under your eye, and how far your arm reaches from it. */
const SHOULDER = 0.6;
const ARM = 1.1;
/** What is farther from you than this, you lean over to. */
const NEAR = 0.6;

export function avtinas(o: { k: MoreKit }): { steps: StepDef[]; reset: () => void; update: (dt: number) => void } {
  const { k } = o;
  const { life, L, S, y0, find } = k;
  const ground = k.ground ?? k.w.ground;
  const found = avtinasRoom();
  if (!found) return { steps: [], reset: () => undefined, update: () => undefined };
  const R = found;
  const at = (x: number, z: number, y = 0) => new Vector3(R.at.x + x, R.at.y + y, R.at.z + z);
  const spot = (x: number, z: number, yaw: number) => ({ ...S(R.at.x + x, R.at.z + z, yaw, y0), exact: true });
  const inside = spot(-1.6, -5.4, 118);
  const scroll = R.scroll.model.position;
  const byScale = spot(-3.6, 1.7, 0);
  const pans = R.scale.pans;
  /** By the pan of the stones, and by the pan of the spices. */
  const byStones = spot(pans.west.x, pans.west.z + 1.12, 0);
  const bySpice = spot(pans.east.x - 0.34, pans.east.z + 1.12, 0);
  /** Between that pan and the stand beside it. */
  const byStand = spot(pans.east.x + 1.15, pans.east.z + 1.28, 0);
  /** How far from the middle you stand at the tables along the east wall. */
  const EAST = HALF.x - 2.22;
  const byTable = spot(EAST - 0.03, -1.2, 270);
  const byMortar = spot(R.mortar.at.x, R.mortar.at.z + 1.18, 0);
  const byMix = spot(R.mix.at.x, R.mix.at.z + 1.32, 0);
  /** Between the mortar and the great basin. */
  const between = spot((R.mortar.at.x + R.mix.at.x) / 2, R.mix.at.z + 1.32, 0);
  /** At the ledge, before one of the spices. */
  const ledgeAt = R.vessels.map((v) => v.position.x);
  const byLedge = (i: number) => spot(ledgeAt[i], HALF.z - 2.42, 180);

  // ---------- how far the work has come ----------
  const homes = new Map<Object3D, { parent: Object3D; at: Vector3; turn: Quaternion }>();
  for (const v of [R.borit, R.jug, R.soak, R.salt, R.kippah, R.smoke, R.bowl, R.mix.scoop, R.mix.paddle, ...R.vessels, ...R.bins.map((b) => b.box), ...R.bins.map((b) => b.scoop), ...R.stones.map((s) => s.model)]) homes.set(v, { parent: v.parent!, at: v.position.clone(), turn: v.quaternion.clone() });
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
    if (!f) return;
    f.visible = on;
    f.scale.setScalar(1);
    f.position.setX(0).setZ(0);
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
      if (stage !== null && n < 2 && i === 1) R.bins[i].scoop.position.y -= SUNK; // (it lies in the empty bin)
    });
    // before it is ready the tziporen waits in the basin on the table
    R.soak.heap.clean(false);
    R.soak.fill(stage !== null && n < 2 ? 1 : 0);
    R.soak.wine.visible = R.soak.dust.visible = false;
    R.soak.heap.dust(0);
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
    weigh.held = false;
    R.scale.tilt((weigh.tilt = 0));
    R.scale.tip(0);
    for (const v of [R.store.year, R.store.kippur]) lidOf(v).rotation.z = stage === null || n >= 6 ? 0 : OPEN;
    lidOf(R.smoke).rotation.z = 0;
    if (n >= 4) {
      // all is in the basin: the scoop is laid on the table, out of the way of the paddle
      R.mix.scoop.position.set(HALF.x - 0.42, 1.52, 3.1);
      R.mix.scoop.rotation.set(0.05, 0, 0);
    }
    drawScroll();
  };
  /** What lies in the two pans, in maneh. The beam goes down to the heavier. `held`: hands are on the pan. */
  const weigh = { stones: 0, spice: 0, tilt: 0, held: false };
  /** The more there is on one side over the other, the lower it goes; one maneh is seen too. */
  const leaning = () => {
    const d = weigh.stones - weigh.spice;
    return Math.sign(d) * 0.2 * Math.min(1, Math.abs(d) / 88) ** 0.5;
  };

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
  const places = { elder: [0.9, -2.7], brother: [1.6, -1.1], young: [4.4, -3.4] } as const;
  const family = () => {
    workersAway.in = new Box3(at(-9, -8, -1), at(9, 8, 8));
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
  /** What you carry goes with you once your eyes are in their place for this frame; before that it would shake. */
  const carrying = new Set<() => void>();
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
  const CELL = 0.22;
  const [WX, WZ] = [HALF.x - 0.3, HALF.z - 0.3];
  const [NX, NZ] = [Math.round((WX * 2) / CELL), Math.round((WZ * 2) / CELL)];
  /** A crate of the store stands on the floor by the balance. */
  let crate = false;
  /** Whose way is looked for (null: yours). */
  let going: Person | null = null;
  const free = (x: number, z: number, wide = 0.27) =>
    Math.abs(x) < WX && Math.abs(z) < WZ &&
    !R.solid.round.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r + wide) ** 2) &&
    !R.solid.box.some(([x0, x1, z0, z1]) => x > x0 - wide && x < x1 + wide && z > z0 - wide && z < z1 + wide) &&
    !(crate && Math.abs(x - R.scale.floor.x) < 0.56 + wide && Math.abs(z - R.scale.floor.z) < 0.8 + wide) &&
    !(going && Math.hypot(life.feet.x - R.at.x - x, life.feet.z - R.at.z - z) < 0.55 + wide) &&
    !extra.some((p) => p !== going && Math.hypot(p.root.position.x - R.at.x - x, p.root.position.z - R.at.z - z) < 0.75 + wide);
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
      for (let i = 0; i < NX * NZ; i++) {
        const q = mid(i);
        const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
        if (d < least && free(q.x, q.z)) [least, best] = [d, i];
      }
      return best;
    };
    const mid = (i: number): XZ => ({ x: -WX + ((i % NX) + 0.5) * CELL, z: -WZ + (Math.floor(i / NX) + 0.5) * CELL });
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
        const [x, z] = [(i % NX) + dx, Math.floor(i / NX) + dz];
        if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
        const j = z * NX + x;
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
    const ms = Math.max(240 + Math.abs(by) * 400, (total / speed) * 1000 + (total > 0.2 ? 180 : 0), Math.abs(pitch1 - pitch0) * 400);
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
      for (const f of carrying) f();
    });
    free0();
  };

  /** Two hands at the two sides of a thing `r` wide with upright sides, `up` above its foot; you look toward -Z. */
  const beside = (r: number, up: number, near = 0.06) => {
    const g = new Group();
    for (const s of [1, -1] as const) {
      const h = ownHand(s, 'open');
      palmAt(h, new Vector3(s * r * 0.97, up, near), new Vector3(-0.12 * s, 0.05, -1), new Vector3(-s, 0.4, 0));
      g.add(h);
    }
    return g;
  };
  /** Where a bowl that is tipped is borne from below, on the slope of its side: how far from its middle (of its width), how high (of its height). */
  const SLOPE = { r: 0.74, h: 0.3 };
  /** Two hands at the sides of a bowl `r` wide and `h` high, under its rim: nothing of them, nor of the sleeves, comes into it. */
  const underneath = (r: number, h: number) => {
    const g = new Group();
    for (const s of [1, -1] as const) {
      const hand = ownHand(s, 'open');
      palmAt(hand, new Vector3(s * Math.max(0.12, r * 0.95), h * 0.44, 0.05), new Vector3(0.08 * s, 0, -1), new Vector3(-s, 0.5, 0));
      if (s < 0) hand.userData.under = { r: Math.max(0.1, r * SLOPE.r), y: h * SLOPE.h, slope: h / r };
      g.add(hand);
    }
    return g;
  };
  /** By its handle at its back, and the other hand under it: the jug, tipped to your left. */
  const byJug = () => {
    const g = new Group();
    const h = ownHand(1, 'grip');
    fistAt(h, 1, new Vector3(0.34, 0.5, 0), UP, new Vector3(-0.7, 0.1, -0.7));
    h.round = true;
    const l = ownHand(-1, 'open');
    l.userData.under = { r: 0.17, y: 0.1, slope: 0.8, always: true };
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
    /** It is moved by hand now. */
    free(): void;
    /** Your left hand comes from its side (0) under it (1): it bears it from below, and the right one tips it. */
    round: number;
  }
  const _spin = new Quaternion();
  const take = async (c: Ctx, thing: Object3D, r: number, high: number, o: { hands?: Group; pace?: number; down?: number; ahead?: number; turns?: boolean } = {}): Promise<Held> => {
    const tween = tweens(life, c);
    const pace = o.pace ?? 1;
    const hands = o.hands ?? underneath(r, high);
    const places = hands.children.map((h) => ({ h, at: h.position.clone(), turn: h.quaternion.clone(), under: h.userData.under as { r: number; y: number; slope: number; always?: boolean } | undefined }));
    const place = new Vector3();
    const below = new Object3D();
    /** It turns with you (a crate; a round thing need not). */
    let yaw0: number | null = null;
    const yawNow = () => {
      const g = facing();
      return Math.atan2(-g.x, -g.z);
    };
    add(hands);
    const free0 = still(c);
    let reached = 0; // the hands: 0 by your body .. 1 on it
    let carried = false; // it goes with you
    const tilt = new Quaternion();
    const held = { thing, tilt, round: 0 } as Held;
    const was = thing.quaternion.clone();
    const turn = new Quaternion();
    const hold = () => {
      if (carried) thing.position.copy(before(o.down ?? 1.12, o.ahead ?? 0.68));
      turn.setFromAxisAngle(UP, yawNow());
      if (thing.parent === life.scene) {
        thing.quaternion.copy(tilt);
        if (o.turns && yaw0 !== null) thing.quaternion.multiply(_spin.setFromAxisAngle(UP, yawNow() - yaw0));
        thing.quaternion.multiply(was);
      }
      thing.getWorldPosition(hands.position);
      hands.quaternion.copy(tilt).multiply(turn);
      // while they are on their way they come from below, by your sides
      const k = ease(reached);
      for (const { h, at, turn: t0, under } of places) {
        place.copy(at);
        h.quaternion.copy(t0);
        const x = under ? (under.always ? 1 : held.round) : 0;
        if (under && x > 0) {
          // its palm is upward, against the slope that is lowest now, a little toward you from the lip
          const [a, b] = [Math.cos(0.95), Math.sin(0.95)];
          const level = hands.quaternion.clone().invert().multiply(turn);
          const palm = new Vector3(a * under.slope, 1, -b * under.slope).normalize().addScaledVector(UP.clone().applyQuaternion(level), 0.8);
          palmAt(below, new Vector3(-a * under.r, under.y, b * under.r), new Vector3(0.45, 0, -1).applyQuaternion(level), palm);
          place.lerp(below.position, x);
          h.quaternion.slerp(below.quaternion, x);
        }
        h.position.copy(place);
        if (k >= 1) continue;
        const me = hands.worldToLocal(before(1.75, 0.35));
        me.x += Math.sign(at.x || (h as { side?: number }).side || 1) * 0.35;
        hands.updateMatrixWorld();
        h.position.lerpVectors(me, place, k);
      }
    };
    carrying.add(hold);
    const stop = life.addUpdatable({ update: hold });
    const follow = () => {
      carrying.delete(hold);
      stop();
    };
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
    yaw0 = yawNow();
    Object.assign(held, {
      free: () => void (carried = false),
      to: (p: Vector3, ms: number, arc = 0) => {
        carried = false;
        const from = thing.position.clone();
        return tween(ms * pace, (x) => void (thing.position.lerpVectors(from, p, ease(x)).y += arc * Math.sin(Math.PI * x)));
      },
      up: async (ms = 340) => {
        const from = thing.position.clone();
        carried = false;
        await tween(ms * pace, (x) => void thing.position.lerpVectors(from, before(o.down ?? 1.12, o.ahead ?? 0.68), ease(x)));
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
    } satisfies Partial<Held>);
    return held;
  };
  /** Tipped away from you by `a`. */
  const tipped = (h: Held, away: Vector3, a: number) => h.tilt.setFromAxisAngle(away.clone().cross(UP).negate(), -a);

  /**
   * Where a thing pours: what is in it (`inside`) slides to its lowest edge (`lip`), `half` wide to each side along
   * `along`, and only there it falls, going on `out`.
   */
  interface Spout {
    inside: () => Vector3;
    lip: () => Vector3;
    along: Vector3;
    half: number;
  }
  /** Pieces of a spice (whole or ground) or grains run over the edge of a vessel down to `to`, for `ms`. */
  const run = (from: Spout, to: Vector3 | (() => Vector3), what: { spice?: Spice; color?: number }, ms: number, wide = 0.1): Promise<void> => {
    const whole = what.spice && pieceOf(what.spice);
    const n = whole ? Math.round(Math.min(190, (40 + 1100 * wide * wide) * (0.14 / whole.size) ** 1.2 * (ms / 900))) : Math.round(Math.min(1300, 0.75 * ms + 300));
    const m = add(new InstancedMesh(whole ? whole.geo : new IcosahedronGeometry(0.013, 0), whole ? whole.mat : new MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), n));
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = true;
    const c = new Color();
    // (as they lie in a heap: each a little darker or lighter)
    if (whole) for (let i = 0; i < n; i++) m.setColorAt(i, c.setScalar(1 - whole.shade * Math.random()));
    else {
      for (let i = 0; i < n; i++) m.setColorAt(i, c.set(what.color ?? 0x7a4a2a).multiplyScalar(0.78 + 0.4 * Math.random()));
    }
    const SLIDE = 170;
    const FALL = 270;
    const all = SLIDE + FALL;
    /** Powder runs in one stream, thicker in its middle. */
    const mid = () => (whole ? Math.random() * 2 - 1 : (Math.random() + Math.random() + Math.random()) / 1.5 - 1);
    const bits = Array.from({ length: n }, (_, i) => ({ t: (i / n) * (ms - all), a: Math.random() * 6.28, r: Math.sqrt(Math.random()) * wide, w: mid(), up: Math.random(), q: new Quaternion().random(), spin: new Vector3().randomDirection(), size: whole ? whole.size * (0.7 + 0.5 * Math.random()) : 0.6 + 1.1 * Math.random() ** 2, at: null as Vector3 | null }));
    const thick = whole ? whole.size * 0.35 : 0.03;
    const mat = new Matrix4();
    const [v, s, q, a, b0] = [new Vector3(), new Vector3(), new Quaternion(), new Vector3(), new Vector3()];
    return new Promise((done) => {
      let t = 0;
      const draw = () => {
        const end = typeof to === 'function' ? to() : to;
        const [inn, lip] = [from.inside(), from.lip()];
        bits.forEach((b, i) => {
          const x = t - b.t;
          if (x < 0 || x > all) return m.setMatrixAt(i, mat.makeScale(0, 0, 0));
          if (x < SLIDE) {
            // along the inside of the vessel, to its edge
            const k = (x / SLIDE) ** 1.5;
            a.copy(inn).addScaledVector(from.along, b.w * from.half * 1.2);
            b0.copy(lip).addScaledVector(from.along, b.w * from.half);
            v.lerpVectors(a, b0, k);
            v.y += thick * (0.5 + b.up);
          } else {
            b.at ??= lip.clone().addScaledVector(from.along, b.w * from.half).setY(lip.y + thick * (0.5 + b.up));
            const k = (x - SLIDE) / FALL;
            v.set(b.at.x + (end.x + Math.cos(b.a) * b.r - b.at.x) * k, b.at.y + (end.y - b.at.y) * (0.25 * k + 0.75 * k * k), b.at.z + (end.z + Math.sin(b.a) * b.r - b.at.z) * k);
          }
          m.setMatrixAt(i, mat.compose(v, q.setFromAxisAngle(b.spin, (x / all) * 4).multiply(b.q), s.setScalar(b.size)));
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
   * A scoop in your right hand: it digs in, goes with you as you walk, is turned over its left edge, and goes back to
   * its place.
   */
  interface Scooping {
    dig(from: Vector3, o?: { took?: () => void; full?: number; steep?: number }): Promise<void>;
    /** It goes with you as you walk. */
    hold(): Promise<void>;
    /** What is in it runs out over `to`, till `keep` of it is left. */
    pour(to: Vector3 | (() => Vector3), o: { clear?: number; keep?: number; ms?: number; wide?: number; gave: (x: number) => void }): Promise<void>;
    back(): Promise<void>;
    /** Your feet are free while you hold it, or stay where they are while you work with it. */
    walkFree(on: boolean): void;
  }
  /** As one holds a ladle: the palm to the left, the thumb along the handle toward the pan, your arm coming down to it from behind. */
  const scoopGrip = (hand: Object3D) => {
    const p = new Vector3(0, 0.175, SCOOP.hold);
    fistAt(hand, 1, p, new Vector3(0, -0.12, -1), new Vector3(-0.35, -1, 0));
    const palm = new Vector3(0, -1, 0).applyQuaternion(hand.quaternion);
    const q = new Quaternion().setFromAxisAngle(palm, GRIP);
    hand.quaternion.premultiply(q);
    hand.position.sub(p).applyQuaternion(q).add(p);
  };
  const takeScoop = async (c: Ctx, sc: Object3D, spice: Spice, o: { ground?: boolean; pace?: number; big?: number } = {}): Promise<Scooping> => {
    const tween = tweens(life, c);
    const pace = o.pace ?? 1;
    let free0 = still(c);
    const r = SCOOP.r * (o.big ?? 1);
    const load = new Heap(spice, r * 0.86, 77);
    load.position.y = 0.045 * (o.big ?? 1);
    load.ground(o.ground ? 1 : 0);
    load.clean(true);
    load.visible = false;
    let full = 1;
    const fill = (k: number, off = 0) => {
      load.amount(k, r * 0.86 * Math.cbrt(Math.max(0.001, k)), r * 0.42 * Math.cbrt(Math.max(0.001, k)));
      load.position.x = -off * r * 0.8;
    };
    const h0 = homes.get(sc)!;
    const rest = { at: h0.parent.localToWorld(h0.at.clone()), turn: sc.getWorldQuaternion(new Quaternion()) };
    // your hand goes to the handle
    const hand = ownHand(1, 'grip');
    scoopGrip(hand);
    sc.add(hand);
    sc.updateWorldMatrix(true, true);
    const goal = hand.position.clone();
    let carried = false;
    // the handle always comes toward your right shoulder
    const turn = new Quaternion();
    const aim = (p: Vector3, pitch: number, roll: number) => {
      const s = life.eye.addScaledVector(rightOf(facing()), 0.32).sub(p);
      return turn.setFromAxisAngle(UP, Math.atan2(s.x, s.z)).clone()
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll));
    };
    const along = () => before(0.92, 0.98).addScaledVector(rightOf(facing()), 0.03);
    const hold = () => {
      if (!carried) return;
      sc.position.copy(along());
      sc.quaternion.copy(aim(sc.position, -0.05, 0));
    };
    carrying.add(hold);
    const follow = life.addUpdatable({ update: hold });
    const end = () => {
      follow();
      carrying.delete(hold);
      hand.removeFromParent();
      load.removeFromParent();
      home(sc);
      free0();
    };
    c.onEnd(end);
    const come = (k: number) => hand.position.lerpVectors(sc.worldToLocal(before(1.7, 0.3).addScaledVector(rightOf(facing()), 0.4)), goal, ease(k));
    come(0);
    await tween(280 * pace, come);
    life.scene.attach(sc);
    sc.add(load);
    type At = [Vector3, number, number];
    const move = async (to: At, ms: number, arc = 0) => {
      carried = false;
      const [p, q] = [sc.position.clone(), sc.quaternion.clone()];
      const goalTurn = aim(...to);
      await tween(ms * pace, (x) => {
        const e = ease(x);
        sc.position.lerpVectors(p, to[0], e).y += arc * Math.sin(Math.PI * x);
        sc.quaternion.slerpQuaternions(q, goalTurn, e);
      });
    };
    const up = (p: Vector3, y: number) => p.clone().setY(p.y + y);
    return {
      walkFree: (on) => {
        free0();
        if (!on) free0 = still(c);
      },
      dig: async (from, d = {}) => {
        const steep = d.steep ?? 0;
        await move([up(from, 0.18), -0.75 - steep, 0], 260);
        await move([up(from, -0.07), -0.45 - steep, 0], 170);
        c.chime(0.16, 'ash');
        full = d.full ?? 1;
        fill(full);
        d.took?.();
        await move([up(from, 0.3), -0.05, 0], 230);
      },
      hold: async () => {
        carried = false;
        await move([along(), -0.05, 0], 220);
        carried = true;
      },
      pour: async (to, d) => {
        const at0 = typeof to === 'function' ? to() : to;
        const right = rightOf(facing());
        const clear = d.clear ?? 0.2;
        // its left edge comes over the place, and it turns round that edge
        const edge = new Vector3(-r * 0.98, r * 0.6, 0);
        const lip = up(at0, clear).addScaledVector(right, 0.05);
        const pose = (roll: number) => {
          const q = aim(lip, -0.05, roll);
          return { q, p: lip.clone().sub(edge.clone().applyQuaternion(q)) };
        };
        carried = false;
        const first = pose(0.2);
        const [p, q] = [sc.position.clone(), sc.quaternion.clone()];
        await tween(300 * pace, (x) => {
          sc.position.lerpVectors(p, first.p, ease(x)).y += 0.08 * Math.sin(Math.PI * x);
          sc.quaternion.slerpQuaternions(q, first.q, ease(x));
        });
        const ms = (d.ms ?? 480) * pace;
        const [keep, was] = [d.keep ?? 0, full];
        const LAST = 1.75 - 0.75 * Math.min(1, keep * 2);
        const set = (roll: number) => {
          const e = pose(roll);
          sc.position.copy(e.p);
          sc.quaternion.copy(e.q);
        };
        await tween(140 * pace, (x) => set(0.2 + 0.45 * x));
        c.chime(0.14, 'ash');
        void run({
          inside: () => sc.localToWorld(new Vector3(-r * 0.35, r * 0.3, 0)),
          lip: () => sc.localToWorld(edge.clone()),
          along: facing(), half: r * 0.4,
        }, to, o.ground ? { color: spice.color } : { spice }, ms + 330, d.wide ?? 0.12);
        await tween(ms, (x) => {
          set(0.65 + (LAST - 0.65) * x);
          full = was * (1 - (1 - keep) * x);
          fill(full, 1 - Math.cbrt(full / was));
          d.gave(x);
        });
        await tween(170 * pace, (x) => set(LAST * (1 - ease(x))));
        fill(full, 0);
      },
      back: async () => {
        carried = false;
        // what is left in it goes back with it
        const [p, q] = [sc.position.clone(), sc.quaternion.clone()];
        await tween(330 * pace, (x) => {
          sc.position.lerpVectors(p, rest.at, ease(x)).y += 0.15 * Math.sin(Math.PI * x);
          sc.quaternion.slerpQuaternions(q, rest.turn, ease(x));
        });
        load.removeFromParent();
        home(sc);
        await tween(180 * pace, (x) => come(1 - x));
        end();
      },
    };
  };

  /**
   * What is in the thing you hold (`r` wide, `high`) is poured out at `into`. You hold it to the right, its left lip
   * over the place and its bottom over `rim` (what stands under it), and it turns round that lip: you see what runs
   * over it. `fill` gets how much has run down, and the way it goes.
   */
  const pourOut = async (c: Ctx, h: Held, r: number, high: number, into: Vector3 | (() => Vector3), what: { spice?: Spice; color?: number }, o: { rim: number; ms?: number; pace?: number; wide?: number; half?: number; fill: (x: number, side: Vector3) => void }) => {
    const tween = tweens(life, c);
    const pace = o.pace ?? 1;
    const front = facing();
    const right = rightOf(front);
    const left = right.clone().negate();
    const over = (typeof into === 'function' ? into() : into).clone().addScaledVector(right, 0.05);
    const edge = left.clone().multiplyScalar(r).addScaledVector(UP, high);
    const set = (a: number) => {
      h.tilt.setFromAxisAngle(front, -a);
      return over.clone().setY(o.rim + 0.13 + high * Math.max(0.12, Math.cos(a))).sub(edge.clone().applyQuaternion(h.tilt));
    };
    h.free();
    const from = h.thing.position.clone();
    const first = set(0);
    // you bend to it as far as your arms need, your eyes on the place
    const stooped = life.stoop;
    const stand = life.eye.setY(life.eye.y + stooped);
    const grip = set(0.95).add(new Vector3(0, high * 0.5, 0)).addScaledVector(right, r * 0.5);
    const away = grip.clone().sub(stand).setY(0);
    const lean = Math.min(0.65, Math.max(0, away.length() - NEAR));
    const wide = away.length() - lean + 0.25;
    const toward = away.normalize().multiplyScalar(lean);
    const low = Math.max(stooped, Math.min(1, stand.y - SHOULDER - grip.y - Math.sqrt(Math.max(0.12, ARM ** 2 - wide ** 2))));
    const seen = life.eye.addScaledVector(life.gaze, stand.distanceTo(over));
    const look = over.clone().addScaledVector(right, 0.03);
    const down = (x: number) => {
      life.stoop = stooped + (low - stooped) * x;
      life.over.copy(toward).multiplyScalar(x);
      life.look(seen.clone().lerp(look, x));
    };
    c.onEnd(() => {
      life.stoop = 0;
      life.over.set(0, 0, 0);
    });
    await tween(420 * pace, (x) => {
      down(ease(x));
      h.round = ease(x);
      h.thing.position.lerpVectors(from, first, ease(x)).y += 0.1 * Math.sin(Math.PI * x);
    });
    await tween(300 * pace, (x) => void h.thing.position.copy(set(0.95 * ease(x))));
    c.chime(0.22, 'ash');
    const ms = (o.ms ?? 900) * pace;
    void run({
      inside: () => left.clone().multiplyScalar(r * 0.45).addScaledVector(UP, high * 0.72).applyQuaternion(h.tilt).add(h.thing.position),
      lip: () => edge.clone().applyQuaternion(h.tilt).add(h.thing.position),
      along: front.clone(), half: o.half ?? r * 0.38,
    }, into, what, ms + 330, o.wide ?? r * 0.5);
    await tween(ms, (x) => {
      h.thing.position.copy(set(0.95 + 0.5 * x));
      o.fill(x, left);
    });
    await tween(380 * pace, (x) => {
      h.thing.position.copy(set(1.45 * (1 - ease(x))));
      h.round = 1 - ease(x);
      life.stoop = low + (stooped - low) * ease(x);
      life.over.copy(toward).multiplyScalar(1 - ease(x));
    });
  };
  /** You bend `down` to a thing that stands low, or stand up again (0). */
  const bend = async (c: Ctx, down: number, ms = 420): Promise<void> => {
    const from = life.stoop;
    if (from === down) return;
    if (!from) c.onEnd(() => (life.stoop = 0));
    await tweens(life, c)(ms, (x) => (life.stoop = from + (down - from) * ease(x)));
  };
  /** What is left of the powder in a small vessel, as it runs over its lip at `side`. */
  const sink = (v: Group, r: number, x: number, side?: Vector3) => {
    const f = v.getObjectByName('inside');
    if (!f) return;
    const k = Math.cbrt(Math.max(0, 1 - x));
    f.visible = x < 1;
    f.scale.setScalar(Math.max(0.01, k));
    f.position.setX(0).setZ(0);
    if (side) f.position.addScaledVector(side, r * 0.86 * (1 - k));
  };
  /** A small vessel on the side table: you take it, shake it out over the great basin and put it back. */
  const addToMix = async (c: Ctx, v: Group, r: number, color: number) => {
    const from = v.getWorldPosition(new Vector3());
    await walk(c, { x: R.at.x + EAST, z: from.z + 0.12 }, from);
    const lid = v.getObjectByName('lid');
    const h = await take(c, v, r, r * 0.9);
    await h.up();
    const top = at(R.mix.at.x, R.mix.at.z + 0.2, R.mix.bed.top + 0.1);
    await walk(c, byMix, top);
    if (lid) await tweens(life, c)(260, (x) => (lid.rotation.z = OPEN * ease(x)));
    await pourOut(c, h, r, r * (lid ? 1.2 : 0.9), top, { color }, { rim: R.at.y + 1.05, ms: 900, wide: 0.2, fill: (x, side) => sink(v, r, x, side) });
    if (lid) await tweens(life, c)(220, (x) => (lid.rotation.z = OPEN * (1 - ease(x))));
    await h.up(260);
    await walk(c, { x: R.at.x + EAST, z: from.z + 0.12 }, from);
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

  // ---------- the family at work beside you ----------
  /** What one of them bears in both hands before him: `ahead` of him, its foot `up` over the floor; `lean`: how far he bends. */
  interface Bearing {
    thing: Object3D;
    held: boolean;
    ahead: number;
    up: number;
    lean: number;
    /** Where his palms are on it: to each side, up, and away from him. */
    grip: Vector3;
    stop(): void;
  }
  const aheadOf = (p: Person) => new Vector3(Math.cos(p.root.rotation.y), 0, -Math.sin(p.root.rotation.y));
  const bear = (c: Ctx, p: Person, thing: Object3D, grip: Vector3, palm: Vector3): Bearing => {
    const b: Bearing = { thing, held: false, ahead: 0.9, up: 1.7, lean: 0, grip, stop: () => undefined };
    const q = new Quaternion();
    const off = life.addUpdatable({
      update: () => {
        const a = aheadOf(p);
        const right = rightOf(a);
        if (b.held) {
          thing.position.copy(p.root.position).addScaledVector(a, b.ahead).setY(R.at.y + b.up);
          thing.quaternion.setFromAxisAngle(UP, p.root.rotation.y + Math.PI / 2);
        }
        const at0 = thing.getWorldPosition(new Vector3());
        thing.getWorldQuaternion(q);
        const deep = new Vector3(0, 0, 1).applyQuaternion(q);
        p.gesture([['Spine', b.lean / 3], ['Spine01', b.lean / 3], ['Spine02', b.lean / 3]]);
        for (const s of [1, -1] as const) {
          p.put(s, {
            at: at0.clone().addScaledVector(right, s * b.grip.x).addScaledVector(UP, b.grip.y).addScaledVector(deep, b.grip.z),
            fingers: a.clone().addScaledVector(UP, -0.5 * Math.min(1, b.lean)),
            palm: right.clone().multiplyScalar(-s * palm.x).addScaledVector(UP, palm.y),
            pose: 'open',
          });
        }
      },
    });
    let over = false;
    b.stop = () => {
      if (over) return;
      over = true;
      off();
      letGo(p);
    };
    c.onEnd(b.stop);
    return b;
  };
  /** One of them walks there (in the room's own measures), round what stands in the way, and turns to `look`. */
  const send = async (c: Ctx, p: Person, to: XZ, look: XZ) => {
    going = p;
    const way = route({ x: p.root.position.x - R.at.x, z: p.root.position.z - R.at.z }, to);
    going = null;
    p.speed = 5;
    for (const q of way) {
      c.onEnd(() => undefined); // (ends here when the step is over)
      await p.walkTo(R.at.x + q.x, R.at.z + q.z);
    }
    const from = p.root.rotation.y;
    const by = Math.atan2(-(look.z - to.z), look.x - to.x) - from;
    const turn = Math.atan2(Math.sin(by), Math.cos(by));
    await tweens(life, c)(120 + Math.abs(turn) * 170, (x) => p.face(((from + turn * ease(x)) * 180) / Math.PI));
  };
  const change = (c: Ctx, b: Bearing, to: Partial<Pick<Bearing, 'ahead' | 'up' | 'lean'>>, ms: number, grip?: Vector3) => {
    const from = { ahead: b.ahead, up: b.up, lean: b.lean };
    const g = b.grip.clone();
    return tweens(life, c)(ms, (x) => {
      const e = ease(x);
      for (const k of ['ahead', 'up', 'lean'] as const) if (to[k] !== undefined) b[k] = from[k] + (to[k]! - from[k]) * e;
      if (grip) b.grip.lerpVectors(g, grip, e);
    });
  };
  /** How he holds a crate as he walks, and as it stands on the floor. */
  const CRATE = { walk: new Vector3(0.72, -0.05, -0.12), low: new Vector3(0.72, 0.22, 0.05), palm: new Vector3(1, 0.45, 0) };
  /** He stands at the corner of its place on the floor, out of your way. */
  const byCrate = { x: R.scale.floor.x - 0.88, z: R.scale.floor.z + 0.98 };
  const crateIn = async (c: Ctx, p: Person, i: number) => {
    walking.add(p);
    const { box } = R.bins[i];
    const at0 = homes.get(box)!.at;
    const by = { x: at0.x, z: HALF.z - 2.42 };
    await send(c, p, by, at0);
    const b = bear(c, p, box, CRATE.walk.clone(), CRATE.palm);
    await change(c, b, { lean: 0.75 }, 380);
    life.scene.attach(box);
    b.ahead = at0.z - by.z;
    b.up = at0.y;
    b.held = true;
    c.chime(0.14, 'wood');
    await change(c, b, { up: at0.y + 0.75, lean: 0.6 }, 330);
    await change(c, b, { ahead: 0.98, up: 1.75, lean: 0.08 }, 420);
    await send(c, p, byCrate, R.scale.floor);
    // he bends first, and his hands go down with the crate
    await change(c, b, { up: 1.35, lean: 0.75 }, 330);
    await change(c, b, { ahead: Math.hypot(byCrate.x - R.scale.floor.x, byCrate.z - R.scale.floor.z), up: R.scale.floor.y, lean: 1.35 }, 560, CRATE.low);
    b.held = false;
    crate = true;
    c.chime(0.22, 'place');
    await change(c, b, { lean: 0 }, 420);
    b.stop();
    walking.delete(p);
  };
  const crateOut = async (c: Ctx, p: Person, i: number) => {
    walking.add(p);
    const { box } = R.bins[i];
    const at0 = homes.get(box)!.at;
    await send(c, p, byCrate, R.scale.floor);
    const b = bear(c, p, box, CRATE.low.clone(), CRATE.palm);
    await change(c, b, { lean: 1.35 }, 420);
    b.ahead = Math.hypot(byCrate.x - R.scale.floor.x, byCrate.z - R.scale.floor.z);
    b.up = R.scale.floor.y;
    b.held = true;
    crate = false;
    await change(c, b, { ahead: 0.98, up: 1.75, lean: 0.08 }, 560, CRATE.walk);
    const by = { x: at0.x, z: HALF.z - 2.42 };
    await send(c, p, by, at0);
    await change(c, b, { ahead: at0.z - by.z, up: at0.y + 0.75, lean: 0.6 }, 420);
    await change(c, b, { up: at0.y, lean: 0.75 }, 300);
    b.held = false;
    home(box);
    c.chime(0.14, 'wood');
    await change(c, b, { lean: 0 }, 300);
    b.stop();
    walking.delete(p);
  };
  /** Behind the stand, on its far side from you. */
  const byPan = { x: R.scale.stand.x + 0.12, z: R.scale.stand.z - 0.98 };
  const onStand = (v: Vessel) => R.scale.stand.clone().add(new Vector3((v.r - 0.5) * 0.45, 0.02, 0)); // (a small bowl stands nearer to the pan)
  const bowlGrip = (v: Vessel) => new Vector3(v.r * 0.95, v.h * 0.44, 0);
  const bowlPalm = new Vector3(1, 0.5, 0);
  const bowlIn = async (c: Ctx, p: Person, v: Vessel) => {
    walking.add(p);
    const at0 = homes.get(v)!.at;
    const by = { x: at0.x, z: HALF.z - 2.42 };
    await send(c, p, by, at0);
    const b = bear(c, p, v, bowlGrip(v), bowlPalm);
    await change(c, b, { lean: 0.2 }, 300);
    life.scene.attach(v);
    b.ahead = at0.z - by.z;
    b.up = at0.y;
    b.held = true;
    await change(c, b, { ahead: 0.8, up: 1.85, lean: 0.05 }, 320);
    const to = onStand(v);
    await send(c, p, { x: to.x, z: byPan.z }, to);
    await change(c, b, { ahead: to.z - byPan.z, up: to.y, lean: 0.55 }, 420);
    b.held = false;
    c.chime(0.2, 'place');
    await change(c, b, { lean: 0 }, 260);
    b.stop();
  };
  const bowlOut = async (c: Ctx, p: Person, v: Vessel) => {
    const at0 = homes.get(v)!.at;
    const to = onStand(v);
    await send(c, p, { x: to.x, z: byPan.z }, to);
    const b = bear(c, p, v, bowlGrip(v), bowlPalm);
    await change(c, b, { lean: 0.55 }, 260);
    b.ahead = to.z - byPan.z;
    b.up = to.y;
    b.held = true;
    await change(c, b, { ahead: 0.8, up: 1.85, lean: 0.05 }, 340);
    const by = { x: at0.x, z: HALF.z - 2.42 };
    await send(c, p, by, at0);
    await change(c, b, { ahead: at0.z - by.z, up: at0.y, lean: 0.2 }, 340);
    b.held = false;
    home(v);
    c.chime(0.2, 'place');
    await change(c, b, { lean: 0 }, 220);
    b.stop();
    walking.delete(p);
  };

  // ---------- the weighing ----------
  const mishkal = async (c: Ctx) => {
    const tween = tweens(life, c);
    const on = new Set<number>();
    const west = R.scale.west.getObjectByName('load')!;
    const east = R.scale.east.getObjectByName('load')!;
    c.onEnd(() => {
      east.clear();
      crate = false;
    });
    const sum = () => [...on].reduce((a, i) => a + R.stones[i].maneh, 0);
    /** What was weighed runs over the edge of the pan, which is tipped more and more, into the bowl. */
    const runOff = async (heap: Heap, v: Vessel, s: Spice, pace: number) => {
      const tween = tweens(life, c);
      const { dish, r } = R.scale;
      const ms = (s.maneh === 70 ? 1300 : 850) * pace;
      const wide = heap.r;
      c.chime(0.24, 'ash');
      void run({
        inside: () => dish.localToWorld(new Vector3(r * 0.35, 0.16, 0)),
        lip: () => dish.localToWorld(new Vector3(r + 0.03, 0.19, 0)),
        along: new Vector3(0, 0, 1), half: Math.min(0.22, v.r * 0.45),
      }, () => v.heap.getWorldPosition(new Vector3()).add(new Vector3(0, 0.03, 0)), { spice: s }, ms + 330, v.r * 0.5);
      await tween(ms, (x) => {
        R.scale.tip(0.36 + 0.24 * x);
        heap.amount(1 - x);
        // what is left runs together at the edge
        heap.position.x = Math.max(0, r * 0.86 - wide * Math.cbrt(1 - x)) * Math.min(1, x * 3);
        weigh.spice = (1 - x) * s.maneh;
        v.fill(x);
      });
      weigh.spice = 0;
      heap.removeFromParent();
    };
    /** Your two hands tip the pan toward the stand, and what was weighed runs over its edge into the bowl. */
    const tipPan = async (heap: Heap, v: Vessel, s: Spice, pace: number) => {
      const free0 = still(c);
      const { dish, r } = R.scale;
      weigh.held = true;
      const hands = ([[1, 0.62], [-1, 1.3]] as const).map(([side, a]) => ({ side, a, h: add(ownHand(side, 'grip')) }));
      const rimAt = (a: number) => dish.localToWorld(new Vector3(Math.cos(a) * (r + 0.02), 0.17, Math.sin(a) * (r + 0.02)));
      let k = 0;
      const hold = () => {
        R.scale.east.updateWorldMatrix(true, true);
        for (const { side, a, h } of hands) {
          const p = rimAt(a);
          fistAt(h, side, p, new Vector3(Math.sin(a), 0, -Math.cos(a)).multiplyScalar(side), new Vector3(-Math.cos(a), 0.25, -Math.sin(a)));
          if (k < 1) h.position.lerpVectors(before(1.7, 0.3).addScaledVector(rightOf(facing()), 0.35 * side), h.position, ease(k));
        }
      };
      const stop = life.addUpdatable({ update: hold });
      let over = false;
      const done = () => {
        if (over) return;
        over = true;
        stop();
        for (const x of hands) gone(x.h);
        free0();
        weigh.held = false;
        R.scale.tip(0);
        heap.removeFromParent();
      };
      c.onEnd(done);
      await tween(300 * pace, (x) => (k = x));
      await tween(420 * pace, (x) => R.scale.tip(0.36 * ease(x)));
      await runOff(heap, v, s, pace);
      await tween(380 * pace, (x) => R.scale.tip(0.6 * (1 - ease(x))));
      await tween(200 * pace, (x) => (k = 1 - x));
      done();
    };
    /** Your brother, behind the stand, does the same. */
    const heTips = async (p: Person, heap: Heap, v: Vessel, s: Spice) => {
      const tween = tweens(life, c);
      const { dish, r } = R.scale;
      weigh.held = true;
      walking.add(p);
      const mid = { x: pans.east.x + 0.45, z: pans.east.z };
      await send(c, p, { x: onStand(v).x, z: byPan.z }, mid);
      let lean = 0;
      const stop = life.addUpdatable({
        update: () => {
          R.scale.east.updateWorldMatrix(true, true);
          p.gesture([['Spine', lean / 3], ['Spine01', lean / 3], ['Spine02', lean / 3]]);
          for (const [side, a] of [[1, -1.25], [-1, -0.5]] as const) {
            const on = dish.localToWorld(new Vector3(Math.cos(a) * (r + 0.02), 0.17, Math.sin(a) * (r + 0.02)));
            p.put(side, fistPlace(side, on, new Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(-side), new Vector3(-Math.cos(a), 0.25, -Math.sin(a))));
          }
        },
      });
      let over = false;
      const done = () => {
        if (over) return;
        over = true;
        stop();
        letGo(p);
        weigh.held = false;
        R.scale.tip(0);
        heap.removeFromParent();
      };
      c.onEnd(done);
      await tween(300, (x) => (lean = 0.35 * ease(x)));
      await tween(380, (x) => R.scale.tip(0.36 * ease(x)));
      await runOff(heap, v, s, 0.85);
      weigh.spice = 0;
      heap.removeFromParent();
      await tween(320, (x) => R.scale.tip(0.6 * (1 - ease(x))));
      await tween(180, (x) => (lean = 0.35 * (1 - x)));
      done();
    };
    /** What each of them is still busy with; one errand after another. */
    let boy: Promise<void> = Promise.resolve();
    let bro: Promise<void> = Promise.resolve();
    /** The pan of the spices is empty again. */
    let empty: Promise<void> = Promise.resolve();
    const after = (was: Promise<void>, f: () => Promise<void>) => {
      const p = was.then(f);
      p.catch(() => undefined); // (the step was left; who waits for it is told)
      return p;
    };
    c.onEnd(() => {
      for (const p of [folk.young, folk.brother]) if (p) walking.delete(p);
    });
    let wrong = 0;
    const hint = (): Label => {
      const n = sum();
      const w = weighed.size;
      const next = SPICES.findIndex((_, i) => !weighed.has(i));
      if (!w && !n) return L('הביטו במשקולת ולחצו E: היא עולה על הכף השמאלית, והכף יורדת. מן הצרי צריך 70 מנה: 50 ועוד 20', 'Look at a stone and press E: it goes on the left pan, and the pan goes down. 70 maneh of tzori are needed: 50 and 20');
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
        const r = 0.098 * Math.cbrt(s.maneh) + 0.02;
        /** Before the pan, between its chains. */
        const door = () => pans.west.clone().setY(slot().y - R.at.y + 0.22).add(R.at).add(new Vector3(SLOTS[i][0] * 0.4, 0, 0.95));
        const slot = () => west.localToWorld(new Vector3(SLOTS[i][0], 0, SLOTS[i][1]));
        const onBench = homes.get(s.model)!.parent.localToWorld(s.home.clone());
        const byBench = { x: onBench.x + 1.2, z: onBench.z };
        if (on.has(i)) {
          await walk(c, byStones, slot());
          const h = await take(c, s.model, r, r * 0.6, { hands: beside(r, r * 0.6), pace: 0.8 });
          on.delete(i);
          weigh.stones = sum();
          await h.to(slot().add(new Vector3(0, 0.2, 0)), 160);
          await h.to(door(), 220);
          await h.up(220);
          await walk(c, byBench, onBench);
          await h.put();
        } else {
          await walk(c, byBench, onBench);
          const h = await take(c, s.model, r, r * 0.6, { hands: beside(r, r * 0.6), pace: 0.8 });
          await h.up();
          await walk(c, byStones, slot());
          await h.to(door(), 260);
          await h.to(slot().add(new Vector3(0, 0.2, 0)), 240);
          await h.to(slot().add(new Vector3(0, 0.01, 0)), 160);
          west.add(s.model);
          s.model.position.set(SLOTS[i][0], 0.01, SLOTS[i][1]);
          s.model.quaternion.copy(homes.get(s.model)!.turn);
          on.add(i);
          weigh.stones = sum(); // the pan goes down by what is on it
          await h.leave();
          await c.sleep(420);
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
      const pace = weighed.size < 2 ? 1 : 0.8;
      const quick = 5.6 / pace;
      const v = R.vessels[i];
      const place = v.getWorldPosition(new Vector3());
      const box = R.bins[i].box;
      const slot = box.getWorldPosition(new Vector3());
      // the whole crate comes down from the store and stands on the floor beside the balance
      const floor = at(R.scale.floor.x, R.scale.floor.z, R.scale.floor.y);
      const byFloor = { x: floor.x - 1.32, z: floor.z };
      const yours = !weighed.size; // the first you do from beginning to end; then the family brings and takes away
      const inHands = () => ({ hands: beside(0.74, -0.18, 0.36), pace, down: 1.2, ahead: 0.94, turns: true });
      const byBin = { x: slot.x, z: R.at.z + HALF.z - 2.24 };
      if (yours) {
        c.sub({ hint: L(`מורידים את הארגז של ה${s.he} מן המדף אל הרצפה, ליד המאזניים`, `The crate of the ${s.en} is taken down from the shelf to the floor, beside the balance`) });
        await walk(c, byBin, slot, quick);
        {
          const b = await take(c, box, 0.74, 0.5, inHands());
          await b.to(slot.clone().add(new Vector3(0, 1, 0)), 420);
          await b.up(420);
          await walk(c, byFloor, floor, 4.6 / pace);
          await Promise.all([bend(c, 1.15, 700), b.to(floor, 760)]);
          await b.leave();
          crate = true;
          await bend(c, 0);
        }
      } else {
        const [y, b] = [folk.young!, folk.brother!];
        boy = after(boy, () => crateIn(c, y, i));
        bro = after(bro, () => bowlIn(c, b, v));
        c.sub({ hint: L(`הצעיר מביא את הארגז של ה${s.he}, ואחיכם מביא את הכלי שלו`, `The youngest brings the crate of the ${s.en}, and your brother brings its bowl`) });
        // you see the crate taken down, and them at it
        await walk(c, bySpice, at(homes.get(R.bins[i].box)!.at.x - R.at.x, HALF.z - 1.3, 1.9), quick);
        await Promise.all([boy, empty]);
      }
      const heap = new Heap(s, 0.62 * Math.cbrt(s.maneh / 70), i + 31);
      heap.clean(true);
      heap.amount(0);
      east.add(heap);
      const pan = () => east.getWorldPosition(new Vector3());
      const onPan = () => pan().add(new Vector3(-0.12, 0.05 + 0.24 * Math.cbrt(weigh.spice / 70), 0.05));
      /** Of the spice itself, before its scoop. */
      const from = () => box.localToWorld(new Vector3(0.05, 0.08, -0.12));
      const SCOOPS = s.maneh === 70 ? (weighed.size ? [30, 27, 13] : [24, 22, 16, 8]) : s.maneh > 9 ? [s.maneh - 5, 5] : s.maneh === 9 ? [6, 3] : [3];
      let sc: Scooping | null = null;
      let n = 0;
      /** The scoop goes back into its crate. */
      const layScoop = async () => {
        await walk(c, bySpice, from(), quick);
        await bend(c, 0.7, 300);
        await sc!.back();
        sc = null;
        await bend(c, 0, 300);
      };
      // scoop after scoop onto the other pan, from where you stand: it goes down, and the stones come up. Between them you are free to walk
      for (;;) {
        const level = n >= SCOOPS.length;
        if (!n) await walk(c, life.feet.clone(), from(), quick);
        sc?.walkFree(true);
        const did = await c.choose([
          { id: 'add', object: box, range: 9, enabled: () => !level, label: n ? L(`להוסיף עוד ${s.he}`, `Add more ${s.en}`) : L(`לשים ${s.he} על הכף`, `Put ${s.en} on the pan`), hit: [1.3, 0.9, 1.1] },
          { id: 'fin', object: R.scale.east, range: 9, enabled: () => n > 0, label: L('לסיים את השקילה', 'Finish the weighing'), hit: [1.8, 1.2, 1.8] },
        ], { where: bySpice, hint: level
          ? L('המאזניים ישרים. הביטו במאזניים, ולחצו E כדי לסיים', 'The beam stands level. Look at the balance, and press E to finish')
          : L(`הביטו בארגז שעל הרצפה, ולחצו E כדי להוסיף ${s.he}, עד שהמאזניים יתיישרו`, `Look at the crate on the floor, and press E to add ${s.en}, until the beam stands level`) });
        if (did === 'fin') {
          if (level) break;
          await c.talk(elder(L('עוד לא. כף האבנים עדיין כבדה יותר.', 'Not yet. The pan of the stones is still heavier.')));
          continue;
        }
        sc?.walkFree(false);
        await walk(c, bySpice, from(), quick);
        await bend(c, 0.7, 300);
        sc ??= await takeScoop(c, R.bins[i].scoop, s, { pace, big: LARGE });
        const last = n === SCOOPS.length - 1;
        sc.walkFree(false);
        await sc.dig(from(), { steep: 0.4 });
        await Promise.all([bend(c, 0, 380), sc.hold()]);
        await walk(c, bySpice, onPan(), quick);
        const had = weigh.spice;
        // the last one runs slowly, till the beam stands level; what is left in the scoop goes back
        await sc.pour(onPan, { clear: 0.32, keep: last ? 0.45 : 0, ms: last ? 1300 : 520, wide: 0.16, gave: (x) => {
          weigh.spice = had + SCOOPS[n] * x;
          heap.amount(weigh.spice / s.maneh);
        } });
        weigh.spice = had + SCOOPS[n];
        n++;
        await sc.hold();
        if (last) {
          c.chime(0.3, 'place');
          c.say(L(`⚖️ ${s.he}: ${s.maneh} מנה, ${today(s.maneh).he}`, `⚖️ ${s.en}: ${s.maneh} maneh, ${today(s.maneh).en}`), 'done');
          if (!yours) {
            // he takes the crate back already
            await layScoop();
            const y = folk.young!;
            boy = after(boy, () => crateOut(c, y, i));
            await walk(c, bySpice, onPan(), quick);
          }
        }
      }
      weigh.spice = s.maneh;
      weighed.add(i);
      drawScroll();
      if (yours) c.sub({ hint: L('כל מה שנשקל עובר אל הכלי שלו', 'All that was weighed goes into its own bowl') });
      sc?.walkFree(false);
      if (yours) await layScoop();
      if (!yours) {
        const b = folk.brother!;
        empty = after(bro, () => heTips(b, heap, v, s));
        bro = after(empty, () => bowlOut(c, b, v));
        continue;
      }
      // the crate goes back to its place
      await walk(c, byFloor, floor, quick);
      {
        await bend(c, 1.15);
        const b = await take(c, box, 0.74, 0.5, inHands());
        crate = false;
        await Promise.all([bend(c, 0, 600 * pace), b.up(600)]);
        await walk(c, byBin, slot, 4.6 / pace);
        await b.to(slot.clone().add(new Vector3(0, 1, 0)), 420);
        await b.put();
      }
      // only now all of it goes into its bowl, which stands beside the pan
      const h = await take(c, v, v.r, v.h, { pace });
      await h.up();
      const stand = at(R.scale.stand.x, R.scale.stand.z, R.scale.stand.y);
      // (a small bowl stands nearer to the pan)
      stand.x -= (0.5 - v.r) * 0.45;
      await walk(c, byStand, stand, quick);
      // it comes in from the side, under the edge of the pan
      const byIt = stand.clone().add(new Vector3(0.42, 0.1, 0.12));
      const over = byIt.clone().add(new Vector3(0.1, 1, 0.1));
      await h.to(over, 260);
      await Promise.all([bend(c, 0.8, 380 * pace), h.to(byIt, 380)]);
      await h.to(stand.clone().add(new Vector3(0, 0.02, 0)), 200);
      await h.leave();
      await bend(c, 0.35, 260);
      // you stand before the edge that it runs over
      await walk(c, { x: R.at.x + pans.east.x + 0.62, z: R.at.z + pans.east.z + 1.22 }, at(pans.east.x + 0.62, pans.east.z + 0.1, 1.75), quick);
      await tipPan(heap, v, s, pace);
      await walk(c, byStand, stand, quick);
      // out from under the pan, and up
      await bend(c, 0.8, 260);
      const g = await take(c, v, v.r, v.h, { pace });
      await g.to(byIt, 220);
      await Promise.all([bend(c, 0, 380 * pace), g.to(over, 380)]);
      await g.up(260);
      await walk(c, byLedge(i), place, quick);
      await g.put();
      c.say(L('👨‍👦 מכאן המשפחה עוזרת לכם: הצעיר מביא את הארגזים, ואחיכם את הכלים', '👨‍👦 From here the family helps you: the youngest brings the crates, and your brother the bowls'), 'done');
    }
    c.sub({ hint: L('אחיכם מעביר את הסממן האחרון אל הכלי שלו', 'Your brother moves the last spice into its bowl') });
    await Promise.all([boy, bro]);
    for (const [p, to] of [[folk.young!, places.young], [folk.brother!, places.brother]] as const) {
      going = p;
      const way = route({ x: p.root.position.x - R.at.x, z: p.root.position.z - R.at.z }, { x: to[0], z: to[1] });
      going = null;
      walking.add(p);
      void (async () => {
        for (const q of way) await p.walkTo(R.at.x + q.x, R.at.z + q.z);
        walking.delete(p);
      })();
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
    /** While you pour and scoop it leans to the far left, out of the way. */
    const aside = new Vector3(0.75, 0, 0.66);
    let way = 0;
    /** The pestle stands in the mortar, leaning away from you till you take hold of it. */
    let up = 0;
    let lean = -0.42;
    /** You hold it at your right side: past your hands you see what is ground. */
    const toHold = toYou.clone().applyAxisAngle(UP, SIDE);
    const place = () => pestleAt(pestle, m, aside.clone().lerp(toHold, way).normalize(), up, lean);
    add(pestle);
    place();
    // from the bowl of what was weighed
    const spotOf = v.getWorldPosition(new Vector3());
    await c.press(v, L(`לקחת את ה${s.he}`, `Take the ${s.en}`), L(`קחו מן המדף את הכלי של ה${s.he} השקול, ולחצו E`, `Take the bowl of weighed ${s.en} from the ledge, and press E`), { where: byLedge(i), hit: [1.05, 0.7, 0.9], range: 14 });
    await walk(c, byLedge(i), spotOf);
    const h = await take(c, v, v.r, v.h);
    await h.up();
    await walk(c, byMortar, work);
    const heap = add(new Heap(s, 0.6, i + 90));
    const size = s.maneh === 70 ? 1 : 0.6;
    heap.position.copy(m).add(new Vector3(0, 0.5, 0));
    heap.clean(true);
    heap.amount(0);
    await pourOut(c, h, v.r, v.h, m.clone().add(new Vector3(0.05, 0.68, 0.2)), { spice: s }, { rim: m.y + R.mortar.rim, ms: 1100, wide: 0.24, fill: (x, side) => {
      v.pour(1 - x, side);
      heap.amount(x, 0.58 * size * Math.cbrt(x), 0.3 * size * Math.cbrt(x));
    } });
    await h.up(260);
    await walk(c, byLedge(i), spotOf);
    await h.put();
    await walk(c, byMortar, work);
    const free0 = still(c);
    // your right hand goes to the pestle, and it comes to you; your left steadies the mortar by its rim, so
    // nothing hides what is ground
    const right = ownHand(1, 'grip');
    fistAt(right, 1, new Vector3(0, OWN_HOLD.left + 0.25, 0), UP, new Vector3(0.8, 0.1, -0.5).applyAxisAngle(UP, -SIDE));
    right.round = true;
    pestle.add(right);
    const left = ownHand(-1, 'open');
    const outward = toYou.clone().multiplyScalar(0.86).addScaledVector(rightOf(toYou), 0.52).normalize();
    palmAt(left, m.clone().addScaledVector(outward, 0.84).setY(m.y + R.mortar.rim + 0.05), toYou.clone().negate().addScaledVector(rightOf(toYou), -0.35).normalize(), new Vector3(0, -1, 0));
    add(left);
    const hands = [{ hand: right, at: right.position.clone(), side: 1 }, { hand: left, at: left.position.clone(), side: -1 }];
    const come = (k: number) => {
      pestle.updateMatrixWorld();
      for (const x of hands) x.hand.position.lerpVectors(x.hand.parent!.worldToLocal(before(1.6, 0.35).addScaledVector(rightOf(facing()), 0.35 * x.side)), x.at, ease(k));
    };
    come(0);
    c.onEnd(() => {
      for (const x of hands) x.hand.removeFromParent();
      life.over.set(0, 0, 0);
      gone(pestle);
    });
    await tween(320, come);
    await tween(420, (x) => {
      life.over.copy(toYou).multiplyScalar(-0.32 * ease(x));
      lean = -0.42 + (0.42 + HOLD_LEAN) * ease(x);
      way = ease(x);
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
      life.over.copy(toYou).multiplyScalar(-0.32 * (1 - ease(x)));
      lean = HOLD_LEAN - (0.42 + HOLD_LEAN) * ease(x);
      way = 1 - ease(x);
      up = 1 - ease(x);
      place();
    });
    await tween(200, (x) => come(1 - x));
    free0();
    for (const x of hands) x.hand.removeFromParent();
    c.say(L(`✨ ${s.he} שחוק הדק`, `✨ The ${s.en} is ground fine`), 'done');
    // out of the mortar, into the great basin
    await c.press(target, L('להעביר לקערה הגדולה', 'Move it to the great basin'), L(`עכשיו מעבירים את ה${s.he} השחוק אל הקערה הגדולה, קערת התערובת. לחצו E`, `Now the ground ${s.en} goes into the great basin, where all of them are mixed. Press E`), { where: between, look: work, range: 9 });
    const all = [...done, i];
    const times = s.maneh === 70 ? 3 : 2;
    const from = m.clone().add(new Vector3(0.14, 0.62, 0.26));
    const byBoth = [{ x: byMortar.x + 0.4, z: byMortar.z }, { x: byMix.x - 0.45, z: byMix.z }];
    await walk(c, between, at((R.mortar.at.x + R.mix.at.x) / 2, R.mix.at.z + 0.1, 0.75));
    const sc = await takeScoop(c, R.mix.scoop, s, { ground: true, pace: 0.9 });
    for (let n = 0; n < times; n++) {
      await sc.hold();
      await walk(c, byBoth[0], from);
      await sc.dig(from, { took: () => heap.spread(0.6 * size * (1 - (0.55 * (n + 1)) / times), Math.max(0.01, 0.13 * size * (1 - (n + 1) / times))) });
      if (n === times - 1) heap.visible = false;
      await sc.hold();
      const to = () => at(R.mix.at.x, R.mix.at.z, R.mix.bed.top + 0.04).add(new Vector3(-0.1, 0, 0.3));
      await walk(c, byBoth[1], to());
      await sc.pour(to, { clear: Math.max(0.2, R.at.y + 1.05 - to().y), ms: 560, wide: 0.13, gave: (x) => inBasin(all, (n + x) / times) });
    }
    await sc.hold();
    await walk(c, between, R.mix.scoop.position.clone());
    await sc.back();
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
    await walk(c, { x: R.at.x + EAST + 0.2, z: R.at.z + 1.6 }, stands.clone().add(new Vector3(0.5, 1.9, 0)));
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
    await walk(c, { x: R.at.x + EAST + 0.2, z: R.at.z + 1.6 }, stands.clone().add(new Vector3(0.5, 1.9, 0)));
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
        await c.press(R.scroll.model, L('לקרוא במגילה', 'Read the megillah'), L('המגילה עומדת מימין לדלת, על עמוד. הביטו בה ולחצו E', 'The megillah stands to the right of the door, on a post. Look at it and press E'), { where: spot(scroll.x + 2.9, scroll.z + 0.5, 80), look: at(scroll.x, scroll.z, 2.75), range: 9 });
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
        await c.talk(elder(L('קודם מנקים את הציפורן בבורית, שתהיה יפה.', 'First we clean the tziporen with borit, to make it beautiful.')));
        await c.press(R.borit, L('לשפוך את הבורית', 'Pour the borit karshina'), L('קחו את הבורית שמשמאל, ולחצו E כדי לשפוך אותה על הציפורן', 'Take the borit karshina, on the left, and press E to pour it on the tziporen'), { where: byTable, hit: [0.7, 0.6, 0.7] });
        {
          const from = R.borit.getWorldPosition(new Vector3());
          await walk(c, { x: byTable.x, z: from.z }, from);
          const h = await take(c, R.borit, 0.3, 0.26, { down: 1.15 });
          await h.up();
          await stay();
          const { dust, heap } = R.soak;
          dust.visible = true;
          await pourOut(c, h, 0.3, 0.26, basin.clone().add(new Vector3(-0.05, 0.05, 0.08)), { color: BORIT }, { rim: R.at.y + 1.5 + R.soak.h, ms: 1900, wide: 0.17, half: 0.05, fill: (x, side) => {
            sink(R.borit, 0.3, x, side);
            // it lies on the tziporen in a pale heap, and spreads among it
            dust.pour(x, -0.05, 0.08);
            heap.dust(0.75 * x);
          } });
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
              const p = basin.clone().addScaledVector(right, s * (0.2 + 0.1 * Math.sin(t * 1.9 + 0.6 * s) + 0.03 * Math.cos(t * 6))).addScaledVector(toMe, 0.02 + 0.2 * Math.sin(t * 1.45 + (s > 0 ? 0 : 1.9)) + 0.07 * Math.sin(t * 6 + (s > 0 ? 0 : Math.PI))).addScaledVector(UP, -0.03 + (1 - k) * 0.4);
              palmAt(h, p, toMe.clone().negate().addScaledVector(UP, -0.45).addScaledVector(right, -s * 0.5), UP.clone().negate().addScaledVector(right, -s * 0.5));
            }
          };
          pose(0, 0);
          await ownScene(life, c, basin.clone().addScaledVector(toMe, 0.62).addScaledVector(UP, 1.2), basin.clone().addScaledVector(toMe, 0.05), async (tween) => {
            let next = 0;
            let was = 0;
            await tween(4800, (x) => {
              const t = x * 4.8;
              if (t > next) {
                next += 0.85;
                c.chime(0.2, 'ash');
              }
              pose(t, Math.min(1, x * 8));
              // it is rubbed off where your palms go over it, and at last it is gone
              const left = Math.max(0, 1 - x / 0.85);
              for (const { h } of hands) R.soak.dust.rub(R.soak.worldToLocal(h.localToWorld(PALM.clone())), t - was);
              was = t;
              R.soak.dust.fade(Math.min(1, (1 - x) / 0.3));
              R.soak.dust.visible = x < 0.99;
              if (x > 0.45) R.soak.heap.clean(true);
              R.soak.heap.dust(0.75 * left);
            });
          });
          gone(g);
        }
        c.say(L('✨ הציפורן נקייה ונאה', '✨ The tziporen is clean and beautiful'), 'done');
        await c.talk(elder(L('ועכשיו משרים אותה ביין, כדי לחזק את הריח.', 'And now we soak it in wine, to strengthen its smell.')));
        await c.press(R.jug, L('לשפוך את היין', 'Pour the wine'), L('קחו את כד היין, ולחצו E כדי לשפוך אותו על הציפורן', 'Take the jug of wine, and press E to pour it on the tziporen'), { where: byTable, hit: [0.6, 0.9, 0.6] });
        {
          const from = R.jug.getWorldPosition(new Vector3());
          const bySide = { x: byTable.x, z: byTable.z + 0.5 };
          await walk(c, { x: byTable.x, z: from.z }, from);
          const h = await take(c, R.jug, 0.2, 0.3, { hands: byJug(), down: 1.3 });
          await h.up();
          await walk(c, bySide, basin);
          // it stays at your right hand, and only its mouth comes over the basin's edge: you see the wine run in
          const south = new Vector3(0, 0, 1);
          const mouth = new Vector3(0, 0.74, -0.1);
          const over = basin.clone().add(new Vector3(-0.12, 0.56, 0.34));
          const tween = tweens(life, c);
          const held = (a: number) => {
            h.tilt.setFromAxisAngle(new Vector3(1, 0, 0), -a);
            return over.clone().sub(mouth.clone().applyQuaternion(h.tilt));
          };
          const first = held(0.35);
          h.tilt.identity();
          await h.to(first, 460, 0.2);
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
          const h = await take(c, R.soak, R.soak.r, R.soak.h, { down: 1.15 });
          await h.up();
          const bin = R.bins[1];
          const top = bin.box.getWorldPosition(new Vector3()).add(new Vector3(0, 0.1, -0.4));
          await walk(c, { x: R.at.x + ledgeAt[1], z: R.at.z + HALF.z - 2.05 }, top); // (leaning over the ledge)
          bin.heap.clean(true);
          await pourOut(c, h, R.soak.r, R.soak.h, top, { spice: SPICES[1] }, { rim: R.at.y + 2.42, ms: 1300, wide: 0.24, fill: (x, side) => {
            R.soak.pour(1 - x, side);
            bin.heap.store(x);
            bin.scoop.position.y = homes.get(bin.scoop)!.at.y - SUNK * (1 - x);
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
        await c.press(R.salt, L('להוסיף מלח סדומית', 'Add salt of Sedom'), L('המלח בכלי הכסף שעל השולחן. לחצו E', 'The salt is in the silver vessel on the table. Press E'), { where: byMix, hit: [0.5, 0.5, 0.5] });
        await addToMix(c, R.salt, 0.16, 0xf4f2ea);
        await c.press(R.kippah, L('להוסיף כיפת הירדן', 'Add kippat haYarden'), L('עכשיו מעט כיפת הירדן, מן הכלי הקטן. לחצו E', 'Now a little kippat haYarden, from the small vessel. Press E'), { where: byMix, hit: [0.36, 0.5, 0.36] });
        await addToMix(c, R.kippah, 0.11, 0xc9a83a);
        await c.press(R.smoke, L('להוסיף מעלה עשן', 'Add maaleh ashan'), L('ומעט מעלה עשן, מתיבת הזהב הסגורה. לחצו E', 'And a little maaleh ashan, from the closed golden box. Press E'), { where: byMix, hit: [0.4, 0.6, 0.4] });
        await addToMix(c, R.smoke, 0.14, 0x7a8a4a);
        await c.talk(elder(L('העשב הזה הוא הסוד שלנו. בזכותו העשן עולה ישר כמו מקל.', 'This plant is our secret. Because of it the smoke goes up straight as a stick.')));
        // the honey
        const y = folk.young!;
        const near = at(R.mix.at.x, R.mix.at.z - 1.7);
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
          const spot0 = { x: R.at.x + EAST, z: from.z };
          await walk(c, spot0, from);
          const held = await take(c, b, 0.42, 0.3);
          await held.up();
          await walk(c, byMix, mid);
          const tween = tweens(life, c);
          const away = mid.clone().sub(life.eye).setY(0).normalize();
          // you bend to the basin; it digs in, and comes up full
          await Promise.all([bend(c, 1.05, 460), held.up(460)]);
          const dig = reach(at(R.mix.at.x, R.mix.at.z + 0.35, R.mix.bed.top + 0.1));
          const start = b.position.clone();
          await held.to(dig.clone().add(new Vector3(0, 0.12, 0)), 360);
          await tween(380, (x) => void tipped(held, away, 0.75 * Math.sin(Math.PI * x)));
          c.chime(0.24, 'ash');
          b.load.visible = true;
          b.load.position.setX(0).setZ(0);
          const full0 = left > 0 ? 1 : 0.1;
          await tween(380, (x) => {
            b.load.scale.setScalar(load * (0.4 + 0.6 * x));
            R.mix.bed.put(SPICES, full0 + (left - full0) * x);
          });
          await held.to(start, 260);
          await Promise.all([bend(c, 0), held.up(420)]);
          const mouth = jar.localToWorld(new Vector3(0, h, 0));
          await walk(c, { x: mouth.x - 1.42, z: mouth.z }, mouth);
          await pourOut(c, held, 0.42, 0.3, mouth.clone().add(new Vector3(-r * 0.6, -0.12, 0)), { color: 0x7a4a2a }, { rim: mouth.y, ms: 1400, wide: r * 0.35, half: Math.min(0.13, r * 0.3), fill: (x, side) => {
            const k = Math.cbrt(1 - x);
            b.load.scale.setScalar(Math.max(0.01, load * k));
            b.load.position.setX(0).setZ(0).addScaledVector(side, 0.37 * (1 - load * k));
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
      const goal = weigh.held ? weigh.tilt : leaning();
      if (Math.abs(goal - weigh.tilt) > 0.0004) R.scale.tilt((weigh.tilt += (goal - weigh.tilt) * Math.min(1, dt * 5)));
    },
  };
}
