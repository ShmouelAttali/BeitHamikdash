import { InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, SphereGeometry, Vector3, Group, type Camera } from 'three';
import type { Experience } from '../engine/experience';
import { kafModel } from '../engine/tool-models';
import { groundSpice } from './hafinah';
import { ownHand, palmAt } from './hands';
import { ease, ownScene } from './own-scene';
import type { Ctx } from './runner';

/**
 * The second hafinah, in the Kodesh HaKodashim: "he holds the rim of the kaf with his fingertips or his teeth, and
 * empties the ketoret with his thumb into his hands, until he has his two handfuls back as they were; this is a hard
 * avodah in the Mikdash. And he heaps the ketoret on the coals with his hand, on the inner side of the machta, so
 * that it is near the Aron and far from his face, that he not be burnt" (Rambam, Avodat Yom HaKippurim 4:1).
 * "He holds it by his fingertips and draws it up with his thumb until it comes between his elbows" (Yoma 49b): so
 * the handle lies between his arms, and with each stroke of the thumbs the kaf comes nearer to him, until its lip
 * is over his palms.
 */
const UP = new Vector3(0, 1, 0);
/** From you to the Even HaShetiya, west; and your right, north. */
const AHEAD = new Vector3(-1, 0, 0);
const RIGHT = new Vector3(0, 0, -1);
const GRAINS = 90;
/** The strokes of the thumbs that bring the kaf over the hands. */
const STROKES = 4;
/** How far behind the kaf's middle the palms are as the fingertips hold its rim, and how far before it at the end. */
const HOLD = 0.27;
const OVER = 0.27;
/** `drawn` when it is all the way back, between the elbows: out of the way of the hands and of what they hold. */
const BACK = 1.85;
/** How the kaf in the left hand is carried, from the eyes (yom-kippur.ts). */
const CARRIED = new Vector3(-0.36, -0.5, -1.0);

/** The ketoret heaped in the machta, on its inner side: far from the handle, which is toward +X. */
export function heapInMachta(): Mesh {
  const heap = new Mesh(new SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), groundSpice(0.8));
  heap.position.set(-0.09, 0.09, 0);
  heap.scale.set(0.17, 0.11, 0.18);
  heap.visible = false;
  heap.userData.collision = 'none';
  return heap;
}

/**
 * From your own eyes, with the kaf that was in your left hand (`carried`): back into your hands, onto the coals in
 * `machta` (`heap` is in it), and the empty kaf down where `kafDown` is. `lit` is told when its smoke begins to rise.
 */
export async function secondHafinah(life: Experience, c: Ctx, machta: Object3D, heap: Mesh, kafDown: Object3D, lit: () => void): Promise<void> {
  const pan = machta.position.clone();
  const kaf = kafModel(-1);
  const inKaf = kaf.getObjectByName('ketoret') as Mesh;
  inKaf.material = groundSpice(0.8);
  const inKafSize = inKaf.scale.clone();
  const g = new Group();
  const hands = ([1, -1] as const).map((s) => ({ s, h: ownHand(s, 'relaxed') }));
  const held = new Mesh(new SphereGeometry(1, 24, 14), groundSpice(0.8));
  held.visible = false;
  const grains = new InstancedMesh(new SphereGeometry(0.011, 5, 4), new MeshStandardMaterial({ color: 0x6e4226, roughness: 1 }), GRAINS);
  grains.frustumCulled = false;
  grains.visible = false;
  g.add(held, grains, ...hands.map((x) => x.h));
  for (const o of [g, kaf]) {
    o.traverse((x) => (x.userData.collision = 'none'));
    life.scene.add(o);
    c.onEnd(() => o.removeFromParent());
  }

  /** The palms at `at`. `cup` 0: under the kaf's rim, apart; 1: joined under what they hold. `open`: they part. `stroke`: the thumbs draw. */
  const pose = (at: Vector3, cup: number, open: number, stroke = 0) => {
    for (const { s, h } of hands) {
      const side = RIGHT.clone().multiplyScalar(s);
      const fingers = AHEAD.clone().addScaledVector(UP, 0.12 + 0.2 * stroke - 0.4 * open).addScaledVector(side, 0.05 - 0.35 * cup);
      const palm = UP.clone().multiplyScalar(0.8 - 0.55 * open).addScaledVector(side, -0.55 - 0.35 * stroke * (1 - cup) - 0.35 * open);
      palmAt(h, at.clone().addScaledVector(side, 0.17 - 0.085 * cup + 0.035 * open), fingers, palm);
    }
  };
  const fill = (at: Vector3, k: number) => {
    held.visible = k > 0.02;
    held.position.copy(at).addScaledVector(UP, 0.035).addScaledVector(AHEAD, 0.02);
    held.scale.set(0.125, 0.045, 0.135).multiplyScalar(Math.cbrt(Math.max(0.001, k)));
  };
  /** The kaf by the hands: `drawn` 0 at the fingertips .. 1 over the wrists, between the arms; it tips toward the palms. */
  const kafBy = (at: Vector3, drawn: number, tip: number) => {
    kaf.position.copy(at).addScaledVector(AHEAD, HOLD - (HOLD + OVER) * drawn).addScaledVector(UP, 0.02 + 0.2 * Math.min(1, drawn));
    kaf.rotation.set(0, 0, 0.5 * tip);
  };
  const m = new Matrix4();
  const spread = Array.from({ length: GRAINS }, (_, i) => ({ t: (i / GRAINS) * 0.8, x: Math.sin(i * 12.9898) * 0.06, z: Math.sin(i * 78.233) * 0.06 }));
  /** The grains run from `a` down by `h`, going `on` ahead as they fall. */
  const run = (a: Vector3, h: number, on: number, k: number) => {
    grains.visible = k < 1;
    spread.forEach((d, i) => {
      const f = (k - d.t) / 0.2;
      if (f < 0 || f > 1) m.makeScale(0, 0, 0);
      else m.makeTranslation(a.x + AHEAD.x * (d.z * 0.4 + on * f), a.y - h * f * f, a.z + d.x);
      grains.setMatrixAt(i, m);
    });
    grains.instanceMatrix.needsUpdate = true;
  };

  // high enough to stand over it, and then down to the coals
  const work = pan.clone().add(new Vector3(0.7, 1.15, 0));
  const eye = work.clone().add(new Vector3(0.5, 1.12, 0));
  const look = work.clone().addScaledVector(UP, 0.1).addScaledVector(AHEAD, 0.05);
  const eyeHigh = eye.clone();
  const over = pan.clone().add(new Vector3(-0.02, 0.42, 0));
  // to the left, over the place of the kaf
  const eyeKaf = kafDown.position.clone().add(new Vector3(0.75, 1.4, -0.3));
  const eyeLow = over.clone().add(new Vector3(0.55, 1.12, 0));
  let bent = false;
  const at = new Vector3();
  await ownScene(
    life,
    c,
    eye,
    look,
    async (tween) => {
      bent = true;
      await tween(500, () => undefined);
      // the thumbs draw it, a little with each stroke, and the handle goes back between the arms
      for (let i = 0; i < STROKES; i++) {
        await tween(620, (k) => {
          const pull = ease(Math.min(1, k * 1.5));
          pose(at.copy(work), 0, 0, Math.sin(Math.PI * k));
          kafBy(at, (i + pull) / STROKES, 0);
        });
      }
      // its lip is over the palms: the hands close, and it runs back into them
      await tween(700, (k) => {
        pose(at.copy(work), ease(k), 0);
        kafBy(at, 1, 0.55 * ease(k));
      });
      c.chime(0.2, 'pour');
      await tween(2000, (k) => {
        pose(work, 1, 0);
        kafBy(work, 1, 0.55 + 0.45 * k);
        fill(work, k);
        inKaf.scale.copy(inKafSize).multiplyScalar(Math.max(0.05, Math.cbrt(1 - k)));
        run(kaf.position.clone().addScaledVector(AHEAD, 0.19).addScaledVector(UP, 0.03), 0.1, 0.09, k);
      });
      inKaf.visible = false;
      await tween(900, (k) => kafBy(work, 1 + (BACK - 1) * ease(k), 1 - ease(k)));
      await tween(700, () => undefined); // his two handfuls, as they were
      // down to the coals, to the side of the pan that is far from you
      await tween(1300, (k) => {
        const e = ease(k);
        eye.lerpVectors(eyeHigh, eyeLow, e);
        pose(at.lerpVectors(work, over, e), 1, 0);
        fill(at, 1);
        kafBy(at, BACK, 0);
      });
      const size = heap.scale.clone();
      heap.visible = true;
      c.chime(0.3, 'sizzle');
      await tween(1700, (k) => {
        pose(over, 1, ease(Math.min(1, k * 1.8)));
        fill(over, Math.max(0, 1 - k * 1.3));
        kafBy(over, BACK, 0);
        heap.scale.copy(size).multiplyScalar(Math.max(0.05, Math.min(1, Math.cbrt(k * 1.1))));
        run(over.clone().addScaledVector(UP, -0.03), 0.24, 0.04, k);
      });
      heap.scale.copy(size);
      held.visible = grains.visible = false;
      // and the empty kaf goes down beside the machta, held again by its rim
      const up = over.clone().add(new Vector3(0.35, 0.15, 0));
      await tween(900, (k) => {
        const e = ease(k);
        pose(at.lerpVectors(over, up, e), 1 - e, 1 - e);
        kafBy(at, BACK * (1 - e), 0);
      });
      const down = kafDown.position.clone().addScaledVector(AHEAD, -HOLD).addScaledVector(UP, -0.02);
      const lifted = down.clone().addScaledVector(UP, 0.4);
      await tween(700, (k) => {
        eye.lerpVectors(eyeLow, eyeKaf, ease(k));
        pose(at.lerpVectors(up, lifted, ease(k)), 0, 0);
        kafBy(at, 0, 0);
      });
      await tween(600, (k) => {
        pose(at.lerpVectors(lifted, down, ease(k)).setY(Math.max(at.y, kafDown.position.y + 0.1)), 0, 0);
        kaf.position.y = at.y + 0.02 - 0.12 * ease(k);
        kaf.position.x = at.x + AHEAD.x * HOLD;
        kaf.position.z = at.z;
      });
      kaf.visible = false;
      kafDown.visible = true;
      c.chime(0.2, 'place');
      lit(); // (heaped, its smoke is slow to come: Yoma 49b)
      const off = at.clone();
      await tween(450, (k) => pose(at.copy(off).add(new Vector3(0.35, 0.25, 0).multiplyScalar(ease(k))), 0, 0));
      g.removeFromParent();
    },
    (k, cam: Camera) => {
      if (bent) return;
      // from your left hand it goes to the fingertips of both
      const e = ease(k);
      kaf.position.copy(CARRIED).applyMatrix4(cam.matrixWorld).lerp(at.copy(work).addScaledVector(AHEAD, HOLD).addScaledVector(UP, 0.02), e);
      pose(at.copy(kaf.position).addScaledVector(AHEAD, -HOLD).addScaledVector(UP, -0.02), 0, 0);
    },
  );
  kaf.removeFromParent();
  g.removeFromParent();
}
