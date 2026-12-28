import { Crowd, seeded, setCrowdShadows, type Place } from '../world/people';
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

/**
 * For the opening only: Ezrat Nashim well filled, everyone facing the Nikanor Gate, with a way left open in
 * the middle from the eastern gate to the steps. They are seen only from the air, and from there their shadows
 * aren't missed. `there`: those of a weekday, who stand among them.
 */
export function buildIntroNashim(L: Layout, there: readonly Place[]): Crowd {
  const places: Place[] = [];
  const rnd = seeded(29);
  const corner = EZRAT_NASHIM.cornerChamber + 3;
  for (let x = L.ENW + 5; x < L.ENE - 5; x += 2.9) {
    for (let z = L.ZN + 5; z < L.ZS - 5; z += 2.9) {
      const px = x + (rnd() - 0.5) * 1.7;
      const pz = z + (rnd() - 0.5) * 1.7;
      const off = Math.abs(pz - L.C);
      if (off < 6 || ((px < L.ENW + corner || px > L.ENE - corner) && (pz < L.ZN + corner || pz > L.ZS - corner))) continue;
      if (Math.hypot(px - L.ENW, off) < 23) continue; // the 15 steps
      // most of them toward the front
      if (rnd() > 0.95 - ((px - L.ENW) / (L.ENE - L.ENW)) * 0.6) continue;
      if (there.some((q) => Math.hypot(q.x - px, q.z - pz) < 1.3)) continue;
      // men and women, each in their own blocks
      const woman = Math.floor((pz - L.ZN) / 12) % 3 === 1;
      places.push({ x: px, y: LEVELS.ezratNashim, z: pz, yaw: 180 + (rnd() - 0.5) * 40, dress: 'yisrael', look: woman ? 'yisrael-woman' : undefined });
    }
  }
  setCrowdShadows(false);
  const crowd = new Crowd('intro-ezrat-nashim', places, [], 23);
  setCrowdShadows(true);
  return crowd;
}
