import { MathUtils, Vector3 } from 'three';
import { areaAt, type AreaId } from '../world/areas';
import { HEICHAL as H } from '../world/measurements';
import type { Layout } from '../world/temple';
import type { Stage } from './stage';

/**
 * The eyes getting used to the light. Coming in from the sunlit Azara the Heichal is dim, and
 * within a few seconds the gold, the vessels and the Parochet come out of the dark. Going back out
 * through the Ulam, the daylight dazzles: the floor and the sky are nearly white, and settle over
 * the first few seconds in the Azara.
 *
 * Only the exposure of the picture changes, never the lights. The first moment inside is about as
 * dim as the light in there really is (exposure as in the courts), so getting used to it only ever
 * makes things clearer. At night it is as dark outside as in, and nothing changes.
 * ASSUMPTION: how much brighter, and how long it takes (real eyes need many minutes).
 */
const BRIGHTER: Partial<Record<AreaId, number>> = { ulam: 1.2, heichal: 1.9, kodeshHaKodashim: 1.9, cell: 1.9 };
/** Seconds to get about two thirds of the way, to the dark and to the light. */
const TO_DARK = 1.8;
const TO_LIGHT = 2;
/**
 * On the way out the eyes stay used to the dark while still under the Ulam's roof, so the dazzle lasts
 * until the open Azara: for this many seconds (about the walk through it), nearly unchanged. Someone who
 * stops in the Ulam gets used to it after that.
 */
const HOLD = 6;
const HELD = 25;
/** Seconds for the dazzle to come up at the door, so it isn't a flash. */
const DAZZLE = 0.5;
/** A move longer than this (amot) in one frame is a jump or a cut to another shot: used to the light at once. */
const JUMP = 6;

/** `a` on its way to `b`: equal steps of brightness look equal when they multiply, so by the ratio. */
const toward = (a: number, b: number, dt: number, seconds: number) => a * (b / a) ** (1 - Math.exp(-dt / seconds));

let dark = false;
/** The Heichal and the cell before dawn with the great gate shut: hardly anything is seen but by a lamp (the opening of the gates). */
export function inTheDark(on: boolean): void {
  dark = on;
}
/** How much of the light is left then, and seconds to about two thirds of the way there and back. */
const DARK = 0.34;
const DARKENS = 0.9;

export class Eyes {
  private gloom = 1;
  private readonly last = new Vector3(Infinity, 0, 0);
  /** The brightness the eyes are used to, as in BRIGHTER. */
  private used = 1;
  /** How much brighter still it looks to eyes used to a darker place than this one. */
  private dazzle = 1;
  /** Seconds since coming into a lighter place. */
  private since = 0;

  constructor(private stage: Stage, private layout: Layout) {}

  /** @param eye where the picture is seen from, in the world */
  update(dt: number, eye: Vector3): void {
    const want = this.brighterAt(eye);
    const jumped = eye.distanceToSquared(this.last) > JUMP * JUMP;
    this.last.copy(eye);
    if (jumped) {
      this.used = want;
      this.dazzle = 1;
      this.since = 0;
    } else {
      const lighter = want < this.used;
      this.since = lighter ? this.since + dt : 0;
      const held = want > 1 && this.since < HOLD;
      this.used = toward(this.used, want, dt, !lighter ? TO_DARK : held ? HELD : TO_LIGHT);
      this.dazzle = toward(this.dazzle, Math.max(1, this.used / want), dt, DAZZLE);
    }
    const a = areaAt(this.layout, eye.x, eye.z);
    const inDark = dark && (a === 'cell' || a === 'heichal') && eye.x < this.layout.hallEast + 4;
    this.gloom = toward(this.gloom, inDark ? DARK : 1, dt, DARKENS);
    this.stage.adaptation = MathUtils.lerp(1, this.used * this.dazzle, this.stage.daytime) * this.gloom;
  }

  private brighterAt(p: Vector3): number {
    const L = this.layout;
    const up = p.y - L.heichalFloor;
    if (up < 0 || up > H.ulamInnerHeight) return 1; // e.g. the opening's flight over the roof
    return BRIGHTER[areaAt(L, p.x, p.z)] ?? 1;
  }
}
