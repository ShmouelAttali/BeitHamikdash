import { Box3, Group, Object3D, Vector3 } from 'three';
import { inHands } from './instruments';
import { DUCHAN, LEVELS } from './measurements';
import { addPerson, Person, seeded, type Crowd, type Place } from './people';
import type { Layout } from './temple';

/**
 * What the Levi'im do all day. They stand on the Duchan only for the song, at the nesech of the wine
 * (Rambam, Klei HaMikdash 3:2–3): when the magrefah is thrown "a ben Levi who hears its sound knows that
 * his brothers the Levi'im are going in to the song, and he runs and comes" (Tamid 5:6). Until then they are
 * about in Ezrat Nashim, onto which the chambers of their instruments open (Middot 2:6): an elder teaches
 * the younger ones (five years a Levi learns: Rambam 3:7), others tune and play over their part, and others
 * stand talking. The gatekeepers are other Levi'im, one doesn't do the other's work (Rambam 3:9–10): they stand at
 * the gates and don't go up to sing.
 *
 * All through erev Pesach (the Hallel at each group, Pesachim 5:7) they stay on the Duchan.
 * When the people bow at the Name on Yom Kippur (Yoma 6:2) they do too, wherever they are.
 *
 * ASSUMPTION: where in Ezrat Nashim they are, how many at each thing, and the way they go up.
 */
export interface LeviimDay {
  group: Group;
  /** Nobody else is to stand here: their places, and the way from them to the steps. */
  keepOut(x: number, z: number): boolean;
  /** The crowds on the Duchan (made after the places here are known). */
  begin(crowds: Crowd[], onDuchan: (on: boolean) => void): void;
  /** They are wanted on the Duchan: they run and come. `atOnce`: they are there already (nobody saw them come). */
  gather(on: boolean, atOnce?: boolean): void;
  /** Those who are about, and the gatekeepers, fall on their faces with everyone, or get up. (On the Duchan they go on singing.) */
  bow(down: boolean): void;
  /** They stop what they are at, turn to `at` and listen; null: they go on with it. */
  listen(at: { x: number; z: number } | null): void;
  /** Everybody is in his place. */
  readonly ready: boolean;
  update(dt: number, eye: Vector3): void;
}

/** After the song they stay this long before they go (s). */
const LINGER = 20;
const RUN = 8.5;

type Chore = 'teach' | 'learn' | 'tune' | 'talk';
interface Spot {
  x: number;
  z: number;
  yaw: number;
  chore: Chore;
}

export function buildLeviimDay(L: Layout, ground: (x: number, z: number) => number, places: Place[], free: (x: number, z: number, y: number) => boolean): LeviimDay {
  const group = new Group();
  group.name = 'leviim-day';
  const floor = LEVELS.ezratNashim;
  const towards = (x: number, z: number, tx: number, tz: number) => (Math.atan2(-(tz - z), tx - x) * 180) / Math.PI;

  // ---------- where each is between the songs ----------
  /** Men at `n` places round (x, z), `r` from it, over an arc that is open to the east. */
  const round = (x: number, z: number, r: number, n: number, chore: Chore): Spot[] =>
    Array.from({ length: n }, (_, i) => {
      const a = ((90 + (180 * (i + 0.5)) / n) * Math.PI) / 180;
      const p = { x: x + Math.cos(a) * r, z: z - Math.sin(a) * r };
      return { ...p, yaw: towards(p.x, p.z, x, z), chore };
    });
  const pair = (x: number, z: number, yaw: number): Spot[] => {
    const a = (yaw * Math.PI) / 180;
    return [-1, 1].map((s) => ({ x: x + s * Math.cos(a) * 0.95, z: z - s * Math.sin(a) * 0.95, yaw: s < 0 ? yaw : yaw + 180, chore: 'talk' as const }));
  };
  /** The nearest place to (x, z), going east, where all of them stand clear. */
  const fit = (make: (x: number) => Spot[], x: number): Spot[] => {
    for (let dx = 0; dx < 24; dx++) {
      const s = make(x + dx);
      if (s.every((p) => free(p.x, p.z, floor))) return s;
    }
    return make(x + 12);
  };
  const west = L.ENW + 14;
  const spots: Spot[] = [
    ...fit((x) => [{ x: x + 1.6, z: L.C - 19, yaw: 180, chore: 'teach' }, ...round(x, L.C - 19, 3, 5, 'learn')], west),
    ...fit((x) => round(x, L.C + 19, 3.2, 6, 'tune'), west),
    ...fit((x) => pair(x, L.C - 10, 40), L.ENW + 24),
    ...fit((x) => pair(x, L.C + 9.5, -60), L.ENW + 24),
    ...fit((x) => pair(x, L.C + 25, 10), L.ENW + 26),
    ...fit((x) => pair(x, L.C - 25.5, 100), L.ENW + 25),
  ].slice(0, places.length);
  // ---------- the way up: the middle of the 15 steps, Sha'ar Nikanor, and along the front of the Duchan ----------
  const front = L.xYisrael + DUCHAN.steps * DUCHAN.depth + 1.9;
  const foot = (z: number): [number, number] => [L.ENW + 23, L.C + Math.sign(z - L.C) * 2.2];
  const wayUp = (s: Spot, p: Place): [number, number][] => {
    const side = Math.sign(s.z - L.C) * 2.2;
    return [foot(s.z), [L.AE + 2, L.C + side], [L.xYisrael + 8.4, L.C + side], [front, p.z > L.C ? L.C + 3 : L.C - 3], [front, p.z], [p.x, p.z]];
  };
  const toSegment = (px: number, pz: number, a: [number, number], b: [number, number]) => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / Math.max(dx * dx + dz * dz, 1e-6)));
    return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz);
  };

  interface Man {
    p: Person;
    spot: Spot;
    place: Place;
    /** Which way he is going, or where he is. */
    at: 'chore' | 'up' | 'duchan' | 'down';
    trip: number;
    kinor: Object3D | null;
  }
  const men: Man[] = [];
  let crowds: Crowd[] = [];
  let onDuchan: (on: boolean) => void = () => undefined;
  /** The crowd (drawn all at once, and able to play) stands in for them on the Duchan. */
  let standIn = false;
  let wanted = false;
  let linger = 0;
  let t = 0;

  const swap = (on: boolean) => {
    standIn = on;
    for (const c of crowds) c.group.visible = on;
    onDuchan(on);
  };
  const settle = (m: Man, up: boolean) => {
    m.trip++;
    const to = up ? m.place : m.spot;
    m.at = up ? 'duchan' : 'chore';
    void m.p.walkTo(to.x, to.z); // (drops the way he was on)
    m.p.place(to.x, up ? m.place.y : floor, to.z, to.yaw);
    if (!up) busy(m);
  };
  let listening = false;
  const busy = (m: Man) => {
    if (listening) return;
    if (m.spot.chore === 'talk') m.p.play('Idle_Talking_Loop');
  };
  const go = async (m: Man, up: boolean) => {
    const trip = ++m.trip;
    m.at = up ? 'up' : 'down';
    m.p.play('Idle_Loop');
    m.p.speed = up ? RUN * (0.9 + ((m.trip * 7 + men.indexOf(m) * 5) % 9) * 0.025) : 3.4;
    const way = wayUp(m.spot, m.place);
    // from the nearest point on: he may turn back half way
    const pts = up ? way : [...way.slice(0, -1).reverse(), [m.spot.x, m.spot.z] as [number, number]];
    const here = m.p.root.position;
    const next = pts.findIndex((q, i) => i > 0 && toSegment(here.x, here.z, pts[i - 1], q) < 1);
    for (const [x, z] of next > 0 ? pts.slice(next) : pts) {
      await m.p.walkTo(x, z);
      if (m.trip !== trip) return;
    }
    m.at = up ? 'duchan' : 'chore';
    m.p.face(up ? m.place.yaw : m.spot.yaw);
    if (!up) busy(m);
  };

  // ---------- the gatekeepers ----------
  const guards: Person[] = [];
  const guard = (x: number, z: number, yaw: number, seed: number) => {
    const p = new Person('levi', seed, true);
    if (!p.available) return;
    const y = ground(x, z);
    p.place(x, Number.isNaN(y) ? floor : y, z, yaw);
    addPerson(p);
    group.add(p.root);
    guards.push(p);
  };

  const local = (p: Person, k: number, x: number, y: number, z: number, out = new Vector3()) => p.root.localToWorld(out.set(x, y, z).multiplyScalar(k));
  /** Both hands on the lyre: the left one holds its arm, the right one plucks. */
  const pluck = (m: Man, k: number, i: number) => {
    const { p } = m;
    const way = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(p.root.quaternion).normalize();
    p.root.updateMatrixWorld(true);
    const still = listening || m.at !== 'chore' || p.isProne;
    const s = still ? 0 : Math.sin(t * (2.2 + (i % 3) * 0.5) + i);
    p.put(-1, { at: local(p, k, 0.44, 2.3, -0.36), fingers: way(0.35, 0.9, 0.3), palm: way(-0.2, 0, 1), pose: 'relaxed' });
    p.put(1, { at: local(p, k, 0.55, 2.3 + s * 0.05, 0.12 + s * 0.1), fingers: way(0.15, 0.35, -1), palm: way(-1, 0, -0.1), pose: 'relaxed' });
  };

  return {
    group,
    keepOut: (x, z) => spots.some((s) => Math.hypot(s.x - x, s.z - z) < 2.2 || toSegment(x, z, [s.x, s.z], foot(s.z)) < 1.3),
    begin(made, tell) {
      crowds = made;
      onDuchan = tell;
      const rnd = seeded(83);
      let n = 0;
      for (const c of made) {
        c.places.forEach((place, i) => {
          const spot = spots[n++];
          if (!spot) return;
          const p = new Person('levi', 700 + n, true, c.looks[i], { cloth: c.cloths[i], sash: c.sashes[i], size: c.scales[i], face: c.faces[i] });
          if (!p.available) return;
          p.ground = (x, z) => ground(x, z);
          const m: Man = { p, spot, place, at: 'chore', trip: 0, kinor: null };
          if (spot.chore === 'tune' || spot.chore === 'learn') {
            m.kinor = inHands('kinor', c.looks[i]);
            m.kinor.scale.multiplyScalar(c.scales[i]);
            m.kinor.position.multiplyScalar(c.scales[i]);
            m.kinor.userData.size = c.scales[i];
            p.root.add(m.kinor);
          }
          addPerson(p);
          group.add(p.root);
          men.push(m);
          p.place(spot.x, floor, spot.z, spot.yaw + (rnd() - 0.5) * 14);
          busy(m);
        });
      }
      // inside Sha'ar Nikanor's two sides, and at the eastern gate of Ezrat Nashim
      for (const s of [-1, 1]) {
        guard(L.AE - 1.6, L.C + s * 5.9, 0, 740 + s);
        guard(L.ENE - 2.2, L.C + s * 6.4, 180, 744 + s);
      }
      swap(false);
    },
    gather(on, atOnce = false) {
      if (on) {
        linger = LINGER;
        if (!wanted && !standIn) for (const m of men) if (!atOnce) void go(m, true);
        wanted = true;
        if (atOnce && !standIn) {
          for (const m of men) settle(m, true);
          swap(true);
        }
      } else wanted = false;
    },
    bow(down) {
      men.forEach((m, i) => {
        if (standIn || (down && m.at !== 'chore') || (!down && !m.p.isProne)) return;
        void m.p.prostrate(down, 180 + ((i * 7) % 10) - 5, 0.95).then(() => {
          if (!down && m.at === 'chore') busy(m);
        });
      });
      for (const p of guards) void p.prostrate(down, 180, 0.95);
    },
    listen(at) {
      listening = !!at;
      if (at && !wanted) {
        if (standIn) swap(false);
        // nobody is on his way through the middle of the court
        for (const m of men) if (m.at !== 'chore') settle(m, false);
      }
      for (const m of men) {
        if (m.at !== 'chore') continue;
        if (at) {
          m.p.play('Idle_Loop');
          m.p.faceTowards(at.x, at.z);
        } else {
          m.p.face(m.spot.yaw);
          busy(m);
        }
      }
    },
    get ready() {
      return men.every((m) => m.at === 'duchan');
    },
    update(dt, eye) {
      t += dt;
      if (!wanted && standIn && (linger -= dt) <= 0) {
        swap(false);
        for (const m of men) void go(m, false);
      } else if (!wanted && !standIn) for (const m of men) if (m.at === 'up' || m.at === 'duchan') void go(m, false);
      men.forEach((m, i) => {
        const { p } = m;
        p.root.visible = !standIn && p.root.position.distanceToSquared(eye) < 95 * 95;
        if (!m.kinor || !p.root.visible) return;
        const { kinor } = m;
        kinor.userData.held ??= { at: kinor.position.clone(), turn: kinor.quaternion.clone() };
        if (p.isProne) {
          // laid on the floor at his side while he bows
          p.put(1, null);
          p.put(-1, null);
          kinor.position.set(0.5, 0.12, 1.5);
          kinor.rotation.set(Math.PI / 2, 0, 0.4);
        } else {
          kinor.position.copy(kinor.userData.held.at);
          kinor.quaternion.copy(kinor.userData.held.turn);
          pluck(m, kinor.userData.size ?? 1, i);
        }
      });
      for (const p of guards) p.root.visible = p.root.position.distanceToSquared(eye) < 95 * 95;
    },
  };
}

/** Boxes round those who stand on the Duchan. */
export const boxesOf = (places: Place[]): Box3[] => places.map((p) => new Box3(new Vector3(p.x - 0.5, p.y, p.z - 0.5), new Vector3(p.x + 0.5, p.y + 3.6, p.z + 0.5)));
