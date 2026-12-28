/**
 * The score of "Kohanim Zerizim": points for doing it right, and a few for doing it quickly.
 * No game, no page and no clock in here, so the same sums can run where results are gathered
 * from many players (docs/plan-kohanim-zrizim.md).
 */

/** Most points a step gives for speed, and only when nothing in it went wrong. */
export const SPEED_MAX = 25;
/** Points lost each time one runs on the kevesh, up or down. */
export const RUN_COST = 10;

export interface CheckResult {
  id: string;
  /** What it is worth. */
  points: number;
  /** Wrong tries, and hints asked for: each counts the same. */
  misses: number;
}

export interface StepResult {
  id: string;
  checks: CheckResult[];
  /** On the clock: talk and motions that play by themselves are not counted. */
  seconds: number;
  /** Done in this time or less, it gets all the points for speed. */
  par: number;
  /** Times one ran on the kevesh. */
  runs: number;
}

export interface Points {
  accuracy: number;
  speed: number;
  penalty: number;
  total: number;
}

/** All of it at the first try, half at the second (or after a hint), then nothing. */
export const checkPoints = (c: CheckResult): number => (c.misses === 0 ? c.points : c.misses === 1 ? Math.round(c.points / 2) : 0);

export function stepPoints(s: StepResult): Points {
  const accuracy = s.checks.reduce((a, c) => a + checkPoints(c), 0);
  const clean = s.checks.length > 0 && s.checks.every((c) => c.misses === 0);
  // all of it up to par, nothing from twice as long
  const speed = clean ? Math.round(SPEED_MAX * Math.max(0, Math.min(1, 2 - s.seconds / s.par))) : 0;
  const total = Math.max(0, accuracy + speed - s.runs * RUN_COST);
  return { accuracy, speed, penalty: accuracy + speed - total, total };
}

export function totalPoints(steps: StepResult[]): Points {
  const sum: Points = { accuracy: 0, speed: 0, penalty: 0, total: 0 };
  for (const s of steps) {
    const p = stepPoints(s);
    for (const k of ['accuracy', 'speed', 'penalty', 'total'] as const) sum[k] += p[k];
  }
  return sum;
}

/** The most one can get. */
export const maxPoints = (steps: StepResult[]): number => steps.reduce((a, s) => a + SPEED_MAX + s.checks.reduce((b, c) => b + c.points, 0), 0);
