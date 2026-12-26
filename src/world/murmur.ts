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
  harHaBayit: { talk: 0.5, prayer: 0.12 },
  cheil: { talk: 0.6, prayer: 0.25 },
  ezratNashim: { talk: 1, prayer: 0.6 },
  ezratYisrael: { talk: 0.35, prayer: 1 },
  ezratKohanim: { talk: 0.25, prayer: 0.8 },
  azara: { talk: 0.15, prayer: 0.45 },
  ulam: { talk: 0.05, prayer: 0.25 },
  cell: { talk: 0, prayer: 0.1 },
  heichal: { talk: 0, prayer: 0.1 },
  kodeshHaKodashim: { talk: 0, prayer: 0 },
};

/** How far the talk of one man is heard as a murmur (amot), and how many right by you make its full level. */
const NEAR = 14;
const MANY = 5;

/** How many people are by the player, the nearer the more: 0 = nobody within earshot. */
export function peopleNear(p: { x: number; y: number; z: number }, crowds: Iterable<{ places: readonly { x: number; y: number; z: number }[]; group: { visible: boolean } }>, men: Iterable<{ root: { visible: boolean; parent: unknown; position: { x: number; y: number; z: number } } }>): number {
  let n = 0;
  const add = (q: { x: number; y: number; z: number }) => {
    if (Math.abs(q.y - p.y) > 6) return;
    n += Math.max(0, 1 - Math.hypot(q.x - p.x, q.z - p.z) / NEAR);
  };
  for (const c of crowds) if (c.group.visible) c.places.forEach(add);
  for (const m of men) if (m.root.visible && m.root.parent) add(m.root.position);
  return n;
}

/**
 * @param near how many people are by the player (peopleNear): with nobody there, nothing is heard
 * @param sun the sun's elevation in degrees: before dawn the people have not come yet
 * @param full the courts full, as on Yom Kippur: then even at night (Yoma 1:8)
 */
export function murmurAt(L: Layout, p: { x: number; y: number; z: number }, near: number, sun: number, full: boolean): Murmur {
  const a = BY_AREA[areaAt(L, p.x, p.z)];
  const day = MathUtils.smoothstep(sun, -8, 4);
  const people = full ? 1.25 * Math.max(day, 0.7) : day;
  const high = 1 / (1 + Math.max(0, p.y - 40) / 40); // the opening flies far above them
  const by = Math.min(1, near / MANY);
  return { talk: a.talk * people * high * by, prayer: a.prayer * people * high * by };
}
