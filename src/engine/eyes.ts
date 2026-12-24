import { MathUtils, Vector3 } from 'three';
import { areaAt, type AreaId } from '../world/areas';
import { HEICHAL as H } from '../world/measurements';
import type { Layout } from '../world/temple';
import type { Stage } from './stage';

/**
 * The eyes getting used to the light. Coming in from the sunlit Azara the Heichal is dim, and
 * within a few seconds the gold, the vessels and the Parochet come out of the dark; going back
 * out, the daylight dazzles for a moment.
 *
 * Only the exposure of the picture changes, never the lights. The first moment inside is as dim as the
 * light in there really is (exposure as in the courts), so getting used to it only ever makes
 * things clearer. At night it is as dark outside as in, and nothing changes.
 * ASSUMPTION: how much brighter, and how long it takes (real eyes need many minutes).
 */
const BRIGHTER: Partial<Record<AreaId, number>> = { ulam: 1.2, heichal: 1.9, kodeshHaKodashim: 1.9, cell: 1.9 };
/** Seconds to get about two thirds of the way: to the dark, and a little quicker to the light. */
const TO_DARK = 1.8;
const TO_LIGHT = 1.4;
/** A move longer than this (amot) in one frame is a jump or a cut to another shot: used to the light at once. */
const JUMP = 6;

export class Eyes {
  private readonly last = new Vector3(Infinity, 0, 0);

  constructor(private stage: Stage, private layout: Layout) {}

  /** @param eye where the picture is seen from, in the world */
  update(dt: number, eye: Vector3): void {
    const s = this.stage;
    const want = MathUtils.lerp(1, this.brighterAt(eye), s.daytime);
    const now = s.adaptation;
    const jumped = eye.distanceToSquared(this.last) > JUMP * JUMP;
    this.last.copy(eye);
    // equal steps of brightness look equal when they multiply, so this goes by the ratio
    s.adaptation = jumped ? want : now * (want / now) ** (1 - Math.exp(-dt / (want > now ? TO_DARK : TO_LIGHT)));
  }

  private brighterAt(p: Vector3): number {
    const L = this.layout;
    const up = p.y - L.heichalFloor;
    if (up < 0 || up > H.ulamInnerHeight) return 1; // e.g. the opening's flight over the roof
    return BRIGHTER[areaAt(L, p.x, p.z)] ?? 1;
  }
}
