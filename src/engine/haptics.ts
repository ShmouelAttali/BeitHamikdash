/**
 * What the hands feel: a short rumble in the VR controllers, or a vibration of the phone, when the
 * player does something with their hands: takes a vessel, throws the parts on the fire, blows a trumpet.
 * Only what the player's own hands do is felt, never what others do.
 *
 * Phones can only switch the motor on and off, so there a weaker touch is a shorter one. (iPhones
 * have no vibration for web pages.) ASSUMPTION: how each action feels.
 */
import { isTouchDevice } from './quality';

/** One touch: after `at` ms, for `ms`, as strong as `k` (0–1). */
interface Touch {
  at: number;
  ms: number;
  k: number;
}
interface Feel {
  touches: Touch[];
  /** Felt in both hands (otherwise in the right one, which holds the vessels). */
  both?: boolean;
}

const t = (at: number, ms: number, k: number): Touch => ({ at, ms, k });

const FEELS = {
  take: { touches: [t(0, 40, 0.5)] },
  place: { touches: [t(0, 30, 0.7)] }, // the knock of setting it down
  // something heavy, in both hands
  wood: { touches: [t(0, 60, 0.8), t(110, 40, 0.5)], both: true },
  // a scrape: uneven little touches
  ash: { touches: [t(0, 50, 0.3), t(80, 60, 0.45), t(170, 60, 0.3)] },
  coals: { touches: [t(0, 50, 0.5), t(80, 40, 0.7), t(150, 60, 0.4)] },
  mortar: { touches: [t(0, 60, 0.9)], both: true },
  crunch: { touches: [t(0, 25, 0.6), t(60, 30, 0.5)] },
  pour: { touches: [t(0, 350, 0.15)] },
  salt: { touches: [t(0, 25, 0.25), t(70, 25, 0.25), t(140, 25, 0.25)] },
  splash: { touches: [t(0, 250, 0.35)], both: true },
  whoosh: { touches: [t(0, 90, 0.35)], both: true },
  sizzle: { touches: [t(0, 40, 0.3)] },
  flame: { touches: [t(0, 30, 0.25)] },
  /** Blood thrown from the mizrak: a turn of the wrist. */
  fling: { touches: [t(0, 70, 0.6)] },
  /** Blood sprinkled with the finger. */
  flick: { touches: [t(0, 25, 0.35)] },
  /** A piece leaving the hands, onto the fire. */
  throw: { touches: [t(0, 80, 0.8)], both: true },
  /** The magrefah: the throw, then the crash on the floor. */
  magrefah: { touches: [t(0, 70, 0.6), t(130, 380, 1)], both: true },
  door: { touches: [t(0, 70, 0.4)] },
  gate: { touches: [t(0, 120, 0.7), t(180, 300, 0.35)], both: true },
} satisfies Record<string, Feel>;
export type FeelName = keyof typeof FEELS;

/** A trumpet at the lips, for as long as it sounds. */
const HOLD = 0.45;
const HOLD_EVERY = 80; // ms between two pulses in the controllers: each lasts a little longer than that

type Pad = Gamepad & { hapticActuators?: { pulse?: (k: number, ms: number) => Promise<boolean> }[] };

const KEY = 'haptics';

class Haptics {
  /** The controllers' gamepads, right one first, while in VR (xr.ts); null on a screen. */
  pads: (() => (Gamepad | null)[]) | null = null;
  private timers = new Set<number>();
  private holding = 0;
  private paused = false;
  private on = localStorage.getItem(KEY) !== 'off';

  /** Is there anything here to feel it with? */
  get available(): boolean {
    return !!this.pads || (isTouchDevice() && typeof navigator.vibrate === 'function');
  }

  get enabled(): boolean {
    return this.on;
  }
  set enabled(v: boolean) {
    this.on = v;
    localStorage.setItem(KEY, v ? 'on' : 'off');
    if (!v) this.stop();
  }

  /** The game stands still: nothing is felt, and what was going on stops. */
  setPaused(p: boolean): void {
    this.paused = p;
    if (p) this.stop();
  }

  play(name: FeelName): void {
    if (!this.on || this.paused || !this.available) return;
    const f: Feel = FEELS[name];
    if (this.pads) {
      for (const x of f.touches) this.later(x.at, () => this.pulse(x.k, x.ms, !!f.both));
      return;
    }
    // on, off, on, off...
    const seq: number[] = [];
    let end = 0;
    for (const x of f.touches) {
      const ms = Math.max(12, Math.round(x.ms * x.k));
      if (seq.length) seq.push(Math.max(10, x.at - end));
      seq.push(ms);
      end = x.at + ms;
    }
    navigator.vibrate(seq);
  }

  /** A steady hum until release(). */
  hold(): void {
    this.release();
    if (!this.on || this.paused || !this.available) return;
    if (this.pads) {
      const hum = () => this.pulse(HOLD, HOLD_EVERY + 40, true);
      hum();
      this.holding = window.setInterval(hum, HOLD_EVERY);
    } else {
      this.holding = -1;
      navigator.vibrate(5000); // cut off on release
    }
  }

  release(): void {
    if (!this.holding) return;
    if (this.holding > 0) clearInterval(this.holding);
    else navigator.vibrate(0);
    this.holding = 0;
  }

  private stop(): void {
    this.release();
    this.timers.forEach((x) => clearTimeout(x));
    this.timers.clear();
    if (!this.pads && this.available) navigator.vibrate(0);
  }

  private later(ms: number, f: () => void): void {
    if (!ms) return f();
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      f();
    }, ms);
    this.timers.add(id);
  }

  private pulse(k: number, ms: number, both: boolean): void {
    const pads = (this.pads?.() ?? []).filter((p) => !!p) as Pad[];
    for (const p of both ? pads : pads.slice(0, 1)) {
      // the Quest's browser has pulse(); some others only the newer effect
      const a = p.hapticActuators?.[0];
      if (a?.pulse) void a.pulse(k, ms)?.catch?.(() => {});
      else void p.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k }).catch(() => {});
    }
  }
}

export const haptics = new Haptics();
