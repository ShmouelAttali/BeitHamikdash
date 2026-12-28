import { cinema } from '../engine/cinema';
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
  /** The whole of it in full sentences, for the end screen: it is read there without the place before one's eyes. */
  learn?: Told;
  /** After two misses: what to do, and where. */
  show: { text: Label; where: Spot };
}

/** What was done and when, in seconds on the clock from the start. */
export interface Entry {
  t: number;
  step: string;
  check?: string;
  what: string;
}

/** The same wrong thing again so soon (ms) is one press too many, not another try. */
const AGAIN = 1500;

const WHO = L('אלעזר, כהן ותיק מבית האב', 'Elazar, an older Kohen of your beit av');

export class Contest {
  /** The steps done, and the one being done (the last). */
  results: StepResult[] = [];
  /** What there is to learn from the misses, each thing once. */
  learned: Told[] = [];
  log: Entry[] = [];
  /** What the step is for: said to the player, but not how. */
  goal: Label | null = null;
  /** The hint he asked for, or what he was shown to do after two misses: it stays on the screen. */
  shown: Label | null = null;
  /** Something changed that is seen (contest-ui.ts). */
  onChange?: () => void;

  private on = false;
  private check: Check | null = null;
  private outside: string | null = null;
  /** Things that play by themselves now: the clock waits for them. */
  private holds = 0;
  /** Things of a step that is over, to be put away a little later. */
  private later: { left: number; f: () => void }[] = [];

  constructor(
    private runner: ScenarioRunner,
  ) {}

  get active(): boolean {
    return this.on;
  }
  get seconds(): number {
    return this.results.reduce((a, r) => a + r.seconds, 0);
  }
  /** The clock stands: something plays by itself. (Not while someone talks: one goes on meanwhile.) */
  get waiting(): boolean {
    return this.holds > 0 || cinema.active;
  }
  private get now(): StepResult | undefined {
    return this.results[this.results.length - 1];
  }

  begin(): void {
    this.results = [];
    this.learned = [];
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
  }

  private clear(): void {
    this.check = this.outside = this.shown = null;
    this.holds = 0;
    for (const x of this.later.splice(0)) x.f();
    this.onChange?.();
  }

  /** A step begins. */
  step(id: string, par: Record<Device, number>, goal: Label): void {
    // (anything a step before it held was let go when it ended)
    this.holds = 0;
    this.goal = goal;
    this.results.push({ id, checks: [], seconds: 0, par: par[device()] });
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
    let last = { pick: '', at: -AGAIN };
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
      const now = performance.now();
      if (!check.does?.[pick]) {
        if (pick === last.pick && now - last.at < AGAIN) continue;
        last = { pick, at: now };
      }
      this.write(pick);
      if (check.does?.[pick]) {
        await this.off(Promise.resolve(check.does[pick]()));
        continue;
      }
      if (pick === 'hint') {
        if (lost) continue; // (it is on the screen)
        r.misses++;
        this.shown = r.misses < 2 ? check.hint : check.show.text;
        this.tell({ who: WHO, icon: '💬', text: this.shown });
      } else {
        const why = check.wrong[pick];
        if (!why) continue;
        if (!lost) {
          r.misses++;
          c.feel('door');
        }
        // (after two misses, what to do is on the screen above and stays there)
        if (r.misses >= 2) this.shown = check.show.text;
        this.tell({ who: WHO, icon: '✋', text: withSource(why) });
      }
      const l = check.learn;
      if (l && !this.learned.some((x) => x.text.he === l.text.he)) this.learned.push(l);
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

  /** Said to the player while he goes on: nothing waits for it, and the next thing said takes its place. */
  tell(line: Line): void {
    this.runner.talk.close();
    void this.runner.talk.say(line);
  }

  /** `f` when this step has been over for `seconds`: what is still before his eyes doesn't vanish as he goes. */
  linger(c: Ctx, f: () => void, seconds = 15): void {
    c.onEnd(() => void (this.on ? this.later.push({ left: seconds, f }) : f()));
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
    for (const x of [...this.later]) {
      if ((x.left -= dt) > 0) continue;
      this.later.splice(this.later.indexOf(x), 1);
      x.f();
    }
    if (this.waiting || !this.runner.active) return;
    // (after a hidden tab, one frame may be very long)
    dt = Math.min(dt, 0.25);
    step.seconds += dt;
  }

  get points() {
    return totalPoints(this.results);
  }
}

const withSource = (w: Told): Label => {
  const put = (k: 'he' | 'en') => `${w.text[k]}<br><small>📜 ${w.source[k]}</small>`;
  return { he: put('he'), en: put('en') };
};
