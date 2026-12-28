import { Matrix4, Quaternion, Vector3, type Camera } from 'three';
import { cinema } from '../engine/cinema';
import type { Experience } from '../engine/experience';
import type { Ctx } from './runner';

const UP = new Vector3(0, 1, 0);
export const ease = (k: number) => k * k * (3 - 2 * k);
export type Tween = (ms: number, f: (k: number) => void) => Promise<void>;

/** Move something for `ms`, by the game's own clock. */
export function tweens(life: Experience, c: Ctx): Tween {
  return async (ms, f) => {
    let t = 0;
    const stop = life.addUpdatable({ update: (dt) => f(Math.min(1, (t += dt * 1000) / ms)) });
    c.onEnd(stop);
    try {
      await c.until(() => t >= ms);
    } finally {
      stop();
    }
  };
}

/**
 * A short scene from the player's own eyes: for a moment the game moves you, you bend down to `eye` looking
 * at `look`, do the thing with your own hands (`act`), and get up again to where you stood.
 * `bending` is told each frame how far down you are (0 standing .. 1 there), once the camera is in its place:
 * what you already hold goes down with you.
 */
export async function ownScene(life: Experience, c: Ctx, eye: Vector3, look: Vector3, act: (tween: Tween) => Promise<void>, bending?: (k: number, cam: Camera) => void): Promise<void> {
  const tween = tweens(life, c);
  const from = { p: new Vector3(), q: new Quaternion() };
  const to = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(eye, look, UP));
  let k = 0;
  let begun = false;
  c.onEnd(() => cinema.stop());
  void cinema.play((_, cam) => {
    if (!begun) {
      begun = true;
      from.p.copy(cam.position);
      from.q.copy(cam.quaternion);
    }
    cam.position.lerpVectors(from.p, eye, ease(k));
    cam.quaternion.slerpQuaternions(from.q, to, ease(k));
    cam.updateMatrixWorld(true);
    bending?.(k, cam);
  }, Infinity, true);
  try {
    await tween(950, (x) => (k = x));
    await act(tween);
    await tween(850, (x) => (k = 1 - x));
  } finally {
    cinema.stop();
  }
}
