import { type Group, type Object3D, Raycaster, Vector3 } from 'three';
import type { Experience } from '../engine/experience';
import { haptics } from '../engine/haptics';

/** The name of the fresh logs on the great ma'arachah (tamid.ts): what is thrown comes to rest on them too. */
export const FRESH_LOGS = 'maarachah-fresh-logs';

/** Where piece `i` of `n` comes to rest: on the wood, by its edge on the side of the one who throws, in sight. */
function landing(life: Experience, fire: Vector3, i: number, n: number): Vector3 {
  // the top row of logs lies along Z, 0.6 apart, to both sides of the middle (vessels.ts): one piece on each log
  const at = new Vector3(fire.x + (i - Math.floor(n / 2) + 0.5) * 0.6, fire.y + 0.02, fire.z + 1.55 + (i % 2) * 0.35);
  // the fresh logs are laid on that row a little differently each time: where one lies here, on top of it
  const fresh = life.scene.getObjectByName(FRESH_LOGS);
  if (fresh?.visible) {
    fresh.updateWorldMatrix(true, true);
    const down = new Raycaster(at.clone().setY(fire.y + 5), new Vector3(0, -1, 0));
    const top = down.intersectObject(fresh, true)[0];
    if (top) at.y = Math.max(at.y, top.point.y);
  }
  return at;
}

/**
 * The parts of a korban thrown from the top of the kevesh onto the ma'arachah. "The flesh and the
 * blood" (Devarim 12:27): as the blood is thrown, so is the flesh, and that is why a little air
 * separates the kevesh from the Mizbeach (Rambam, Beit HaBechirah 2:13). Once thrown, they are
 * arranged on the fire (Rambam, Ma'aseh HaKorbanot 6:4), so here they come to rest side by side.
 *
 * `model` is what was in the hands (still there, or already placed in the scene). A silver vessel in it
 * (named 'kli') is not thrown. ASSUMPTION: how long the parts are seen on the fire.
 * `mine`: the player throws, and feels each piece leave the hands.
 */
export async function throwOnFire(life: Experience, model: Object3D, fire: Vector3, { seen = 6000, mine = true } = {}): Promise<void> {
  model.updateWorldMatrix(true, true);
  const whole = !model.userData.pieces; // the bundle of limbs is thrown limb by limb
  const thrown = whole ? [model] : [...model.children];
  const pieces = thrown.map((o, i) => {
    const p = o.clone() as Group;
    o.matrixWorld.decompose(p.position, p.quaternion, p.scale);
    p.traverse((m) => (m.userData.collision = 'none'));
    p.getObjectByName('kli')?.removeFromParent();
    p.visible = false;
    life.scene.add(p);
    return { p, from: p.position.clone(), turn: p.rotation.x, to: landing(life, fire, i, thrown.length) };
  });
  const FLY = 850;
  const GAP = 260;
  const n = pieces.length;
  const start = performance.now();
  let left = 0; // how many are out of the hands
  await new Promise<void>((resolve) => {
    const frame = () => {
      const now = performance.now() - start;
      if (left < n && now >= left * GAP) {
        left++;
        if (mine) haptics.play('throw');
      }
      pieces.forEach(({ p, from, turn, to }, i) => {
        const t = Math.min(1, Math.max(0, (now - i * GAP) / FLY));
        p.visible = true;
        p.position.lerpVectors(from, to, t);
        p.position.y += 2.2 * 4 * t * (1 - t);
        p.rotation.x = turn * (1 - t) - Math.PI * 2 * t;
      });
      if (now < FLY + (n - 1) * GAP) requestAnimationFrame(frame);
      else resolve();
    };
    frame();
  });
  window.setTimeout(() => pieces.forEach(({ p }) => p.removeFromParent()), seen);
}
