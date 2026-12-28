import type { Material } from 'three';
import type { Builder, Opening } from './builder';

/**
 * A closed stair against a wall: three short flights with a landing at each turn, a wall on every
 * side and no open edge. It climbs 21 amot. ASSUMPTION: the sources tell of places one went up to
 * (the aliyah of Beit HaNitzotz, Middot 1:5; the gezuztra, Middot 2:5) but not how.
 *
 * It is laid out along `a` (from the top landing's end, 0, to the foot, STAIR.length) and `d` (out
 * from the wall it stands against, 0 to STAIR.depth); `at` turns those into the world:
 *   front lane: the first flight (0 to 7) and, 14 amot over it, the third (14 to 21)
 *   lane by the wall: the second flight (7 to 14), going the other way
 */
export const STAIR = { length: 13, depth: 7, rise: 21, laneWidth: 2.75 };

export interface StairPlace {
  /** world position of (a, d) */
  at: (a: number, d: number) => [x: number, z: number];
  /** the floor at its foot, and the underside of its roof */
  y: number;
  roof: number;
  /**
   * The lane by the wall goes on at the top as a way through to the foot's end, with a door there:
   * for a balcony that runs on past the stair on both sides.
   */
  through?: boolean;
}

export function closedStair(b: Builder, place: StairPlace, wall: { mat: Material; tile: number }, tread: { mat: Material; tile: number }): void {
  const { at, y, roof, through = false } = place;
  const rect = (a0: number, a1: number, d0: number, d1: number) => {
    const [x0, z0] = at(a0, d0);
    const [x1, z1] = at(a1, d1);
    return [Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)] as const;
  };
  const box = (m: { mat: Material; tile: number }, a0: number, a1: number, y0: number, y1: number, d0: number, d1: number) => {
    const [x0, x1, z0, z1] = rect(a0, a1, d0, d1);
    b.box(x0, x1, y0, y1, z0, z1, m.mat, m.tile);
  };
  const alongX = at(1, 0)[0] !== at(0, 0)[0];
  /** a wall; `openings[].at` is given in `a` for the front, in `d` for an end */
  const pierced = (a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, openings: Opening[]) => {
    const [x0, x1, z0, z1] = rect(a0, a1, d0, d1);
    const front = a1 - a0 > d1 - d0;
    b.wall(x0, x1, y0, y1, z0, z1, wall.mat, wall.tile, openings.map((o) => {
      const [x, z] = front ? at(o.at, d0) : at(a0, o.at);
      return { ...o, at: front === alongX ? x : z };
    }));
  };

  const FLIGHT = 14; // steps in a flight
  const up = STAIR.rise / 3;
  const end = STAIR.length - 1; // the inner face of the wall at the foot
  const front = STAIR.depth - 1;
  const mid = front / 2;
  const run = 7;
  const s0 = (end - run) / 2;
  const s1 = end - s0;
  const top = y + STAIR.rise;
  const slit = (a: number, from: number): Opening => ({ at: a, width: 0.8, bottom: from + 2, top: from + 5 });

  // the front, with the door at the foot and slits for light on each flight
  pierced(0, STAIR.length, y, y + 9, front, STAIR.depth, [slit((s0 + s1) / 2, y + up / 2), { at: (s1 + end) / 2, width: 2, bottom: y, top: y + 6 }]);
  pierced(0, STAIR.length, y + 9, roof, front, STAIR.depth, [slit(s0 / 2, top), slit((s0 + s1) / 2, y + 2.5 * up), slit((s1 + end) / 2, y + 2 * up)]);
  // the end at the foot
  pierced(end, STAIR.length, y, roof, 0, front, through ? [{ at: STAIR.laneWidth / 2, width: 2, bottom: top, top: top + 6 }] : []);
  // between the lanes
  box(wall, s0, s1, y, roof, mid - 0.25, mid + 0.25);
  if (through) {
    box(tread, s0, end, top - 1, top, 0, mid - 0.25);
    box(wall, s1, end, top - 1, roof, mid - 0.25, mid + 0.25);
  } else box(wall, s0 - 0.4, s0, top, roof, 0, mid); // closes the lane by the wall at the top landing's edge
  // landings (the first is solid to the ground, the others are slabs)
  box(tread, 0, s0, y, y + up, 0, front);
  box(tread, s1, end, y + 2 * up - 1, y + 2 * up, 0, front);
  box(tread, 0, s0, top - 1, top, 0, front);
  const deep = run / FLIGHT;
  for (let i = 0; i < FLIGHT; i++) {
    const h = ((i + 1) * up) / FLIGHT;
    const back = s1 - (i + 1) * deep;
    const forth = s0 + i * deep;
    box(tread, back, back + deep, y, y + h, mid + 0.25, front);
    box(tread, forth, forth + deep, y, y + up + h, 0, mid - 0.25);
    box(tread, back, back + deep, y + 2 * up + h - 1.2, y + 2 * up + h, mid + 0.25, front);
  }
}
