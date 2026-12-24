import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Box3, Object3D, Quaternion, Raycaster, SkinnedMesh, Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import type { Experience } from '../engine/experience';
import { liquid } from './blood';
import { handModel } from './hands';
import { mizrakModel } from './models';
import type { Ctx } from './runner';

/**
 * The shechita, seen from close by: you kneel by the animal, which lies on its side; the knife goes
 * forward and back once over the neck, and the blood runs into the mizrak held beside it (Zevachim
 * 2:1; Rambam, Ma'aseh HaKorbanot 4:8). Kept restrained, for children: no wound is modelled.
 *
 * The animal stays lying there: it is flayed and cut up only after its blood is thrown (Rambam,
 * Ma'aseh HaKorbanot 5:18).
 */

const UP = new Vector3(0, 1, 0);
const ease = (k: number) => k * k * (3 - 2 * k);

/** The knife: a straight smooth blade with a square end, its edge down (-Y), pointing to -Z, held at the origin. */
export function knifeModel(): Group {
  const g = new Group();
  const len = 0.62;
  const h = 0.085;
  const t = 0.008;
  // a wedge: thick at the back, sharp at the edge
  const z0 = -0.09;
  const z1 = z0 - len;
  const v = [
    [-t, h / 2, z0], [t, h / 2, z0], [0, -h / 2, z0],
    [-t, h / 2, z1], [t, h / 2, z1], [0, -h / 2, z1],
  ];
  const faces = [[0, 1, 4, 0, 4, 3], [1, 2, 5, 1, 5, 4], [2, 0, 3, 2, 3, 5], [0, 2, 1], [3, 4, 5]].flat();
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(faces.flatMap((i) => v[i]), 3));
  geo.computeVertexNormals();
  const blade = new Mesh(geo, new MeshPhysicalMaterial({ color: 0xcfd4d8, metalness: 1, roughness: 0.28, side: 2 }));
  const wood = new MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.7 });
  const handle = new Mesh(new CylinderGeometry(0.026, 0.03, 0.24, 12), wood);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.02;
  const collar = new Mesh(new BoxGeometry(0.045, 0.07, 0.03), new MeshStandardMaterial({ color: 0xb08a4a, metalness: 0.9, roughness: 0.35 }));
  collar.position.z = z0;
  g.add(blade, handle, collar);
  g.traverse((o) => (o.userData.collision = 'none'));
  return g;
}

/** What is seen of an animal: not the hidden boxes put on it to aim at (runner.ts), which reach below the floor. */
function skins(root: Object3D): Mesh[] {
  const out: Mesh[] = [];
  root.traverseVisible((o) => {
    const m = o as Mesh;
    if (m.isMesh) out.push(m);
  });
  return out;
}

/** The space it takes, by its vertices as its bones hold them. */
function extent(root: Object3D): Box3 {
  root.updateMatrixWorld(true);
  const box = new Box3();
  for (const m of skins(root)) box.expandByObject(m, true);
  return box;
}

/**
 * A way to roll an animal (facing its own +X) onto its side, by `k` from 0 to 1; `side` = 1 puts its
 * legs toward its own +Z. It is measured once, lying, so it ends just on the floor.
 */
function roller(root: Object3D, side: 1 | -1, floor: number): (k: number) => void {
  let rise = 0;
  const roll = (k: number) => {
    root.rotation.order = 'YXZ';
    root.rotation.x = -side * k * (Math.PI / 2);
    root.rotation.z = 0;
    root.position.y = floor + rise * k;
    root.updateMatrixWorld(true);
  };
  roll(1);
  rise = floor - extent(root).min.y;
  roll(0);
  return roll;
}

/** Lay an animal on its side at once (a step picked up again after its shechita). */
export function layOnSide(root: Object3D, floor: number): void {
  roller(root, 1, floor)(1);
}

export interface ShechitaOptions {
  animal: Object3D;
  /** It lies bound in the ring already (the Tamid): the ring is closed round its neck here. */
  bound?: boolean;
  floor: number;
  /** Someone else receives the blood (erev Pesach: a Kohen); the mizrak goes back to this point. */
  receiver?: { bowl: Object3D; to: Vector3 };
}

export class Shechita {
  constructor(private life: Experience) {}

  /** The whole shechita; at its end the full mizrak is where the caller's own takes over. */
  async act(c: Ctx, o: ShechitaOptions): Promise<void> {
    const { life } = this;
    const { animal } = o;
    c.sub({ hint: { he: 'השחיטה, וקבלת הדם במזרק', en: 'The shechita, and the blood received in the mizrak' } });
    const things: Object3D[] = [];
    const add = <T extends Object3D>(x: T): T => {
      x.traverse((m) => (m.userData.collision = 'none'));
      life.scene.add(x);
      things.push(x);
      return x;
    };
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      things.forEach((t) => t.removeFromParent());
      cinema.stop();
    };
    c.onEnd(end);
    /** Move something for `ms`, following the game's clock. */
    const tween = async (ms: number, f: (k: number) => void) => {
      let t = 0;
      const stop = life.addUpdatable({
        update: (dt: number) => {
          t += dt * 1000;
          f(Math.min(1, t / ms));
        },
      });
      try {
        await c.until(() => t >= ms);
      } finally {
        stop();
      }
    };

    // which side its legs and throat are on: toward you
    animal.updateMatrixWorld(true);
    const eye0 = life.eye.clone();
    const ownZ = new Vector3(0, 0, 1).transformDirection(animal.matrixWorld);
    const mine = eye0.clone().sub(animal.getWorldPosition(new Vector3()));
    const sideSign: 1 | -1 = ownZ.setY(0).dot(mine) >= 0 ? 1 : -1;
    if (!o.bound) {
      const roll = roller(animal, sideSign, o.floor);
      await tween(900, (k) => roll(ease(k)));
    }

    // the neck: its middle, the way to the head, and the side of the throat
    const T = new Vector3();
    const along = new Vector3();
    this.neck(animal, T, along, !!o.bound);
    const side = new Vector3().crossVectors(UP, along).normalize();
    // the legs lie on the throat's side
    const legs = new Vector3(0, -1, 0).transformDirection(animal.matrixWorld);
    if (side.dot(legs) < 0) side.negate();

    const onRight = new Vector3().crossVectors(side, UP).negate(); // your right, as you face it

    // the knife lies across the neck from the throat's side, its point a little raised, its edge down
    const tilt = 0.3;
    const point = side.clone().multiplyScalar(-Math.cos(tilt)).addScaledVector(UP, Math.sin(tilt));
    const edge = new Vector3().crossVectors(point, along).normalize();
    if (edge.y > 0) edge.negate();
    const back = edge.clone().negate();
    const meshes = skins(animal);
    for (const m of meshes) (m as Partial<SkinnedMesh>).computeBoundingSphere?.();
    const ray = new Raycaster(T.clone().addScaledVector(back, 3), edge);
    const hit = ray.intersectObjects(meshes, false)[0];
    const skin = hit?.point ?? T.clone().addScaledVector(back, 0.12);

    // ---------- the hands ----------
    const knife = add(new Group());
    const right = handModel(1, 'grip', 2.6);
    right.position.set(0.02, 0.07, 0.12);
    right.rotation.set(-0.12, 0, 0);
    knife.add(knifeModel(), right);
    knife.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(back, point.clone().negate()), back, point.clone().negate()));
    const over0 = skin.clone().addScaledVector(back, 0.05).addScaledVector(point, -0.28); // the blade's middle over the neck
    const away = over0.clone().addScaledVector(side, 0.8).addScaledVector(onRight, 0.8).addScaledVector(UP, 0.45);

    const bowl = add(new Group());
    const vessel = o.receiver?.bowl ?? mizrakModel();
    vessel.position.set(0, 0, 0);
    vessel.visible = true;
    bowl.add(vessel);
    const blood = vessel.getObjectByName('blood')!;
    blood.visible = false;
    const bloodY = blood.position.y;
    const left = handModel(-1, 'open', o.receiver ? 4 : 2.6);
    // under the bowl's rim, the arm coming from the head's side (yours, or the Kohen's who receives)
    const armFrom = (o.receiver ? along.clone().addScaledVector(side, 0.1) : onRight.clone().multiplyScalar(-0.8).addScaledVector(side, 0.75)).setY(0).normalize();
    left.rotation.order = 'YXZ';
    left.rotation.set(0.12, Math.atan2(armFrom.x, armFrom.z), Math.PI);
    left.position.copy(armFrom).multiplyScalar(0.3).setY(-0.045);
    bowl.add(left);
    // beside the throat, a little below the cut, on the floor if the neck lies low
    const low = Math.max(o.floor + 0.13, skin.y - 0.6);
    // clear of the throat, however thick the neck: the widest it is at the bowl's own height
    let out = 0.12;
    for (const dy of [0.1, 0.25]) {
      for (const da of [-0.15, 0.06, 0.25]) {
        ray.set(T.clone().addScaledVector(side, 3).addScaledVector(along, da).setY(low + dy), side.clone().negate());
        const h = ray.intersectObjects(meshes, false)[0];
        if (h && h.distance < 3) out = Math.max(out, 3 - h.distance);
      }
    }
    const bowlAt = T.clone().addScaledVector(side, Math.min(1, out + 0.27)).addScaledVector(along, 0.06).setY(low);
    const bowlOff = bowlAt.clone().addScaledVector(armFrom, 0.9).addScaledVector(UP, 0.35);
    knife.position.copy(away);
    bowl.position.copy(bowlOff);

    // ---------- the view: down on your knees beside it, and back ----------
    const cam0 = { p: new Vector3(), q: new Quaternion() };
    const kneel = T.clone().addScaledVector(side, 1.75).addScaledVector(along, 0.15).addScaledVector(UP, 1.45);
    const look = T.clone().addScaledVector(side, 0.3).addScaledVector(onRight, -0.2).addScaledVector(UP, -0.15); // (the step card is on the left)
    const kneelQ = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(kneel, look, UP));
    let view = 0;
    let started = false;
    void cinema.play((_, cam) => {
      if (!started) {
        started = true;
        cam0.p.copy(cam.position);
        cam0.q.copy(cam.quaternion);
      }
      const k = ease(view);
      cam.position.lerpVectors(cam0.p, kneel, k);
      cam.quaternion.slerpQuaternions(cam0.q, kneelQ, k);
    }, Infinity);
    await tween(1000, (k) => (view = k));

    // the mizrak is held ready, and the knife comes to the neck
    await tween(900, (k) => {
      bowl.position.lerpVectors(bowlOff, bowlAt, ease(Math.min(1, k * 1.3)));
      knife.position.lerpVectors(away, over0, ease(k));
    });
    await c.sleep(250);

    // forward and back, without a pause and without pressing (Chullin 2:3)
    c.chime(0.08, 'whoosh', false);
    const STROKE = 0.17;
    await tween(1300, (k) => {
      const s = -Math.cos(k * Math.PI * 2) * 0.5 + 0.5; // 0 .. 1 .. 0
      knife.position.copy(over0).addScaledVector(point, (s - 0.3) * STROKE * 2 * Math.sin(Math.min(1, k * 6) * (Math.PI / 2))).addScaledVector(edge, 0.075 * Math.min(1, k * 1.6));
    });

    // the blood runs into the mizrak, and it fills
    const from = skin.clone().addScaledVector(side, 0.08).addScaledVector(UP, -0.03);
    const stream = Math.max(0.02, Math.min(0.03, bowlAt.distanceTo(skin) * 0.03));
    const inBowl = bowlAt.clone().addScaledVector(UP, 0.12);
    const p1 = knife.position.clone();
    void tween(900, (k) => knife.position.lerpVectors(p1, away, ease(k))).then(() => (knife.visible = false), () => undefined);
    c.chime(0.15, 'pour', false);
    void liquid(life, from, inBowl, { color: 0x5a0709, ms: 260, arc: 0.07, width: stream, hold: 1700, drops: 5, splash: 5, normal: UP });
    await c.sleep(260);
    blood.visible = true;
    await tween(1900, (k) => {
      blood.scale.set(0.75 + 0.25 * k, Math.max(0.05, k), 0.75 + 0.25 * k);
      blood.position.y = bloodY - 0.05 * (1 - k);
    });
    blood.scale.setScalar(1);
    blood.position.y = bloodY;
    await c.sleep(450);

    // up again, with the full mizrak in your hands (or back in the Kohen's)
    const hands = life.tools.hands;
    const to = new Vector3();
    await tween(1100, (k) => {
      view = 1 - k;
      if (o.receiver) to.copy(o.receiver.to);
      else hands.localToWorld(to.set(0.2, -0.45, -0.75));
      bowl.position.lerpVectors(bowlAt, to, ease(k));
      if (k > 0.6) left.visible = false;
    });
    vessel.removeFromParent();
    end();
  }

  /** The middle of the neck and the way from it to the head, level. */
  private neck(animal: Object3D, at: Vector3, along: Vector3, bound: boolean): void {
    const bones = new Map<string, Object3D>();
    animal.traverse((b) => {
      if ((b as { isBone?: boolean }).isBone) bones.set(b.name.replace(/\./g, ''), b);
    });
    const head = bones.get('head');
    const low = bones.get('neck_01') ?? bones.get('neck1');
    if (head && low) {
      const a = low.getWorldPosition(new Vector3());
      const b = head.getWorldPosition(new Vector3());
      // the ring holds the lower neck: the knife is between it and the head
      at.lerpVectors(a, b, bound ? 0.8 : 0.5);
      along.subVectors(b, a).setY(0).normalize();
      // a head held to one side: the body's own line is the way
      const body = new Vector3(1, 0, 0).transformDirection(animal.matrixWorld).setY(0).normalize();
      if (along.dot(body) < 0.8) along.copy(body);
      return;
    }
    const box = extent(animal);
    along.set(1, 0, 0).transformDirection(animal.matrixWorld).setY(0).normalize();
    const s = box.getSize(new Vector3());
    box.getCenter(at).addScaledVector(along, Math.max(s.x, s.z) * 0.28);
  }
}
