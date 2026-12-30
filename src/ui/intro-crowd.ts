import { Group, MathUtils } from 'three';
import { Crowd, seeded, setCrowdShadows, talksNow, type Place } from '../world/people';
import { GROUND_SPEED } from '../world/gait';
import { EZRAT_NASHIM, LEVELS } from '../world/measurements';
import type { Layout } from '../world/temple';

/**
 * For the opening only: Ezrat Yisrael full of people, as on a festival (the game's own crowds
 * show a weekday, with only the Ma'amad there, Ta'anit 4:2). Two rows behind the Duchan along
 * the court, from the chambers beside Nikanor's gate to the walls; the camera looks along the south
 * rows as they bow at the last teki'ah, and then passes over the north ones. (The weekday's Ma'amad are hidden meanwhile: they stand here too.)
 * Ezrat Yisrael is 11 amot wide (Middot 2:6): a row behind the Duchan's steps and one by the
 * east wall, far enough apart for everyone to lie on his face.
 */
export function buildIntroCrowd(L: Layout): Crowd {
  const places: Place[] = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const x of [L.xYisrael + 5.1, L.AE - 2.0]) {
    for (const [z0, z1] of [[L.ZN + 2, L.C - 24], [L.C + 24, L.ZS - 2]]) {
      for (let z = z0; z <= z1; z += 1.55 + rnd() * 0.3) {
        places.push({
          x: x + (rnd() - 0.5) * 0.5,
          y: LEVELS.ezratYisrael,
          z,
          yaw: 180 + (rnd() - 0.5) * 24, // facing the Heichal
          dress: 'yisrael',
        });
      }
    }
  }
  return new Crowd('intro-ezrat-yisrael', places, ['bow'], 21);
}

/** The people of Ezrat Nashim in the opening. */
export interface IntroNashim {
  group: Group;
  /** Where each of them is at `t` (the people's own clock, s). */
  update(t: number): void;
}

/** How fast the walkers go (amot a second): what the steps of a man of 3.6 amot cover. */
const WALK = GROUND_SPEED * 3.6;

/** A way to walk round and round: there along one side, half a circle, and back along the other. */
interface Round {
  /** The middle of it, half its straight part, its half width, and which way it lies (radians). */
  x: number;
  z: number;
  half: number;
  r: number;
  yaw: number;
}
const lengthOf = (w: Round) => 4 * w.half + 2 * Math.PI * w.r;
/** The place `s` along the round, `side` further out, and the way he faces there. */
function onRound(w: Round, s: number, side: number): { x: number; z: number; yaw: number } {
  const turn = Math.PI * w.r;
  const l = lengthOf(w);
  let d = ((s % l) + l) % l;
  const back = d >= l / 2;
  if (back) d -= l / 2;
  // on the first half: along +u at v = -r, then round to v = +r
  const a = Math.max(0, (d - 2 * w.half) / turn) * Math.PI;
  const out = w.r + side;
  let u = a > 0 ? w.half + Math.sin(a) * out : d - w.half;
  let v = -Math.cos(a) * out;
  if (back) [u, v] = [-u, -v];
  const [c, n] = [Math.cos(w.yaw), Math.sin(w.yaw)];
  return { x: w.x + u * c + v * n, z: w.z - u * n + v * c, yaw: w.yaw - a + (back ? Math.PI : 0) };
}

/** A number of his own (0..1) for the `k`th time that `i` does something. */
const chance = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** Now and then he shifts: a value (-1..1) that stays a while, then goes over to another within a second or so. */
function shifting(i: number, t: number): number {
  const every = 4 + chance(i, 0.5) * 5;
  const at = t / every + chance(i, 0.7);
  const k = Math.floor(at);
  const was = chance(i, k) * 2 - 1;
  return was + (chance(i, k + 1) * 2 - 1 - was) * MathUtils.smoothstep((at - k) * every, 0, 1.2);
}

/**
 * For the opening only: Ezrat Nashim well filled, as people are there before the avodah: most stand
 * together in twos, threes and fours and talk by turns, each turning to the one who speaks; some
 * stand alone facing the Nikanor Gate; and some walk about, alone or two together, along the way left open in the middle
 * from the eastern gate to the steps and along narrower ones between the others. They are seen only from the
 * air, and from there their shadows aren't missed. `there`: those of a weekday, who stand among them.
 */
export function buildIntroNashim(L: Layout, there: readonly Place[]): IntroNashim {
  const rnd = seeded(29);
  const y = LEVELS.ezratNashim;
  const corner = EZRAT_NASHIM.cornerChamber + 3;

  // --- the ways of those who walk ---
  const rounds: Round[] = [];
  {
    const [x0, x1] = [L.ENW + 28, L.ENE - 9];
    rounds.push({ x: (x0 + x1) / 2, z: L.C, half: (x1 - x0) / 2, r: 3, yaw: 0 });
  }
  // from the open middle to the north and south walls, between the corner chambers, where no one of the weekday stands
  for (const side of [-1, 1]) {
    for (const [from, to] of [[corner + 5, corner + 20], [corner + 28, EZRAT_NASHIM.size - corner - 5]]) {
      for (let x = L.ENW + from; x <= L.ENW + to; x += 0.5) {
        const w: Round = { x, z: L.C + side * 34, half: 23, r: 1.1, yaw: Math.PI / 2 };
        if (there.some((p) => Math.abs(p.x - x) < 2.9 && Math.abs(p.z - w.z) < w.half + 3)) continue;
        rounds.push(w);
        break;
      }
    }
  }
  const onWay = (x: number, z: number) => rounds.slice(1).some((w) => Math.abs(x - w.x) < 2.7 && Math.abs(z - w.z) < w.half + 3);

  // --- those who stand ---
  const places: Place[] = [];
  /** The group each stands in: its number and its first one's. */
  const groups: { first: number; n: number }[] = [];
  const free = (x: number, z: number) => {
    const off = Math.abs(z - L.C);
    if (off < 6 || ((x < L.ENW + corner || x > L.ENE - corner) && (z < L.ZN + corner || z > L.ZS - corner))) return false;
    if (Math.hypot(x - L.ENW, off) < 23) return false; // the 15 steps
    return !onWay(x, z) && !there.some((q) => Math.hypot(q.x - x, q.z - z) < 1.3);
  };
  const each = 4.4;
  for (let gx = L.ENW + 5; gx < L.ENE - 5; gx += each) {
    for (let gz = L.ZN + 5; gz < L.ZS - 5; gz += each) {
      const cx = gx + (rnd() - 0.5) * 1.2;
      const cz = gz + (rnd() - 0.5) * 1.2;
      // most of them toward the front
      if (rnd() > 1 - ((cx - L.ENW) / (L.ENE - L.ENW)) * 0.55) continue;
      const kind = rnd();
      const n = kind < 0.2 ? 1 : kind < 0.55 ? 2 : kind < 0.85 ? 3 : 4;
      const r = n === 1 ? 0 : n === 2 ? 0.85 : n === 3 ? 1.05 : 1.25;
      const a0 = rnd() * Math.PI * 2;
      const at = Array.from({ length: n }, (_, k) => {
        const a = a0 + (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
        return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r };
      }).filter((p) => free(p.x, p.z));
      // men and women, each in their own blocks
      const woman = Math.floor((cz - L.ZN) / 12) % 3 === 1;
      const round = at.length * (3.5 + rnd() * 3);
      const from = rnd();
      const first = places.length;
      at.forEach((p, k) => {
        const yaw = at.length === 1 ? 180 + (rnd() - 0.5) * 50 : (Math.atan2(-(cz - p.z), cx - p.x) * 180) / Math.PI;
        places.push({ ...p, y, yaw, dress: 'yisrael', look: woman ? 'yisrael-woman' : undefined, turn: at.length > 1 ? { k, of: at.length, round, from } : null });
        groups.push({ first, n: at.length });
      });
    }
  }

  // --- those who walk: all on one round at one pace, so nobody walks into another ---
  const walkers: Place[] = [];
  const walks: { round: Round; s: number; side: number }[] = [];
  rounds.forEach((round, i) => {
    const l = lengthOf(round);
    const many = i ? 5 : 15;
    for (let k = 0; k < many; k++) {
      const s = ((k + (rnd() - 0.5) * 0.5) / many) * l;
      const two = rnd() < 0.45;
      const look = rnd() < 0.35 ? 'yisrael-woman' : undefined;
      for (const side of two ? [-0.6, 0.6] : [(rnd() - 0.5) * (i ? 0.4 : 1.6)]) {
        // (no boys: their steps are too short for the pace)
        walkers.push({ x: round.x, y, z: round.z, yaw: 0, dress: 'yisrael', pose: 'walk', look: look ?? (['yisrael-man', 'yisrael-young', 'yisrael-old'] as const)[Math.floor(rnd() * 3)] });
        walks.push({ round, s, side });
      }
    }
  });

  setCrowdShadows(false);
  const standing = new Crowd('intro-ezrat-nashim', places, [], 23);
  const walking = new Crowd('intro-ezrat-nashim-walking', walkers, [], 31);
  setCrowdShadows(true);
  const group = new Group();
  group.name = 'intro-nashim';
  group.add(standing.group, walking.group);
  // they are drawn or not all together (main.ts), and the walkers go far from where they were made
  group.traverse((o) => (o.frustumCulled = false));

  const update = (t: number) => {
    walks.forEach((w, i) => {
      const p = onRound(w.round, w.s + t * WALK, w.side);
      walking.move(i, p.x, p.z, p.yaw);
    });
    places.forEach((p, i) => {
      let yaw = (p.yaw * Math.PI) / 180;
      const { first, n } = groups[i];
      if (n > 2) {
        // turned partly to the one who talks now, as each hears that it is another's turn
        const heard = (ago: number) => {
          const q = places[first + talksNow(p.turn!, t - ago)];
          if (q === p) return 0;
          const d = Math.atan2(-(q.z - p.z), q.x - p.x) - yaw;
          return Math.atan2(Math.sin(d), Math.cos(d)) * 0.7;
        };
        // (the mean of the last second: he turns over smoothly)
        let by = 0;
        for (let k = 0; k < 8; k++) by += heard(0.2 + k * 0.12) / 8;
        yaw += by;
      }
      // and everyone moves a little now and then
      yaw += shifting(i, t) * (n === 1 ? 0.6 : 0.2);
      standing.move(i, p.x + shifting(i + 1000, t) * 0.16, p.z + shifting(i + 2000, t) * 0.16, yaw);
    });
  };
  update(0);
  return { group, update };
}
