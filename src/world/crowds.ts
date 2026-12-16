import { Box3, Group, Vector3 } from 'three';
import { Crowd, seeded, type Place, type Pose } from './people';
import type { Layout } from './temple';
import { DUCHAN, LEVELS } from './measurements';

/**
 * Where the people stand, in free roam and during the quests. The player does the avodah,
 * so nobody stands where the player works (the Mizbeach, the kevesh, the slaughter rings, the
 * Heichal); the crowds keep to the edges of the courts:
 *
 *   - the Levi'im on the Duchan, at least twelve (Arachin 2:3), facing the people
 *   - Yisraelim of the Ma'amad and the people in Ezrat Yisrael, behind the Duchan (Ta'anit 4:2)
 *   - people in Ezrat Nashim
 *   - Kohanim waiting their turn along the walls of Ezrat Kohanim
 *   - the Kohanim of the beit av in the Beit HaMoked: the elders sitting on the stone benches,
 *     the young ones asleep on the floor (Tamid 1:1)
 *
 * The bigger crowds are thinned on low-quality devices.
 */

export interface Crowds {
  group: Group;
  all: Crowd[];
  /** The people of Ezrat Yisrael and Ezrat Nashim (they bow down together). */
  people: Crowd[];
  leviim: Crowd;
  /** Everybody in the courts bows down (hishtachava'ah) or stands again. */
  bow(down: boolean): void;
  /** Free spots the player should keep clear: none of the crowds stand there. */
  colliders: Box3[];
}

export function buildCrowds(L: Layout, ground: (x: number, z: number) => number, o: { low?: boolean; avoid?: { x: number; z: number; r: number }[] } = {}): Crowds {
  const rnd = seeded(5);
  const thin = o.low ? 0.5 : 1;
  const avoid = o.avoid ?? [];
  const free = (x: number, z: number) => avoid.every((a) => Math.hypot(x - a.x, z - a.z) > a.r);
  const at = (x: number, z: number, yaw: number, dress: Place['dress'], pose?: Pose): Place => {
    const y = ground(x, z);
    return { x, y: Number.isNaN(y) ? 0 : y, z, yaw, dress, pose };
  };
  /** Rows of people across a rectangle, with a little jitter so they don't look like soldiers. */
  const rows = (x0: number, x1: number, z0: number, z1: number, step: number, yaw: number, dress: Place['dress'], keep: (x: number, z: number) => boolean = () => true): Place[] => {
    const out: Place[] = [];
    for (let x = x0; x <= x1; x += step) {
      for (let z = z0; z <= z1; z += step) {
        if (rnd() > thin) continue;
        const px = x + (rnd() - 0.5) * step * 0.45;
        const pz = z + (rnd() - 0.5) * step * 0.45;
        if (!keep(px, pz) || !free(px, pz)) continue;
        out.push(at(px, pz, yaw + (rnd() - 0.5) * 40, dress));
      }
    }
    return out;
  };

  // --- the Levi'im on the Duchan: two rows on the steps, around the middle, facing east ---
  const lev: Place[] = [];
  const top = L.xYisrael + DUCHAN.steps * DUCHAN.depth; // the one-amah step east of the three
  for (let i = 0; i < 12; i++) {
    const z = L.C - 16 + i * 2.9 + (i >= 6 ? 3 : 0); // a gap in the middle, at the music
    lev.push(at(L.xYisrael + 0.75, z, 0, 'levi'));
    if (i % 2 === 0) lev.push(at(top + 0.5, z + 1.4, 0, 'levi'));
  }
  const leviim = new Crowd('leviim', lev, ['bow'], 11);

  // --- Ezrat Yisrael: the Ma'amad and the people, facing west toward the Mizbeach and the Heichal ---
  // keep the walk from the Nikanor Gate in the middle clear, and the player's own place south of it
  const ey = rows(L.xYisrael + 4.5, L.AE - 2, L.ZN + 6, L.ZS - 6, 2.6, 180, 'yisrael', (_x, z) => Math.abs(z - L.C) > 7 && !(z > L.C && z < L.C + 15));
  const ezratYisrael = new Crowd('ezrat-yisrael', ey, ['bow'], 3);

  // --- Ezrat Nashim: people standing about, more of them near the 15 steps and the Nikanor Gate ---
  const enY = LEVELS.ezratNashim;
  const en: Place[] = [];
  const ch = 40; // the corner chambers
  for (let k = 0; k < 70 * thin; k++) {
    const nearSteps = rnd() < 0.55;
    const x = nearSteps ? L.ENW + 8 + rnd() * 30 : L.ENW + 8 + rnd() * (L.ENE - L.ENW - 16);
    const z = L.ZN + ch + 3 + rnd() * (L.ZS - L.ZN - 2 * ch - 6);
    if (Math.abs(z - L.C) < 6 || !free(x, z)) continue; // the way through to the steps
    const g = ground(x, z);
    en.push({ x, y: Number.isNaN(g) ? enY : g, z, yaw: nearSteps ? 180 + (rnd() - 0.5) * 60 : rnd() * 360, dress: 'yisrael' });
  }
  const ezratNashim = new Crowd('ezrat-nashim', en, ['bow'], 9);

  // --- Kohanim along the north and south walls of Ezrat Kohanim, east of the Mizbeach ---
  const ek: Place[] = [];
  for (let i = 0; i < 6; i++) {
    const x = L.xYisrael - 2.5 - (i % 3) * 2.6;
    ek.push(at(x, L.ZS - 3 - (i >= 3 ? 2.5 : 0), 90 + (rnd() - 0.5) * 50, 'kohen'));
    ek.push(at(x - 1, L.ZN + 3 + (i >= 3 ? 2.5 : 0), -90 + (rnd() - 0.5) * 50, 'kohen'));
  }
  const kohanim = new Crowd('ezrat-kohanim', ek, [], 4);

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
  const ledgeXs = [mx0 + t + 13, mx0 + t + 17, mcx - 7, mcx + 7, mx1 - t - 17, mx1 - t - 13];
  ledgeXs.forEach((x, i) => {
    // north ledge: asleep, lying along it
    if (i !== 2) mk.push({ x, y: ledgeY, z: mz0 + 1.25, yaw: i % 2 ? 0 : 180, dress: 'kohen', pose: 'sleep' });
    // south ledge: sitting on its edge, facing into the hall
    if (i % 2 === 0) mk.push({ x: x + 1, y: ledgeY - 1.2, z: mz1 - 2.2, yaw: 90, dress: 'kohen', pose: 'sit' });
  });
  for (let i = 0; i < 9; i++) {
    const x = mx0 + t + 13 + i * ((mx1 - mx0 - 2 * t - 26) / 8);
    if (Math.abs(x - mcx) < 3) continue;
    mk.push({ x: x + (rnd() - 0.5), y: fl, z: mz0 + 4.2 + (i % 2) * 0.6, yaw: rnd() < 0.5 ? 0 : 180, dress: 'kohen', pose: 'sleep' });
  }
  const fireZ = L.ZN + 1.5 + 2;
  for (const a of [200, 250, 300]) {
    const r = (a * Math.PI) / 180;
    const x = mcx + Math.cos(r) * 3.4;
    const z = fireZ - Math.sin(r) * 3.4;
    mk.push({ x, y: fl, z, yaw: a + 180, dress: 'kohen' });
  }
  const moked = new Crowd('beit-hamoked', mk, [], 6);

  const all = [leviim, ezratYisrael, ezratNashim, kohanim, moked];
  const group = new Group();
  group.name = 'people';
  for (const c of all) group.add(c.group);

  // people stand in the way: a small box round each standing person in the courts
  const colliders: Box3[] = [];
  for (const p of [...ey, ...en, ...ek, ...lev]) {
    colliders.push(new Box3(new Vector3(p.x - 0.5, p.y, p.z - 0.5), new Vector3(p.x + 0.5, p.y + 3, p.z + 0.5)));
  }

  const people = [ezratYisrael, ezratNashim];
  return {
    group,
    all,
    people,
    leviim,
    colliders,
    bow(down) {
      for (const c of [...people, leviim]) c.setPose(down ? 'bow' : null);
    },
  };
}
