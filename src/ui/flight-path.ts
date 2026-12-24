import { MathUtils, Vector3 } from 'three';

/** A place on the flight: [time (s), camera position, the point it looks at]. */
export type FlightKey = [number, [number, number, number], [number, number, number]];

/**
 * A smooth camera path through timed keys. The position and the direction of the look are each a
 * cubic spline over TIME, so neither the speed nor the turning ever jumps at a key, however
 * unevenly the keys are spaced. The look is kept as angles, not as a point: gliding between a far
 * point and a near one would whip the view round.
 * It starts from rest (in its turning) and arrives at `last` with the velocity `next` - `last` over
 * `step`, so it runs on into whatever moves the camera afterwards.
 */
export class FlightPath {
  private readonly times: number[];
  private readonly channels: { v: number[]; m: number[] }[];
  private readonly out = [0, 0, 0, 0, 0, 0];

  constructor(keys: FlightKey[], next: { pos: Vector3; look: Vector3; step: number }) {
    this.times = keys.map((k) => k[0]);
    const rows: number[][] = [];
    for (const [, p, l] of keys) rows.push(toRow(p, l, rows[rows.length - 1]));
    const last = rows[rows.length - 1];
    const after = toRow(next.pos.toArray(), next.look.toArray(), last);
    this.channels = last.map((_, c) => {
      const v = rows.map((r) => r[c]);
      const start = c < 3 ? (v[1] - v[0]) / (this.times[1] - this.times[0]) : 0;
      return { v, m: slopes(this.times, v, start, (after[c] - last[c]) / next.step) };
    });
  }

  /** The camera at time t (held at the ends). */
  at(t: number, pos: Vector3, look: Vector3): void {
    const T = this.times;
    const tc = MathUtils.clamp(t, T[0], T[T.length - 1]);
    let i = 0;
    while (i < T.length - 2 && tc > T[i + 1]) i++;
    const h = T[i + 1] - T[i];
    const f = (tc - T[i]) / h;
    const f2 = f * f;
    const f3 = f2 * f;
    this.channels.forEach(({ v, m }, c) => {
      this.out[c] =
        (2 * f3 - 3 * f2 + 1) * v[i] + (f3 - 2 * f2 + f) * h * m[i] + (3 * f2 - 2 * f3) * v[i + 1] + (f3 - f2) * h * m[i + 1];
    });
    const [x, y, z, yaw, pitch, logDist] = this.out;
    const d = Math.exp(logDist);
    pos.set(x, y, z);
    look.set(x + Math.cos(pitch) * Math.cos(yaw) * d, y + Math.sin(pitch) * d, z + Math.cos(pitch) * Math.sin(yaw) * d);
  }
}

/** x, y, z, yaw, pitch and the log of the distance looked at; the yaw goes the short way from the row before. */
function toRow(p: number[], l: number[], before?: number[]): number[] {
  const [dx, dy, dz] = [l[0] - p[0], l[1] - p[1], l[2] - p[2]];
  let yaw = Math.atan2(dz, dx);
  if (before) yaw += Math.round((before[3] - yaw) / (Math.PI * 2)) * Math.PI * 2;
  return [...p, yaw, Math.atan2(dy, Math.hypot(dx, dz)), Math.log(Math.hypot(dx, dy, dz))];
}

/** The slope at each key that makes the acceleration continuous too (a clamped cubic spline). */
function slopes(t: number[], v: number[], first: number, last: number): number[] {
  const n = t.length;
  const m = new Array<number>(n).fill(0);
  const c = new Array<number>(n).fill(0);
  m[0] = first;
  m[n - 1] = last;
  for (let i = 1; i < n - 1; i++) {
    const a = 1 / (t[i] - t[i - 1]);
    const b = 1 / (t[i + 1] - t[i]);
    const r = 3 * ((v[i] - v[i - 1]) * a * a + (v[i + 1] - v[i]) * b * b) - (i === n - 2 ? b * last : 0);
    const w = 2 * (a + b) - a * c[i - 1];
    c[i] = i === n - 2 ? 0 : b / w;
    m[i] = (r - a * m[i - 1]) / w;
  }
  for (let i = n - 3; i > 0; i--) m[i] -= c[i] * m[i + 1];
  return m;
}
