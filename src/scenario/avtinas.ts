import { Box3, CatmullRomCurve3, Color, Group, CylinderGeometry, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector2, Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import { SmokeColumn } from '../engine/fx/fire';
import type { Label } from '../engine/interact';
import { PLAIN } from '../engine/player-body';
import { lang } from '../ui/i18n';
import { avtinasRoom, Bed, BORIT, HALF, HOLD, OWN_HOLD, pestleAt, pestleModel, type Jar } from '../world/avtinas';
import { Heap, pieceOf, SPICES, today, type Sack, type Spice } from '../world/spices';
import { addPerson, Person, type Look } from '../world/people';
import { workersAway } from '../world/workers';
import { liquid } from './blood';
import { holdBowl, letGo } from './blood-row';
import { fistAt, fistPlace, ownHand, PALM, palmAt } from './hands';
import type { MoreKit } from './more-steps';
import { ease, ownScene, tweens, type Tween } from './own-scene';
import { besideCard } from './pesach-tamid';
import { Workshop, fallOf, type Hit } from '../engine/audio/workshop';
import type { Choice, Ctx, StepDef } from './runner';
import type { Line } from './talk';

/**
 * Scenario 5: one of the house of Avtinas makes the ketoret of the whole year (the room: world/avtinas.ts).
 *
 *  - the megillah of the spices, which the family taught to nobody else (Yoma 38a);
 *  - the tziporen is rubbed with nine kabin of borit karshina and then soaked in twenty-one kabin of wine of
 *    Kafrisin (Rambam, Klei HaMikdash 2:5; Keritot 6a);
 *  - eleven spices are weighed, 368 maneh in all (Keritot 6a; Rambam 2:3): you put on the stones, two of the family
 *    pour from the sack until the beam stands level, and what was weighed goes into a bowl of its own;
 *  - each is ground by itself, and he who grinds says "hadek heitev, heitev hadek" (Keritot 6b; Rambam 2:5);
 *    and from the mortar it is poured into the great basin;
 *  - all is mixed, with a quarter kav of salt of Sedom, a little kippat haYarden and a little of the plant that
 *    makes the smoke rise (Rambam 2:3); honey would make it unfit (Keritot 6a; Rambam 2:8);
 *  - 365 maneh for the days of the year, half in the morning and half in the afternoon, and three from which the Kohen
 *    Gadol fills his hands on Yom Kippur, ground again on its eve (Keritot 6a-b; Rambam 2:3).
 *
 * ASSUMPTIONS: how the work was shared out (every kind of work you do once yourself, and the
 * family goes on with it: they are at work all the time), how many they were, that the weighing comes after the soaking, how long the tziporen was soaked, and the plain white clothes
 * (making the ketoret is not avodah at the Mizbeach).
 */
const UP = new Vector3(0, 1, 0);
/** Where each stone lies on the pan. */
const SLOTS: [number, number][] = [[-0.32, -0.06], [0.39, -0.04], [0.02, 0.47], [0.03, -0.53], [0.37, -0.47], [0.4, 0.395], [-0.34, 0.52]];
/** The two you grind yourself, with your brother. */
const YOURS = [0, 1];
/** How many times you pound each; he pounds once after each of yours. */
const POUNDS = 4;
/** How far to your right you hold the pestle, and how it leans. */
const SIDE = 0.8;
const HOLD_LEAN = 0.24;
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
  const inside = spot(-2.6, -5.2, 118);
  const scroll = R.scroll.model.position;
  const pans = R.scale.pans;
  /** Before the balance, beside the bench of the stones: both pans are in front of you, and the beam between them. */
  const byStones = spot(pans.west.x - 3.45, 2.3, 270);
  /** What you look at from there: the card on the screen's left side leaves both pans free. */
  const beamAt = at(pans.west.x, 1.6, 2.45);
  /** Here you set the stones on their pan. */
  const byPan1 = { x: R.at.x + pans.west.x - 1.6, z: R.at.z + pans.west.z + 0.12 };
  /** By the trough, on its east side. */
  const byTrough = spot(R.trough.position.x + 1.12, R.trough.position.z - 0.35, 90);
  const byMortar = spot(R.mortar.at.x, R.mortar.at.z + 1.42, 0);
  /** At the great basin, on its north-west side. */
  const byMix = spot(R.mix.at.x - 1.42, R.mix.at.z - 1.42, 225);
  /** Before the small vessels on the table by the basin. */
  const EAST = HALF.x - 1.95;

  // ---------- what is heard ----------
  const ws = new Workshop(life.audio);
  /** A thing is taken up (`up`), or set down where it stands now. Small stones sound higher, and softer. */
  const sounds = (thing: Object3D, up: boolean, soft = 1) => {
    const stone = R.stones.find((s) => s.model === thing);
    if (stone) {
      const k = Math.cbrt(stone.maneh / 50);
      const onPan = thing.parent === R.scale.west.getObjectByName('load');
      const hit: Hit = onPan ? (up ? 'stone-up' : 'stone-pan') : 'stone-stone';
      return ws.hit(hit, thing, soft * (up ? 0.2 : onPan ? 0.75 : 0.5) * (0.45 + 0.55 * k), 1.45 - 0.45 * k);
    }
    if ((R.sacks as Object3D[]).includes(thing)) return ws.hit(up ? 'sack-up' : 'sack-down', thing, soft * 0.5);
    if (R.jugs.includes(thing as (typeof R.jugs)[number])) return ws.hit(up ? 'bowl-up' : 'jug-down', thing, soft * (up ? 0.2 : 0.4), up ? 0.8 : 1);
    if (thing === R.store.year.lid || thing === R.store.kippur.lid) return ws.hit(up ? 'bowl-up' : 'lid', thing, soft * (up ? 0.25 : 0.5), thing === R.store.year.lid ? 0.85 : 1.7);
    const small = thing === R.salt || thing === R.kippah || thing === R.smoke;
    ws.hit(up ? 'bowl-up' : 'bowl-down', thing, soft * (up ? 0.18 : 0.36) * (small ? 0.7 : 1), small ? 1.7 : 1);
  };

  // ---------- how far the work has come ----------
  const homes = new Map<Object3D, { parent: Object3D; at: Vector3; turn: Quaternion }>();
  for (const v of [R.borit, ...R.jugs, R.salt, R.kippah, R.smoke, R.bowl, R.mortar.model, ...R.mix.paddles, ...R.vessels, ...R.sacks, ...R.stones.map((s) => s.model)]) homes.set(v, { parent: v.parent!, at: v.position.clone(), turn: v.quaternion.clone() });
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
      const sack = R.sacks[i];
      sack.heap.clean(true);
      // the tziporen isn't in its sack till it is ready; what is left over stays in the sacks
      sack.fill(stage !== null && ((n < 2 && i === 1) || n >= 3) ? 0.07 : 1);
    });
    // before it is ready the tziporen is in the trough
    const { trough } = R;
    trough.heap.clean(false);
    trough.heap.visible = stage !== null && n < 2;
    trough.wine.visible = trough.dust.visible = false;
    trough.heap.dust(0);
    full(R.borit, n < 2);
    for (const j of R.jugs) full(j, n < 2);
    full(R.salt, stage === null || n < 5);
    full(R.kippah, stage === null || n < 5);
    full(R.smoke, stage === null || n < 5);
    R.bowl.load.visible = false;
    R.mortarFill.visible = stage === null;
    R.mix.bed.smooth();
    if (stage === null || n >= 4) inBasin(SPICES.map((_, i) => i));
    else R.mix.bed.put([], 0);
    if (n >= 6) R.mix.bed.put([], 0);
    R.mix.bed.blend(stage === null || n >= 5 ? 1 : 0);
    weigh.stones = weigh.spice = 0;
    weigh.held = false;
    weigh.speed = 0;
    weigh.calm = false;
    R.scale.tilt((weigh.tilt = 0));
    R.scale.tip(0);
    // when nobody plays here they stand open, and one takes of them (scenario/sources.ts)
    for (const j of [R.store.year, R.store.kippur]) {
      j.level(stage === null || n >= 6 ? 1 : 0);
      j.close(n >= 6);
    }
    R.smoke.getObjectByName('lid')!.rotation.z = 0;
    drawScroll();
  };
  /** What lies in the two pans, in maneh. The beam goes down to the heavier. `held`: hands are on the pan. */
  const weigh = { stones: 0, spice: 0, tilt: 0, speed: 0, held: false, /** Hands are at a pan: it hardly swings. */ calm: false };
  /** The more there is on one side over the other, the lower it goes; one maneh is seen too. */
  const leaning = () => {
    const d = weigh.stones - weigh.spice;
    return Math.sign(d) * 0.2 * Math.min(1, Math.abs(d) / 88) ** 0.5;
  };

  // ---------- the family ----------
  const folk: { elder?: Person; brother?: Person; young?: Person; one?: Person; two?: Person } = {};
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
  const family = () => {
    workersAway.in = new Box3(at(-9, -8, -1), at(9, 8, 8));
    if (folk.elder) return;
    folk.elder = person(-4.9, -3.6, 'kohen-elder', 801);
    folk.brother = person(-7.85, 3.4, 'kohen-mid', 802);
    folk.young = person(1.4, -5.6, 'kohen-young', 803);
    folk.one = person(3.4, -3.2, 'kohen-mid', 806);
    folk.two = person(2.2, 4.6, 'kohen-young', 809);
    for (const p of extra) p.faceTowards(life.eye.x, life.eye.z);
  };
  /** Who is walking or at work now: only one who has nothing in hand turns to you. */
  const walking = new Set<Person>();
  const turnToYou = (dt: number) => {
    const you = life.feet;
    for (const p of extra) {
      const d = you.clone().sub(p.root.position).setY(0);
      if (walking.has(p) || d.length() < 0.7 || (p !== folk.elder && !p.looksAtYou)) continue;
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
  /** Move something for `ms`; what you carry, and the hands on it, go along in the same frame. */
  const moves = (c: Ctx) => {
    const tween = tweens(life, c);
    return (ms: number, f: (k: number) => void) => tween(ms, (k) => {
      f(k);
      for (const g of carrying) g();
    });
  };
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
  /** Whose way is looked for (null: yours). */
  let going: Person | null = null;
  /** The way is looked for round people too. */
  let crowd = true;
  const solidFree = (x: number, z: number, wide: number) =>
    Math.abs(x) < WX && Math.abs(z) < WZ &&
    !R.solid.round.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r + wide) ** 2) &&
    !R.solid.box.some(([x0, x1, z0, z1]) => x > x0 - wide && x < x1 + wide && z > z0 - wide && z < z1 + wide);
  const free = (x: number, z: number, wide = 0.27) =>
    solidFree(x, z, wide) &&
    !(going && Math.hypot(life.feet.x - R.at.x - x, life.feet.z - R.at.z - z) < 0.55 + wide) &&
    !(crowd && extra.some((p) => p !== going && !p.goingTo && Math.hypot(p.root.position.x - R.at.x - x, p.root.position.z - R.at.z - z) < 0.75 + wide));
  const clearWay = (a: XZ, b: XZ, wide = 0.2) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.12);
    for (let i = 1; i < n; i++) if (!free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, wide)) return false;
    return true;
  };
  /** In the room's own measures. The ends may be nearer to a table than one walks past it. */
  const route = (from: XZ, to: XZ): XZ[] => {
    // those of the family go farther from the tables: their arms swing beside them
    let near = routeBy(from, to, 0.27);
    if (!near) {
      // someone stands in the only way: he will move aside, the mortar and the tables won't
      const was = going;
      crowd = false;
      near = routeBy(from, to, 0.27) ?? [to];
      crowd = true;
      going = was;
    }
    const long = (way: XZ[]) => way.reduce((sum, q, i) => sum + Math.hypot(q.x - (way[i - 1] ?? from).x, q.z - (way[i - 1] ?? from).z), 0);
    const most = long(near) * 1.25 + 0.6; // (but not all round the room for it)
    for (const wide of !going ? [] : loaded.has(going) ? [0.85, 0.7, 0.55, 0.4] : [0.6, 0.5, 0.4]) {
      const way = routeBy(from, to, wide);
      if (way && long(way) <= most) return way;
    }
    return near;
  };
  const routeBy = (from: XZ, to: XZ, wide: number): XZ[] | null => {
    if (clearWay(from, to, wide - 0.07)) return [to];
    const cell = (p: XZ) => {
      let best = 0;
      let least = Infinity;
      for (let i = 0; i < NX * NZ; i++) {
        const q = mid(i);
        const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
        if (d < least && free(q.x, q.z, wide)) [least, best] = [d, i];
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
        if (g >= (cost.get(j) ?? Infinity) || !free(q.x, q.z, wide)) continue;
        cost.set(j, g);
        came.set(j, i);
        open.add(j);
      }
    }
    if (a !== b && !came.has(b)) return null;
    const all: XZ[] = [to];
    for (let i: number | undefined = b; i !== undefined; i = came.get(i)) all.unshift(mid(i));
    all.unshift(from);
    // only the corners that are needed
    const out: XZ[] = [];
    for (let i = 0; i < all.length - 1; ) {
      let j = all.length - 1;
      while (j > i + 1 && !clearWay(all[i], all[j], wide - 0.07)) j--;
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
    await moves(c)(ms, (t) => {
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
    /** It turns back to how it stood before, over `ms`. */
    turnBack(ms: number): Promise<void>;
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
  const _out = new Vector3();
  /** How far you lean over and bend so that your hands reach `p`, your feet staying where they are. */
  const reachFor = (p: Vector3, near = NEAR) => {
    const stand = life.eye.setY(life.eye.y + life.stoop).sub(life.over);
    const away = p.clone().sub(stand).setY(0);
    const lean = Math.min(0.65, Math.max(0, away.length() - near));
    const wide = away.length() - lean + 0.2;
    const low = Math.max(0, Math.min(1.35, stand.y - SHOULDER - p.y - Math.sqrt(Math.max(0.12, ARM ** 2 - wide ** 2))));
    return { over: away.normalize().multiplyScalar(lean), stoop: low };
  };
  /** You lean so (or stand up again: null), your eyes on `look`; for a tween: 0..1. */
  const leaning1 = (to: { over: Vector3; stoop: number } | null, look?: Vector3) => {
    const from = { over: life.over.clone(), stoop: life.stoop };
    const goal = to ?? { over: new Vector3(), stoop: 0 };
    return (x: number) => {
      const e = ease(x);
      life.stoop = from.stoop + (goal.stoop - from.stoop) * e;
      life.over.lerpVectors(from.over, goal.over, e);
      if (look) life.look(look);
    };
  };
  const upright = (c: Ctx) => c.onEnd(() => {
    life.stoop = 0;
    life.over.set(0, 0, 0);
  });
  const take = async (c: Ctx, thing: Object3D, r: number, high: number, o: { hands?: Group; pace?: number; down?: number; ahead?: number } = {}): Promise<Held> => {
    const tween = moves(c);
    const pace = o.pace ?? 1;
    const hands = o.hands ?? underneath(r, high);
    const places = hands.children.map((h) => ({ h, at: h.position.clone(), turn: h.quaternion.clone(), under: h.userData.under as { r: number; y: number; slope: number; always?: boolean } | undefined }));
    const place = new Vector3();
    const below = new Object3D();
    /** It is lifted so high before it goes aside, and comes down from there: over what stands beside it. */
    const clear = 0.46;
    /** It turns with you; when it is set down it turns back to how it stood (`own` 1 .. 0). */
    let yaw0: number | null = null;
    let own = 1;
    const yawNow = () => {
      const g = facing();
      return Math.atan2(-g.x, -g.z);
    };
    add(hands);
    const free0 = still(c);
    let reached = 0; // the hands: 0 by your body .. 1 on it
    let carried = false; // it goes with you
    let lifted = false; // off the place where it stood
    const tilt = new Quaternion();
    const held = { thing, tilt, round: 0 } as Held;
    const was = thing.quaternion.clone();
    const turn = new Quaternion();
    const hold = () => {
      if (carried) thing.position.copy(before(o.down ?? 1.12, o.ahead ?? 0.68));
      turn.setFromAxisAngle(UP, yawNow());
      if (thing.parent === life.scene) {
        thing.quaternion.copy(tilt);
        if (yaw0 !== null) {
          const by = yawNow() - yaw0;
          thing.quaternion.multiply(_spin.setFromAxisAngle(UP, Math.atan2(Math.sin(by), Math.cos(by)) * own));
        }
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
          // (round its side, never through it)
          const out = Math.hypot(place.x, place.z) || 1;
          const round = under.r * 0.55 * Math.sin(Math.PI * x);
          place.add(_out.set((place.x / out) * round, -round * 0.8, (place.z / out) * round));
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
    upright(c);
    {
      // you lean to it, and your hands go out and close on it; only then does it move
      const there = thing.getWorldPosition(new Vector3()).add(new Vector3(0, high * 0.45, 0));
      const lean = leaning1(reachFor(there), there);
      await tween(480 * pace, (x) => {
        lean(x);
        reached = Math.max(0, (x - 0.15) / 0.85);
      });
      await tween(90, () => undefined);
    }
    sounds(thing, true);
    c.feel('take');
    life.scene.attach(thing);
    was.copy(thing.quaternion);
    yaw0 = yawNow();
    Object.assign(held, {
      free: () => void (carried = false),
      to: (p: Vector3, ms: number, arc = 0) => {
        carried = false;
        lifted = true;
        const from = thing.position.clone();
        return tween(ms * pace, (x) => void (thing.position.lerpVectors(from, p, ease(x)).y += arc * Math.sin(Math.PI * x)));
      },
      up: async (ms = 340) => {
        const from = thing.position.clone();
        carried = false;
        const lean = leaning1(null);
        const over = lifted ? 0 : clear;
        lifted = true;
        await tween((ms + (over ? 160 : 0)) * pace, (x) => {
          lean(x);
          thing.position.lerpVectors(from, before(o.down ?? 1.12, o.ahead ?? 0.68), over ? ease(Math.max(0, (x - 0.28) / 0.72)) : ease(x));
          thing.position.y += over * (x < 0.35 ? ease(x / 0.35) : 1 - ease((x - 0.35) / 0.65));
        });
        carried = true;
      },
      turnBack: (ms: number) => tween(ms * pace, (x) => (own = 1 - ease(x))),
      put: async () => {
        const h = homes.get(thing);
        if (h) {
          const to = h.parent.localToWorld(h.at.clone());
          const from = thing.position.clone();
          carried = false;
          const there = to.clone().add(new Vector3(0, high * 0.45, 0));
          const lean = leaning1(reachFor(there), there);
          await tween(620 * pace, (x) => {
            lean(x);
            own = 1 - ease(Math.min(1, x / 0.7));
            thing.position.lerpVectors(from, to, ease(Math.min(1, x / 0.72)));
            thing.position.y += clear * (x < 0.62 ? ease(x / 0.62) : 1 - ease((x - 0.62) / 0.38));
          });
        }
        if (h) home(thing);
        await held.leave();
      },
      leave: async () => {
        carried = false;
        sounds(thing, false);
        c.feel('place');
        const lean = leaning1(null);
        await tween(330 * pace, (x) => {
          reached = 1 - Math.min(1, x * 1.4);
          lean(x);
        });
        drop();
      },
    } satisfies Partial<Held>);
    return held;
  };
  /** Tipped away from you by `a`. */
  const tipped = (h: Held, away: Vector3, a: number) => h.tilt.setFromAxisAngle(away.clone().cross(UP).negate(), -a);

  /** How long (ms) what is poured is on its way. */
  const LANDS = 400;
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
    const n = whole ? Math.round(Math.min(340, (40 + 1100 * wide * wide) * (0.14 / whole.size) ** 1.2 * (ms / 900))) : Math.round(Math.min(1300, 0.75 * ms + 300));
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
    // it is heard from when the first of it comes down till the last: a wide stream lower and louder than a thin one
    {
      const down = (typeof to === 'function' ? to() : to).clone();
      const much = Math.min(1, wide / 0.25);
      ws.pour(fallOf(what.spice?.id), down, all - 40, ms - all + 60, (what.spice ? 0.26 : 0.2) + 0.24 * much, 1.12 - 0.2 * much);
      if (what.spice) window.setTimeout(() => ws.hit('patter', down, 0.14 + 0.2 * much), all - 40);
    }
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
   * What is in the thing you hold (`r` wide, `high`) is poured out at `into`. You hold it to the right, its left lip
   * over the place and its bottom over `rim` (what stands under it), and it turns round that lip: you see what runs
   * over it. `fill` gets how much has run down, and the way it goes.
   */
  const pourOut = async (c: Ctx, h: Held, r: number, high: number, into: Vector3 | (() => Vector3), what: { spice?: Spice; color?: number }, o: { rim: number; ms?: number; pace?: number; wide?: number; half?: number; fill: (x: number, side: Vector3) => void; /** How much of it has come down there. */ got?: (x: number) => void }) => {
    const tween = moves(c);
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
    const grip = set(0.95).add(new Vector3(0, high * 0.5, 0)).addScaledVector(right, r * 0.5);
    const lean = reachFor(grip);
    const seen = life.eye.addScaledVector(life.gaze, life.eye.distanceTo(over));
    const look = over.clone().addScaledVector(right, 0.03);
    upright(c);
    const down = leaning1(lean);
    await tween(420 * pace, (x) => {
      down(x);
      life.look(seen.clone().lerp(look, ease(x)));
      h.round = ease(x);
      h.thing.position.lerpVectors(from, first, ease(x)).y += 0.1 * Math.sin(Math.PI * x);
    });
    await tween(300 * pace, (x) => void h.thing.position.copy(set(0.95 * ease(x))));
    c.feel('ash');
    const ms = (o.ms ?? 900) * pace;
    void run({
      inside: () => left.clone().multiplyScalar(r * 0.45).addScaledVector(UP, high * 0.72).applyQuaternion(h.tilt).add(h.thing.position),
      lip: () => edge.clone().applyQuaternion(h.tilt).add(h.thing.position),
      along: front.clone(), half: o.half ?? r * 0.38,
    }, into, what, ms + 330, o.wide ?? r * 0.5);
    // below it grows only when it comes down there
    const all = ms + LANDS;
    await tween(all, (t) => {
      const x = Math.min(1, (t * all) / ms);
      h.thing.position.copy(set(0.95 + 0.5 * x));
      o.fill(x, left);
      o.got?.(Math.max(0, (t * all - LANDS) / ms));
    });
    const rise = leaning1(null);
    await tween(520 * pace, (x) => {
      h.round = 1 - ease(x);
      rise(x);
      // (it comes back with you as you stand up: your hands never leave it)
      h.thing.position.copy(set(1.45 * (1 - ease(x)))).lerp(before(1.12, 0.68), ease(x));
    });
  };
  /** What is left of the powder in a small vessel, as it runs over its lip at `side`. */
  const sink = (v: Group, r: number, x: number, side?: Vector3) => {
    const f = v.getObjectByName('inside');
    if (!f) return;
    const k = Math.cbrt(Math.max(0, 1 - x));
    f.visible = x < 1;
    f.scale.setScalar(Math.max(0.01, k));
    f.position.setX(0).setZ(0);
    if (side) f.position.addScaledVector(side.clone().applyQuaternion(_spin.setFromRotationMatrix(new Matrix4().extractRotation(v.matrixWorld)).invert()).setY(0).setLength(1), r * 0.86 * (1 - k));
  };
  /** A small vessel on the side table: you take it, shake it out over the great basin and put it back. */
  const addToMix = async (c: Ctx, v: Group, r: number, color: number) => {
    const from = v.getWorldPosition(new Vector3());
    const by = { x: R.at.x + EAST, z: from.z + 0.1 };
    await walk(c, by, from);
    const lid = v.getObjectByName('lid');
    const h = await take(c, v, r, r * 0.9, { down: 1.0, ahead: 0.62 });
    await h.up();
    const top = at(R.mix.at.x - 0.62, R.mix.at.z - 0.72, R.mix.bed.top + 0.12);
    const stand = { x: byMix.x + 0.1, z: byMix.z - 0.05 };
    await walk(c, stand, top);
    if (lid) await moves(c)(260, (x) => (lid.rotation.z = OPEN * ease(x)));
    await pourOut(c, h, r, r * (lid ? 1.2 : 0.9), top, { color }, { rim: R.at.y + R.mix.rim, ms: 900, wide: 0.12, half: r * 0.3, fill: (x, side) => sink(v, r, x, side) });
    if (lid) await moves(c)(220, (x) => (lid.rotation.z = OPEN * (1 - ease(x))));
    await h.up(260);
    await walk(c, by, from);
    await h.put();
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
    life.audio.whenReady(() => void ws.prepare());
    family();
    show(stage);
  };

  // ---------- the family at work beside you ----------
  type Off = () => void;
  /** They do this every frame, till it is over (or the step is). */
  const busy = (c: Ctx, who: Person[], f: (dt: number) => void): Off => {
    const stop = life.addUpdatable({ update: f });
    for (const p of who) p.looksAtYou = false;
    let over = false;
    const off = () => {
      if (over) return;
      over = true;
      stop();
      for (const p of who) {
        letGo(p);
        p.looksAtYou = true;
      }
    };
    c.onEnd(off);
    return off;
  };
  /** How briskly they work now. */
  let tempo = 1;
  const brisk = (c: Ctx): Tween => (ms, f) => tweens(life, c)(ms / tempo, f);
  const stooped = (p: Person, by: number) => p.gesture([['Spine', by / 3], ['Spine01', by / 3], ['Spine02', by / 3]]);
  const aheadOf = (p: Person) => new Vector3(Math.cos(p.root.rotation.y), 0, -Math.sin(p.root.rotation.y));
  /** He turns there little by little. */
  const turnTo = (p: Person, way: Vector3, dt: number, quick = 6) => {
    const by = Math.atan2(-way.z, way.x) - p.root.rotation.y;
    const left = Math.atan2(Math.sin(by), Math.cos(by));
    p.face(((p.root.rotation.y + left * Math.min(1, dt * quick)) * 180) / Math.PI);
  };
  /** Those whose place is set step by step: they aren't moved aside. */
  const led = new Set<Person>();
  /** Two who meet pass beside each other, and nobody walks through you. */
  const apart = (dt: number) => {
    for (const p of walking) {
      const goal = p.goingTo;
      if (led.has(p) || !goal) continue;
      const a = p.root.position;
      const go = aheadOf(p);
      const others = extra.filter((o) => o !== p).map((o) => ({ at: o.root.position, walks: walking.has(o) && !led.has(o) && !!o.goingTo, wide: loaded.has(o) }));
      for (const o of [...others, { at: life.feet, walks: false, wide: false }]) {
        const off = _out.set(a.x - o.at.x, 0, a.z - o.at.z);
        const d = off.length();
        // (near the place he goes to he may come nearer to one who stands there)
        const room = (o.wide || loaded.has(p) ? 1.6 : 1.05) * Math.min(1, Math.hypot(goal.x - a.x, goal.z - a.z) / 1.3);
        if (d >= room || d < 1e-3) continue;
        off.divideScalar(d);
        // (straight at him: to the right)
        const side = rightOf(go).multiplyScalar(go.dot(off) < -0.3 ? 0.9 : 0);
        const by = off.clone().add(side).multiplyScalar((room - d) * Math.min(1, dt * 15) * (o.walks ? 0.6 : 1));
        const [x, z] = [a.x + by.x - R.at.x, a.z + by.z - R.at.z];
        const was = going;
        going = p;
        const ok = solidFree(x, z, 0.3);
        going = was;
        if (ok) a.set(a.x + by.x, a.y, a.z + by.z);
      }
    }
  };
  /** One of them walks there (in the room's own measures), round what stands in the way, and turns to `look`; `via`: he goes by there. */
  const send = async (c: Ctx, p: Person, to: XZ, look: XZ, via?: XZ | XZ[], speed = 4.6 * tempo ** 0.6) => {
    walking.add(p);
    going = p;
    const from0 = { x: p.root.position.x - R.at.x, z: p.root.position.z - R.at.z };
    const way = [...(via ? [via].flat() : []), to].flatMap((q, i, all) => route(i ? all[i - 1] : from0, q));
    going = null;
    p.speed = speed;
    for (const q of way) {
      c.onEnd(() => undefined); // (ends here when the step is over)
      await p.walkTo(R.at.x + q.x, R.at.z + q.z);
    }
    const from = p.root.rotation.y;
    const by = Math.atan2(-(look.z - to.z), look.x - to.x) - from;
    const turn = Math.atan2(Math.sin(by), Math.cos(by));
    await moves(c)(120 + Math.abs(turn) * 170, (x) => p.face(((from + turn * ease(x)) * 180) / Math.PI));
  };
  /** He has nothing in hand any more: he goes there, and may look at you again. */
  const rest = (c: Ctx, p: Person, to: XZ, look: XZ) => {
    void send(c, p, to, look).then(() => walking.delete(p)).catch(() => undefined);
  };
  const quiet = (p: Promise<unknown>) => void p.catch(() => undefined);

  /**
   * An open vessel (a sack, a bowl, the mortar) tipped toward `way` by `a`, so that the edge it runs over is at `lip`:
   * `m` wide there and `h` high. `own`: how it is turned while it stands upright.
   */
  const tipAt = (thing: Object3D, h: number, m: number, way: Vector3, a: number, lip: Vector3, own: Quaternion): void => {
    _spin.setFromAxisAngle(UP.clone().cross(way), a);
    thing.position.copy(lip).sub(way.clone().multiplyScalar(m).addScaledVector(UP, h).applyQuaternion(_spin));
    thing.quaternion.copy(_spin).multiply(own);
  };
  /** The same, on its way there from where it is held. */
  interface Tip {
    a: number;
    /** 0 as it is held .. 1 over the place. */
    k: number;
    lip: Vector3;
  }
  /** What one of them bears in both hands before him: `ahead` of him, its foot `up` over the floor; `lean`: how far he bends. */
  interface Bearing {
    thing: Object3D;
    held: boolean;
    ahead: number;
    up: number;
    lean: number;
    /** How high he holds it as he walks (false: it is moved by hand now). */
    walks: number | false;
    tip: Tip;
    /** Sets where it is and his hands on it, now. */
    pose(): void;
    stop: Off;
  }
  interface Size { h: number; m: number; /** How high it is lifted before it goes aside, over what stands beside it. */ clear?: number; /** Where his palms are on it: to each side, and up. */ grip: [number, number] }
  /** Tables that vessels stand on in a row: over them what is carried is held high (x0, x1, z0, z1, how high its foot is). */
  const ROWS = [[-2.8, 2.6, -3.5, -1.5, 2.34], [-8.45, -6.15, 1.37, 2.07, 2.02]];
  /** Those who carry something: they go wide of everything. */
  const loaded = new Set<Person>();
  const bear = (c: Ctx, p: Person, thing: Object3D, size: Size): Bearing => {
    const own = new Quaternion();
    let yaw0 = 0;
    const q = new Quaternion();
    const [v, u] = [new Vector3(), new Vector3()];
    const b = { thing, held: false, ahead: 0.9, up: 1.7, lean: 0, walks: false, tip: { a: 0, k: 0, lip: new Vector3() } } as Bearing;
    let had = false;
    b.pose = () => {
      const a = aheadOf(p);
      const right = rightOf(a);
      if (b.held) {
        if (!had) {
          had = true;
          life.scene.attach(thing);
          own.copy(thing.quaternion);
          yaw0 = p.root.rotation.y;
        }
        q.setFromAxisAngle(UP, p.root.rotation.y - yaw0).multiply(own);
        v.copy(p.root.position).addScaledVector(a, b.ahead).setY(R.at.y + b.up);
        if (b.tip.k > 0) {
          tipAt(thing, size.h, size.m, a, b.tip.a, b.tip.lip, q);
          thing.position.lerpVectors(v, thing.position, b.tip.k);
        } else {
          thing.position.copy(v);
          thing.quaternion.copy(q);
        }
      }
      thing.getWorldPosition(v);
      u.copy(UP);
      if (b.held && b.tip.k > 0) u.applyAxisAngle(UP.clone().cross(a), b.tip.a);
      stooped(p, b.lean);
      for (const s of [1, -1] as const) {
        p.put(s, {
          at: v.clone().addScaledVector(right, s * size.grip[0]).addScaledVector(u, size.grip[1]),
          fingers: a.clone().addScaledVector(UP, -0.5 * Math.min(1, b.lean)),
          palm: right.clone().multiplyScalar(-s).addScaledVector(u, 0.7),
          pose: 'open',
        });
      }
    };
    const off = busy(c, [p], (dt) => {
      if (b.held && b.walks && b.tip.k === 0) {
        const [x, z] = [p.root.position.x - R.at.x, p.root.position.z - R.at.z];
        const a = aheadOf(p).multiplyScalar(b.ahead);
        const wide = size.m + 0.55;
        const over = ROWS.find(([x0, x1, z0, z1]) => x + a.x > x0 - wide && x + a.x < x1 + wide && z + a.z > z0 - wide && z + a.z < z1 + wide);
        b.up += ((over ? over[4] : b.walks) - b.up) * Math.min(1, dt * (over ? 13 : 6));
      }
      b.pose();
    });
    b.stop = () => {
      off();
      loaded.delete(p);
    };
    c.onEnd(b.stop);
    return b;
  };
  const change = (c: Ctx, b: Bearing, to: Partial<Pick<Bearing, 'ahead' | 'up' | 'lean'>>, ms: number) => {
    const from = { ahead: b.ahead, up: b.up, lean: b.lean };
    return brisk(c)(ms, (x) => {
      for (const k of ['ahead', 'up', 'lean'] as const) if (to[k] !== undefined) b[k] = from[k] + (to[k]! - from[k]) * ease(x);
    });
  };
  /** His hands go to a thing where it stands (he before it already), and lift it to his chest. */
  const lift = async (c: Ctx, p: Person, thing: Object3D, size: Size, o: { up?: number; under?: boolean } = {}): Promise<Bearing> => {
    const b = bear(c, p, thing, size);
    const w = thing.getWorldPosition(new Vector3());
    const away = w.clone().sub(p.root.position).setY(0).length();
    const low = Math.max(0.12, Math.min(0.9, (away - 0.75) * 0.6 + (1.7 - (w.y - R.at.y)) * 0.42));
    await change(c, b, { lean: low }, 380);
    b.ahead = away;
    b.up = w.y - R.at.y;
    b.held = true;
    sounds(thing, true, 0.8);
    const near = 0.5 + Math.max(size.m, size.grip[0]);
    if (o.under) {
      // (something hangs over it: it comes out toward him first)
      await change(c, b, { up: b.up + 0.06 }, 100);
      await change(c, b, { ahead: Math.max(near, away - 0.25), up: b.up + 0.06, lean: low * 0.8 }, 240);
    } else await change(c, b, { up: b.up + (size.clear ?? 0.24) }, 180 + 220 * (size.clear ?? 0.24));
    b.walks = o.up ?? 1.75;
    loaded.add(p);
    await change(c, b, { ahead: near, lean: 0.06 }, 330);
    return b;
  };
  /** And sets it down there (in the world), or at its own place. */
  const setDown = async (c: Ctx, p: Person, b: Bearing, to?: Vector3, clear = 0.24) => {
    b.walks = false;
    const h = homes.get(b.thing);
    const w = to ?? h!.parent.localToWorld(h!.at.clone());
    const away = w.clone().sub(p.root.position).setY(0).length();
    const low = Math.max(0.12, Math.min(0.9, (away - 0.75) * 0.6 + (1.7 - (w.y - R.at.y)) * 0.42));
    if (to) {
      // under what hangs there: low, and then in
      await change(c, b, { up: w.y - R.at.y + 0.06, lean: low * 0.8 }, 240);
      await change(c, b, { ahead: away, lean: low }, 260);
    } else {
      await change(c, b, { up: Math.max(b.up, w.y - R.at.y + clear), lean: low * 0.5 }, 120);
      await change(c, b, { ahead: away, up: w.y - R.at.y + clear, lean: low }, 330);
    }
    await change(c, b, { up: w.y - R.at.y }, 100 + 200 * clear);
    if (!to) home(b.thing);
    b.held = false;
    sounds(b.thing, false, 0.8);
    await change(c, b, { lean: 0 }, 220);
    b.stop();
  };
  /** The edge that a thing (its measures `s`) runs over now, for the grains (`run`). */
  const spout = (thing: Object3D, s: Size, way: Vector3): Spout => {
    const local = (a: number, y: number) => {
      const u = UP.clone().applyQuaternion(thing.quaternion);
      const flat = way.clone().addScaledVector(u, -way.dot(u));
      if (flat.lengthSq() < 0.01) flat.copy(UP).negate();
      // (toward its lowest edge)
      flat.normalize();
      if (flat.y > 0) flat.negate();
      return thing.position.clone().addScaledVector(flat, a).addScaledVector(u, y);
    };
    return { inside: () => local(s.m * 0.4, s.h * 0.7), lip: () => local(s.m, s.h), along: way.clone().cross(UP).normalize(), half: s.m * 0.42 };
  };

  const sackSize = (s: Sack): Size => ({ h: s.high, m: s.mouth, grip: [s.r * 0.96, s.h * 0.34] });
  const bowlSize = (r: number, h: number): Size => ({ h, m: r, grip: [r * 0.84, h * 0.42] });
  /** How high a bowl of the table (`i`) is lifted, over the others of its row. */
  const overRow = (i: number) => (i < 4 ? 0.8 : 0.55);
  /** The way in which a thing lies in its own measures. */
  const inOwn = (thing: Object3D, way: Vector3) => way.clone().applyQuaternion(thing.quaternion.clone().invert()).setY(0).normalize();

  /**
   * Two of them bear a heavy thing between them, each on his side (`ax`: from the second to the first): `feet` is the
   * middle between them, `off` where it is from there, `lean` how far they bend.
   */
  interface Two {
    ax: Vector3;
    feet: Vector3;
    off: Vector3;
    held: boolean;
    walks: boolean;
    lean: number;
    way: Vector3;
    tip: Tip;
    stop: Off;
  }
  const both = (c: Ctx, [one, two]: [Person, Person], thing: Object3D, s: Size, ax: Vector3, gap: number, way: Vector3): Two => {
    const w = thing.getWorldPosition(new Vector3());
    const feet = one.root.position.clone().lerp(two.root.position, 0.5);
    const t: Two = { ax: ax.clone(), feet, off: w.clone().sub(feet), held: false, walks: false, lean: 0, way: way.clone(), tip: { a: 0, k: 0, lip: new Vector3() }, stop: () => undefined };
    const own = new Quaternion();
    const last = feet.clone();
    const go = new Vector3();
    const v = new Vector3();
    let had = false;
    led.add(one).add(two);
    t.stop = busy(c, [one, two], (dt) => {
      if (t.held) {
        if (!had) {
          had = true;
          life.scene.attach(thing);
          own.copy(thing.quaternion);
        }
        v.copy(t.feet).add(t.off);
        thing.position.copy(v);
        thing.quaternion.copy(own);
        if (t.tip.k > 0) {
          tipAt(thing, s.h, s.m, t.way, t.tip.a, t.tip.lip, own);
          thing.position.lerpVectors(v, thing.position, t.tip.k);
        }
      }
      go.copy(t.feet).sub(last).setY(0);
      last.copy(t.feet);
      const moving = go.length() / Math.max(dt, 1e-3) > 0.2;
      if (moving) go.normalize();
      const mid = thing.getWorldPosition(new Vector3());
      const u = UP.clone().applyQuaternion(thing.getWorldQuaternion(new Quaternion()));
      for (const [p, side] of [[one, 1], [two, -1]] as const) {
        const out = t.ax.clone().multiplyScalar(side);
        if (t.walks) {
          const at0 = t.feet.clone().addScaledVector(out, gap);
          p.glide(at0.setY(ground(at0.x, at0.z) || t.feet.y));
        }
        const look = out.clone().negate().multiplyScalar(0.8).addScaledVector(moving ? go : t.way, moving ? 0.75 : 0.45);
        turnTo(p, look, dt);
        stooped(p, t.lean);
        // one hand under it, the other on its side
        const right = rightOf(aheadOf(p));
        const front = t.way.clone().addScaledVector(t.ax, -t.way.dot(t.ax)).normalize();
        for (const h of [1, -1] as const) {
          const along = Math.sign(right.dot(front)) * h;
          const under = along < 0;
          const deep = front.clone().addScaledVector(u, -front.dot(u));
          if (deep.lengthSq() < 0.05) deep.copy(UP).negate();
          deep.normalize();
          p.put(h, under
            ? { at: mid.clone().addScaledVector(out, s.grip[0] * 0.66).addScaledVector(u, 0.0).addScaledVector(deep, -0.1), fingers: out.clone().negate(), palm: u.clone(), pose: 'open' }
            : { at: mid.clone().addScaledVector(out, s.grip[0]).addScaledVector(u, s.grip[1] * 1.4).addScaledVector(deep, 0.1), fingers: u.clone().addScaledVector(deep, 0.5).normalize(), palm: out.clone().negate(), pose: 'open' });
        }
      }
    });
    const off = t.stop;
    t.stop = () => {
      off();
      led.delete(one);
      led.delete(two);
    };
    c.onEnd(t.stop);
    return t;
  };
  const alter = (c: Ctx, t: Two, to: { feet?: Vector3; off?: Vector3; lean?: number; k?: number; a?: number }, ms: number) => {
    const from = { feet: t.feet.clone(), off: t.off.clone(), lean: t.lean, k: t.tip.k, a: t.tip.a };
    return brisk(c)(ms, (x) => {
      const e = ease(x);
      if (to.feet) t.feet.lerpVectors(from.feet, to.feet, e);
      if (to.off) t.off.lerpVectors(from.off, to.off, e);
      if (to.lean !== undefined) t.lean = from.lean + (to.lean - from.lean) * e;
      if (to.k !== undefined) t.tip.k = from.k + (to.k - from.k) * e;
      if (to.a !== undefined) t.tip.a = from.a + (to.a - from.a) * e;
    });
  };

  /** A vessel that one of them washes: he holds it before him, and a cloth goes round in it. */
  const washing = (c: Ctx, p: Person, seed: number): Off => {
    const v = R.vessels[4 + (seed % 4)];
    const own = add(new Mesh((v.children[0] as Mesh).geometry, (v.children[0] as Mesh).material));
    const cloth = add(new Mesh(new IcosahedronGeometry(0.075, 2).scale(1, 0.5, 1), new MeshStandardMaterial({ color: 0xd8cdb4, roughness: 1 })));
    let t = seed;
    const off = busy(c, [p], (dt) => {
      t += dt;
      const a = aheadOf(p);
      const right = rightOf(a);
      own.position.copy(p.root.position).addScaledVector(a, 0.72).addScaledVector(UP, 1.85 + 0.02 * Math.sin(t * 1.3));
      own.rotation.set(a.z * 0.35, 0, -a.x * 0.35);
      const u = UP.clone().applyQuaternion(own.quaternion);
      p.put(-1, { at: own.position.clone().addScaledVector(right, -v.r * 0.7).addScaledVector(u, v.h * 0.25), fingers: a.clone().addScaledVector(right, 0.4), palm: right.clone().addScaledVector(UP, 0.9), pose: 'open' });
      const at0 = own.position.clone().addScaledVector(u, v.h * 0.55).addScaledVector(right, Math.cos(t * 4) * v.r * 0.4).addScaledVector(a, Math.sin(t * 4) * v.r * 0.4);
      cloth.position.copy(at0);
      p.put(1, { at: at0.addScaledVector(u, 0.05), fingers: a.clone().addScaledVector(UP, -0.7).addScaledVector(right, -0.3), palm: u.clone().negate(), pose: 'relaxed' });
      stooped(p, 0.12);
    });
    const end = () => {
      off();
      gone(own);
      gone(cloth);
    };
    c.onEnd(end);
    return end;
  };
  /** Along `pts` (the middle between them, in the room's own measures), one before the other; at the end they stand on both sides of it, along `end`. */
  const go2 = async (c: Ctx, t: Two, pts: XZ[], end: Vector3, speed = 2.7) => {
    const curve = new CatmullRomCurve3([t.feet.clone(), ...pts.map((p) => at(p.x, p.z).setY(t.feet.y))], false, 'centripetal');
    const sign = Math.sign(curve.getTangentAt(1).dot(end)) || 1;
    t.walks = true;
    const long = curve.getLength();
    const ax0 = t.ax.clone();
    const off0 = t.off.clone();
    await tweens(life, c)((long / speed) * 1000 + 300, (x) => {
      const e = Math.min(1, x + 0.06 * Math.sin(Math.PI * 2 * x) * -0.5);
      curve.getPointAt(e, t.feet);
      const way = curve.getTangentAt(e).setY(0).normalize().multiplyScalar(sign);
      t.ax.copy(way.lerp(end, Math.max(0, (e - 0.85) / 0.15)));
      if (e < 0.1) t.ax.lerp(ax0, 1 - e / 0.1);
      t.ax.normalize();
      t.off.set(off0.x * Math.max(0, 1 - e * 8), off0.y, off0.z * Math.max(0, 1 - e * 8));
    });
    t.walks = false;
  };
  const X = new Vector3(1, 0, 0);
  const Z = new Vector3(0, 0, 1);
  const NORTH = new Vector3(0, 0, -1);
  /** How far each of two is from the middle of what they bear. */
  const GAP = 0.9;
  /** Before the sacks. */
  const LANE = HALF.z - 1.68;

  // ---------- the weighing ----------
  const mishkal = async (c: Ctx) => {
    const west = R.scale.west.getObjectByName('load')!;
    const east = R.scale.east.getObjectByName('load')!;
    /** On the pan; and made ready at the bench's edge, for the next weighing. */
    const on = new Set<number>();
    const ready = new Set<number>();
    /** The family still weighs with the stones that are on the pan; and: those have done their work. */
    let inUse = false;
    let over = false;
    c.onEnd(() => {
      tempo = 1;
      east.clear();
      R.scale.tip(0);
      weigh.held = false;
      for (const p of extra) walking.delete(p);
    });
    const of = (s: Set<number>) => [...s].reduce((a, i) => a + R.stones[i].maneh, 0);
    const wide = (i: number) => 0.098 * Math.cbrt(R.stones[i].maneh) + 0.02;
    const bench = (i: number, front: boolean) => {
      const h = homes.get(R.stones[i].model)!;
      const p = h.parent.localToWorld(h.at.clone());
      return front ? p.setZ(R.at.z + 0.86) : p;
    };
    /** How high it stands in the hollow of the pan: on its foot, or on the round of its side. */
    const onDish = (i: number) => {
      const hollow = (q: number) => 0.38 * Math.max(0, Math.min(0.32, q - 0.464));
      const d = Math.hypot(...SLOTS[i]);
      return Math.max(0.004, hollow(d + wide(i) * 0.72) + 0.02, hollow(d + wide(i)) - 0.45 * wide(i));
    };
    const slot = (i: number) => west.localToWorld(new Vector3(SLOTS[i][0], onDish(i), SLOTS[i][1]));
    const near = (i: number) => ({ x: Math.min(R.at.x - 3.5, Math.max(R.at.x - 5.77, bench(i, false).x + 0.4)), z: R.at.z + 1.56 });
    /** A stone from one place to another in your hands. */
    const move = async (i: number, from: 'home' | 'ready' | 'pan', to: 'home' | 'ready' | 'pan', pace: number, last = true) => {
      const m = R.stones[i].model;
      const r = wide(i);
      const seen = (p: typeof from) => (p === 'pan' ? slot(i) : bench(i, p === 'ready'));
      const by = (p: typeof from) => (p === 'pan' ? byPan1 : near(i));
      /** Before the pan, between its chains. */
      const high = () => (i && [...on].some((a) => a !== i) ? 0.52 : 0.24);
      /** Over the pan, so far to its side as the stone passes between the chains. */
      const lane = () => {
        const far = Math.max(0.01, 0.36 - r);
        return west.localToWorld(new Vector3(SLOTS[i][0], onDish(i) + high(), Math.max(-far, Math.min(far, SLOTS[i][1]))));
      };
      const door = () => lane().setX(pans.west.x + R.at.x - 1.02);
      await walk(c, by(from), seen(from), 5.6 / pace);
      const h = await take(c, m, r, r * 0.6, { hands: beside(r, r * 0.6), pace: 0.72 * pace });
      if (from === 'pan') {
        on.delete(i);
        weigh.calm = true;
        weigh.stones = of(on);
        await h.to(lane(), 190);
        await h.to(door(), 240);
      }
      ready.delete(i);
      await h.up(260);
      await walk(c, by(to), seen(to), 5.6 / pace);
      weigh.calm = to === 'pan';
      if (to === 'pan') {
        await c.until(() => Math.abs(weigh.speed) < 0.03);
        await h.to(door(), 300);
        await h.to(lane(), 260);
        await Promise.all([h.turnBack(170), h.to(slot(i), 190)]);
        west.add(m);
        m.position.set(SLOTS[i][0], onDish(i), SLOTS[i][1]);
        m.quaternion.copy(homes.get(m)!.turn);
        on.add(i);
        weigh.stones = of(on); // the pan goes down by what is on it
        weigh.calm = false;
        // you step back, and see it go down before you
        await h.leave();
        if (last) await walk(c, byStones, beamAt);
      } else if (to === 'ready') {
        await Promise.all([h.turnBack(330), h.to(bench(i, true), 380, 0.42)]);
        ready.add(i);
        await h.leave();
      } else await h.put();
    };

    // ---- the family: the sacks, the bowls, the pan
    const hands = new Map<Person, Promise<unknown>>();
    const freeOf = (p: Person) => hands.get(p) ?? Promise.resolve();
    const bowlOf = (i: number) => {
      const p = homes.get(R.vessels[i])!.at;
      // the front row is reached from the south, the back row from the north
      return { place: p, by: i < 4 ? { x: p.x + (p.x > 0.9 ? 0.4 : p.x > 0 ? -0.35 : 0.1), z: p.z + 1.26 } : { x: p.x, z: p.z - 0.98 } };
    };
    const byStand = { x: R.scale.stand.x + 1.42, z: R.scale.stand.z - 0.1 };
    /** He waits here with the next bowl till the stand is free. */
    const waits = { x: 5.2, z: 0.4 };
    const stand = at(R.scale.stand.x, R.scale.stand.z, R.scale.stand.y);
    const bearer = new Map<number, Person>();
    let turns = 0;
    const bowlIn = async (i: number, free1: Promise<unknown>) => {
      const p = turns++ % 2 ? folk.two! : folk.one!;
      bearer.set(i, p);
      const v = R.vessels[i];
      await freeOf(p);
      const { place, by } = bowlOf(i);
      await send(c, p, by, place);
      const b = await lift(c, p, v, { ...bowlSize(v.r, v.h), clear: overRow(i) }, { up: i < 4 ? 1.75 : 2.1 });
      // (behind the table those who come with a bowl go farther from it than those who bring one back, and east of them)
      await send(c, p, waits, R.scale.stand, i < 4 ? undefined : [{ x: Math.min(3.6, place.x + 1), z: -5.2 }, { x: 4.9, z: -4.9 }, { x: 5.2, z: -2.2 }]);
      await free1;
      await send(c, p, byStand, R.scale.stand);
      await setDown(c, p, b, stand);
    };
    const bowlOut = (i: number) => {
      const p = bearer.get(i)!;
      const v = R.vessels[i];
      const { place, by } = bowlOf(i);
      /** It is off the stand. */
      let off: () => void = () => undefined;
      const gone1 = new Promise<void>((done) => (off = done));
      const all = (async () => {
        const b = await lift(c, p, v, bowlSize(v.r, v.h), { under: true, up: i < 4 ? 1.75 : 2.1 });
        quiet(c.until(() => p.root.position.z - R.at.z < 0.4).then(() => off()));
        // (wide of him who tips the pan)
        await send(c, p, by, place, by.z > -1.5 ? { x: 1.2, z: 0.05 } : { x: 3.15, z: -1 });
        await setDown(c, p, b, undefined, overRow(i));
        // (behind the table there is room for one: he leaves it to the next)
        if (i >= 4) await send(c, p, { x: p === folk.one ? 2.2 : 3.6, z: -6.4 }, { x: 0, z: 0 });
      })();
      quiet(all);
      hands.set(p, all);
      return gone1;
    };
    const byPan = { x: pans.east.x + 0.95, z: pans.east.z - 1.3 };
    /** The elder tips the pan, and what was weighed runs over its edge into the bowl. */
    const elderTips = async (heap: Heap, i: number) => {
      const p = folk.elder!;
      const s = SPICES[i];
      const v = R.vessels[i];
      const tween = brisk(c);
      const { dish, r } = R.scale;
      let lean = 0;
      let k = 0;
      let near = 0; // his hands back at his chest
      const stop = busy(c, [p], () => {
        const chest = p.root.position.clone().addScaledVector(aheadOf(p), 0.42);
        R.scale.east.updateWorldMatrix(true, true);
        stooped(p, lean);
        for (const [side, a] of [[1, -1.45], [-1, -0.7]] as const) {
          const edge = dish.localToWorld(new Vector3(Math.cos(a) * (r + 0.02), 0.17, Math.sin(a) * (r + 0.02)));
          edge.lerp(chest.clone().addScaledVector(rightOf(aheadOf(p)), side * 0.2).setY(p.root.position.y + 2.15), near);
          if (k > 0) p.put(side, fistPlace(side, edge, new Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(-side), new Vector3(-Math.cos(a), 0.25, -Math.sin(a))));
        }
      });
      walking.add(p);
      k = 1;
      await tween(330, (x) => (lean = 0.35 * ease(x)));
      weigh.held = true;
      await tween(320, (x) => R.scale.tip(0.36 * ease(x)));
      const ms = s.maneh === 70 ? 1050 : 700;
      const wideAll = heap.r;
      quiet(run({
        inside: () => dish.localToWorld(new Vector3(r * 0.35, 0.16, 0)),
        lip: () => dish.localToWorld(new Vector3(r + 0.03, 0.19, 0)),
        along: Z.clone(), half: Math.min(0.22, v.r * 0.45),
      }, () => v.heap.getWorldPosition(new Vector3()).add(new Vector3(0, 0.03, 0)), { spice: s }, ms + 330, v.r * 0.5));
      const all = ms + LANDS;
      await tweens(life, c)(all, (t) => {
        const x = Math.min(1, (t * all) / ms);
        R.scale.tip(0.36 + 0.24 * x);
        heap.amount(1 - x);
        heap.position.x = Math.max(0, r * 0.86 - wideAll * Math.cbrt(1 - x)) * Math.min(1, x * 3); // what is left runs together at the edge
        v.fill(Math.max(0, (t * all - LANDS) / ms));
      });
      weigh.spice = 0;
      heap.removeFromParent();
      await tween(300, (x) => R.scale.tip(0.6 * (1 - ease(x))));
      weigh.held = false;
      weigh.calm = true; // (his hands let it up slowly)
      await tween(320, (x) => {
        lean = 0.35 * (1 - x);
        near = ease(x);
      });
      stop();
      walking.delete(p);
    };
    /** Where the spice comes down on the pan. */
    const onPan = () => east.getWorldPosition(new Vector3()).add(new Vector3(0, 0.05 + 0.24 * Math.cbrt(weigh.spice / 70), 0.05));
    const lip = () => new Vector3(east.getWorldPosition(new Vector3()).x, R.at.y + pans.east.y + 1, R.at.z + pans.east.z + 0.68);
    /** The lip of the sack: while it stands upright it is higher and farther out, so that its foot passes over the edge of the pan. */
    const lipOf = (tip: Tip) => {
      const up = Math.max(0, 1 - tip.a / 1.2);
      return tip.lip.copy(lip()).add(new Vector3(0, 0.55 * up, 0.4 * up));
    };
    /** It runs out of the sack till the beam stands level. */
    const runOut = async (i: number, tip: Tip, way: Vector3, ms: number) => {
      weigh.calm = false;
      const s = SPICES[i];
      const sack = R.sacks[i];
      const size = sackSize(sack);
      const heap = new Heap(s, 0.62 * Math.cbrt(s.maneh / 70), i + 31);
      heap.clean(true);
      heap.amount(0);
      east.add(heap);
      const side = inOwn(sack, way);
      quiet(run(spout(sack, size, way), onPan, { spice: s }, ms + 330, 0.2 * Math.cbrt(s.maneh / 70) + 0.05));
      const all = ms + LANDS;
      const slow = (x: number) => x * (1.35 - 0.35 * x * x); // (toward the end it runs more and more slowly)
      await tweens(life, c)(all, (t) => {
        const x = slow(Math.min(1, (t * all) / ms));
        tip.a = 1.25 + 0.75 * x;
        sack.fill(Math.max(0.07, 1 - 0.93 * x), side);
        const down = slow(Math.max(0, (t * all - LANDS) / ms));
        weigh.spice = down * s.maneh;
        heap.amount(down);
      });
      weigh.spice = s.maneh;
      return heap;
    };
    interface Sacked { pour(ms: number): Promise<Heap>; back(): Promise<void> }
    /** Two bring a heavy sack over the pan. */
    const byTwo = async (i: number, wait: Promise<unknown>): Promise<Sacked> => {
      const [p, q] = [folk.brother!, folk.young!];
      const sack = R.sacks[i];
      const size = sackSize(sack);
      const x = homes.get(sack)!.at.x;
      // (each to the side nearer to him)
      const side = p.root.position.x >= q.root.position.x ? 1 : -1;
      const store = { x, z: LANE };
      await Promise.all([send(c, p, { x: x + side * GAP, z: LANE }, { x, z: LANE + 0.5 }), send(c, q, { x: x - side * GAP, z: LANE }, { x, z: LANE + 0.5 })]);
      const t = both(c, [p, q], sack, size, X.clone().multiplyScalar(side), GAP, NORTH);
      await alter(c, t, { lean: 0.62 }, 380);
      t.held = true;
      sounds(sack, true);
      await alter(c, t, { off: t.off.clone().setY(t.off.y + 0.2) }, 240);
      await alter(c, t, { off: new Vector3(0, 0.95, 0), lean: 0.12 }, 420);
      await wait;
      const pour = at(pans.east.x, pans.east.z + 1.5).setY(t.feet.y);
      // (round the trough, and up before it goes over the edge of the pan)
      const round1 = store.x < -5 ? at(-4.9, LANE).setY(t.feet.y) : null;
      if (round1) await stride(c, t, round1);
      await stride(c, t, pour);
      await alter(c, t, { off: new Vector3(0, 1.75, 0) }, 300);
      t.tip.a = 0;
      const follow = life.addUpdatable({ update: () => void lipOf(t.tip) });
      c.onEnd(follow);
      lipOf(t.tip);
      await alter(c, t, { k: 1, a: 1.2 }, 520);
      return {
        pour: (ms) => runOut(i, t.tip, NORTH, ms),
        back: async () => {
          await alter(c, t, { k: 0, a: 0 }, 420);
          follow();
          await alter(c, t, { off: new Vector3(0, 0.95, 0) }, 240);
          if (round1) await stride(c, t, round1);
          await stride(c, t, at(store.x, store.z).setY(t.feet.y));
          const h = homes.get(sack)!;
          const to = h.parent.localToWorld(h.at.clone());
          await alter(c, t, { off: to.clone().sub(t.feet), lean: 0.55 }, 420);
          home(sack);
          sounds(sack, false);
          sack.fill(0.07);
          t.held = false;
          await alter(c, t, { lean: 0 }, 220);
          t.stop();
        },
      };
    };
    /** One brings a small sack. */
    const byOne = async (i: number, p: Person, wait: Promise<unknown>): Promise<Sacked> => {
      const sack = R.sacks[i];
      const size = sackSize(sack);
      const x = homes.get(sack)!.at.x;
      await send(c, p, { x, z: LANE }, { x, z: LANE + 1 });
      const b = await lift(c, p, sack, size, { up: 1.75 });
      // he waits with it till the way to the pan is free
      await send(c, p, { x: x + (x > 0 ? -0.3 : 0.3), z: LANE }, { x: 0, z: 3 });
      await wait;
      // (over the edge of the pan, which hangs high while it is empty)
      b.walks = 2.25;
      await send(c, p, { x: pans.east.x, z: pans.east.z + 1.72 }, pans.east);
      b.walks = false;
      await change(c, b, { up: 2.25 }, 160);
      const follow = life.addUpdatable({ update: () => void lipOf(b.tip) });
      c.onEnd(follow);
      lipOf(b.tip);
      const tween = brisk(c);
      await tween(420, (k) => {
        b.tip.k = ease(k);
        b.tip.a = 1.2 * ease(k);
        b.lean = 0.06 + 0.16 * ease(k);
      });
      return {
        pour: (ms) => runOut(i, b.tip, NORTH, ms),
        back: async () => {
          const a = b.tip.a;
          await tween(320, (k) => {
            b.tip.k = 1 - ease(k);
            b.tip.a = a * (1 - ease(k));
          });
          follow();
          b.walks = 1.75;
          await send(c, p, { x, z: LANE }, { x, z: LANE + 1 });
          await setDown(c, p, b);
          sack.fill(0.07);
          // (out of the way of the other, who brings his)
          await send(c, p, { x: x < -4 ? (p === folk.young ? -3.9 : -4.9) : Math.max(2.1, x), z: LANE - 1.15 }, { x: 0, z: 3 });
        },
      };
    };

    /** The pan of the spices is empty; its bowl is on its way; nobody stands before the pan; the two (or each) have their hands free. */
    let empty: Promise<unknown> = Promise.resolve();
    let bowls: Promise<unknown> = Promise.resolve();
    let clear1: Promise<unknown> = Promise.resolve();
    let turn = 0;
    /** One spice is weighed; `stop`: you say when it is enough. */
    const weighOne = async (i: number, stop?: (s: Spice) => Promise<void>) => {
      const s = SPICES[i];
      const [b, y] = [folk.brother!, folk.young!];
      const bowl0 = bowlIn(i, bowls);
      quiet(bowl0);
      const before1 = Promise.all([empty, clear1]);
      quiet(before1);
      let got: Sacked;
      let who: Person[];
      if (s.maneh === 70) {
        who = [b, y];
        await Promise.all(who.map(freeOf));
        got = await byTwo(i, before1);
      } else {
        const p = turn++ % 2 ? y : b;
        who = [p];
        await freeOf(p);
        got = await byOne(i, p, before1);
      }
      const pour = got.pour(stop ? (s.maneh === 70 ? 3000 : 2200) : s.maneh === 70 ? 1300 : 900);
      quiet(pour);
      await stop?.(s);
      const heap = await pour;
      weighed.add(i);
      drawScroll();
      c.say(L(`⚖️ ${s.he}: ${s.maneh} מנה, ${today(s.maneh).he}`, `⚖️ ${s.en}: ${s.maneh} maneh, ${today(s.maneh).en}`), 'done');
      const back = got.back();
      quiet(back);
      for (const p of who) hands.set(p, back);
      clear1 = s.maneh === 70 ? back : c.sleep(900);
      quiet(clear1);
      empty = bowl0.then(() => elderTips(heap, i));
      quiet(empty);
      bowls = empty.then(() => bowlOut(i));
      quiet(bowls);
    };

    void send(c, folk.elder!, byPan, pans.east, { x: 0.5, z: 0 }).then(() => walking.delete(folk.elder!)).catch(() => undefined);
    let wrong = 0;
    const hint = (): Label => {
      const next = SPICES.find((x, i) => !weighed.has(i) && !(inUse && x.maneh === of(on)))!;
      if (!next) return L('המשפחה מסיימת לשקול', 'The family finishes the weighing');
      if (inUse) return L(`המשפחה שוקלת באותן משקולות את שאר הסממנים. בינתיים הכינו על שפת הספסל את המשקולות הבאות (${of(ready)} מנה). הבא: ${next.he}, ${next.maneh} מנה`, `The family weighs the others with the same stones. Meanwhile make the next stones ready on the edge of the bench (${of(ready)} maneh). Next: ${next.en}, ${next.maneh} maneh`);
      if (!of(on)) return weighed.size
        ? L(`הבא: ${next.he}, ${next.maneh} מנה. הביטו במשקולת ולחצו E`, `Next: ${next.en}, ${next.maneh} maneh. Look at a stone and press E`)
        : L('הביטו במשקולת ולחצו E: היא עולה על הכף השמאלית, והכף יורדת. מן הצרי צריך 70 מנה: 50 ועוד 20', 'Look at a stone and press E: it goes on the left pan, and the pan goes down. 70 maneh of tzori are needed: 50 and 20');
      if (wrong > 1) return L(`${next.he}: ${next.maneh} מנה. על הכף יש עכשיו ${of(on)}`, `${next.en}: ${next.maneh} maneh. On the pan now: ${of(on)}`);
      return L(`על הכף: ${of(on)} מנה. הביטו בשק שזה משקלו לפי המגילה ולחצו E: יביאו אותו וישפכו. או החליפו משקולות`, `On the pan: ${of(on)} maneh. Look at a sack of that weight in the megillah and press E: they will bring it and pour. Or change the stones`);
    };
    while (weighed.size < SPICES.length) {
      const choices: Choice[] = R.stones.map((s, i) => {
        const w = `${s.maneh} מנה (${today(s.maneh).he})`;
        const e = `${s.maneh} maneh (${today(s.maneh).en})`;
        return {
          id: `s${i}`, object: s.model, range: 14, hit: [0.35, 0.45, 0.35] as [number, number, number], enabled: () => !(inUse && on.has(i)),
          label: on.has(i) ? L(`להוריד את המשקולת של ${w}`, `Take off the stone of ${e}`) : ready.has(i) ? L(`להחזיר את המשקולת של ${w}`, `Put back the stone of ${e}`) : L(`לקחת את המשקולת של ${w}`, `Take the stone of ${e}`),
        };
      });
      SPICES.forEach((s, i) => {
        if (!weighed.has(i)) choices.push({ id: `b${i}`, object: R.sacks[i], range: 15, enabled: () => !inUse && !over && on.size > 0, label: L(`לשקול ${s.he}`, `Weigh the ${s.en}`), hit: [0.9, 1.1, 0.9] });
      });
      const id = await c.choose(choices, { where: byStones, hint, also: () => (over && !inUse ? 'swap' : null) });
      if (id === 'swap') {
        // those that did their work go back, and those made ready go up
        over = false;
        if (ready.size) c.sub({ hint: L('מחליפים את המשקולות', 'The stones are changed') });
        for (const i of [...on]) {
          if (ready.has(i)) continue;
          await move(i, 'pan', 'home', 0.5);
        }
        for (const [n, i, all] of [...ready].map((i, n, all) => [n, i, all.length] as const)) await move(i, 'ready', 'pan', 0.5, n === all - 1);
        continue;
      }
      const i = Number(id.slice(1));
      if (id[0] === 's') {
        if (on.has(i)) await move(i, 'pan', 'home', 0.85);
        else if (ready.has(i)) await move(i, 'ready', 'home', 0.85);
        else await move(i, 'home', inUse || over ? 'ready' : 'pan', inUse ? 0.7 : 0.85);
        // all is ready: you see them at their work
        const next = SPICES.find((x, j) => !weighed.has(j) && x.maneh !== of(on));
        // (what is still missing may be a stone that is on the pan now)
        const missing = next ? next.maneh - of(ready) : -1;
        const all = missing === 0 || [...on].some((a) => R.stones[a].maneh === missing) || (missing > 0 && missing === of(on));
        if (inUse && next && missing >= 0 && all) await walk(c, byStones, beamAt);
        continue;
      }
      const s = SPICES[i];
      if (of(on) !== s.maneh) {
        // nothing is poured by a wrong weight
        wrong++;
        await c.talk(of(on) < s.maneh
          ? elder(L('המשקולות קלות מדי לסממן הזה. הסתכלו במגילה.', 'The stones are too light for this spice. Look in the megillah.'))
          : elder(L('המשקולות כבדות מדי לסממן הזה. הסתכלו במגילה.', 'The stones are too heavy for this spice. Look in the megillah.')));
        continue;
      }
      wrong = 0;
      // they bring it and pour, and you say when
      c.sub({ hint: s.maneh === 70 ? L(`השניים מביאים את השק של ה${s.he}, כ-30 ק"ג, ושופכים על הכף. כשהמאזניים עומדים ישר, עצרו אותם`, `The two bring the sack of ${s.en}, about 30 kg, and pour onto the pan. When the beam stands level, stop them`) : L(`השק של ה${s.he} בדרך. כשהמאזניים עומדים ישר, עצרו את השפיכה`, `The sack of ${s.en} is on its way. When the beam stands level, stop the pouring`) });
      quiet(walk(c, byStones, beamAt));
      await weighOne(i, async (s) => {
        for (;;) {
          await c.choose([{ id: 'dai', label: L('די, המאזניים ישרים', 'Enough, the beam is level') }], { where: byStones, hint: L('הביטו במאזניים. כשהם עומדים ישר, לחצו E: "די!"', 'Look at the balance. When it stands level, press E: "Enough!"') });
          if (weigh.spice >= s.maneh * 0.9) return;
          await c.talk(elder(L('עוד לא. כף האבנים עדיין כבדה יותר.', 'Not yet. The pan of the stones is still heavier.')));
        }
      });
      // the others of this weight they do by themselves, with the same stones
      const more = SPICES.map((_, j) => j).filter((j) => !weighed.has(j) && SPICES[j].maneh === s.maneh);
      inUse = true;
      tempo = 1.5;
      quiet((async () => {
        for (const j of more) await weighOne(j);
        await empty;
        inUse = false;
        over = true;
        tempo = 1;
      })());
    }
    c.sub({ hint: L('הזקן מעביר את הסממן האחרון אל הכלי שלו', 'The elder moves the last spice into its bowl') });
    await Promise.all([empty, bowls, ...hands.values()]);
    for (const i of on) home(R.stones[i].model);
    weigh.stones = 0;
  };
  /** The two go straight there with what they bear, each on his side. */
  const stride = async (c: Ctx, t: Two, to: Vector3, speed = 2.9) => {
    const from = t.feet.clone();
    t.walks = true;
    const long = from.distanceTo(to);
    await brisk(c)((long / speed) * 1000 + 260, (x) => void t.feet.lerpVectors(from, to, 0.35 * x + 0.65 * ease(x)));
    t.walks = false;
  };

  // ---------- the grinding ----------
  const pestle = pestleModel();
  const pestle2 = pestleModel();
  /** What lies in the mortar. */
  const inMortar = (i: number) => {
    const heap = new Heap(SPICES[i], 0.6, i + 90);
    heap.position.set(0, 0.5, 0);
    heap.inVessel(R.mortar.r, R.mortar.inside);
    heap.clean(true);
    heap.amount(0);
    R.mortar.model.add(heap);
    things.add(heap);
    return heap;
  };
  const shechikah = async (c: Ctx) => {
    const tween = moves(c);
    const m = at(R.mortar.at.x, R.mortar.at.z);
    const work = m.clone().add(new Vector3(0, 0.85, 0));
    const toYou = new Vector3(byMortar.x, m.y, byMortar.z).sub(m).normalize();
    const [bro, two, one] = [folk.brother!, folk.two!, folk.one!];
    const hisPlace = { x: R.mortar.at.x, z: R.mortar.at.z - 1.62 };
    const target = c.spot(m.x, m.y, m.z, [1.9, 2.4, 1.9]);
    // your brother's pestle: he holds it all the time that he is by the mortar
    let his = 1;
    let bend = 0;
    const toHim = new Vector3(0, 0, -1);
    const heHolds = () => {
      add(pestle2);
      const off = busy(c, [bro], () => {
        turnTo(bro, Z, 0.05);
        pestleAt(pestle2, m, toHim, his);
        pestle2.updateMatrixWorld(true);
        stooped(bro, 0.1 + 0.16 * (1 - his) + bend);
        const stick = UP.clone().transformDirection(pestle2.matrixWorld);
        for (const [side, h] of [[1, HOLD.right], [-1, HOLD.left]] as const) bro.put(side, fistPlace(side, pestle2.localToWorld(new Vector3(0, h, 0)), stick, new Vector3(0.8, 0.1, -side * 0.5).transformDirection(pestle2.matrixWorld)));
      });
      return () => {
        off();
        gone(pestle2);
      };
    };
    const hit = async (ms = 330) => {
      await tween(110, (x) => (his = 1 - x * x));
      ws.hit('pestle', R.mortar.model, 0.5);
      await tween(ms, (x) => (his = ease(x)));
    };
    const byPourer = { x: R.mortar.at.x - 1.62, z: R.mortar.at.z - 0.2 };
    /** A bowl of what was weighed is emptied into the mortar. */
    const fetch = async (i: number, heap: Heap, there: () => void) => {
      const v = R.vessels[i];
      const p = homes.get(v)!.at;
      const by = { x: p.x + 0.1, z: p.z + 1.26 };
      await send(c, one, by, p);
      const b = await lift(c, one, v, { ...bowlSize(v.r, v.h), clear: overRow(i) });
      await send(c, one, byPourer, R.mortar.at, { x: 1.9, z: 0.5 });
      there(); // (his brother may come to his place now)
      const way = aheadOf(one);
      const size = bowlSize(v.r, v.h);
      b.walks = false;
      b.tip.lip = m.clone().addScaledVector(way, -0.22).setY(m.y + R.mortar.rim + 0.32);
      await tween(420, (x) => {
        b.tip.k = ease(x);
        b.tip.a = 0.95 * ease(x);
        b.lean = 0.06 + 0.2 * ease(x);
      });
      const ms = 1100;
      const side = inOwn(v, way);
      quiet(run(spout(v, size, way), m.clone().add(new Vector3(0, 0.68, 0)), { spice: SPICES[i] }, ms + 330, 0.24));
      const all = ms + LANDS;
      await tween(all, (t) => {
        const x = Math.min(1, (t * all) / ms);
        b.tip.a = 0.95 + 0.6 * x;
        v.pour(1 - x, side);
        const d = Math.max(0, (t * all - LANDS) / ms);
        heap.amount(d, 0.58 * Math.cbrt(d), 0.3 * Math.cbrt(d));
      });
      const a = b.tip.a;
      await tween(320, (x) => {
        b.tip.k = 1 - ease(x);
        b.tip.a = a * (1 - ease(x));
      });
      v.fill(0);
      b.walks = 1.75;
      const back = (async () => {
        await send(c, one, by, p, { x: 1.9, z: 0.5 });
        await setDown(c, one, b, undefined, overRow(i));
        rest(c, one, { x: 1.9, z: 0.5 }, R.mortar.at);
      })();
      quiet(back);
      return { back };
    };
    /** Two lift the mortar, with all that is in it, and pour it into the great basin. */
    const pourMortar = async (heap: Heap, done: number[]) => {
      const { model } = R.mortar;
      const gap = 1.36;
      await Promise.all([send(c, bro, { x: m.x - R.at.x, z: R.mortar.at.z - gap }, R.mortar.at), send(c, two, { x: m.x - R.at.x, z: R.mortar.at.z + gap }, R.mortar.at)]);
      const size: Size = { h: R.mortar.rim, m: 0.84, grip: [0.8, 0.5] };
      const t = both(c, [bro, two], model, size, NORTH.clone(), gap, X);
      await alter(c, t, { lean: 0.95 }, 480);
      t.held = true;
      ws.hit('mortar-up', model, 0.4);
      c.feel('take');
      await alter(c, t, { off: t.off.clone().setY(t.off.y + 0.35), lean: 0.75 }, 480);
      const feet = t.feet.clone().add(new Vector3(0.62, 0, 0));
      t.walks = true;
      await alter(c, t, { feet, off: new Vector3(0, 1.25, 0), lean: 0.2 }, 800);
      t.walks = false;
      t.tip.lip = at(R.mix.at.x - 1.02, R.mix.at.z, R.mix.rim + 0.32);
      await alter(c, t, { k: 1, a: 1.15 }, 620);
      const to = () => at(R.mix.at.x - 0.55, R.mix.at.z, R.mix.bed.top + 0.04);
      const ms = 1500;
      const all = ms + LANDS;
      quiet(run(spout(model, size, X), to, { color: SPICES[done[done.length - 1]].color }, ms + 330, 0.3));
      await tween(all, (k) => {
        const x = Math.min(1, (k * all) / ms);
        t.tip.a = 1.15 + 0.65 * x;
        const left = Math.cbrt(1 - x);
        heap.amount(1 - x, Math.max(0.01, 0.6 * left), 0.13 * left);
        heap.position.set(0.3 * (1 - left), 0.5 + 0.35 * (1 - left), 0);
        heap.visible = x < 1;
        inBasin(done, Math.max(0, (k * all - LANDS) / ms));
      });
      await alter(c, t, { k: 0, a: 0 }, 560);
      t.walks = true;
      await alter(c, t, { feet: feet.clone().add(new Vector3(-0.62, 0, 0)), off: new Vector3(0, 0.3, 0), lean: 0.75 }, 800);
      t.walks = false;
      await alter(c, t, { off: new Vector3(0, 0, 0), lean: 0.95 }, 320);
      home(model);
      t.held = false;
      ws.hit('mortar-down', model, 0.6);
      c.feel('place');
      await alter(c, t, { lean: 0 }, 320);
      t.stop();
      gone(heap);
    };

    let carried: Promise<unknown> = Promise.resolve();
    quiet(send(c, folk.elder!, { x: 1.4, z: 5.4 }, R.mortar.at).then(() => walking.delete(folk.elder!)));
    rest(c, folk.young!, { x: -0.6, z: 5.2 }, { x: 3.7, z: 3 });
    for (const [n, i] of YOURS.entries()) {
      const s = SPICES[i];
      const heap = inMortar(i);
      c.sub({ hint: L(`שוחקים את ה${s.he}. ממלאים את המכתשת`, `The ${s.en} is ground. The mortar is filled`) });
      quiet(walk(c, byMortar, work));
      await carried;
      quiet(send(c, two, { x: 6.0, z: 6.1 }, R.mortar.at));
      let there = () => undefined as void;
      const came = new Promise<void>((done) => (there = done));
      const aside1 = { x: 5.0, z: 0.0 };
      const [{ back }] = await Promise.all([fetch(i, heap, () => there()), c.sleep(n ? 0 : 350).then(() => send(c, bro, aside1, R.mortar.at)).then(() => came).then(() => send(c, bro, hisPlace, R.mortar.at))]);
      carried = back;
      const letHim = heHolds();
      /** The pestle stands in the mortar, leaning away from you till you take hold of it. */
      let up = 0;
      let lean = -0.42;
      let way = 0;
      const aside = new Vector3(-0.75, 0, 0.66);
      const toHold = toYou.clone().applyAxisAngle(UP, SIDE);
      const place = () => pestleAt(pestle, m, aside.clone().lerp(toHold, way).normalize(), up, lean);
      add(pestle);
      place();
      let hands: { hand: Object3D; at: Vector3; side: number }[] = [];
      let free0: Off = () => undefined;
      const come = (k: number) => {
        pestle.updateMatrixWorld();
        for (const x of hands) x.hand.position.lerpVectors(x.hand.parent!.worldToLocal(before(1.6, 0.35).addScaledVector(rightOf(facing()), 0.35 * x.side)), x.at, ease(k));
      };
      const letGo1 = () => {
        for (const x of hands.splice(0)) x.hand.removeFromParent();
        life.over.set(0, 0, 0);
        gone(pestle);
      };
      c.onEnd(letGo1);
      const size = 1;
      const all = POUNDS * 2;
      let done = 0;
      const finer = async (ms: number) => {
        const k0 = done++ / all;
        await tween(ms, (x) => {
          const k = k0 + x / all;
          heap.spread(0.58 * size * (1 + 0.04 * k), 0.3 * size * (1 - 0.55 * k));
          heap.ground(Math.min(1, k));
        });
      };
      for (let k = 0; k < POUNDS; k++) {
        await c.press(target, L('לשחוק', 'Pound'), L(`${s.he}: מכה שלכם, מכה של אחיכם. לחצו E (${k} מתוך ${POUNDS})`, `${s.en}: a stroke of yours, a stroke of your brother's. Press E (${k} of ${POUNDS})`), { where: byMortar, look: work, range: 9 });
        if (!k) {
          await walk(c, byMortar, work);
          free0 = still(c);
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
          hands = [{ hand: right, at: right.position.clone(), side: 1 }, { hand: left, at: left.position.clone(), side: -1 }];
          come(0);
          await tween(320, come);
          await tween(360, (x) => {
            life.over.copy(toYou).multiplyScalar(-0.32 * ease(x));
            lean = -0.42 + (0.42 + HOLD_LEAN) * ease(x);
            way = ease(x);
            up = ease(x);
            place();
          });
        }
        await tween(110, (x) => ((up = 1 - x * x), place()));
        ws.hit('pestle', R.mortar.model, 0.62);
        c.feel('place');
        await Promise.all([finer(300), tween(330, (x) => ((up = ease(x)), place()))]);
        await Promise.all([hit(), tween(110, () => undefined).then(() => finer(300))]);
        if (k === 1) quiet(c.talk(brother(L('הדק היטב, היטב הדק!', 'Fine and well, well and fine!'))));
      }
      heap.ground(1);
      await tween(380, (x) => {
        life.over.copy(toYou).multiplyScalar(-0.32 * (1 - ease(x)));
        lean = HOLD_LEAN - (0.42 + HOLD_LEAN) * ease(x);
        way = 1 - ease(x);
        up = 1 - ease(x);
        place();
      });
      await tween(200, (x) => come(1 - x));
      free0();
      letGo1();
      letHim();
      c.say(L(`✨ ${s.he} שחוק הדק`, `✨ The ${s.en} is ground fine`), 'done');
      c.sub({ hint: L(`השניים מרימים את המכתשת ושופכים את ה${s.he} השחוק אל הקערה הגדולה`, `The two lift the mortar and pour the ground ${s.en} into the great basin`) });
      quiet(walk(c, { x: R.at.x + 1.95, z: R.at.z + 3.0 }, at((R.mortar.at.x + R.mix.at.x) / 2, R.mortar.at.z, 1.2)));
      await pourMortar(heap, YOURS.slice(0, n + 1));
    }
    // and so all the others: some moments in which hours pass
    c.sub({ hint: L('וכך שוחקים גם את שאר הסממנים, כל אחד לבדו: הכלים מתרוקנים, והקערה הגדולה מתמלאת', 'And so the others are ground too, each by itself: the bowls are emptied, and the great basin fills') });
    await carried;
    quiet(send(c, two, { x: 6.0, z: 6.1 }, R.mortar.at));
    await Promise.all([send(c, bro, hisPlace, R.mortar.at), walk(c, { x: R.at.x + 1.95, z: R.at.z + 3.0 }, at(R.mortar.at.x + 0.6, R.mortar.at.z - 0.6, 1.1))]);
    const letHim = heHolds();
    const done = [...YOURS];
    for (const i of SPICES.map((_, j) => j).filter((j) => !YOURS.includes(j))) {
      const heap = inMortar(i);
      const size = Math.cbrt(SPICES[i].maneh / 70);
      done.push(i);
      let beat = 0;
      const ms = SPICES[i].maneh === 70 ? 1000 : 620;
      await tween(ms, (x) => {
        const t = (x * ms) / 310;
        if (Math.floor(t) > beat) {
          beat = Math.floor(t);
          ws.hit('pestle', R.mortar.model, 0.36, 1.06);
        }
        his = Math.abs(Math.sin(Math.PI * t));
        R.vessels[i].fill(Math.max(0, 1 - x * 2.5));
        const k = Math.min(1, x * 4);
        heap.amount(k, 0.58 * size * Math.cbrt(k), 0.26 * size * Math.cbrt(k));
        heap.ground(Math.min(1, x * 1.4));
        inBasin(done, Math.max(0, x * 2 - 1));
      });
      gone(heap);
    }
    letHim();
  };

  // ---------- the mixing ----------
  /** Where each of the three stirs: his own part of the basin, on his side. */
  const share = (from: Vector3) => {
    const mid = at(R.mix.at.x, R.mix.at.z);
    const out = from.clone().sub(mid).setY(0).normalize();
    const side = out.clone().cross(UP);
    return (t: number) => {
      const r = 0.29 + 0.05 * Math.sin(t * 0.41);
      return mid.clone().addScaledVector(out, 0.56 + Math.cos(t) * r * 0.85).addScaledVector(side, Math.sin(t) * r * 1.25).setY(R.at.y + R.mix.bed.top - 0.07);
    };
  };
  const [Yv, Xv, Zv, Mv] = [new Vector3(), new Vector3(), new Vector3(), new Matrix4()];
  /** A paddle with its blade at `foot` and its pole toward `to`; its flat side is to him who looks `ahead`. */
  const paddleSet = (foot: Vector3, to: Vector3, ahead: Vector3) => {
    Yv.copy(to).sub(foot).normalize();
    Xv.copy(ahead).addScaledVector(Yv, -ahead.dot(Yv)).normalize();
    Zv.crossVectors(Xv, Yv);
    return { at: foot.clone(), turn: new Quaternion().setFromRotationMatrix(Mv.makeBasis(Xv, Yv, Zv)) };
  };
  /** How far along the pole the hands are, one above the other. They stay there: a hand doesn't slide on it. */
  const GRIPS = [1.86, 1.46];
  /** One of the family with a paddle: he takes it from the wall, and stirs from `place`. */
  const stirrer = async (c: Ctx, p: Person, n: number, place: XZ) => {
    const paddle = R.mix.paddles[n];
    const by = { x: HALF.x - 1.72, z: paddle.position.z };
    await send(c, p, by, { x: HALF.x, z: by.z });
    const rest0 = { at: paddle.getWorldPosition(new Vector3()), turn: paddle.getWorldQuaternion(new Quaternion()) };
    life.scene.attach(paddle);
    const mine = share(at(place.x, place.z));
    const s = { t: n * 2.1, stir: 0, w: 0, foot: new Vector3(), k: 0 };
    const off = busy(c, [p], () => {
      const a = aheadOf(p);
      const right = rightOf(a);
      // carried upright before him; or its blade in the basin, and its pole to a place before his chest
      const up = paddleSet(p.root.position.clone().addScaledVector(a, 0.62).addScaledVector(UP, 0.45), p.root.position.clone().addScaledVector(a, 0.5).addScaledVector(UP, 3), a);
      const f = mine(s.t);
      const mid = mine(s.t + Math.PI).lerp(f, 0.5);
      const chest = p.root.position.clone().addScaledVector(a, 0.62).addScaledVector(right, 0.05).addScaledVector(UP, 2.2).addScaledVector(f.clone().sub(mid).setY(0), 0.3);
      const inn = paddleSet(f, chest, a);
      s.foot.copy(f);
      const k = ease(s.stir);
      paddle.position.lerpVectors(up.at, inn.at, k).y += 0.5 * Math.sin(Math.PI * k);
      paddle.quaternion.slerpQuaternions(up.turn, inn.turn, k);
      if (s.k < 1) {
        paddle.position.lerpVectors(rest0.at, paddle.position, ease(s.k));
        paddle.quaternion.slerpQuaternions(rest0.turn, paddle.quaternion.clone(), ease(s.k));
      }
      paddle.updateMatrixWorld(true);
      stooped(p, 0.05 + 0.18 * k);
      const stick = UP.clone().transformDirection(paddle.matrixWorld);
      for (const [side, h] of [[1, GRIPS[0]], [-1, GRIPS[1]]] as const) p.put(side, fistPlace(side, paddle.localToWorld(new Vector3(0, h, 0)), stick, a.clone().multiplyScalar(0.8).addScaledVector(right, -side * 0.5)));
    });
    c.onEnd(() => home(paddle));
    await tweens(life, c)(620, (x) => (s.k = x));
    await send(c, p, place, R.mix.at);
    return {
      s,
      end: async () => {
        await tweens(life, c)(520, (x) => (s.stir = 1 - x));
        await send(c, p, by, { x: HALF.x, z: by.z });
        await tweens(life, c)(520, (x) => (s.k = 1 - x));
        off();
        home(paddle);
        if (n === 1) rest(c, p, { x: 4.3, z: -2.4 }, R.mix.at);
      },
    };
  };
  type Stirrer = Awaited<ReturnType<typeof stirrer>>;
  const mixing = async (c: Ctx, others: Stirrer[]) => {
    const tween = moves(c);
    const { bed } = R.mix;
    const paddle = R.mix.paddles[0];
    const mid = at(R.mix.at.x, R.mix.at.z, bed.top);
    const free0 = still(c);
    const wall = { x: R.at.x + HALF.x - 1.72, z: R.at.z + paddle.position.z };
    const rest0 = { at: paddle.getWorldPosition(new Vector3()), turn: paddle.getWorldQuaternion(new Quaternion()) };
    const grips = () => {
      paddle.updateMatrixWorld(true);
      return paddle.localToWorld(new Vector3(0, 1.66, 0));
    };
    await walk(c, wall, grips());
    const hands = ([1, -1] as const).map((side) => {
      const h = ownHand(side, 'grip');
      h.round = true;
      return { h, side };
    });
    life.scene.attach(paddle);
    paddle.add(...hands.map((x) => x.h));
    // fixed on the pole
    const seats = hands.map(({ h, side }) => {
      fistAt(h, side, new Vector3(0, GRIPS[side > 0 ? 0 : 1], 0), UP, new Vector3(0.8, 0.1, -side * 0.5));
      return h.position.clone();
    });
    let k = 0;
    const hold = () => {
      if (k >= 1) return;
      paddle.updateMatrixWorld(true);
      hands.forEach(({ h, side }, i) => h.position.lerpVectors(paddle.worldToLocal(before(1.6, 0.35).addScaledVector(rightOf(facing()), 0.35 * side)), seats[i], ease(k)));
    };
    /** Where the paddle is now: it is set in the very frame in which your eyes are. */
    let now: () => { at: Vector3; turn: Quaternion } = () => rest0;
    let from: { at: Vector3; turn: Quaternion } | null = null;
    let x0 = 1;
    let arc = 0;
    const set = () => {
      const e = now();
      if (from && x0 < 1) {
        paddle.position.lerpVectors(from.at, e.at, ease(x0)).y += arc * Math.sin(Math.PI * x0);
        paddle.quaternion.slerpQuaternions(from.turn, e.turn, ease(x0));
      } else {
        paddle.position.copy(e.at);
        paddle.quaternion.copy(e.turn);
      }
      hold();
    };
    carrying.add(set);
    const stop = life.addUpdatable({ update: set });
    c.onEnd(() => {
      carrying.delete(set);
      stop();
      for (const x of hands) x.h.removeFromParent();
      home(paddle);
    });
    const go = async (to: typeof now, ms: number, up = 0) => {
      from = { at: paddle.position.clone(), turn: paddle.quaternion.clone() };
      now = to;
      arc = up;
      await tween(ms, (x) => (x0 = x));
      from = null;
    };
    const chest = () => life.eye.addScaledVector(facing(), 0.5).addScaledVector(rightOf(facing()), 0.12).addScaledVector(UP, -1.22);
    const carried = () => {
      const foot = life.eye.addScaledVector(facing(), 0.78).addScaledVector(rightOf(facing()), 0.12).setY(life.eye.y - 2.85);
      return paddleSet(foot, chest(), facing());
    };
    await tween(360, (x) => (k = x));
    await go(carried, 620);
    const mine = share(new Vector3(byMix.x, 0, byMix.z));
    await walk(c, byMix, mid.clone().lerp(mine(0), 0.4));
    let t = 0;
    let bodyChest = chest();
    // your hands go round too, less than the blade, and together with it
    const stirring = () => {
      const f = mine(t);
      const middle = mine(t + Math.PI).lerp(f, 0.5);
      return paddleSet(f, bodyChest.clone().addScaledVector(f.clone().sub(middle).setY(0), 0.34), facing());
    };
    bodyChest = chest();
    quiet(tween(560, (x) => others.forEach((o) => (o.s.stir = x))));
    await go(stirring, 620, 0.35);
    await tween(60, () => others.forEach((o) => (o.s.stir = 1)));
    const LONG = 9.5;
    let first: Promise<void> | null = null;
    const heard = ws.on('stir', mid, 0.5);
    c.onEnd(heard.end);
    let last = 0;
    let next = 0;
    await tween(LONG * 1000, (x) => {
      const time = x * LONG;
      const dt = time - last;
      last = time;
      // it starts slowly, and ends slowly
      const e = Math.max(0, Math.min(1, time / 1.1, (LONG - time) / 0.9));
      const w = 2.7 * ease(e);
      t += w * dt;
      for (const o of others) o.s.t += w * 0.94 * dt;
      // (the first puts his paddle back before you come to that place with yours)
      if (!first && time > LONG - 2.6) quiet((first = others[0].end()));
      const local = [mine(t), ...others.map((o) => o.s.foot)].map((p) => ({ x: p.x - mid.x, z: p.z - mid.z }));
      bed.stir(local, -0.35 * w * dt, dt);
      bed.blend(Math.max(0, Math.min(1, (x - 0.14) / 0.76)));
      heard.set(w / 2.7);
      if (time > next && w > 1) {
        next += 0.8;
        c.feel('ash');
      }
    });
    heard.end();
    bed.blend(1);
    quiet(others[1].end());
    await go(carried, 520, 0.3);
    await walk(c, { x: wall.x - 0.3, z: wall.z - 0.1 }, rest0.at.clone().add(new Vector3(0.45, 1.6, 0)));
    await go(() => rest0, 560);
    await tween(240, (x) => (k = 1 - x));
    carrying.delete(set);
    stop();
    for (const x of hands) x.h.removeFromParent();
    home(paddle);
    free0();
  };

  // ---------- from hand to hand, to the jar ----------
  /** They stand in a row from the basin to the silver jar: the full bowls go to it, and the empty ones come back. */
  const row = async (c: Ctx, first: Vector3, rounds: number, level: (x: number) => void) => {
    const men = [folk.young!, folk.brother!, folk.one!, folk.two!];
    const place = rowAt.map((p) => at(p.x, p.z).setY(R.at.y));
    const i0 = R.bowl.children.indexOf(R.bowl.load);
    const bowls = men.map((_, i) => {
      const b = i ? add(R.bowl.clone()) : R.bowl;
      life.scene.add(b);
      return b as Object3D;
    });
    const load = (b: Object3D) => b.children[i0];
    const HALF1 = 0.92;
    const n = men.length;
    let half = 0;
    let t = 0.2 * HALF1;
    let total = 0;
    let poured = false;
    const jar = R.store.year;
    const mouth = jar.getWorldPosition(new Vector3()).setY(R.at.y + jar.position.y + jar.h);
    const by = (i: number) => {
      const y = R.at.y + 2.0;
      // between him and the one before him, and the one after him
      const from = i ? place[i].clone().lerp(place[i - 1], 0.5).add(new Vector3(-0.84, 0, 0)).setY(y) : at(R.mix.at.x - 0.3, R.mix.at.z - 0.98, R.mix.bed.top + 0.02);
      const to = i < n - 1 ? place[i].clone().lerp(place[i + 1], 0.5).add(new Vector3(-0.84, 0, 0)).setY(y) : mouth.clone().add(new Vector3(-0.68, 0.48, 0.24));
      return { from, to };
    };
    const forward = (i: number) => (half + i) % 2 === 0;
    bowls.forEach((b, i) => {
      load(b).visible = forward(i);
      load(b).position.set(0, load(b).position.y, 0);
      load(b).scale.setScalar(1);
      if (i) b.position.copy(forward(i) ? by(i).from : by(i).to);
    });
    if (first) bowls[0].position.copy(first);
    const pos = bowls.map((b) => b.position.clone());
    const clamp = (x: number) => Math.max(0, Math.min(1, x));
    const off = busy(c, men, (dt) => {
      t += dt;
      total += dt;
      if (t >= HALF1) {
        t -= HALF1;
        for (let i = 0; i < n - 1; i++) if (forward(i)) {
          [bowls[i], bowls[i + 1]] = [bowls[i + 1], bowls[i]];
          [pos[i], pos[i + 1]] = [pos[i + 1], pos[i]];
        }
        half++;
        poured = false;
      }
      const f = t / HALF1;
      level(Math.min(1, total / (rounds * HALF1)));
      const k = ease(clamp((f - 0.3) / 0.64));
      men.forEach((p, i) => {
        const fwd = forward(i);
        const { from, to } = by(i);
        const e = fwd ? k : 1 - k;
        // round him, as he turns
        const [f0, t0] = [from.clone().sub(place[i]), to.clone().sub(place[i])];
        const a0 = Math.atan2(f0.z, f0.x);
        const by0 = Math.atan2(t0.z, t0.x) - a0;
        const a = a0 + Math.atan2(Math.sin(by0), Math.cos(by0)) * e;
        const far = (Math.hypot(f0.x, f0.z) * (1 - e) + Math.hypot(t0.x, t0.z) * e) * (1 - 0.22 * Math.sin(Math.PI * e));
        const goal = place[i].clone().add(new Vector3(Math.cos(a) * far, 0, Math.sin(a) * far)).setY(from.y + (to.y - from.y) * e + 0.14 * Math.sin(Math.PI * e));
        let tip = 0;
        const b = bowls[i];
        if (!i && fwd && f < 0.3) {
          load(b).visible = true;
          load(b).scale.setScalar(0.5 + 0.5 * (f / 0.3));
          goal.y -= 0.1 * Math.sin((Math.PI * f) / 0.3);
        }
        if (i === n - 1 && !fwd) {
          tip = 1.9 * ease(clamp(f / 0.12)) * (1 - ease(clamp((f - 0.3) / 0.12)));
          if (!poured && f > 0.06) {
            poured = true;
            ws.hit('scoop', at(R.mix.at.x, R.mix.at.z, 1), 0.22);
            const way = new Vector3(0.93, 0, -0.36);
            quiet(run({ inside: () => b.position.clone().addScaledVector(UP, 0.12), lip: () => b.position.clone().addScaledVector(way, 0.36).addScaledVector(UP, 0.05), along: new Vector3(0.36, 0, 0.93), half: 0.12 }, () => jar.getWorldPosition(new Vector3()).setY(R.at.y + jar.position.y + jar.top), { color: 0x7a4a2a }, 520, 0.22));
          }
          const left = 1 - clamp((f - 0.08) / 0.2);
          load(b).visible = left > 0;
          load(b).scale.setScalar(Math.max(0.01, Math.cbrt(left)));
        }
        pos[i].lerp(goal, 1 - Math.exp(-dt * 16));
        b.position.copy(pos[i]);
        b.quaternion.setFromAxisAngle(new Vector3(-0.36, 0, -0.93), tip);
        const look = pos[i].clone().sub(place[i]).setY(0);
        turnTo(p, look, dt, 9);
        const low = !i ? 1 - e : i === n - 1 ? e * 0.5 : 0;
        holdBowl(p, b.position, 0.55 * low);
      });
    });
    await tweens(life, c)(rounds * HALF1 * 1000, () => undefined);
    off();
    for (const b of bowls) if (b !== R.bowl) gone(b);
    home(R.bowl);
    R.bowl.load.visible = false;
  };
  const rowAt: XZ[] = [{ x: 5.72, z: 0.72 }, { x: 5.6, z: -1.1 }, { x: 5.6, z: -2.9 }, { x: 5.72, z: -4.72 }];
  /** You close a jar: its lid lies beside it. */
  const close = async (c: Ctx, j: Jar, by: XZ) => {
    const lid = j.lid;
    const p = lid.getWorldPosition(new Vector3());
    await walk(c, by, p);
    const h = await take(c, lid, j.r * 0.9, j.r * 0.3, { hands: beside(Math.max(0.1, j.r * 0.9), j.r * 0.08) });
    const over = j.getWorldPosition(new Vector3()).add(new Vector3(0, j.h, 0));
    // up beside it, and then over it
    await h.to(p.clone().lerp(over, 0).setY(over.y + 0.2), 420);
    await h.to(over.clone().add(new Vector3(0, 0.2, 0)), 380);
    await Promise.all([h.turnBack(300), h.to(over, 320)]);
    j.close(true);
    await h.leave();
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
        // the last sacks are carried in from the door: a large one two bear between them, a small one each by himself
        {
          const [b, y, a, two] = [folk.brother!, folk.young!, folk.one!, folk.two!];
          const big = R.sacks[3];
          const [xBig, start] = [homes.get(big)!.at.x, at(2.9, -4.4)];
          const place = (p: Person, x: number, z: number) => {
            const w = at(x, z);
            p.place(w.x, ground(w.x, w.z) || w.y, w.z, -90);
            walking.add(p);
          };
          place(a, 2.9, -4.4 - GAP);
          place(two, 2.9, -4.4 + GAP);
          life.scene.attach(big);
          big.position.copy(start).setY(R.at.y + 0.95);
          const t = both(c, [two, a], big, sackSize(big), Z, GAP, Z);
          t.held = true;
          const alone = async (p: Person, i: number, x: number, z: number, wait: number, to: XZ) => {
            place(p, x, z);
            const sack = R.sacks[i];
            const b1 = bear(c, p, sack, sackSize(sack));
            const h = homes.get(sack)!.at;
            sack.position.copy(at(x, z + 0.8).setY(1.35));
            b1.ahead = 0.5 + sack.r * 0.96;
            b1.up = 1.35;
            b1.held = true;
            await c.sleep(wait);
            await send(c, p, { x: h.x, z: LANE }, { x: h.x, z: LANE + 1 }, undefined, 3.4);
            await setDown(c, p, b1);
            rest(c, p, to, { x: -4, z: -3 });
          };
          quiet((async () => {
            await c.until(() => life.feet.distanceTo(at(0, -7)) < 7);
            await c.sleep(500);
            quiet(alone(b, 7, 1.4, -6.1, 1500, { x: 3.0, z: 0.2 }));
            quiet(alone(y, 8, 4.4, -6.0, 3000, { x: 2.4, z: 4.9 }));
            await go2(c, t, [{ x: 2.95, z: -1.2 }, { x: 2.1, z: 1.4 }, { x: 1.95, z: 3.6 }, { x: 0.9, z: 5.2 }, { x: xBig + 1.4, z: LANE }, { x: xBig, z: LANE }], X);
            const h = homes.get(big)!;
            t.way.copy(NORTH);
            await alter(c, t, { off: h.parent.localToWorld(h.at.clone()).sub(t.feet), lean: 0.55 }, 480);
            home(big);
            t.held = false;
            await alter(c, t, { lean: 0 }, 260);
            t.stop();
            rest(c, a, { x: 0.9, z: 0.6 }, { x: -4, z: -3 });
            rest(c, two, { x: -0.9, z: 4.6 }, { x: -4, z: -3 });
          })());
        }
        await c.go(inside, L('היכנסו לבית אבטינס. שם מכינים את הקטורת', 'Go into Beit Avtinas. The ketoret is made there'), 2.4);
        await c.talk([
          elder(L('ברוכים הבאים. היום מפטמים את הקטורת לשנה שלמה, שלוש מאות שישים ושמונה מנה.', 'Welcome. Today we make the ketoret for a whole year: three hundred and sixty-eight maneh.')),
          elder(L('הנה מגילת הסממנים. אחד עשר סממנים, ולכל אחד המשקל שלו. אסור שיחסר אפילו אחד מהם.', 'Here is the megillah of the spices. Eleven spices, each with its own weight. Not even one of them may be missing.')),
        ]);
        await c.press(R.scroll.model, L('לקרוא במגילה', 'Read the megillah'), L('המגילה עומדת מימין לדלת, על עמוד. הביטו בה ולחצו E', 'The megillah stands to the right of the door, on a post. Look at it and press E'), { where: spot(scroll.x + 2.9, scroll.z + 0.5, 80), look: at(scroll.x, scroll.z, 2.75), range: 9 });
        ws.hit('parchment', R.scroll.model, 0.3);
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
        const { trough } = R;
        const [bro, y, one, two] = [folk.brother!, folk.young!, folk.one!, folk.two!];
        const face = trough.getWorldPosition(new Vector3()).add(new Vector3(0, trough.face, 0));
        const mine = face.clone().add(new Vector3(0.1, 0, -0.35));
        const stay = () => walk(c, byTrough, mine);
        // meanwhile the others wash the vessels for the weighing and the grinding
        for (const [p, x, z, n] of [[one, 2.35, 1.9, 1], [two, 3.4, 4.7, 2]] as const) quiet(send(c, p, { x, z }, R.mortar.at).then(() => void washing(c, p, n)));
        rest(c, folk.elder!, { x: -4.6, z: 4.6 }, trough.position);
        rest(c, y, { x: -5.5, z: 5.6 }, trough.position);
        const his = { x: trough.position.x - 1.14, z: trough.position.z + 0.3 };
        quiet(send(c, bro, his, trough.position));
        await c.go(byTrough, L('לכו אל הגיגית שליד הקיר המערבי. שם הציפורן', 'Go to the trough by the west wall. The tziporen is there'), 1.8);
        await c.talk(elder(L('קודם מנקים את הציפורן בבורית, שתהיה יפה.', 'First we clean the tziporen with borit, to make it beautiful.')));
        await c.press(R.borit, L('לשפוך את הבורית', 'Pour the borit karshina'), L('קחו את הבורית שעל המדף, ולחצו E כדי לשפוך אותה על הציפורן', 'Take the borit karshina from the shelf, and press E to pour it on the tziporen'), { where: byTrough, hit: [0.7, 0.6, 0.7], range: 11 });
        const byShelf = { x: byTrough.x + 0.05, z: R.at.z + 2.1 };
        {
          const from = R.borit.getWorldPosition(new Vector3());
          await walk(c, byShelf, from);
          const h = await take(c, R.borit, 0.3, 0.42, { down: 1.15 });
          await h.up();
          await stay();
          const { dust, heap } = trough;
          dust.pour(0, 0.05, 0);
          await pourOut(c, h, 0.3, 0.42, face.clone().add(new Vector3(0.02, 0.05, -0.1)), { color: BORIT }, { rim: R.at.y + trough.rim, ms: 1900, wide: 0.24, half: 0.06, fill: (x, side) => sink(R.borit, 0.3, x, side), got: (x) => {
            // it lies on the tziporen in a pale heap, and spreads among it; not before it has come down
            dust.visible = x > 0;
            dust.pour(x, 0.05, -0.05);
            heap.dust(0.75 * x);
          } });
          await h.up(260);
          await walk(c, byShelf, from);
          await h.put();
          await stay();
        }
        await c.press(trough, L('לשוף את הציפורן', 'Rub the tziporen'), L('עכשיו שפים, אתם מצד אחד ואחיכם מן הצד השני. הביטו בגיגית ולחצו E', 'Now rub it, you from one side and your brother from the other. Look at the trough and press E'), { where: byTrough, look: mine });
        {
          const toMe = new Vector3(1, 0, 0);
          const right = toMe.clone().negate().cross(UP);
          const g = add(new Group());
          const hands = ([1, -1] as const).map((s) => ({ s, h: ownHand(s, 'relaxed') }));
          g.add(...hands.map((x) => x.h));
          c.onEnd(() => gone(g));
          /** Where a palm is at a moment, from the middle of a man's part. */
          const path = (t: number, s: number, out: Vector3, side: Vector3) => new Vector3().addScaledVector(side, s * (0.2 + 0.1 * Math.sin(t * 1.9 + 0.6 * s) + 0.03 * Math.cos(t * 6))).addScaledVector(out, 0.02 + 0.2 * Math.sin(t * 1.45 + (s > 0 ? 0 : 1.9)) + 0.07 * Math.sin(t * 6 + (s > 0 ? 0 : Math.PI)));
          const pose = (t: number, k: number) => {
            for (const { s, h } of hands) palmAt(h, mine.clone().add(path(t, s, toMe, right)).addScaledVector(UP, 0.03 + (1 - k) * 0.4), toMe.clone().negate().addScaledVector(UP, -0.45).addScaledVector(right, -s * 0.5), UP.clone().negate().addScaledVector(right, -s * 0.5));
          };
          // and your brother, opposite you
          let at0 = 0;
          let bent = 0;
          const his0 = face.clone().add(new Vector3(-0.08, 0.05, 0.45));
          const hisPalms = [new Vector3(), new Vector3()];
          const off = busy(c, [bro], () => {
            stooped(bro, 0.5 * bent);
            const a = aheadOf(bro);
            const r = rightOf(a);
            ([1, -1] as const).forEach((s, i) => {
              hisPalms[i].copy(his0).add(path(at0 + 1.3, s, a.clone().negate(), r));
              bro.put(s, { at: hisPalms[i], fingers: a.clone().addScaledVector(UP, -0.5).addScaledVector(r, -s * 0.4), palm: UP.clone().negate(), pose: 'relaxed' });
            });
          });
          pose(0, 0);
          await ownScene(life, c, mine.clone().addScaledVector(toMe, 0.66).addScaledVector(UP, 1.2), mine.clone().addScaledVector(toMe, 0.02), async (tween) => {
            let next = 0;
            let was = 0;
            const heard = ws.on('rub', mine, 0.42);
            c.onEnd(heard.end);
            await tween(4600, (x) => {
              const t = x * 4.6;
              // (stronger as the palms go, softer where they turn)
              heard.set(Math.min(1, x * 8, (1 - x) * 8) * (0.4 + 0.6 * Math.abs(Math.cos(t * 1.9))));
              if (t > next) {
                next += 0.85;
                c.feel('ash');
              }
              at0 = t;
              bent = Math.min(1, x * 6);
              pose(t, Math.min(1, x * 8));
              // it is rubbed off where the palms go over it, and at last it is gone
              const left = Math.max(0, 1 - x / 0.85);
              for (const { h } of hands) trough.dust.rub(trough.dust.worldToLocal(h.localToWorld(PALM.clone())), t - was);
              for (const p of hisPalms) trough.dust.rub(trough.dust.worldToLocal(p.clone()), t - was);
              was = t;
              trough.dust.fade(Math.min(1, (1 - x) / 0.3));
              trough.dust.visible = x < 0.99;
              if (x > 0.45) trough.heap.clean(true);
              trough.heap.dust(0.75 * left);
            });
            heard.end();
          });
          off();
          gone(g);
        }
        c.say(L('✨ הציפורן נקייה ונאה', '✨ The tziporen is clean and beautiful'), 'done');
        await c.talk(elder(L('ועכשיו משרים אותה ביין, כדי לחזק את הריח.', 'And now we soak it in wine, to strengthen its smell.')));
        await c.press(R.jugs[0], L('לשפוך את היין', 'Pour the wine'), L('קחו כד יין מן המדף, ולחצו E כדי לשפוך אותו על הציפורן. אחיכם ישפוך את האחרים', 'Take a jug of wine from the shelf, and press E to pour it on the tziporen. Your brother will pour the others'), { where: byTrough, hit: [0.6, 0.9, 0.6], range: 11 });
        /** How much of the wine is in the trough, 0..1. */
        const wineAt = (x: number) => {
          trough.wine.visible = x > 0;
          trough.wine.position.y = trough.face - 0.24 + 0.33 * x;
          const w = 0.7 + 0.3 * Math.min(1, x * 4);
          trough.wine.scale.set(w, 1, w);
        };
        /** What each jug gave. */
        const gave = [0, 0, 0];
        const poured = (n: number, x: number) => {
          gave[n] = x / 3;
          wineAt(gave[0] + gave[1] + gave[2]);
        };
        const JUG = 1.15;
        const mouth = new Vector3(0, 0.66 * JUG, -0.11 * JUG);
        /** Your brother pours a jug from his side. */
        const hePours = async (n: number) => {
          const jug = R.jugs[n];
          const byIt = { x: -7.85, z: 2.62 };
          await send(c, bro, byIt, { x: jug.position.x, z: jug.position.z });
          const size: Size = { h: 0.66 * JUG, m: 0.11 * JUG, grip: [0.23, 0.3], clear: 0.55 };
          const b = await lift(c, bro, jug, size, { up: 1.55 });
          await send(c, bro, { x: his.x - 0.14, z: his.z }, { x: trough.position.x, z: his.z });
          const lip1 = face.clone().add(new Vector3(0.08, 0.75, 0.3));
          const lip = () => void b.tip.lip.copy(lip1).setY(lip1.y + 0.42 * Math.max(0, 1 - b.tip.a / 1.5));
          lip();
          const tween = tweens(life, c);
          await tween(420, (x) => {
            b.tip.k = ease(x);
            b.tip.a = 1.5 * ease(x);
            lip();
          });
          c.onEnd(ws.pour('wine', face, 200, 1500, 0.3, 0.94));
          quiet(liquid(life, b.tip.lip.clone(), face.clone().add(new Vector3(0.18, 0.05, 0.35)), { color: 0x64101f, ms: 220, arc: 0.03, width: 0.03, hold: 1500, drops: 3, splash: 6, normal: UP.clone(), opacity: 0.94 }));
          await tween(1700, (x) => {
            poured(n, x);
            b.tip.a = 1.5 + 0.4 * x;
          });
          full(jug, false);
          await tween(340, (x) => {
            b.tip.k = 1 - ease(x);
            b.tip.a = 1.9 * (1 - ease(x));
            lip();
          });
          await send(c, bro, byIt, { x: jug.position.x, z: jug.position.z });
          await setDown(c, bro, b, undefined, 0.55);
        };
        const others = hePours(2).then(() => hePours(1));
        quiet(others);
        {
          const jug = R.jugs[0];
          const from = jug.getWorldPosition(new Vector3());
          await walk(c, { x: byShelf.x - 0.12, z: byShelf.z }, from);
          const h = await take(c, jug, 0.24, 0.35, { hands: byJug(), down: 1.3 });
          await h.up();
          await stay();
          // it stays at your right hand, and only its mouth comes over the trough's edge: you see the wine run in
          const over = mine.clone().add(new Vector3(0.12, 0.72, -0.28));
          const tween = moves(c);
          const south = new Vector3(0, 0, 1);
          // (tipped to your left)
          const held = (a: number) => {
            h.tilt.setFromAxisAngle(new Vector3(1, 0, 0), a);
            // (while it stands more upright it is higher, its foot over the trough's edge)
            return over.clone().setY(over.y + 0.42 * Math.max(0, 1 - a / 1.5)).sub(mouth.clone().multiply(new Vector3(1, 1, -1)).applyQuaternion(h.tilt));
          };
          h.free();
          const first = held(0.35);
          h.tilt.identity();
          const start = h.thing.position.clone();
          await tween(460, (x) => {
            h.tilt.setFromAxisAngle(new Vector3(1, 0, 0), 0.35 * ease(x));
            h.thing.position.lerpVectors(start, first, ease(x));
          });
          await tween(400, (x) => void h.thing.position.copy(held(0.35 + 1.27 * ease(x))));
          c.onEnd(ws.pour('wine', mine, 200, 2000, 0.42));
          c.feel('pour');
          const fill = tween(2300, (x) => {
            poured(0, x);
            h.thing.position.copy(held(1.62 + 0.3 * x));
          });
          await liquid(life, over.clone().addScaledVector(south, 0.02), mine.clone().add(new Vector3(-0.02, 0.05, 0)), { color: 0x64101f, ms: 220, arc: 0.03, width: 0.034, hold: 2000, drops: 4, splash: 8, normal: UP.clone(), opacity: 0.94 });
          await fill;
          full(jug, false);
          await tween(420, (x) => void h.thing.position.copy(held(1.92 * (1 - ease(x)))));
          await h.up(320);
          await walk(c, { x: byShelf.x - 0.12, z: byShelf.z }, from);
          await h.put();
          await stay();
        }
        c.sub({ hint: L('אחיכם שופך את שאר היין', 'Your brother pours the rest of the wine') });
        await others;
        await c.sleep(400);
        await hours(c, L('הציפורן נשרית ביין…', 'The tziporen soaks in the wine…'), () => {
          trough.wine.visible = trough.heap.visible = false;
          R.sacks[1].fill(1);
        });
        c.say(L('🍷 הציפורן מוכנה, והיא בשק שלה בין הסממנים', '🍷 The tziporen is ready, in its sack among the spices'), 'done');
        await c.sleep(500);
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
        await c.go(byStones, L('עמדו מול המאזניים, ליד ספסל המשקולות', 'Stand before the balance, by the bench of the stones'), 1.6);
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
        await shechikah(c);
        c.say(L('✨ כל אחד עשר הסממנים שחוקים, בקערה הגדולה', '✨ All eleven spices are ground, in the great basin'), 'done');
        await c.sleep(600);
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
        // two of the family take a paddle each, and your brother washes the vessels
        const others = Promise.all([stirrer(c, folk.one!, 1, { x: 7.68, z: 1.32 }), stirrer(c, folk.two!, 2, { x: 6.35, z: 4.86 })]);
        quiet(others);
        quiet(send(c, folk.brother!, { x: 1.9, z: 4.2 }, { x: 5, z: 1.5 }).then(() => void washing(c, folk.brother!, 1)));
        rest(c, folk.elder!, { x: 3.75, z: 0.75 }, R.mix.at);
        rest(c, folk.young!, { x: 4.6, z: -1.0 }, R.mix.at);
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
        const near = at(4.7, -0.6);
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
        quiet(send(c, y, { x: 2.0, z: 2.6 }, { x: 5, z: 1.5 }).then(() => void washing(c, y, 2)));
        const two = await others;
        await c.press(target, L('לערבב', 'Mix'), L('עכשיו מערבבים היטב. הביטו בקערה ולחצו E', 'Now mix it well. Look at the basin and press E'), { where: byMix, look, range: 9 });
        await mixing(c, two);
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
        const { year, kippur } = R.store;
        const digAt = () => {
          const far = Math.max(0.1, Math.min(0.95, Bed.wide(R.mix.bed.top) - 0.45)) * 0.72;
          return at(R.mix.at.x - far, R.mix.at.z - far, R.mix.bed.top + 0.08);
        };
        /** You fill the bowl in the great basin: `load` of it. */
        const dig = async (load: number, left: [number, number]) => {
          const b = R.bowl;
          const from = b.getWorldPosition(new Vector3());
          await walk(c, { x: R.at.x + EAST, z: from.z }, from);
          const held = await take(c, b, 0.42, 0.3);
          await held.up();
          await walk(c, byMix, digAt());
          const tween = moves(c);
          const away = mid.clone().sub(life.eye).setY(0).normalize();
          held.free();
          const start = b.position.clone();
          const down = leaning1(reachFor(digAt()), digAt());
          upright(c);
          await tween(560, (x) => {
            down(x);
            b.position.lerpVectors(start, digAt().add(new Vector3(0, 0.1, 0)), ease(x));
          });
          await tween(360, (x) => {
            tipped(held, away, 0.75 * Math.sin(Math.PI * x));
            b.position.copy(digAt()).y += 0.1 - 0.16 * Math.sin((Math.PI * x) / 2);
          });
          ws.hit('scoop', b, 0.4);
          c.feel('ash');
          b.load.visible = true;
          b.load.position.setX(0).setZ(0);
          const low = b.position.clone();
          const rise = leaning1(null);
          await tween(520, (x) => {
            b.load.scale.setScalar(load * (0.4 + 0.6 * Math.min(1, x * 2)));
            R.mix.bed.put(SPICES, left[0] + (left[1] - left[0]) * x);
            rise(x);
            b.position.lerpVectors(low, before(1.12, 0.68), ease(x));
          });
          return { held, from };
        };
        const men = [folk.young!, folk.brother!, folk.one!, folk.two!];
        men.forEach((p, i) => rest(c, p, rowAt[i], { x: 9, z: rowAt[i].z }));
        rest(c, folk.elder!, { x: 3.6, z: -5.6 }, year.position);
        await c.go(byMix, L('לכו אל הקערה הגדולה', 'Go to the great basin'), 1.5);
        const target = c.spot(rim().x, R.at.y, rim().z, [2.2, 1.6, 2.2]);
        await c.press(target, L(`למלא 365 מנה (${today(365).he})`, `Fill in 365 maneh (${today(365).en})`), L('מלאו קערה מן הקטורת, ומסרו אותה הלאה. הקערות עוברות מיד ליד אל כלי הכסף הגדול שליד הדלת. לחצו E', 'Fill a bowl with the ketoret, and hand it on. The bowls go from hand to hand to the great silver vessel by the door. Press E'), { where: byMix, look: mid, range: 9 });
        {
          const { held } = await dig(1, [1, 0.98]);
          await c.until(() => !men.some((p) => walking.has(p)));
          const give = at(rowAt[0].x + 0.35, rowAt[0].z + 0.72, 1.95);
          const y = men[0];
          const off = busy(c, [y], (dt) => {
            turnTo(y, give.clone().sub(y.root.position).setY(0), dt);
            holdBowl(y, give, 0.05);
          });
          await walk(c, { x: byMix.x, z: byMix.z }, give);
          await held.to(give, 460);
          await c.sleep(160);
          off();
          const hand = row(c, give, 13, (x) => {
            year.level(x);
            R.mix.bed.put(SPICES, 0.98 - 0.9 * x);
          });
          await held.leave();
          c.sub({ hint: L('מיד ליד, קערה אחר קערה: 365 מנה, כ-155 ק"ג', 'From hand to hand, bowl after bowl: 365 maneh, about 155 kg') });
          quiet(walk(c, { x: R.at.x + 3.15, z: R.at.z - 0.9 }, at(6, -2.9, 1.5)));
          await hand;
        }
        R.mix.bed.put(SPICES, 0.08);
        const leave = () => men.forEach((p, i) => rest(c, p, [{ x: 3.4, z: 0.6 }, { x: 1.4, z: -0.1 }, { x: 0.8, z: -4.7 }, { x: -0.6, z: -5.5 }][i], { x: 6, z: -4 }));
        await c.sleep(300);
        await close(c, year, { x: R.at.x + 5.9, z: R.at.z - 5.85 });
        leave(); // (they stay in their row till you have gone by)
        await c.talk(elder(L('שלוש מאות שישים וחמישה מנה לימות השנה, מנה לכל יום. חצי בבוקר, וחצי בין הערביים.', 'Three hundred and sixty-five maneh for the days of the year, a maneh for each day. Half in the morning, and half in the afternoon.')));
        await c.press(target, L(`למלא 3 מנים (${today(3).he})`, `Fill in 3 maneh (${today(3).en})`), L('נשארו שלושה מנים בקערה הגדולה. מלאו מהם את כלי הזהב הקטן שליד הדלת, ולחצו E', 'Three maneh are left in the great basin. Fill the small golden vessel by the door with them, and press E'), { where: byMix, look: mid, range: 14 });
        {
          const { held, from } = await dig(0.62, [0.08, 0]);
          const b = R.bowl;
          const top = kippur.getWorldPosition(new Vector3()).add(new Vector3(0, kippur.h, 0));
          const by = { x: R.at.x + 5.95, z: R.at.z - 3.72 };
          await walk(c, by, top);
          await pourOut(c, held, 0.42, 0.3, () => top.clone().setY(R.at.y + kippur.position.y + kippur.top), { color: 0x7a4a2a }, { rim: top.y + 0.07, ms: 1300, wide: 0.05, half: 0.05, fill: (x, side) => {
            const k = Math.cbrt(1 - x);
            b.load.scale.setScalar(Math.max(0.01, 0.62 * k));
            b.load.position.setX(0).setZ(0).addScaledVector(inOwn(b, side), 0.37 * (1 - 0.62 * k) * Math.min(1, x * 4));
            if (x >= 1) b.load.visible = false;
          }, got: (x) => kippur.level(x) });
          // the bowl goes back, and you close the jar
          await held.up(260);
          await walk(c, { x: R.at.x + EAST, z: from.z }, from);
          await held.put();
          await close(c, kippur, { x: by.x, z: by.z - 0.25 });
        }
        await walk(c, { x: R.at.x + 5.2, z: R.at.z - 5.2 }, folk.elder!.root.position.clone().add(new Vector3(0, 3, 0)));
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
      folk.elder = folk.brother = folk.young = folk.one = folk.two = undefined;
      walking.clear();
      workersAway.in = null;
      show(null);
    },
    update: (dt) => {
      // the small things aren't drawn from far away
      const d = life.eye.distanceToSquared(R.at);
      const away = d > 60 * 60;
      if (d < 24 * 24 !== fine) {
        fine = !fine;
        for (const h of [R.trough.heap, ...R.sacks.map((b) => b.heap), ...R.vessels.map((v) => v.heap)]) h.detail(fine);
      }
      if (away !== far) R.small.visible = !(far = away);
      if (away) return;
      turnToYou(dt);
      apart(dt);
      const goal = weigh.held ? weigh.tilt : leaning();
      if (Math.abs(goal - weigh.tilt) > 0.0004 || Math.abs(weigh.speed) > 0.001) {
        // it swings a little past its place, and comes to rest there
        const n = Math.max(1, Math.ceil(dt / 0.02));
        for (let i = 0; i < n; i++) {
          weigh.speed += ((goal - weigh.tilt) * 15 - weigh.speed * (weigh.calm ? 9 : 2.5)) * (dt / n);
          weigh.tilt += weigh.speed * (dt / n);
        }
        R.scale.tilt(weigh.tilt);
      }
    },
  };
}
