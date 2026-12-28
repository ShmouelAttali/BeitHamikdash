import { BoxGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { Experience } from '../engine/experience';

/**
 * "With all your offerings you shall offer salt" (Vayikra 2:13). Nothing goes on the Mizbeach without salt but
 * the wine, the blood and the wood; and it is given in three places: the hides are salted in Lishkat HaMelach, the
 * limbs on the kevesh, and on top of the Mizbeach the kometz, the levonah, the menachot that are burnt and the
 * bird olah (Rambam, Issurei Mizbeach 5:11, 13; Menachot 21b).
 *
 * Coarse grains fall from above on what is at `at` (in the world; asked each frame, for what is held moves).
 */
const GRAINS = 170;
const FALL = 0.42; // s, each grain
let look: { geo: BoxGeometry; mat: MeshStandardMaterial } | null = null;

export function sprinkleSalt(life: Experience, at: () => Vector3, o: { spread?: number; height?: number; ms?: number } = {}): Promise<void> {
  const { spread = 0.35, height = 0.55, ms = 1300 } = o;
  look ??= { geo: new BoxGeometry(0.022, 0.022, 0.022), mat: new MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }) };
  const mesh = new InstancedMesh(look.geo, look.mat, GRAINS);
  mesh.frustumCulled = false;
  mesh.userData.collision = 'none';
  const grains = Array.from({ length: GRAINS }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spread;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, from: ((i / GRAINS) * (ms / 1000 - FALL)), q: new Quaternion().random(), size: 0.7 + Math.random() * 0.9 };
  });
  const m = new Matrix4();
  const p = new Vector3();
  const s = new Vector3();
  life.scene.add(mesh);
  return new Promise((done) => {
    let t = 0;
    const draw = () => {
      const c = at();
      grains.forEach((g, i) => {
        const k = (t - g.from) / FALL;
        const seen = k > 0;
        const fallen = Math.min(1, k);
        // they leave the hand close together, and spread as they fall
        p.set(c.x + g.x * (0.3 + 0.7 * fallen), c.y + height * (1 - fallen * fallen), c.z + g.z * (0.3 + 0.7 * fallen));
        mesh.setMatrixAt(i, m.compose(p, g.q, s.setScalar(seen ? g.size : 0)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    draw();
    const stop = life.addUpdatable({
      update: (dt: number) => {
        t += dt;
        draw();
        if (t < ms / 1000 + 0.25) return;
        stop();
        mesh.removeFromParent();
        mesh.dispose();
        done();
      },
    });
  });
}
