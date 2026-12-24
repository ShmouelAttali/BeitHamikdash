import { type Group, type Object3D, Vector3 } from 'three';
import type { Experience } from '../engine/experience';

/**
 * The parts of a korban thrown from the top of the kevesh onto the ma'arachah. "The flesh and the
 * blood" (Devarim 12:27): as the blood is thrown, so is the flesh, and that is why a little air
 * separates the kevesh from the Mizbeach (Rambam, Beit HaBechirah 2:13). Once thrown, they are
 * arranged on the fire (Rambam, Ma'aseh HaKorbanot 6:4), so here they come to rest side by side.
 *
 * `model` is what was in the hands (still there, or already placed in the scene). A silver vessel in it
 * (named 'kli') is not thrown. ASSUMPTION: how long the parts are seen on the fire.
 */
export async function throwOnFire(life: Experience, model: Object3D, fire: Vector3, seen = 6000): Promise<void> {
  model.updateWorldMatrix(true, true);
  const whole = !model.userData.pieces; // the bundle of limbs is thrown limb by limb
  const pieces = (whole ? [model] : [...model.children]).map((o) => {
    const p = o.clone() as Group;
    o.matrixWorld.decompose(p.position, p.quaternion, p.scale);
    p.traverse((m) => (m.userData.collision = 'none'));
    p.getObjectByName('kli')?.removeFromParent();
    p.visible = false;
    life.scene.add(p);
    return { p, from: p.position.clone(), turn: p.rotation.x };
  });
  const FLY = 850;
  const GAP = 260;
  const n = pieces.length;
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const frame = () => {
      const now = performance.now() - start;
      pieces.forEach(({ p, from, turn }, i) => {
        const t = Math.min(1, Math.max(0, (now - i * GAP) / FLY));
        p.visible = true;
        // onto the top of the wood, on the side of the one who throws
        const to = new Vector3(fire.x + (i - (n - 1) / 2) * 0.75, fire.y + 0.05, fire.z + 0.7);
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
