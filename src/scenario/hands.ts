import { CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry } from 'three';
import type { Experience } from '../engine/experience';

/**
 * Your own hands, seen in first person: holding out a finger for the payis
 * (Yoma 22a) and raised for Birkat Kohanim (Sotah 7:6). Sizes are in amot
 * (a hand is about 0.38 amah long). Built in code so the pose is exact.
 *
 * Local frame of one hand: fingers point to -Z, palm faces -Y (down),
 * the thumb is on the inner side (toward the middle of the view).
 */

const skin = new MeshPhysicalMaterial({ color: 0xd8a184, roughness: 0.55, sheen: 0.4, sheenColor: 0xffc9b0, sheenRoughness: 0.6 });
const nail = new MeshStandardMaterial({ color: 0xf0c8b8, roughness: 0.3 });
const linen = new MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.95 });

export type HandPose = 'point' | 'bless' | 'open';

const seg = (r: number, len: number) => {
  const g = new CapsuleGeometry(r, len, 4, 10);
  g.rotateX(Math.PI / 2); // along Z
  g.translate(0, 0, -len / 2);
  return g;
};

/** One finger: two joints that curl toward the palm. */
function finger(len: number, r: number, curl: number, splay: number): Group {
  const root = new Group();
  root.rotation.y = splay;
  const p1 = len * 0.48;
  const p2 = len * 0.52;
  const a = new Mesh(seg(r, p1), skin);
  root.add(a);
  root.rotation.x = -curl * 0.9;
  const j = new Group();
  j.position.z = -p1;
  j.rotation.x = -curl * 1.2;
  const b = new Mesh(seg(r * 0.92, p2), skin);
  j.add(b);
  const n = new Mesh(new SphereGeometry(r * 0.75, 8, 6), nail);
  n.scale.set(1, 0.35, 1.3);
  n.position.set(0, r * 0.6, -p2 * 0.75);
  j.add(n);
  root.add(j);
  return root;
}

/** One hand with its linen sleeve. side = 1 for the right hand, -1 for the left. */
export function handModel(side: 1 | -1, pose: HandPose, sleeveLen = 0.5): Group {
  const g = new Group();
  const w = 0.17;
  const palmLen = 0.19;
  // the palm: a flattened capsule
  const palm = new Mesh(new CapsuleGeometry(w / 2 - 0.012, palmLen - w + 0.03, 6, 14), skin);
  palm.rotation.x = Math.PI / 2;
  palm.scale.set(1, 1, 0.36);
  palm.position.z = -palmLen / 2;
  g.add(palm);
  // fingers: index, middle, ring, little
  const x = (i: number) => side * (-0.058 + i * 0.039);
  const lens = [0.155, 0.17, 0.16, 0.125];
  const r = [0.0185, 0.019, 0.018, 0.0155];
  const curls =
    pose === 'point' ? [0, 1.25, 1.3, 1.3] : pose === 'bless' ? [0.04, 0.04, 0.04, 0.04] : [0.1, 0.1, 0.12, 0.14];
  // Birkat Kohanim: two fingers together, a gap, two together
  const splays = pose === 'bless' ? [0.07, 0.04, -0.13, -0.17] : pose === 'open' ? [0.12, 0.03, -0.05, -0.13] : [0.02, 0, -0.02, -0.04];
  for (let i = 0; i < 4; i++) {
    const f = finger(lens[i], r[i], curls[i], splays[i] * side);
    f.position.set(x(i) + (pose === 'bless' ? side * (i < 2 ? -0.006 : 0.008) : 0), 0, -palmLen + 0.012);
    g.add(f);
  }
  // the thumb, from the inner side of the palm
  const thumb = finger(0.12, 0.021, pose === 'point' ? 0.9 : 0.1, 0);
  thumb.position.set(-side * (w / 2 - 0.005), -0.012, -0.05);
  if (pose === 'point') thumb.rotation.set(-0.4, side * 0.35, side * 0.6);
  else if (pose === 'bless') thumb.rotation.set(0, side * 1.35, 0); // straight in toward the other thumb
  else thumb.rotation.set(0, side * 0.75, side * 0.6);
  g.add(thumb);
  // wrist and sleeve (the ketonet's sleeve reached the wrist)
  const wrist = new Mesh(new CylinderGeometry(0.045, 0.05, 0.12, 14), skin);
  wrist.rotation.x = Math.PI / 2;
  wrist.scale.set(1.3, 1, 0.8);
  wrist.position.z = 0.04;
  g.add(wrist);
  const sleeve = new Mesh(new CylinderGeometry(0.058, 0.075, sleeveLen, 16, 1, true), linen);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.z = 0.08 + sleeveLen / 2;
  sleeve.material.side = 2;
  g.add(sleeve);
  g.traverse((o) => {
    o.userData.collision = 'none';
    (o as Mesh).castShadow = false;
  });
  return g;
}

/** Your hand reaching into the middle of the payis circle with one finger out. */
export function payisHand(): Group {
  const g = new Group();
  const h = handModel(1, 'point', 1.2);
  h.rotation.order = 'YXZ';
  h.rotation.set(0.3, 0.5, -0.25); // the arm comes up from the lower right and reaches in
  g.add(h);
  return g;
}

/**
 * Both hands raised for Birkat Kohanim, palms out, thumbs side by side. In the Mikdash the
 * Kohanim raised their hands above their heads (Sotah 7:6), so they sit at the top of the view.
 */
export function blessingHands(): Group {
  const g = new Group();
  for (const side of [1, -1] as const) {
    const h = handModel(side, 'bless', 1.6);
    h.rotation.order = 'ZXY';
    h.rotation.x = Math.PI / 2 - 0.1; // fingers up, palm facing out
    h.rotation.z = side * 0.28; // the arms come up from the shoulders, out to the sides
    h.position.x = side * 0.17;
    g.add(h);
  }
  return g;
}

/** Slide a held group in from below over `ms` (it starts `by` amot lower). */
export function raiseIn(life: Experience, o: Group, by = 0.35, ms = 450): void {
  const y1 = o.position.y;
  o.position.y = y1 - by;
  let t = 0;
  const stop = life.addUpdatable({
    update: (dt: number) => {
      t += dt * 1000;
      const k = Math.min(1, t / ms);
      o.position.y = y1 - by * (1 - k) * (1 - k);
      if (k >= 1) stop();
    },
  });
}
