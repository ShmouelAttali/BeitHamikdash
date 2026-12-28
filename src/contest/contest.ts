import { cinema } from '../engine/cinema';
import type { Experience } from '../engine/experience';
import type { Label } from '../engine/interact';
import { isTouchDevice } from '../engine/quality';
import { headsetBrowser } from '../engine/xr';
import type { Choice, Ctx, ScenarioRunner, Spot } from '../scenario/runner';
import type { Line } from '../scenario/talk';
import { totalPoints, type CheckResult, type StepResult } from './score';

/**
 * "Kohanim Zerizim": the avodah as a contest (docs/plan-kohanim-zrizim.md). Nothing shows the way:
 * the player decides, and what he does is his answer. A wrong thing is not done in the world; he is
 * told why, with its source, and tries again. After two misses he is shown, and goes on.
 *
 * This keeps the clock, counts the misses and writes down what was done and when. The steps are in
 * course.ts, the sums in score.ts, what is seen in contest-ui.ts.
 */

const L = (he: string, en: string): Label => ({ he, en });

/** Which kind of device: walking and looking take longer on some. */
export type Device = 'desktop' | 'touch' | 'xr';
export const device = (): Device => (headsetBrowser ? 'xr' : isTouchDevice() ? 'touch' : 'desktop');

/** Something said about the avodah, and where it is from. */
export interface Told {
  text: Label;
  source: Label;
}

/** One thing the player has to get right. */
export interface Check {
  id: string;
  points: number;
  /** What can be done now, right and wrong. */
  choices: Choice[];
  /** The id of the right one, or of any that is right. */
  right: string | string[];
  /** Done as often as one likes, and neither right nor wrong (yet). */
  does?: Record<string, () => Promise<unknown> | void>;
  /** Why each of the others is wrong. */
  wrong: Record<string, Told>;
  /** A vessel of another avodah was reached for (its tool's id): the wrong it counts as. */
  tools?: Record<string, string>;
  hint: Label;
  /** After two misses: what to do, and where. */
  show: { text: Label; where: Spot };
}

export interface Mistake extends Told {
  step: string;
}

/** What was done and when, in seconds on the clock from the start. */
export interface Entry {
  t: number;
  step: string;
  check?: string;
  what: string;
}

/** Where one may not run: on the kevesh. */
export type OnKevesh = (x: number, y: number, z: number) => boolean;

/** Faster than this is running (amot a second; a walk is 4). */
const RUNNING = 5.5;
/** Running for less than this (seconds) is let pass: one slows down at the foot of the kevesh. */
const GRACE = 0.35;

const WHO = L('אלעזר, כהן ותיק מבית האב', 'Elazar, an older Kohen of your beit av');
const RUN_NOTE = L('על הכבש עולים ויורדים בנחת, בלי לרוץ', 'On the kevesh one goes up and down calmly, without running');

export class Contest {
  /** The steps done, and the one being done (the last). */
  results: StepResult[] = [];
  mistakes: Mistake[] = [];
  log: Entry[] = [];
  /** What the step is for: said to the player, but not how. */
  goal: Label | null = null;
  /** What the player was shown to do, after two misses. */
  shown: Label | null = null;
  /** Something changed that is seen (contest-ui.ts). */
  onChange?: () => void;
  onNote?: (text: Label, kind: 'done' | 'note') => void;

  private on = false;
  private check: Check | null = null;
  private outside: string | null = null;
  /** Things that play by themselves now: the clock waits for them. */
  private holds = 0;
  private last: { x: number; z: number } | null = null;
  private fast = 0;
  private ranHere = false;

  constructor(
    private life: Experience,
    private runner: ScenarioRunner,
    private onKevesh: OnKevesh,
  ) {}

  get active(): boolean {
    return this.on;
  }
  get seconds(): number {
    return this.results.reduce((a, r) => a + r.seconds, 0);
  }
  /** The clock stands: someone talks, or something plays by itself. */
  get waiting(): boolean {
    return this.holds > 0 || this.runner.talk.open || cinema.active;
  }
  private get now(): StepResult | undefined {
    return this.results[this.results.length - 1];
  }

  begin(): void {
    this.results = [];
    this.mistakes = [];
    this.log = [];
    this.on = true;
    this.runner.player.onFoot = true;
    this.clear();
  }

  end(): void {
    if (!this.on) return;
    this.on = false;
    this.runner.player.onFoot = false;
    this.clear();
    this.life.standStill(false);
  }

  private clear(): void {
    this.check = this.outside = this.shown = this.last = null;
    this.holds = this.fast = 0;
    this.ranHere = false;
    this.onChange?.();
  }

  /** A step begins. */
  step(id: string, par: Record<Device, number>, goal: Label): void {
    // (anything a step before it held was let go when it ended)
    this.holds = 0;
    this.goal = goal;
    this.results.push({ id, checks: [], seconds: 0, par: par[device()], runs: 0 });
    this.write('begin');
    this.onChange?.();
  }

  /** Another thing to do in the same step. */
  setGoal(goal: Label): void {
    this.goal = goal;
    this.onChange?.();
  }

  /** The player decides: ends when the right thing was picked, and gives it back. `done`: what he has picked already. */
  async decide(c: Ctx, check: Check, done?: string): Promise<string> {
    const rights = [check.right].flat();
    const may = [...rights, ...Object.keys(check.does ?? {})];
    let first = done;
    let picked = '';
    const r: CheckResult = { id: check.id, points: check.points, misses: 0 };
    const step = this.now!;
    this.check = check;
    this.outside = null;
    for (;;) {
      const lost = r.misses >= 2;
      const only = lost ? check.choices.filter((x) => typeof x.id === 'function' || may.includes(x.id)) : check.choices;
      const pick = first ?? await c.choose(only, {
        where: lost ? check.show.where : undefined,
        also: () => {
          const o = this.outside;
          this.outside = null;
          return o;
        },
      });
      first = undefined;
      picked = pick;
      if (rights.includes(pick)) break;
      this.write(pick);
      if (check.does?.[pick]) {
        await this.off(Promise.resolve(check.does[pick]()));
        continue;
      }
      if (pick === 'hint') {
        if (lost) continue; // (it is on the screen)
        r.misses++;
        await this.tell(c, { who: WHO, icon: '💬', text: r.misses < 2 ? check.hint : check.show.text });
      } else {
        const why = check.wrong[pick];
        if (!why) continue;
        if (!lost) {
          r.misses++;
          this.mistakes.push({ ...why, step: step.id });
          c.feel('door');
        }
        await this.tell(c, { who: WHO, icon: '✋', text: withSource(why) });
        if (!lost && r.misses >= 2) await this.tell(c, { who: WHO, icon: '💬', text: check.show.text });
      }
      if (r.misses >= 2) this.shown = check.show.text;
      this.onChange?.();
    }
    this.write(picked);
    this.check = this.shown = null;
    step.checks.push(r);
    this.onChange?.();
    return picked;
  }

  /** Something plays by itself: the clock waits till it is over. */
  async off<T>(p: Promise<T>): Promise<T> {
    this.holds++;
    try {
      return await p;
    } finally {
      this.holds = Math.max(0, this.holds - 1);
    }
  }

  /** Said to the player, who stands and listens; the clock waits. */
  async tell(c: Ctx, line: Line): Promise<void> {
    this.life.standStill(true);
    try {
      await c.talk(line);
    } finally {
      this.life.standStill(false);
    }
  }

  /** The player asks for a hint: it counts as a miss. */
  ask(): void {
    if (this.on && this.check && !this.waiting && this.runner.active) this.outside = 'hint';
  }

  /** The player reaches for a tool of another avodah. It is never taken; it may be a mistake. */
  reached(tool: string): void {
    const id = this.on && !this.waiting ? this.check?.tools?.[tool] : undefined;
    if (id) this.outside = id;
  }

  private write(what: string): void {
    this.log.push({ t: Math.round(this.seconds * 10) / 10, step: this.now?.id ?? '', check: this.check?.id, what });
  }

  update(dt: number): void {
    const step = this.now;
    if (!this.on || !step) return;
    if (this.waiting || !this.runner.active) {
      this.last = null;
      return;
    }
    // (after a hidden tab, one frame may be very long)
    dt = Math.min(dt, 0.25);
    step.seconds += dt;

    const p = this.runner.player.position;
    const here = this.onKevesh(p.x, p.y, p.z);
    if (here && this.last && dt > 0) {
      const v = Math.hypot(p.x - this.last.x, p.z - this.last.z) / dt;
      this.fast = v > RUNNING ? this.fast + dt : 0;
      if (this.fast > GRACE && !this.ranHere) {
        // once each time up or down
        this.ranHere = true;
        step.runs++;
        this.write('ran');
        this.onNote?.(RUN_NOTE, 'note');
        this.onChange?.();
      }
    }
    if (!here) {
      this.fast = 0;
      this.ranHere = false;
    }
    this.last = { x: p.x, z: p.z };
  }

  get points() {
    return totalPoints(this.results);
  }
}

const withSource = (w: Told): Label => {
  const put = (k: 'he' | 'en') => `${w.text[k]}<br><small>📜 ${w.source[k]}</small>`;
  return { he: put('he'), en: put('en') };
};
