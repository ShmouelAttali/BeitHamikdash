import type { Camera } from 'three';

/** Where the camera is at time `t` (seconds since the shot began). */
export type Shot = (t: number, camera: Camera) => void;

/**
 * Short third-person shots inside the game: while one plays, it moves the camera instead of the
 * player's controls (main.ts), and the screen gets letterbox bars (body.cinema-on).
 */
class Cinema {
  private shot: Shot | null = null;
  private t = 0;
  private length = 0;
  private resolve: (() => void) | null = null;
  /** Seen from the player's own eyes: his body stays under the camera (player-body.ts), and there are no bars. */
  own = false;
  /** Counts shots and cuts, so VR can move the viewer once per shot instead of flying them. */
  version = 0;

  get active(): boolean {
    return this.shot !== null;
  }

  /** Play `shot` for `seconds` (Infinity: until stop()); resolves when it ends or is stopped. */
  play(shot: Shot, seconds: number, own = false): Promise<void> {
    this.stop();
    this.own = own;
    this.shot = shot;
    this.t = 0;
    this.length = seconds;
    this.version++;
    document.body.classList.add('cinema-on');
    return new Promise((r) => (this.resolve = r));
  }

  /** Change what the camera does without ending the scene. */
  cut(shot: Shot, seconds = this.length): void {
    if (!this.shot) return;
    this.shot = shot;
    this.t = 0;
    this.length = seconds;
    this.version++;
  }

  update(dt: number, camera: Camera): void {
    if (!this.shot) return;
    this.t += dt; // the same clock as the scenario's
    this.shot(this.t, camera);
    if (this.t >= this.length) this.stop();
  }

  stop(): void {
    if (!this.shot) return;
    this.shot = null;
    this.own = false;
    document.body.classList.remove('cinema-on');
    const r = this.resolve;
    this.resolve = null;
    r?.();
  }
}

export const cinema = new Cinema();
