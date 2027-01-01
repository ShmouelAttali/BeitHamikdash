import type { ActionSound } from '../engine/audio/actions';
import { Box3, Object3D, Vector3, type Camera, type Mesh } from 'three';
import { EYE_HEIGHT } from '../engine/controls';
import type { Experience } from '../engine/experience';
import type { PlayerController } from '../engine/controls';
import type { Interactable, Label } from '../engine/interact';
import { cinema } from '../engine/cinema';
import { beaconModel, hitBox } from './models';
import type { KgGarb } from './kohen-gadol';
import { role as roleInfo, type Role, type RoleInfo } from './roles';
import { Talk, type Answer, type Line } from './talk';
import { haptics, type FeelName } from '../engine/haptics';

/**
 * A scenario is a list of steps. Each step is a small async script that waits
 * for the player to walk somewhere or press E on something:
 *
 *   serve: async (c) => {
 *     await c.go(kiyor, { he: 'לכו אל הכיור', en: 'Walk to the Kiyor' });
 *     await c.press(kiyorMesh, { he: 'רחיצת ידיים ורגליים', en: 'Wash hands and feet' });
 *   }
 *
 * Who does what depends on the role: Kohanim do the service (`serve`), a Levi
 * or a Yisrael has their own script for some steps and watches the rest
 * (`result` makes the change in the world happen in front of them).
 */

export interface Spot {
  x: number;
  z: number;
  /** Floor height there (for the beacon and for "take me there" onto something high). */
  y: number;
  /** Facing when "take me there" puts you here, degrees (0 = north, 90 = west). */
  yaw?: number;
  /** And how far up or down to look, in radians (else straight ahead, or at the thing to use). */
  pitch?: number;
  /** Stand here even when the thing to look at is very near (a narrow ledge, with no room to step back). */
  exact?: boolean;
}

export interface Sub {
  hint: Label | (() => Label);
  /** Where to stand (the beacon is there). */
  where?: Spot | (() => Spot | null);
  /** What to look at from there ("take me there" turns you to face it). */
  look?: Vector3 | (() => Vector3 | null);
  /**
   * What E (or the action button) works on here. Standing at the beacon is
   * enough to use it, without aiming at it: small things are hard to aim at
   * on a phone.
   */
  target?: Object3D | (() => Object3D | null);
  /** Several things can be done here, right and wrong (ctx.choose): whichever you look towards is offered. */
  choices?: Choice[];
}

/** One of the things that can be done at a moment where the player decides (ctx.choose). */
export interface Choice {
  /** What picking it gives (a function: told by how it was done, e.g. where one stands). */
  id: string | (() => string);
  label: Label;
  /** What it is done to. None: it can be done anywhere, when nothing else is looked at. */
  object?: Object3D;
  range?: number;
  /** An invisible box this size around it. */
  hit?: [number, number, number];
  enabled?: () => boolean;
}

export interface StepDef {
  id: string;
  title: Label;
  /** What happened here, in kids' words. */
  about: Label;
  source: Label;
  serve?: (c: Ctx) => Promise<void>;
  levi?: (c: Ctx) => Promise<void>;
  yisrael?: (c: Ctx) => Promise<void>;
  /** The change in the world when this step is done (run when skipping or watching too). Must be safe to run twice. */
  result?: () => void;
  /** Where a Levi or Yisrael stands to watch this step. */
  watch?: Spot;
  /** What a watcher is told (if different from `about`). */
  watchText?: Label;
  /** Tools (src/engine/tools) used in this step. Outside it they stay on their stands. */
  tools?: string[];
  /** What the Kohen wears in this step, if not the role's own garments (the Kohen Gadol on Yom Kippur). */
  garments?: Label;
  /** The garments the Kohen Gadol has on when this step begins (default: the golden ones); see Ctx.wear. */
  garb?: KgGarb;
  /** He wears plain white clothes, not the garments of the avodah. */
  plain?: boolean;
}

/** What a run is called on the step card and the "done" card (the scenario being played). */
export interface RunInfo {
  /** The scenario being played (src/scenario/scenarios.ts). */
  quest?: string;
  icon: string;
  title: Label;
  done: Label;
  doneSub?: Label;
}

export interface RunOptions {
  /** Play only these steps (indexes), in this order; the ones before each are taken as done. */
  only?: number[];
  /** Steps of the whole run that were played already (a run picked up where it was left): the counter counts them too. */
  before?: number;
  /** The tool the player took to start this run (it is in their hands already). */
  joined?: string;
  /**
   * The world before the run: these steps' results (indexes), instead of every step before
   * the first one (another quest's world, e.g. the afternoon after the morning service).
   */
  prior?: number[];
  info?: RunInfo;
  /** A contest (src/contest): nothing shows the way, and steps can't be skipped. */
  contest?: boolean;
}

export class Skip extends Error {}

export interface ScenarioState {
  role: RoleInfo;
  index: number;
  total: number;
  /** Where this run is: step `pos` of `count` (a quest may play only some of the steps). */
  pos: number;
  count: number;
  run: RunInfo | null;
  step: StepDef;
  /** What the Kohen Gadol wears now. */
  garb: KgGarb;
  sub: Sub | null;
  /** A step played inside this one (a korban someone brought, chosen at the korbanot): the card shows it. */
  part?: StepDef | null;
  /** Waiting for the player to press "Next" (they're watching). */
  watching: boolean;
  finished: boolean;
  /** Played as a contest: no step card, no Skip, no Take me there. */
  contest?: boolean;
}

interface Waiter {
  test: () => boolean;
  resolve: () => void;
  reject: (e: unknown) => void;
}

export interface Zones {
  /** Is (x, z) a place this role may not stand during the scenario? Returns why. */
  forbidden: (role: Role, x: number, z: number) => Label | null;
}

export class ScenarioRunner {
  state: ScenarioState | null = null;
  onChange?: (s: ScenarioState | null) => void;
  /** Short messages for the banner. */
  onSay?: (text: Label, kind: 'done' | 'note') => void;
  /** A step was played to its end (not skipped). */
  onStepDone?: (step: StepDef, role: Role) => void;
  readonly beacon = beaconModel();
  /** The speech bubble for talking with people. */
  readonly talk = new Talk();
  /** Counts the steps played; a script of a step that is over can't touch the next one. */
  private stepSerial = 0;
  private waiters: Waiter[] = [];
  private cleanup: (() => void)[] = [];
  private runId = 0;
  private nextClicked = false;
  private lastOk: Vector3 | null = null;
  private noteTimer = 0;
  private t = 0;
  private carried: Object3D | null = null;

  constructor(
    readonly life: Experience,
    readonly player: PlayerController,
    readonly camera: Camera,
    readonly steps: StepDef[],
    private zones: Zones,
  ) {
    this.beacon.visible = false;
    life.scene.add(this.beacon);
    // Standing at the step's spot, its action is offered whatever is in the crosshair
    // (small things are hard to aim at on a phone, and the Duchan's music is right by the gate).
    const I = life.interactions as unknown as { update: (c: Camera) => void; set: (it: Interactable | null) => void };
    const update = I.update.bind(life.interactions);
    I.update = (cam) => {
      const near = this.nearAction();
      if (near) I.set(near);
      else update(cam);
    };
    // where the player decides, what he looks towards is offered even when he doesn't aim well:
    // the wrong things as well as the right one
    const other = life.interactions.fallback;
    life.interactions.fallback = () => this.nearChoice() ?? other?.() ?? null;
    addEventListener('keydown', (e) => {
      if (!this.state || e.repeat) return;
      if (e.code === 'KeyN') this.next();
      else if (e.code === 'KeyT') this.goThere();
    });
  }

  get active(): boolean {
    return !!this.state && !this.state.finished;
  }

  /** Start from the first step (or `from`) as `role`; or play only some steps (`o.only`). */
  async start(role: Role, from = 0, o: RunOptions = {}): Promise<void> {
    this.stop();
    const id = ++this.runId;
    const info = roleInfo(role);
    const order = o.only ?? this.steps.map((_, i) => i).slice(from);
    // the world as it is once a step is over: run its result (in order) unless it has run already
    const resulted = new Set<number>();
    const upTo = (i: number) => {
      for (let j = 0; j < i; j++) {
        if (resulted.has(j)) continue;
        resulted.add(j);
        this.steps[j].result?.();
      }
    };
    if (o.prior) {
      for (const j of o.prior) this.steps[j]?.result?.();
      this.steps.forEach((_, j) => resulted.add(j));
    }
    for (let k = 0; k < order.length; k++) {
      if (id !== this.runId) return;
      const i = order[k];
      upTo(i);
      const step = this.steps[i];
      this.state = { role: info, index: i, total: this.steps.length, pos: k + (o.before ?? 0), count: order.length + (o.before ?? 0), run: o.info ?? null, step, garb: step.garb ?? 'gold', sub: null, watching: false, finished: false, contest: o.contest };
      this.emit();
      const script = info.serves ? step.serve : role === 'levi' ? step.levi : step.yisrael;
      let played = false;
      try {
        const ctx = this.runCtx(id, k === 0 ? o.joined ?? null : null, ++this.stepSerial);
        if (script) await script(ctx);
        else await this.watch(step, ctx);
        played = true;
      } catch (e) {
        if (!(e instanceof Skip)) console.error(e);
      }
      // a run that was stopped (or replaced by a new one) has been cleaned up already:
      // it must not touch the new run's spots, interactions or held things
      if (id !== this.runId) return;
      this.endStep();
      resulted.add(i);
      step.result?.();
      if (played) this.onStepDone?.(step, role);
    }
    if (id !== this.runId) return;
    this.state = { ...this.state!, sub: null, watching: false, finished: true };
    this.life.audio.play('complete', 0.5); // a happy sound: the whole task is done
    this.beacon.visible = false;
    this.emit();
  }

  /** Index of the step with this id (-1 if none). */
  indexOf(stepId: string): number {
    return this.steps.findIndex((s) => s.id === stepId);
  }

  /** Leave the scenario. */
  stop(): void {
    this.runId++;
    this.fail();
    this.endStep();
    this.state = null;
    this.beacon.visible = false;
    this.emit();
  }

  /** Skip the current step (or go on, when watching). */
  next(): void {
    if (!this.state || this.state.finished || this.state.contest) return;
    if (this.state.watching) this.nextClicked = true;
    else {
      this.fail();
      this.talk.close();
    }
  }

  /** Put the player where the beacon is, facing what to use there. */
  goThere(): void {
    if (this.state?.contest) return;
    const s = this.where();
    if (!s) return;
    const l = this.state?.sub?.look;
    const look = typeof l === 'function' ? l() : l;
    let x = s.x;
    let z = s.z;
    let yaw = s.yaw ?? 0;
    if (look) {
      if (!s.exact && Math.hypot(look.x - s.x, look.z - s.z) < 1.5) {
        // the spot is the thing itself: stand a little way back, on our side
        const p = this.player.position;
        const dx = p.x - look.x;
        const dz = p.z - look.z;
        const d = Math.hypot(dx, dz);
        x = look.x + (d > 0.3 ? dx / d : 1) * 3;
        z = look.z + (d > 0.3 ? dz / d : 0) * 3;
      }
      yaw = (Math.atan2(-(look.x - x), -(look.z - z)) * 180) / Math.PI;
    }
    this.player.setPose(x, z, yaw, s.y + 0.5);
    if (s.pitch !== undefined) (this.player as unknown as { pitch: number }).pitch = s.pitch;
    else if (look) {
      // and look up or down at it
      const eyeY = this.player.position.y + EYE_HEIGHT;
      (this.player as unknown as { pitch: number }).pitch = Math.max(-0.75, Math.min(0.3, Math.atan2(look.y - eyeY, Math.max(0.5, Math.hypot(look.x - x, look.z - z)))));
    }
    this.lastOk = null;
  }

  /** The step's action, if the player is standing where it is done. */
  private nearAction(): Interactable | null {
    const sub = this.state?.sub;
    if (!sub?.target || this.state?.watching) return null;
    const target = typeof sub.target === 'function' ? sub.target() : sub.target;
    if (!target) return null;
    const p = this.player.position;
    const w = this.where();
    const l = typeof sub.look === 'function' ? sub.look() : sub.look;
    const atSpot = !!w && Math.hypot(w.x - p.x, w.z - p.z) < 4.5 && Math.abs(w.y - p.y) < 4;
    const close = !!l && this.life.eye.distanceTo(l) < 6;
    if (!atSpot && !close) return null;
    const items = (this.life.interactions as unknown as { items: Map<Object3D, Interactable[]> }).items;
    for (let o: Object3D | null = target; o; o = o.parent) {
      const it = items.get(o)?.find((x) => x.enabled?.() ?? true);
      if (it) return it;
    }
    return null;
  }

  private nearChoice(): Interactable | null {
    const all = this.active ? this.state?.sub?.choices : null;
    if (!all) return null;
    const items = (this.life.interactions as unknown as { items: Map<Object3D, Interactable[]> }).items;
    const eye = this.life.eye;
    let best: Interactable | null = null;
    let least = 0.6; // radians off the middle of the view
    for (const o of all) {
      if (!o.object || !(o.enabled?.() ?? true)) continue;
      const to = new Box3().setFromObject(o.object).getCenter(new Vector3()).sub(eye);
      if (to.length() > (o.range ?? 8)) continue;
      const a = to.angleTo(this.life.gaze);
      const it = a < least && items.get(o.object)?.find((x) => x.label === o.label);
      if (it) [best, least] = [it, a];
    }
    return best ?? this.anywhere;
  }
  /** The choice that can be made anywhere, while it can. */
  private get anywhere(): Interactable | null {
    return this.free && (this.free.enabled?.() ?? true) ? this.free : null;
  }
  private free: Interactable | null = null;

  /** Is this what the step asks the player to use right now? */
  asksFor(object: Object3D): boolean {
    const t = this.active ? this.state?.sub?.target : null;
    return !!t && (typeof t === 'function' ? t() : t) === object;
  }

  where(): Spot | null {
    const w = this.state?.sub?.where;
    if (!w) return null;
    return typeof w === 'function' ? w() : w;
  }

  private emit(): void {
    this.onChange?.(this.state);
  }

  /** Wait for a talk, but let "Skip" end the wait like any other. */
  private async talked<T>(p: Promise<T>): Promise<T> {
    let over = false;
    void p.then(() => (over = true));
    await this.ctx.until(() => over);
    return p;
  }

  private fail(): void {
    const w = this.waiters;
    this.waiters = [];
    for (const x of w) x.reject(new Skip());
  }

  private endStep(): void {
    this.stepSerial++;
    this.talk.close();
    if (this.state?.part) this.state.part = null;
    for (const f of this.cleanup.splice(0)) f();
    this.drop();
  }

  /**
   * The ctx a run's scripts get. Once that run is stopped or replaced, every call
   * throws Skip, so a script still finishing an animation can't change the new run.
   */
  private runCtx(id: number, joined: string | null, serial = this.stepSerial): Ctx {
    const c = this.ctx;
    const live = () => id === this.runId && serial === this.stepSerial;
    const alive = () => {
      if (!live()) throw new Skip();
    };
    // a wait that ends after its step was skipped must not go on into the next step
    const later = <T>(f: () => Promise<T>) => (!live() ? Promise.reject(new Skip()) : f().then((v) => (alive(), v)));
    return {
      sub: (s) => (alive(), c.sub(s)),
      until: (test) => later(() => c.until(test)),
      sleep: (ms) => later(() => c.sleep(ms)),
      go: (where, hint, r) => later(() => c.go(where, hint, r)),
      press: (object, action, hint, o) => later(() => c.press(object, action, hint, o)),
      choose: (choices, o) => later(() => c.choose(choices, o)),
      spot: (x, y, z, size) => (alive(), c.spot(x, y, z, size)),
      carry: (model, hold) => (alive(), c.carry(model, hold)),
      drop: () => live() && c.drop(),
      say: (text, kind) => live() && c.say(text, kind),
      role: () => c.role(),
      chime: (v, s, felt) => live() && c.chime(v, s, felt),
      feel: (f) => live() && c.feel(f),
      onEnd: (f) => (alive(), c.onEnd(f)),
      talk: (lines) => later(() => c.talk(lines)),
      ask: (line, answers) => later(() => c.ask(line, answers)),
      part: (step) => (alive(), c.part(step)),
      wear: (g) => (alive(), c.wear(g)),
      joined,
    };
  }

  private async watch(step: StepDef, ctx: Ctx): Promise<void> {
    ctx.sub({ hint: step.watchText ?? step.about, where: step.watch });
    this.state!.watching = true;
    this.nextClicked = false;
    this.emit();
    // the change happens in front of them, a moment after the step begins
    await ctx.sleep(1500);
    step.result?.();
    await ctx.until(() => this.nextClicked);
  }

  /** Every frame: waiters, the beacon, and where this role may go. */
  update(dt: number): void {
    this.t += dt;
    for (const w of [...this.waiters]) {
      if (w.test()) {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        w.resolve();
      }
    }
    const s = this.active ? this.where() : null;
    const p = this.player.position;
    this.beacon.visible = !!s && !cinema.active && Math.hypot(s.x - p.x, s.z - p.z) > 2.5;
    if (s) {
      this.beacon.position.set(s.x, s.y, s.z);
      const arrow = this.beacon.getObjectByName('arrow')!;
      arrow.position.y = 3.4 + Math.sin(this.t * 3) * 0.35;
      arrow.rotation.y += dt * 1.5;
    }
    this.checkZone(dt);
  }

  private checkZone(dt: number): void {
    this.noteTimer -= dt;
    if (!this.state || this.player.autoWalking) return;
    const p = this.player.position;
    const why = this.zones.forbidden(this.state.role.id, p.x, p.z);
    if (!why) {
      if (!this.lastOk) this.lastOk = p.clone();
      else this.lastOk.copy(p);
      return;
    }
    const back = this.lastOk;
    const look = new Vector3();
    this.camera.getWorldDirection(look);
    const yaw = (Math.atan2(-look.x, -look.z) * 180) / Math.PI;
    // (a place that was allowed and no longer is can't be gone back to: that would throw you there again and again)
    if (back && !this.zones.forbidden(this.state.role.id, back.x, back.z)) this.player.setPose(back.x, back.z, yaw + 180, back.y);
    else this.player.goHome();
    if (this.noteTimer <= 0) {
      this.noteTimer = 4;
      this.onSay?.(why, 'note');
    }
  }

  // ---------- what step scripts can do ----------

  readonly ctx: Ctx = {
    sub: (s) => {
      if (!this.state) throw new Skip();
      this.state.sub = s;
      this.emit();
    },
    until: (test) =>
      new Promise<void>((resolve, reject) => {
        if (!this.state) return reject(new Skip());
        this.waiters.push({ test, resolve, reject });
      }),
    sleep: (ms) => {
      const end = this.t + ms / 1000;
      return this.ctx.until(() => this.t >= end);
    },
    go: async (where, hint, r = 3) => {
      this.ctx.sub({ hint, where });
      const s = typeof where === 'function' ? where : () => where;
      await this.ctx.until(() => {
        const w = s();
        const p = this.player.position;
        return !!w && Math.hypot(w.x - p.x, w.z - p.z) < r && Math.abs(w.y - p.y) < 3;
      });
    },
    press: (object, action, hint, o = {}) =>
      new Promise<void>((resolve, reject) => {
        object.updateMatrixWorld(true);
        const box = new Box3().setFromObject(object);
        const look = o.look?.clone() ?? box.getCenter(new Vector3());
        const where = o.where ?? { x: look.x, z: look.z, y: box.min.y };
        this.ctx.sub({ hint, where, look, target: object });
        if (o.hit) {
          // a bigger invisible box around small things, so they are easy to aim at
          const hb = hitBox(...o.hit);
          object.worldToLocal(hb.position.copy(look));
          object.add(hb);
          this.cleanup.push(() => hb.removeFromParent());
        }
        let done = false;
        const it: Interactable = this.life.interactions.register({
          object,
          label: action,
          range: o.range ?? 8,
          enabled: () => !done && (o.enabled?.() ?? true),
          use: () => {
            done = true;
            resolve();
          },
        });
        const off = () => this.life.interactions.unregister(object, it);
        this.cleanup.push(off);
        // resolve() above, reject on skip: either way the interaction goes away
        this.waiters.push({ test: () => done, resolve: off, reject: (e) => (off(), reject(e)) });
      }),
    choose: (choices, o = {}) =>
      new Promise<string>((resolve, reject) => {
        let picked: string | null = null;
        const undo: (() => void)[] = [];
        for (const ch of choices) {
          const it: Interactable = {
            object: ch.object ?? this.life.scene,
            label: ch.label,
            range: ch.range ?? 8,
            enabled: () => picked === null && (ch.enabled?.() ?? true),
            use: () => (picked = typeof ch.id === 'function' ? ch.id() : ch.id),
          };
          if (!ch.object) {
            this.free = it;
            undo.push(() => (this.free = null));
            continue;
          }
          const object = ch.object;
          if (ch.hit) {
            const hb = hitBox(...ch.hit);
            object.updateMatrixWorld(true);
            object.worldToLocal(hb.position.copy(new Box3().setFromObject(object).getCenter(new Vector3())));
            object.add(hb);
            undo.push(() => hb.removeFromParent());
          }
          this.life.interactions.register(it);
          undo.push(() => this.life.interactions.unregister(object, it));
        }
        this.ctx.sub({ hint: o.hint ?? { he: '', en: '' }, where: o.where, choices });
        const off = () => {
          for (const f of undo.splice(0)) f();
        };
        this.cleanup.push(off);
        this.waiters.push({ test: () => (picked ??= o.also?.() ?? null) !== null, resolve: () => (off(), resolve(picked!)), reject: (e) => (off(), reject(e)) });
      }),
    spot: (x, y, z, size = [2, 3, 2]) => {
      const m = hitBox(size[0], size[1], size[2]);
      m.position.set(x, y + size[1] / 2, z);
      this.life.scene.add(m);
      m.updateMatrixWorld(true);
      this.cleanup.push(() => m.removeFromParent());
      return m;
    },
    carry: (model, hold) => {
      this.life.tools.putBack();
      this.drop();
      model.position.copy(hold?.position ?? new Vector3(0.3, -0.5, -0.9));
      model.rotation.set(...(hold?.rotation ?? [0, 0, 0]));
      this.life.tools.hands.add(model);
      this.carried = model;
    },
    drop: () => this.drop(),
    say: (text, kind = 'note') => this.onSay?.(text, kind),
    role: () => this.state?.role.id ?? 'kohen',
    chime: (v = 0.3, s: Exclude<ActionSound, 'dove' | 'dove2'> = 'step', felt = true) => {
      this.life.audio.play(s, v);
      // blood is felt as it is thrown (feel), not as it lands
      if (felt && s !== 'step' && s !== 'complete' && s !== 'blood') haptics.play(s);
    },
    feel: (f) => haptics.play(f),
    onEnd: (f) => {
      this.cleanup.push(f);
    },
    talk: (lines) => this.talked(this.talk.lines(Array.isArray(lines) ? lines : [lines])),
    ask: (line, answers) => this.talked(this.talk.ask(line, answers)),
    part: (step) => {
      if (!this.state) throw new Skip();
      this.state.part = step;
      this.emit();
    },
    wear: (garb) => {
      if (this.state) this.state.garb = garb;
    },
    joined: null,
  };

  private drop(): void {
    this.carried?.removeFromParent();
    this.carried = null;
  }
}

export interface Ctx {
  /** Show what to do now (and where). */
  sub(s: Sub): void;
  /** Wait until test() is true (checked every frame). */
  until(test: () => boolean): Promise<void>;
  sleep(ms: number): Promise<void>;
  /** Wait for the player to walk to a spot. */
  go(where: Spot | (() => Spot | null), hint: Label, radius?: number): Promise<void>;
  /** Wait for the player to look at `object` and press E. */
  press(
    object: Object3D,
    action: Label,
    hint: Label,
    o?: {
      where?: Spot | (() => Spot | null);
      range?: number;
      enabled?: () => boolean;
      /** Add an invisible box this size around it (easier to aim at small things). */
      hit?: [number, number, number];
      /** The point to face (default: the middle of the object). */
      look?: Vector3;
    },
  ): Promise<void>;
  /**
   * The player decides: all of `choices` can be done, and the id of the one picked comes back.
   * `also` is asked every frame, and what it gives (if not null) is taken as the pick.
   */
  choose(choices: Choice[], o?: { where?: Spot; hint?: Label | (() => Label); also?: () => string | null }): Promise<string>;
  /** An invisible box to press E on (removed at the end of the step). */
  spot(x: number, y: number, z: number, size?: [number, number, number]): Mesh;
  /** Hold a model in the hands until the end of the step (or drop()). */
  carry(model: Object3D, hold?: { position?: Vector3; rotation?: [number, number, number] }): void;
  drop(): void;
  say(text: Label, kind?: 'done' | 'note'): void;
  role(): Role;
  /** A short sound for what was just done (default: a light "tok-tok" for a step done). */
  /** `felt`: false when it was not done by the player's own hands (haptics.ts). */
  chime(volume?: number, sound?: ActionSound, felt?: boolean): void;
  /** The player's hands feel something, without a sound. */
  feel(what: FeelName): void;
  /** Run `f` when this step ends (finished or skipped), e.g. to send helpers away. */
  onEnd(f: () => void): void;
  /** Someone says a line (or a few), in a speech bubble, read aloud. */
  talk(lines: Line | Line[]): Promise<void>;
  /** Someone asks; resolves with the answer chosen. */
  ask<T extends string>(line: Line, answers: Answer<T>[]): Promise<T>;
  /** Play `step` inside this one (the card shows it), or null when it is over. */
  part(step: StepDef | null): void;
  /** The Kohen Gadol has put on other garments (his own body shows them). */
  wear(garb: KgGarb): void;
  /** The tool the player took that started this step (from free play), so the script can skip what led up to it. */
  readonly joined: string | null;
}
