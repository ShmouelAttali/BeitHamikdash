import { BufferGeometry, Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { Experience } from '../engine/experience';

/**
 * "With all your offerings you shall offer salt" (Vayikra 2:13). Nothing goes on the Mizbeach without salt but
 * the wine, the blood and the wood; and it is given in three places: the hides are salted in Lishkat HaMelach, the
 * limbs on the kevesh, and on top of the Mizbeach the kometz, the levonah, the menachot that are burnt and the
 * bird olah (Rambam, Issurei Mizbeach 5:11, 13; Menachot 21b).
 *
 * Coarse grains fall from above on what is at `at` (in the world; asked each frame, for what is held moves).
 */
const GRAINS = 720;
/** How many different broken crystals there are. */
const SHAPES = 4;
const FALL = 0.42; // s, each grain
let look: { geos: BufferGeometry[]; mat: MeshStandardMaterial } | null = null;

/** A broken crystal, about 1 across: no two sides alike, and longer one way than the other. */
function crystal(n: number): BufferGeometry {
  const g = new IcosahedronGeometry(0.5, 0);
  const at = g.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    // the same corner of every face it is in goes to the same place
    const h = Math.sin(v.x * 91.7 + v.y * 47.3 + v.z * 73.1 + n * 12.9) * 43758.5;
    v.multiplyScalar(0.6 + 0.65 * (h - Math.floor(h)));
    at.setXYZ(i, v.x * (1 + n * 0.12), v.y * (0.85 - n * 0.09), v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function sprinkleSalt(life: Experience, at: () => Vector3, o: { spread?: number; height?: number; ms?: number } = {}): Promise<void> {
  const { spread = 0.35, height = 0.55, ms = 1300 } = o;
  look ??= { geos: Array.from({ length: SHAPES }, (_, n) => crystal(n)), mat: new MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, flatShading: true }) };
  const per = GRAINS / SHAPES;
  const tone = new Color();
  const meshes = look.geos.map((geo) => {
    const mesh = new InstancedMesh(geo, look!.mat, per);
    mesh.frustumCulled = false;
    mesh.userData.collision = 'none';
    // some clear and so darker, some white, a few a little grey or warm
    for (let i = 0; i < per; i++) mesh.setColorAt(i, tone.setHSL(0.09 + Math.random() * 0.05, 0.12 * Math.random(), 0.66 + Math.random() * 0.32));
    return mesh;
  });
  const grains = Array.from({ length: GRAINS }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() ** 0.7 * spread; // thicker in the middle, thin at the edge
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, from: (i / GRAINS) * (ms / 1000 - FALL) + Math.random() * 0.06, q: new Quaternion().random(), spin: new Vector3().randomDirection(), y: Math.random() * 0.02, size: 0.0045 + 0.012 * Math.random() ** 2.5 };
  });
  const m = new Matrix4();
  const p = new Vector3();
  const s = new Vector3();
  const q = new Quaternion();
  life.scene.add(...meshes);
  return new Promise((done) => {
    let t = 0;
    const draw = () => {
      const c = at();
      grains.forEach((g, i) => {
        const k = (t - g.from) / FALL;
        const seen = k > 0;
        const fallen = Math.min(1, k);
        // they leave the hand close together, and spread as they fall
        p.set(c.x + g.x * (0.3 + 0.7 * fallen), c.y + g.y + height * (1 - fallen * fallen), c.z + g.z * (0.3 + 0.7 * fallen));
        q.setFromAxisAngle(g.spin, fallen * 7).multiply(g.q); // turning over as it falls
        meshes[i % SHAPES].setMatrixAt((i / SHAPES) | 0, m.compose(p, q, s.setScalar(seen ? g.size : 0)));
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    };
    draw();
    const stop = life.addUpdatable({
      update: (dt: number) => {
        t += dt;
        draw();
        if (t < ms / 1000 + 0.25) return;
        stop();
        for (const mesh of meshes) {
          mesh.removeFromParent();
          mesh.dispose();
        }
        done();
      },
    });
  });
}
