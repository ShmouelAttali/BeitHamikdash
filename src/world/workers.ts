import { Box3, Group, Object3D, Vector3 } from 'three';
import { fistPlace } from '../scenario/hands';
import { HOLD, pestleAt, pestleModel } from './avtinas';
import { workThing } from './azaraWork';
import type { Layout } from './temple';
import { Crowd, Person, addPerson, bowers, seat, type Dress, type Labour, type Place } from './people';

/**
 * The people at work in the lishkot: pounding the ketoret in Beit Avtinas, kneading and baking,
 * washing the innards, salting hides, drawing water, sorting the wood, the Sanhedrin in their
 * seats, and a Kohen going down to immerse in Beit HaTevilah and coming back up. And the Kohanim
 * at their chores in the open Azara (azaraWork.ts), who also bow down when the people do, and who
 * run to bow at the sound of the magrefah (callKohanim).
 *
 * Each place is an `anchor:worker` in the lishkot (and temple) groups, with userData.worker
 * { kind, yaw, dress } (see lishkot.ts). The Sanhedrin sit on the seats listed in
 * item:lishkat-hagazit's userData.seats. Only those near the player move or are drawn.
 */

type Motion = Labour[];

/** How each kind of work moves (radians about each bone's X: arms forward, the back bending). */
const WORK: Record<string, { motion: Motion; period: number }> = {
  // the pestle up and down, the back following a little
  pound: { period: 1.1, motion: [
    { bone: 'Spine02', base: 0.3, swing: 0 }, { bone: 'Spine', base: 0.15, swing: 0.15 }, { bone: 'RightArm', base: 0.7, swing: 0.6 }, { bone: 'LeftArm', base: 0.7, swing: 0.6 },
    { bone: 'RightForeArm', base: 1.1, swing: -0.5 }, { bone: 'LeftForeArm', base: 1.1, swing: -0.5 },
  ] },
  // leaning over a trough, the hands pushing in turn
  knead: { period: 1.4, motion: [
    { bone: 'Spine02', base: 0.4, swing: 0 }, { bone: 'Spine', base: 0.35, swing: 0.12 }, { bone: 'RightArm', base: 1.0, swing: 0.3 }, { bone: 'LeftArm', base: 1.0, swing: 0.3, lag: 0.5 },
    { bone: 'RightForeArm', base: 0.4, swing: 0.3 }, { bone: 'LeftForeArm', base: 0.4, swing: 0.3, lag: 0.5 },
  ] },
  // turning over what is on the fire, or stirring a pot, with one hand
  stir: { period: 2.2, motion: [
    { bone: 'Spine02', base: 0.2, swing: 0 }, { bone: 'Spine', base: 0.2, swing: 0.05 }, { bone: 'RightArm', base: 0.9, swing: 0.35 }, { bone: 'RightForeArm', base: 0.8, swing: -0.4 },
    { bone: 'LeftArm', base: 0.25, swing: 0 },
  ] },
  // bent over the water, both hands washing
  wash: { period: 1.8, motion: [
    { bone: 'Spine02', base: 0.45, swing: 0 }, { bone: 'Spine', base: 0.4, swing: 0.1 }, { bone: 'RightArm', base: 1.15, swing: 0.3 }, { bone: 'LeftArm', base: 1.15, swing: 0.3, lag: 0.5 },
    { bone: 'RightForeArm', base: 0.3, swing: 0.2 }, { bone: 'LeftForeArm', base: 0.3, swing: 0.2, lag: 0.5 },
  ] },
  // bending down to take up salt, spices or oil, and straightening
  scoop: { period: 2.6, motion: [
    { bone: 'Spine02', base: 0.1, swing: 0.4 }, { bone: 'Spine', base: 0.15, swing: 0.45 }, { bone: 'RightArm', base: 0.5, swing: 0.7 }, { bone: 'LeftArm', base: 0.5, swing: 0.6 },
    { bone: 'RightForeArm', base: 0.5, swing: -0.2 }, { bone: 'LeftForeArm', base: 0.5, swing: -0.2 },
  ] },
  // both hands on the crank, round and round
  crank: { period: 2, motion: [
    { bone: 'Spine', base: 0.15, swing: 0.1 }, { bone: 'RightArm', base: 1.1, swing: 0.4 }, { bone: 'LeftArm', base: 1.1, swing: 0.4 },
    { bone: 'RightForeArm', base: 0.6, swing: 0.4, lag: 0.25 }, { bone: 'LeftForeArm', base: 0.6, swing: 0.4, lag: 0.25 },
  ] },
  // holding a scroll open and reading, nodding a little
  read: { period: 3.2, motion: [
    { bone: 'Spine', base: 0.12, swing: 0.08 }, { bone: 'RightArm', base: 0.6, swing: 0.05 }, { bone: 'LeftArm', base: 0.6, swing: 0.05 },
    { bone: 'RightForeArm', base: 1.3, swing: 0 }, { bone: 'LeftForeArm', base: 1.3, swing: 0 },
  ] },
  // holding something out to someone
  offer: { period: 4, motion: [
    { bone: 'RightArm', base: 0.9, swing: 0.2 }, { bone: 'LeftArm', base: 0.85, swing: 0.2 },
    { bone: 'RightForeArm', base: 0.5, swing: 0 }, { bone: 'LeftForeArm', base: 0.5, swing: 0 },
  ] },
  // bending over the animals, looking them over
  inspect: { period: 3.6, motion: [
    { bone: 'Spine', base: 0.45, swing: 0.15 }, { bone: 'RightArm', base: 0.8, swing: 0.3 }, { bone: 'LeftArm', base: 0.4, swing: 0.1 },
  ] },
  // stooping to pick up a log, turning it over, laying it down
  sort: { period: 3, motion: [
    { bone: 'Spine', base: 0.3, swing: 0.5 }, { bone: 'RightArm', base: 0.6, swing: 0.7 }, { bone: 'LeftArm', base: 0.6, swing: 0.7 },
    { bone: 'RightForeArm', base: 0.4, swing: 0.2 }, { bone: 'LeftForeArm', base: 0.4, swing: 0.2 },
  ] },
  // sweeping: both hands on the broom, the back turning from side to side
  sweep: { period: 1.9, motion: [
    { bone: 'Spine02', base: 0.12, swing: 0, twist: 0.3 }, { bone: 'Spine', base: 0.12, swing: 0, twist: 0.25 },
    { bone: 'RightArm', base: 0.6, swing: 0.1, inward: 0.62 }, { bone: 'LeftArm', base: 0.8, swing: 0.1, inward: -0.72 },
    { bone: 'RightForeArm', base: 0.75, swing: 0 }, { bone: 'LeftForeArm', base: 0.55, swing: 0 },
  ] },
  // wiping a table: leaning on one hand, the cloth under the other going round (`wiping` puts the hands there)
  wipe: { period: 1.5, motion: [
    { bone: 'Spine02', base: 0.5, swing: 0.04, twist: 0.06 }, { bone: 'Spine', base: 0.45, swing: 0.05, twist: 0.06 },
    { bone: 'RightArm', base: 0.75, swing: 0.35, inward: 0.15 }, { bone: 'RightForeArm', base: 0.45, swing: -0.2 },
    { bone: 'LeftArm', base: 0.5, swing: 0.05 }, { bone: 'LeftForeArm', base: 0.5, swing: 0 },
  ] },
  // a silver bowl held in front of him in one hand, rubbed with the other: Person.cradle bends
  // the arms to the bowl from here
  polish: { period: 1.5, motion: [
    { bone: 'Spine', base: 0.12, swing: 0.03 }, { bone: 'LeftArm', base: 0.5, swing: 0, inward: -0.62 }, { bone: 'LeftForeArm', base: 1.05, swing: 0 },
    { bone: 'RightArm', base: 0.5, swing: 0, inward: 0.62 }, { bone: 'RightForeArm', base: 1.05, swing: 0 },
  ] },
  // a Levi tuning a kinor before it goes up to the Duchan
  tune: { period: 2.4, motion: [
    { bone: 'Spine', base: 0.1, swing: 0 }, { bone: 'RightArm', base: 0.7, swing: 0.1 }, { bone: 'LeftArm', base: 0.75, swing: 0 },
    { bone: 'RightForeArm', base: 0.8, swing: 0.25 }, { bone: 'LeftForeArm', base: 0.9, swing: 0 },
  ] },
};

interface Busy {
  person: Person;
  at: Vector3;
  tick?: (dt: number) => void;
  /** On his way back for more: what he carries isn't shown. */
  handsEmpty?: boolean;
  /** He is one of those in the open Azara: what he does when he comes back to his work. */
  resume?: () => void;
  /** He heard the magrefah, and left his work. */
  away?: boolean;
  /** What he works with that isn't in his hands' keeping (the pestle in the mortar): seen only while he is. */
  own?: Object3D[];
}

/** Carrying things from where he stands to `to`, over and over; `face`: which way he turns at each end. */
interface Carry {
  what: 'jug' | 'logs';
  to: [number, number];
  face: [number, number];
}

/** Where the workers aren't now: in a room where a scenario has people of its own (scenario/avtinas.ts). */
export const workersAway: { in: Box3 | null } = { in: null };

export interface Workers {
  group: Group;
  update(dt: number, eye: Vector3): void;
}

/** How fast they run at the sound of the magrefah, and walk back to their work (amot a second). */
const RUN = 8.5;
const BACK = 5;
/** They lie on their faces this long (s), and those who came first wait this long at most for the others. */
const BOW = 6;
const WAIT = 20;

export function buildWorkers(roots: Object3D[], ground: (x: number, z: number) => number, L: Layout, phone = false): Workers {
  const group = new Group();
  group.name = 'workers';
  const busy: Busy[] = [];
  const anchors: Object3D[] = [];
  for (const r of roots) r.traverse((o) => o.name === 'anchor:worker' && anchors.push(o));
  let seed = 300;

  for (const a of anchors) {
    const w = a.userData.worker as { kind: string; yaw: number; dress: Dress; path?: [number, number][]; dipAt?: number; bows?: boolean; carry?: Carry; on?: { ahead: number; up: number }; mortar?: Vector3 };
    const p = new Person(w.dress, seed++, true);
    if (!p.available) continue;
    const at = a.getWorldPosition(new Vector3());
    p.place(at.x, at.y, at.z, w.yaw);
    group.add(p.root);
    addPerson(p);
    const b: Busy = { person: p, at };
    if (w.bows) bowers.add(p.readyToBow());
    if (w.kind === 'tevilah' && w.path) b.tick = immersing(p, w.path, w.dipAt ?? 0, ground);
    else {
      const spec = WORK[w.kind];
      if (spec) p.work(spec.motion, spec.period * (0.9 + (seed % 5) * 0.05));
    }
    const had = group.children.length;
    if (w.kind === 'pound' && w.mortar) b.tick = pounding(p, w.mortar, 1.1 + (seed % 5) * 0.05, group);
    else if (w.kind === 'pound') {
      // the pestle, held upright in his hands
      group.add((p.held = workThing('pestle')));
    }
    if (w.on && w.kind === 'wipe') b.tick = wiping(p, at, w.yaw, w.on, group);
    if (w.on && w.kind === 'wash') b.tick = washing(p, at, w.yaw, w.on);
    if (w.kind === 'polish') group.add((p.heldBoth = workThing('bowl')));
    if (w.kind === 'sweep') {
      const broom = (p.held = workThing('broom'));
      p.heldByBoth = true;
      group.add(broom);
      // leaning forward from his hands to the floor in front of him, swinging with his back
      let t = 0;
      b.tick = (dt) => {
        if (p.isProne) return;
        t += dt;
        broom.rotation.set(0, p.root.rotation.y + Math.sin(t * 3.3) * 0.35, 0.42);
      };
    }
    if (w.carry) {
      group.add((p.heldBoth = workThing(w.carry.what)));
      b.tick = carrying(b, w.carry, ground);
    }
    if (w.kind === 'crank') {
      const wheel = roots.map((r) => r.getObjectByName('golah-wheel')).find(Boolean);
      if (wheel) b.tick = (dt) => (wheel.rotation.z -= dt * 1.2);
    }
    if (w.bows) {
      const spec = WORK[w.kind];
      const period = spec && spec.period * (0.9 + (seed % 5) * 0.05);
      b.resume = () => {
        p.face(w.yaw);
        if (w.carry) b.tick = carrying(b, w.carry, ground);
        else if (spec) p.work(spec.motion, period);
      };
    }
    b.own = group.children.slice(had).filter((o) => o !== p.held && o !== p.heldBoth);
    busy.push(b);
  }

  // ---------- the magrefah ----------
  // "A Kohen who hears its sound knows that his brothers the Kohanim are going in to bow, and he runs and comes"
  // (Tamid 5:6). R. Yaakov Emden, Seder Avodah: "they heard its sound, ran and came to bow", and only then those with
  // the ketoret go up the steps. While it is burnt nobody is between the Ulam and the Mizbeach (Kelim 1:9), so they
  // are back at their work by then.
  // ASSUMPTION: they bow on the floor before the Ulam, north of the way to its steps; the way each of them runs.
  const runners = busy.filter((b) => b.resume);
  const north = (b: Busy) => b.at.z < L.C;
  const way = (b: Busy, i: number): [number, number][] => [
    ...((north(b)
      ? [[-23, -132.9], [-23, -127], [-41, -98]] // out from the tables, past the rings, along the Mizbeach
      : [[-36, -30], [-53, -31], [-62, -47], [-73, -64], [-73, -81]]) as [number, number][]), // round the foot of the kevesh, and west of the Kiyor
    [-60.5 - Math.floor(i / 4) * 4.3, L.C - 4 - (i % 4) * 3.1],
  ];
  /** What he had in his hands lies on the floor where he stood. */
  const layDown = (b: Busy) => {
    const { person: p } = b;
    const here = p.root.position;
    for (const thing of [p.held, b.handsEmpty ? null : p.heldBoth]) {
      if (!thing) continue;
      thing.rotation.set(0, p.root.rotation.y, thing === p.held ? Math.PI / 2 : 0);
      thing.position.set(here.x, 0, here.z);
      thing.position.y = here.y - new Box3().setFromObject(thing).min.y;
    }
  };
  let arrived = 0;
  let called = false;
  const run = async (b: Busy, i: number, all: Promise<void>, came: () => void) => {
    const { person: p } = b;
    const held = p.held;
    const both = p.heldBoth;
    b.away = true;
    layDown(b);
    p.held = p.heldBoth = null;
    p.work(null);
    p.put(1, null);
    p.put(-1, null);
    p.root.rotation.z = 0;
    p.ground = ground;
    p.speed = RUN * (0.92 + ((i * 5) % 9) * 0.02);
    const start: [number, number] = [p.root.position.x, p.root.position.z];
    const pts = way(b, i);
    for (const [x, z] of pts) await p.walkTo(x, z);
    p.face(180);
    came();
    await all;
    await p.prostrate(true, 180 + ((i * 7) % 10) - 5, 0.95);
    await new Promise((r) => setTimeout(r, BOW * 1000));
    await p.prostrate(false);
    p.speed = BACK * (0.92 + ((i * 5) % 9) * 0.02);
    for (const [x, z] of [...pts.slice(0, -1).reverse(), start, [b.at.x, b.at.z] as const]) await p.walkTo(x, z);
    p.held = held;
    p.heldBoth = both;
    b.away = false;
    b.resume!();
  };
  callThem = () => {
    if (called || !runners.length) return;
    called = true;
    arrived = 0;
    let go!: () => void;
    const all = new Promise<void>((r) => (go = r));
    const came = () => {
      if (++arrived === 1) setTimeout(go, WAIT * 1000);
      if (arrived === runners.length) go();
    };
    void Promise.all(runners.map((b, i) => run(b, i, all, came))).then(() => (called = false));
  };

  let farOff: ((eye: Vector3) => void) | null = null;
  // the Sanhedrin in Lishkat HaGazit: the sages in their half circle, the scribes before them
  // and the students in their rows, all seated (Sanhedrin 4:3)
  const gazit = roots.map((r) => r.getObjectByName('item:lishkat-hagazit')).find(Boolean);
  const seats = gazit?.userData.seats as { x: number; y: number; z: number; yaw: number; scale: number; who: string }[] | undefined;
  const s = seat();
  if (seats && s) {
    const places: Place[] = seats.map((t) => {
      const k = t.scale;
      // the person stands this far ahead of the seat's middle, so he sits on it
      const ahead = -s.back - 0.35 * k;
      const yaw = (t.yaw * Math.PI) / 180;
      return {
        x: t.x + Math.cos(yaw) * ahead,
        y: t.y - s.height,
        z: t.z - Math.sin(yaw) * ahead,
        yaw: t.yaw,
        dress: 'yisrael' as Dress,
        pose: 'sit' as const,
      };
    });
    const sanhedrin = new Crowd('sanhedrin', places, [], 71);
    group.add(sanhedrin.group);
    // (all of them are needed for the Sanhedrin; a phone leaves them out while you are far from their chamber)
    if (phone) {
      const middle = new Vector3();
      for (const q of places) middle.add(new Vector3(q.x, q.y, q.z).divideScalar(places.length));
      farOff = (eye) => (sanhedrin.group.visible = middle.distanceToSquared(eye) < 110 * 110);
    }
  }

  return {
    group,
    update(dt, eye) {
      farOff?.(eye);
      for (const b of busy) {
        // only those near enough to see move and are drawn
        const near = b.person.root.position.distanceToSquared(eye) < 90 * 90 && !workersAway.in?.containsPoint(b.at);
        b.person.root.visible = near;
        if (b.person.held) b.person.held.visible = near;
        if (b.person.heldBoth) b.person.heldBoth.visible = near && !b.handsEmpty;
        for (const o of b.own ?? []) o.visible = near;
        if (near && !b.away) b.tick?.(dt);
      }
    },
  };
}

let callThem: (() => void) | null = null;

/** The magrefah is thrown: the Kohanim at their chores in the Azara run and come to bow, and then go back to them. */
export function callKohanim(): void {
  callThem?.();
}

/**
 * A Kohen walks down to the edge of the mikveh, stands there a while facing the water, climbs
 * back and stands a while at the top, then goes again. He never walks into the water in his
 * clothes. Returns the per-frame step.
 */
function immersing(p: Person, path: [number, number][], dipAt: number, ground: (x: number, z: number) => number): (dt: number) => void {
  p.ground = ground;
  p.speed = 2.6;
  let leg = -1; // walking to path[leg]; -1 = waiting at the top
  let wait = 3;
  let edge = 0; // seconds left standing at the pool's edge
  const next = () => {
    leg++;
    if (leg >= path.length) {
      leg = -1;
      wait = 6;
      p.face(-90);
      return;
    }
    void p.walkTo(path[leg][0], path[leg][1]).then(() => {
      if (leg === dipAt) {
        p.face(0); // facing east, to the water
        edge = 5;
      } else next();
    });
  };
  return (dt) => {
    if (leg < 0) {
      wait -= dt;
      if (wait <= 0) next();
      return;
    }
    if (edge > 0) {
      edge -= dt;
      if (edge <= 0) next();
    }
  };
}

/** A place before him: `ahead`, `right` and `up` amot from where he stands. */
const before = (at: Vector3, yaw: number) => {
  const a = (yaw * Math.PI) / 180;
  return (ahead: number, right: number, up: number, out = new Vector3()) =>
    out.set(at.x + Math.cos(a) * ahead + Math.sin(a) * right, at.y + up, at.z - Math.sin(a) * ahead + Math.cos(a) * right);
};
const DOWN = new Vector3(0, -1, 0);

/** Pounding in a mortar: both hands round the pestle, slowly up and quickly down; the pestle lives in `into`. */
export function pounding(p: Person, mortar: Vector3, period: number, into: Object3D, onHit?: () => void): (dt: number) => void {
  const pestle = pestleModel();
  into.add(pestle);
  const from = p.root.position.clone().sub(mortar).setY(0).normalize();
  let t = 0;
  return (dt) => {
    pestle.visible = p.root.visible;
    if (p.isProne) {
      p.put(1, null);
      p.put(-1, null);
      return;
    }
    const was = t % period;
    t += dt;
    const k = (t % period) / period;
    if (k * period < was) onHit?.();
    const up = k < 0.72 ? Math.sin((k / 0.72) * (Math.PI / 2)) : 1 - ((k - 0.72) / 0.28) ** 2;
    pestleAt(pestle, mortar, from, up);
    pestle.updateMatrixWorld(true);
    const stick = new Vector3(0, 1, 0).transformDirection(pestle.matrixWorld);
    for (const [side, h] of [[1, HOLD.right], [-1, HOLD.left]] as const)
      p.put(side, fistPlace(side, pestle.localToWorld(new Vector3(0, h, 0)), stick, new Vector3(0.8, 0.1, -side * 0.5).transformDirection(pestle.matrixWorld)));
    p.root.rotation.z = -0.1 - 0.05 * (1 - up);
  };
}

/** Wiping a table: the cloth lies on the marble under his right palm and goes round, and he leans on the left one. */
function wiping(p: Person, at: Vector3, yaw: number, on: { ahead: number; up: number }, group: Group): (dt: number) => void {
  const place = before(at, yaw);
  const cloth = workThing('cloth');
  group.add(cloth);
  const way = place(1, 0, 0).sub(at).setY(0).normalize();
  const r = { at: new Vector3(), fingers: way.clone(), palm: DOWN, pose: 'open' as const };
  const l = { at: place(on.ahead - 0.2, -0.45, on.up + 0.03), fingers: place(1, -0.35, 0).sub(at).normalize(), palm: DOWN, pose: 'open' as const };
  let t = 0;
  return (dt) => {
    p.root.rotation.z = p.isProne ? 0 : -0.27; // leaning on the table's edge
    if (p.isProne) {
      p.put(1, null);
      p.put(-1, null);
      return;
    }
    t += dt;
    // round and round, and slowly from one side of the table to the other
    const over = Math.sin(t * 0.35) * 0.2;
    place(on.ahead + 0.06 + Math.sin(t * 4.2) * 0.13, 0.25 + over * 0.6 + Math.cos(t * 4.2) * 0.17, on.up, r.at);
    cloth.position.copy(r.at).setY(at.y + on.up + 0.015);
    cloth.rotation.y = (yaw * Math.PI) / 180 + 0.3 + Math.sin(t * 4.2) * 0.12;
    r.at.y += 0.045;
    p.put(1, r);
    p.put(-1, l);
  };
}

/** Rinsing in a basin: both hands down in the water, rubbing one over the other. */
function washing(p: Person, at: Vector3, yaw: number, on: { ahead: number; up: number }): (dt: number) => void {
  const place = before(at, yaw);
  const hand = (side: 1 | -1) => ({ at: new Vector3(), fingers: place(1, -side * 0.7, -0.5).sub(at).normalize(), palm: place(0.2, -side * 0.6, -0.8).sub(at).normalize(), pose: 'relaxed' as const });
  const hands = { 1: hand(1), [-1]: hand(-1) } as Record<1 | -1, ReturnType<typeof hand>>;
  let t = 0;
  return (dt) => {
    t += dt;
    p.root.rotation.z = p.isProne ? 0 : -0.18;
    for (const side of [1, -1] as const) {
      place(on.ahead - 0.04 + side * Math.sin(t * 3.6) * 0.09, side * 0.09, on.up + 0.03 + side * 0.02 * Math.cos(t * 3.6), hands[side].at);
      p.put(side, p.isProne ? null : hands[side]);
    }
  };
}

/** A Kohen takes up a load, walks over with it, sets it down and goes back for the next. */
function carrying(b: Busy, c: Carry, ground: (x: number, z: number) => number): (dt: number) => void {
  const p = b.person;
  p.ground = ground;
  p.speed = 2.4;
  const ends = [[b.at.x, b.at.z], c.to] as const;
  let end = 0; // the end he is at, or walking to
  let walking = false;
  let wait = 1.5;
  let stooped = false;
  b.handsEmpty = true;
  const scoop = WORK.scoop;
  return (dt) => {
    if (walking || p.isProne) return;
    if (!stooped) {
      // bending down to take it up, or to set it down
      stooped = true;
      p.face(c.face[end]);
      p.work(scoop.motion, scoop.period);
      wait = scoop.period;
    }
    wait -= dt;
    if (wait < scoop.period / 2) b.handsEmpty = end === 1;
    if (wait > 0) return;
    p.work(null);
    p.holdBoth(end === 0, c.what === 'logs' ? 0.3 : 0);
    walking = true;
    end = 1 - end;
    void p.walkTo(ends[end][0], ends[end][1]).then(() => {
      walking = stooped = false;
    });
  };
}
