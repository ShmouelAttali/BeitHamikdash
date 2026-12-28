/** The steady pace of a device that can't draw at the screen's own (frames a second). */
const STEADY = 30;
/** Slower than this (frames a second) isn't the screen's own pace. */
const FULL = 52;
/** So many frames are looked at together. */
const LOOK = 40;

/**
 * An even pace for a camera that flies by itself. A device that needs a little longer than one refresh of the
 * screen shows some pictures for one refresh and others for two or three, and an even movement then looks jerky,
 * more than at a slower pace that is always the same. So when it can't keep up with the screen, only every
 * picture that is due at 30 a second is drawn. Once slowed down it stays so.
 */
export class SteadyPace {
  private slow = false;
  get slowed(): boolean {
    return this.slow;
  }
  private last = 0;
  private times: number[] = [];

  /** Whether to draw now (`now`: the frame's own time, ms). */
  due(now: number): boolean {
    const since = now - this.last;
    // (a few ms of grace: a refresh doesn't come at exactly the same moment)
    if (this.slow && since < 1000 / STEADY - 5) return false;
    this.last = now;
    if (!this.slow) {
      this.times.push(since);
      if (this.times.length === LOOK) {
        // most of them, so a single stop doesn't count
        const usual = this.times.reduce((a, b) => a + Math.min(b, 50), 0) / LOOK;
        this.slow = usual > 1000 / FULL;
        this.times = [];
      }
    }
    return true;
  }
}
