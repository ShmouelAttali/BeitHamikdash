import { Crowd, type Place } from '../world/people';
import { LEVELS } from '../world/measurements';
import type { Layout } from '../world/temple';

/**
 * For the opening only: Ezrat Yisrael full of people, as on a festival (the game's own crowds
 * show a weekday, with only the Ma'amad there, Ta'anit 4:2). Two rows behind the Duchan along
 * the court, from the chambers beside Nikanor's gate to the walls; the camera looks along the north
 * rows as they bow at the last teki'ah. (The weekday's Ma'amad are hidden meanwhile: they stand here too.)
 * Ezrat Yisrael is 11 amot wide (Middot 2:6): a row behind the Duchan's steps and one by the
 * east wall, far enough apart for everyone to lie on his face.
 */
export function buildIntroCrowd(L: Layout): Crowd {
  const places: Place[] = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const x of [L.xYisrael + 5.1, L.AE - 2.0]) {
    for (const [z0, z1] of [[L.ZN + 2, L.C - 20.5], [L.C + 20.5, L.ZS - 2]]) {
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
