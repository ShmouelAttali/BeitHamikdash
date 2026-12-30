import { Box3, Group, Vector3 } from 'three';
import { addPerson, bowers, Crowd, Person, pluckStrings, seat, seeded, setCrowdShadows, setNearMost, type Place, type Pose } from './people';
import type { Layout } from './temple';
import { DUCHAN, LEVELS } from './measurements';
import { buildInstruments, whoPlays } from './instruments';
import { lambModel } from './animals';
import { boxesOf, buildLeviimDay } from './leviim-day';

/**
 * Where the people stand, in free roam and during the quests. The player does the avodah,
 * so nobody stands where the player works (the Mizbeach, the kevesh, the slaughter rings, the
 * Heichal); the crowds keep to the edges of the courts:
 *
 *   - the Levi'im on the Duchan at the song, at least twelve (Arachin 2:3), facing the people; between
 *     the songs they are about in Ezrat Nashim (leviim-day.ts)
 *   - only the Ma'amad in Ezrat Yisrael, behind the Duchan, on a weekday (Ta'anit 4:2)
 *   - people in Ezrat Nashim, some waiting with korbanot by the steps to the Nikanor Gate
 *   - Kohanim at their chores along the walls of Ezrat Kohanim (not here: azaraWork.ts, workers.ts)
 *   - the Kohanim of the beit av in the Beit HaMoked: the elders sitting on the stone benches,
 *     the young ones asleep on the floor (Tamid 1:1)
 *
 * The bigger crowds are thinned on phones and on low-quality devices.
 */

export interface Crowds {
  group: Group;
  all: Crowd[];
  /** The people of Ezrat Yisrael and Ezrat Nashim (they bow down together; the Levi'im go on singing). */
  people: Crowd[];
  leviim: Crowd;
  /** The Levi with the cymbal, Ben Arza (Tamid 7:3). */
  benArza: { x: number; z: number };
  /** Everybody in the courts bows down (hishtachava'ah) or stands again. */
  bow(down: boolean): void;
  /** Bow down for a few seconds, then stand. */
  bowFor(seconds: number): void;
  /** The Levi'im take up their instruments and play (or put them down); with `pipes`, the chalilim too. */
  play(on: boolean, pipes?: boolean): void;
  /** The Levi'im are wanted on the Duchan (the song is near), or may go. `atOnce`: they are there already. */
  gather(on: boolean, atOnce?: boolean): void;
  update(dt: number, eye: Vector3): void;
  /** Free spots the player should keep clear: none of the crowds stand there. */
  colliders: Box3[];
  /**
   * A festival day (Yom Kippur): the courts full. All Israel in Ezrat Yisrael, not only the
   * Ma'amad, and Ezrat Nashim crowded with men and women (Yoma 6:2; 7:1). Built the first time.
   */
  festival(on: boolean): void;
  /**
   * The Kohen Gadol reads at `at` in Ezrat Nashim (Yoma 7:1): those who are there turn to him, nobody
   * walks about, and the middle of the court is clear. null: over.
   */
  listen(at: { x: number; z: number } | null): void;
  /** The few who walk across Ezrat Nashim are there, or not (the opening has its own). */
  stroll(on: boolean): void;
  /** Not a word is said now. */
  hushed: boolean;
  /** Are the courts full now? */
  readonly full: boolean;
  /** Are the people bowing down now? */
  readonly bowing: boolean;
  /** The people of Ezrat Nashim, the Ma'amad, and the Kohanim in the Beit HaMoked. */
  readonly nashim: Crowd;
  readonly maamad: Crowd;
  readonly moked: Crowd;
}

export function buildCrowds(L: Layout, ground: (x: number, z: number) => number, o: { low?: boolean; /** Fewer people about (a phone). */ few?: boolean; /** The Levi'im came to the Duchan (they are in the way there), or left it. */ onDuchan?: (boxes: Box3[]) => void; avoid?: { x: number; z: number; r: number }[]; solid?: Box3[] } = {}): Crowds {
  const rnd = seeded(5);
  setCrowdShadows(!o.low);
  setNearMost(o.low || o.few ? 3 : 6);
  const thin = o.low || o.few ? 0.5 : 1;
  const avoid = o.avoid ?? [];
  const probe = new Box3();
  const free = (x: number, z: number, floorY?: number) => {
    if (!avoid.every((a) => Math.hypot(x - a.x, z - a.z) > a.r)) return false;
    // the way to the doors of the instrument chambers is left open
    if (x > L.ENW && x < L.ENW + 10 && L.shirZ.some((s) => Math.abs(z - s) < 2.4)) return false;
    // not inside a wall, pillar or chamber (room to lie down too, for bowing)
    // on a court floor, stand only where the whole body (lying down too) is on that floor:
    // not on the 15 steps or the Duchan, and not over a chamber below
    if (floorY !== undefined) {
      for (const [dx, dz] of [[0, 0], [-2, -0.8], [2, -0.8], [-2, 0.8], [2, 0.8]]) {
        const g = ground(x + dx, z + dz);
        if (Number.isNaN(g) || Math.abs(g - floorY) > 0.05) return false;
      }
    }
    const y = floorY ?? ground(x, z);
    probe.min.set(x - 1.9, (Number.isNaN(y) ? 0 : y) + 0.3, z - 0.7);
    probe.max.set(x + 1.9, (Number.isNaN(y) ? 0 : y) + 3.4, z + 0.7);
    return !(o.solid ?? []).some((b) => b.intersectsBox(probe));
  };
  const at = (x: number, z: number, yaw: number, dress: Place['dress'], pose?: Pose, floorY?: number): Place => {
    const y = floorY ?? ground(x, z);
    return { x, y: Number.isNaN(y) ? 0 : y, z, yaw, dress, pose };
  };

  // --- the Levi'im on the Duchan: two rows on the steps, around the middle, facing east ---
  const lev: Place[] = [];
  const top = L.xYisrael + DUCHAN.steps * DUCHAN.depth; // the one-amah step east of the three
  for (let i = 0; i < 12; i++) {
    const z = L.C - 16 + i * 2.9 + (i >= 6 ? 3 : 0); // a gap in the middle, at the music
    lev.push(at(L.xYisrael + 0.75, z, 0, 'levi'));
    // (two of them stand further off, to leave the two Kohanim with the trumpets, beside Ben Arza, in sight)
    if (i % 2 === 0) lev.push(at(top + 0.5, z + (i === 2 ? -1.5 : i === 4 ? 11.7 : 1.4), 0, 'levi'));
  }
  whoPlays(lev.length).forEach((kind, i) => (lev[i].plays = kind));
  const leviim = new Crowd('leviim', lev, ['play'], 11);
  // their instruments, in their hands while they play (Arachin 2:3–5)
  const instruments = buildInstruments(lev, leviim);
  // the two who play the chalil, on its days (never fewer than two: Arachin 2:3). They stand with the
  // others every day, and take up their pipes only when it is heard. "Before the Mizbeach" is taken as the
  // Duchan, where those who play stand (Rambam, Klei HaMikdash 3:3). ASSUMPTION: their place on it.
  const pip = ([[13.75, 'kohen-mid'], [15.25, 'kohen-young']] as const).map(([dz, look]): Place => ({ ...at(top + 0.5, L.C + dz, 0, 'levi'), look, plays: 'chalil' })); // (no elder: his beard is where the pipe is)
  const pipers = new Crowd('chalilim', pip, ['play'], 12);
  const chalilim = buildInstruments(pip, pipers);
  const benArza = lev.find((p) => p.plays === 'tziltzal')!;
  const day = buildLeviimDay(L, ground, [...lev, ...pip], free);
  day.begin([leviim, pipers], (on) => o.onDuchan?.(on ? boxesOf([...lev, ...pip]) : []));

  /**
   * People standing together in small groups, talking, each facing the middle of his group, with
   * some on their own looking about. Groups are spread over the area, about `spacing` apart.
   */
  const groups = (x0: number, x1: number, z0: number, z1: number, spacing: number, floorY: number, keep: (x: number, z: number) => boolean, fill = 1): Place[] => {
    const out: Place[] = [];
    for (let gx = x0; gx <= x1; gx += spacing) {
      for (let gz = z0; gz <= z1; gz += spacing) {
        if (rnd() > thin * fill) continue;
        const cx = gx + (rnd() - 0.5) * spacing * 0.5;
        const cz = gz + (rnd() - 0.5) * spacing * 0.5;
        const n = rnd() < 0.25 ? 1 : 2 + Math.floor(rnd() * 3); // alone, or two to four together
        const r = n === 1 ? 0 : n === 2 ? 0.9 : 1.25;
        const a0 = rnd() * Math.PI * 2;
        for (let k = 0; k < n; k++) {
          const a = a0 + (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
          const x = cx + Math.cos(a) * r;
          const z = cz - Math.sin(a) * r;
          if (!keep(x, z) || !free(x, z, floorY)) continue;
          // facing the middle of the group (or anywhere, alone), not quite exactly
          const face = n === 1 ? rnd() * 360 : (Math.atan2(-(cz - z), cx - x) * 180) / Math.PI + (rnd() - 0.5) * 35;
          out.push(at(x, z, face, 'yisrael', undefined, floorY));
        }
      }
    }
    return out;
  };

  // --- Ezrat Yisrael on a weekday: only the Ma'amad, who stand over the Tamid for all Israel
  // while the rest of the mishmar's Yisraelim stay in their towns (Ta'anit 4:2). One loose row
  // behind the Duchan, the middle (the walk from the Nikanor Gate) left clear; Ezrat Yisrael is
  // only 11 amot wide (Middot 2:6). The owners of the day's korbanot wait in front of them
  // (scenario/korbanot-day.ts) and, until then, in Ezrat Nashim (below) ---
  const eyKeep = (_x: number, z: number) => Math.abs(z - L.C) > 10.5 && !(z > L.C && z < L.C + 15) && Math.abs(z - L.C) < 34;
  // (built by hand: ground() finds the Levi'im's chambers under parts of this floor, so the
  // rows' floor test would drop most of them; they stand on the court's own level)
  const ey: Place[] = [];
  for (const [dx, z0] of [[6.2, 0], [8.6, 1.3]] as const) {
    for (let z = L.C - 33 + z0; z <= L.C + 33; z += 2.6) {
      if (rnd() > thin * 0.7) continue;
      const x = L.xYisrael + dx + (rnd() - 0.5) * 0.5;
      const pz = z + (rnd() - 0.5) * 0.8;
      if (!eyKeep(x, pz) || !free(x, pz)) continue;
      ey.push(at(x, pz, 180 + (rnd() - 0.5) * 30, 'yisrael', undefined, LEVELS.ezratYisrael));
    }
  }
  const ezratYisrael = new Crowd('ezrat-yisrael', ey, ['bow'], 3);

  // --- Ezrat Nashim: people about in groups, more of them near the 15 steps and the Nikanor Gate ---
  const ch = 40; // the corner chambers
  const enKeep = (x: number, z: number) => Math.abs(z - L.C) > 5 && !day.keepOut(x, z);
  const en = groups(L.ENW + 5, L.ENW + 40, L.ZN + ch + 3, L.ZS - ch - 3, 6.5, LEVELS.ezratNashim, enKeep, 0.8)
    .concat(groups(L.ENW + 48, L.ENE - 10, L.ZN + 10, L.ZS - 10, 12, LEVELS.ezratNashim, enKeep, 0.5));
  // women and men in Ezrat Nashim; each group all women or all men
  {
    let g = 0;
    en.forEach((p, i) => {
      if (i > 0 && Math.hypot(p.x - en[i - 1].x, p.z - en[i - 1].z) > 3) g++;
      if ((g * 7919) % 5 < 2) p.look = 'yisrael-woman';
    });
  }
  // people who brought korbanot, waiting with their lambs and goats below the 15 steps to the
  // Nikanor Gate: nothing is offered before the morning Tamid (Pesachim 58b)
  const lambs: { x: number; z: number; yaw: number }[] = [];
  // (the outer ones stand further east, clear of the way to the instrument chambers)
  for (const [dz, n, dx] of [[-9, 2, 6], [-15, 1, 6], [-21, 2, 23], [9, 1, 6], [14, 2, 6], [20, 1, 23]] as const) {
    const x = L.ENW + dx + (rnd() - 0.5) * 2;
    const z = L.C + dz + (rnd() - 0.5) * 1.5;
    if (!free(x, z, LEVELS.ezratNashim) || day.keepOut(x, z)) continue;
    for (let k = 0; k < n; k++) en.push(at(x + k * 0.9, z + k * 0.8, 180 + (rnd() - 0.5) * 40, 'yisrael', undefined, LEVELS.ezratNashim));
    lambs.push({ x: x - 1.1, z: z - 0.6, yaw: 180 + (rnd() - 0.5) * 50 });
  }
  const ezratNashim = new Crowd('ezrat-nashim', en, ['bow'], 9);

  // --- a few people walking across Ezrat Nashim: to the steps, to the gates, to the chambers ---
  const walkers: Person[] = [];
  /** Distance from p to the segment a-b. */
  const toSegment = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / Math.max(dx * dx + dz * dz, 1e-6)));
    return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
  };
  // somewhere to walk to, without walking through anyone standing on the way
  const walkPoint = (from?: { x: number; z: number }): { x: number; z: number } | null => {
    for (let k = 0; k < 30; k++) {
      const x = L.ENW + 6 + rnd() * (L.ENE - L.ENW - 12);
      const z = L.ZN + 8 + rnd() * (L.ZS - L.ZN - 16);
      const inCorner = (x < L.ENW + ch || x > L.ENE - ch) && (z < L.ZN + ch || z > L.ZS - ch);
      if (inCorner || !free(x, z, LEVELS.ezratNashim) || day.keepOut(x, z)) continue;
      if (from && en.some((p) => toSegment(p.x, p.z, from.x, from.z, x, z) < 1.2)) continue;
      if (!from && en.some((p) => Math.hypot(p.x - x, p.z - z) < 1.5)) continue;
      return { x, z };
    }
    return null;
  };
  for (let k = 0; k < (o.low || o.few ? 3 : 7); k++) {
    const w = new Person('yisrael', 50 + k, true);
    if (!w.available) break;
    w.ground = ground;
    const p0 = walkPoint() ?? { x: (L.ENW + L.ENE) / 2, z: L.C };
    w.place(p0.x, LEVELS.ezratNashim, p0.z, rnd() * 360);
    w.speed = 2.6 + rnd() * 1.2;
    addPerson(w);
    walkers.push(w);
  }
  // each walks to a point, stands there a while, and walks on
  const pause = walkers.map(() => rnd() * 4);
  const walking = walkers.map(() => false);
  const walkOn = (dt: number, still: boolean) => {
    walkers.forEach((w, i) => {
      if (walking[i] || still) return;
      pause[i] -= dt;
      if (pause[i] > 0) return;
      const to = walkPoint(w.root.position);
      if (!to) {
        pause[i] = 1;
        return;
      }
      walking[i] = true;
      void w.walkTo(to.x, to.z).then(() => {
        walking[i] = false;
        pause[i] = 2 + rnd() * 8;
      });
    });
  };

  // --- the Beit HaMoked (Tamid 1:1; Rambam 5:9 and 8:5): the elders of the beit av on the stone
  // ledges, some asleep and some sitting up; the young Kohanim asleep on the floor, each on his own
  // garments; a few who came up from the mikveh warming themselves at the fire ---
  const mk: Place[] = [];
  const [mx0, mx1] = L.mokedX;
  const t = 1.5;
  const mz0 = L.ZN - L.wallT - 9.5 + t; // the hall inside: north wall face
  const mz1 = L.ZN + 14 - t; // south wall face
  const mcx = (mx0 + mx1) / 2;
  const fl = L.azaraFloor;
  const ledgeY = fl + 1.2;
  // the elders of the beit av sit on the ledges (Tamid 1:1)
  const st = seat('kohen-elder');
  const ledgeXs = [mx0 + t + 13, mx0 + t + 17, mcx - 7, mcx + 7, mx1 - t - 17, mx1 - t - 13];
  ledgeXs.forEach((x, i) => {
    // north ledge: asleep, lying along it
    if (i !== 2) mk.push({ x, y: ledgeY, z: mz0 + 1.25, yaw: i % 2 ? 0 : 180, dress: 'kohen', pose: 'sleep' });
    // south ledge: sitting on its edge, facing into the hall
    // (on its top, a little way in from the front edge, feet hanging down)
    if (i % 2 === 0 && st) mk.push({ x: x + 1, y: ledgeY - st.height + 0.02, z: mz1 - 2.5 + 0.9 + st.back, yaw: 90, dress: 'kohen', pose: 'sit', look: 'kohen-elder' });
  });
  for (let i = 0; i < 9; i++) {
    const x = mx0 + t + 13 + i * ((mx1 - mx0 - 2 * t - 26) / 8);
    if (Math.abs(x - mcx) < 3) continue;
    mk.push({ x: x + (rnd() - 0.5), y: fl, z: mz0 + 4.2 + (i % 2) * 0.6, yaw: rnd() < 0.5 ? 0 : 180, dress: 'kohen', pose: 'sleep' });
  }
  const fireZ = L.ZN + 1.5 + 2;
  // (none of them an elder: they are on the ledges)
  for (const [a, look] of [[200, 'kohen-young'], [250, 'kohen-mid'], [300, 'kohen-young']] as const) {
    const r = (a * Math.PI) / 180;
    const x = mcx + Math.cos(r) * 3.4;
    const z = fireZ - Math.sin(r) * 3.4;
    mk.push({ x, y: fl, z, yaw: a + 180, dress: 'kohen', look });
  }
  const moked = new Crowd('beit-hamoked', mk, [], 6);

  const all = [leviim, pipers, ezratYisrael, ezratNashim, moked];
  const group = new Group();
  group.name = 'people';
  for (const c of all) group.add(c.group);
  group.add(instruments.group, chalilim.group, day.group);
  for (const l of lambs) {
    const m = lambModel();
    m.position.set(l.x, LEVELS.ezratNashim, l.z);
    m.rotation.y = (l.yaw * Math.PI) / 180;
    m.traverse((o) => (o.userData.collision = 'none'));
    group.add(m);
  }
  for (const w of walkers) group.add(w.root);

  // people stand in the way: a small box round each standing person in the courts
  const colliders: Box3[] = [];
  for (const p of [...ey, ...en]) {
    colliders.push(new Box3(new Vector3(p.x - 0.5, p.y, p.z - 0.5), new Vector3(p.x + 0.5, p.y + 3.6, p.z + 0.5)));
  }

  // --- a festival day: built when first asked for (see festival) ---
  let feast: Crowd[] | null = null;
  let full = false;
  const buildFeast = (): Crowd[] => {
    const fr = seeded(17);
    // Ezrat Yisrael from wall to Duchan, in loose rows, the way from the Nikanor Gate and before its north pishpash kept clear
    const fy: Place[] = [];
    // (and the way the Levi'im come up to the Duchan: in at the gate and along before it)
    const fyKeep = (x: number, z: number) => Math.abs(z - L.C) > 3.4 && x > L.xYisrael + DUCHAN.steps * DUCHAN.depth + 2.9 && !(z > L.C - 1 && z < L.C + 15) && !(x > L.AE - 6.5 && z > L.C - 10.5 && z < L.C - 6.5) && Math.abs(z - L.C) < 34;
    for (let dx = 4.4; dx <= 10.2; dx += 1.45) {
      for (let z = L.C - 33 + (dx * 7) % 1.3; z <= L.C + 33; z += 1.45) {
        if (fr() > thin * 0.85) continue;
        const x = L.xYisrael + dx + (fr() - 0.5) * 0.4;
        const pz = z + (fr() - 0.5) * 0.5;
        if (!fyKeep(x, pz) || !free(x, pz)) continue;
        fy.push(at(x, pz, 180 + (fr() - 0.5) * 30, 'yisrael', undefined, LEVELS.ezratYisrael));
      }
    }
    // Ezrat Nashim: everyone facing west, toward the Nikanor Gate and the Heichal, in many rows;
    // a way kept open from the eastern gate to the steps, and room round the place of the reading
    const fn: Place[] = [];
    const fnKeep = (x: number, z: number) => Math.abs(z - L.C) > 6.5 && !((x < L.ENW + ch || x > L.ENE - ch) && (z < L.ZN + ch || z > L.ZS - ch));
    for (let x = L.ENW + 5; x <= L.ENE - 6; x += 1.7) {
      for (let z = L.ZN + 6; z <= L.ZS - 6; z += 1.7) {
        if (fr() > thin * 0.6) continue;
        const px = x + (fr() - 0.5) * 0.8;
        const pz = z + (fr() - 0.5) * 0.8;
        if (!fnKeep(px, pz) || day.keepOut(px, pz) || !free(px, pz, LEVELS.ezratNashim) || en.some((q) => Math.hypot(q.x - px, q.z - pz) < 1.2)) continue;
        fn.push(at(px, pz, 180 + (fr() - 0.5) * 40, 'yisrael', undefined, LEVELS.ezratNashim));
      }
    }
    // men and women, each in their own blocks
    fn.forEach((q) => {
      if (Math.floor((q.z - L.ZN) / 12) % 3 === 1) q.look = 'yisrael-woman';
    });
    const made = [new Crowd('festival-yisrael', fy, ['bow'], 21), new Crowd('festival-nashim', fn, ['bow'], 23)];
    for (const c of made) group.add(c.group);
    return made;
  };

  // everyone in the courts bows when the people bow, the Kohanim too, and the Levi'im who aren't singing
  const people = [ezratYisrael, ezratNashim];
  let bowing = 0;
  let listening = false;
  /** The song goes on; they play already; how long they are waited for (s). */
  let playing = false;
  let performing = false;
  let withPipes = false;
  let late = 0;
  const LATE = 5;
  const perform = (on: boolean) => {
    performing = on;
    const pipes = on && withPipes;
    leviim.setPose(on ? 'play' : null);
    instruments.group.visible = on;
    pipers.setPose(pipes ? 'play' : null);
    chalilim.group.visible = pipes;
    pluckStrings(true);
  };
  const crowds: Crowds = {
    group,
    all,
    people,
    leviim,
    nashim: ezratNashim,
    maamad: ezratYisrael,
    moked,
    benArza,
    colliders,
    bow(down) {
      bowing = 0;
      for (const c of people) c.setPose(down ? 'bow' : null);
      day.bow(down);
      for (const p of bowers) void p.prostrate(down, 180 + ((p.root.position.x * 7) % 10), 0.95);
    },
    bowFor(seconds) {
      this.bow(true);
      bowing = seconds;
    },
    stroll(on) {
      for (const w of walkers) w.root.visible = on;
    },
    hushed: false,
    listen(at) {
      if (!at && !listening) return;
      listening = !!at;
      if (!at) this.hushed = false;
      ezratNashim.listen(at);
      feast?.[1].listen(at);
      day.listen(at);
      if (!at) return;
      for (const w of walkers) {
        const here = w.root.position;
        // out of the way that is kept open from gate to gate, where he will stand
        const to = Math.abs(here.z - L.C) > 5.5 ? here : (Array.from({ length: 20 }, () => walkPoint()).find((q) => q && Math.abs(q.z - L.C) > 5.5) ?? { x: here.x, z: L.C + 6 });
        w.place(to.x, LEVELS.ezratNashim, to.z, 0);
        w.faceTowards(at.x, at.z);
      }
    },
    get full() {
      return full;
    },
    get bowing() {
      return bowing > 0;
    },
    festival(on) {
      full = on;
      if (on && !feast) feast = buildFeast();
      if (!feast) return;
      for (const c of feast) {
        c.group.visible = on;
        const i = people.indexOf(c);
        if (on && i < 0) people.push(c);
        if (!on && i >= 0) people.splice(i, 1);
      }
      // the Ma'amad's rows are inside the full court
      ezratYisrael.group.visible = !on;
    },
    gather(on, atOnce) {
      if (on || !playing) day.gather(on, atOnce);
    },
    play(on, pipes = false) {
      playing = on;
      withPipes = pipes;
      late = 0;
      day.gather(on);
      if (!on) perform(false);
    },
    update(dt, eye) {
      day.update(dt, eye);
      // the song begins as soon as all are in their places; those who are far come at once in the end
      if (playing && !performing) {
        late += dt;
        if (day.ready || late > LATE) {
          day.gather(true, true);
          perform(true);
        }
      }
      instruments.update();
      chalilim.update();
      // while the people bow, the walkers stop where they are
      walkOn(dt, bowing > 0 || listening);
      if (bowing <= 0) return;
      bowing -= dt;
      if (bowing <= 0) this.bow(false);
    },
  };
  current = crowds;
  return crowds;
}

let current: Crowds | null = null;

/** The people of Ezrat Nashim turn to him who reads at `at` (Crowds.listen), or go on as before (null). */
export function listenAt(at: { x: number; z: number } | null): void {
  current?.listen(at);
}
/** From now on not a word is heard, until listenAt(null). */
export function hush(): void {
  if (current) current.hushed = true;
}

/** The people bow down (if there are crowds), e.g. at the trumpets in the Shir shel Yom (Tamid 7:3). */
export function bowDown(seconds = 6): void {
  current?.bowFor(seconds);
}

/** Those who lie on their faces get up (after a bowDown(Infinity)). */
export function getUp(): void {
  if (current?.bowing) current.bow(false);
}

/** The courts full, as on a festival (Yom Kippur), or back to an ordinary day. */
export function festivalCrowd(on: boolean): void {
  current?.festival(on);
}

/** The magrefah is thrown: the Levi'im hear it, and run to the Duchan (Tamid 5:6). */
export function callLeviim(): void {
  current?.gather(true);
}

/** The Levi'im take up their instruments and play, or put them down (for a song with no recording, e.g. Haazinu). */
export function leviimPlay(on: boolean): void {
  current?.play(on);
}
