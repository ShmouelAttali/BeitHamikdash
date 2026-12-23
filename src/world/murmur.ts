import { MathUtils } from 'three';
import type { Murmur } from '../engine/audio/ambience';
import { areaAt, type AreaId } from './areas';
import type { Layout } from './temple';

/**
 * The voices of the people round the player, by place: talk mostly in Ezrat Nashim and outside,
 * prayer mostly by the Ma'amad in Ezrat Yisrael; in the Azara they come from afar, and in the
 * Heichal it is all but silent. ASSUMPTION: the levels, and people saying Tehillim quietly.
 */
const BY_AREA: Record<AreaId, Murmur> = {
  harHaBayit: { talk: 0.5, prayer: 0.12, wind: 1 },
  cheil: { talk: 0.6, prayer: 0.25, wind: 0.8 },
  ezratNashim: { talk: 1, prayer: 0.6, wind: 0.5 },
  ezratYisrael: { talk: 0.35, prayer: 1, wind: 0.4 },
  ezratKohanim: { talk: 0.25, prayer: 0.8, wind: 0.4 },
  azara: { talk: 0.15, prayer: 0.45, wind: 0.4 },
  ulam: { talk: 0.05, prayer: 0.25, wind: 0.2 },
  cell: { talk: 0, prayer: 0.1, wind: 0 },
  heichal: { talk: 0, prayer: 0.1, wind: 0 },
  kodeshHaKodashim: { talk: 0, prayer: 0, wind: 0 },
};

/**
 * @param sun the sun's elevation in degrees: before dawn the people have not come yet
 * @param full the courts full, as on Yom Kippur: then even at night (Yoma 1:8)
 */
export function murmurAt(L: Layout, p: { x: number; y: number; z: number }, sun: number, full: boolean): Murmur {
  const a = BY_AREA[areaAt(L, p.x, p.z)];
  const day = MathUtils.smoothstep(sun, -8, 4);
  const people = full ? 1.25 * Math.max(day, 0.7) : day;
  const high = 1 / (1 + Math.max(0, p.y - 40) / 40); // the opening flies far above them
  return { talk: a.talk * people * high, prayer: a.prayer * people * high, wind: a.wind };
}
