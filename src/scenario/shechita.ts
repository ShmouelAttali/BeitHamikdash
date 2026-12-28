import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Box3, Object3D, Quaternion, Raycaster, SkinnedMesh, Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import type { Experience } from '../engine/experience';
import { liquid } from './blood';
import type { Person } from '../world/people';
import { holdBowl, KNEEL, letGo } from './blood-row';
import { fistAt, ownHand, palmAt } from './hands';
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
const ORIGIN = new Vector3();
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
  const blade = new Mesh(geo, new MeshPhysicalMaterial({ color: 0xcfd4d8, metalness: 1, roughness: 0.38, envMapIntensity: 0.75, side: 2 }));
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
  /**
   * Someone else receives the blood: the shechita is kosher by anyone, but from the receiving on it is
   * the Kohanim's (Zevachim 2:1; Pesachim 5:6). He comes to the animal's head, bends down and holds the
   * bowl himself, and stands up with it; it stays in his hands.
   */
  receiver?: { who: Person; bowl: Object3D };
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

    // the knife lies across the neck from the throat's side, a little aslant as a right hand holds it, its
    // point a little raised, its edge down
    const tilt = 0.3;
    const across = side.clone().multiplyScalar(-Math.cos(0.25)).addScaledVector(onRight, -Math.sin(0.25));
    const point = across.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(UP, Math.sin(tilt));
    const edge = new Vector3().crossVectors(point, new Vector3().crossVectors(UP, point)).normalize();
    if (edge.y > 0) edge.negate();
    const back = edge.clone().negate();
    const meshes = skins(animal);
    for (const m of meshes) (m as Partial<SkinnedMesh>).computeBoundingSphere?.();
    const ray = new Raycaster(T.clone().addScaledVector(back, 3), edge);
    const hit = ray.intersectObjects(meshes, false)[0];
    const skin = hit?.point ?? T.clone().addScaledVector(back, 0.12);

    // ---------- the knife, in your right hand ----------
    const knife = add(new Group());
    const right = ownHand(1, 'grip');
    // the fist round the handle, the wrist a little back, so the arm comes down to it from your shoulder
    fistAt(right, 1, new Vector3(0, -0.005, 0.03), new Vector3(0, 0, -1), new Vector3(0, -1, -0.1));
    right.rotateX(0.45);
    right.position.set(0, -0.005, 0.03).sub(new Vector3(0, -0.066, -0.155).applyQuaternion(right.quaternion));
    const blade = knifeModel();
    knife.add(blade, right);
    right.carries = blade;
    right.round = true;
    knife.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(back, point.clone().negate()), back, point.clone().negate()));
    const over0 = skin.clone().addScaledVector(back, 0.05).addScaledVector(point, -0.36); // the blade over the neck
    const away = over0.clone().addScaledVector(side, 0.02).addScaledVector(onRight, 0.24).addScaledVector(UP, 0.07);
    const aside = T.clone().addScaledVector(side, 0.72).addScaledVector(onRight, 0.62).setY(o.floor + 0.08);

    // ---------- the bowl: beside the throat, a little below the cut, on the floor if the neck lies low ----------
    const bowl = add(new Group());
    const vessel = o.receiver?.bowl ?? mizrakModel();
    vessel.visible = true;
    const blood = vessel.getObjectByName('blood')!;
    blood.visible = false;
    const bloodY = blood.position.y;
    const low = Math.max(o.floor + 0.13, skin.y - 0.6);
    // clear of the throat, however thick the neck: the widest it is at the bowl's own height
    let out = 0.12;
    for (const dy of [0.1, 0.25]) {
      for (const da of [0, 0.2, 0.4]) {
        ray.set(T.clone().addScaledVector(side, 3).addScaledVector(along, da).setY(low + dy), side.clone().negate());
        const h = ray.intersectObjects(meshes, false)[0];
        if (h && h.distance < 3) out = Math.max(out, 3 - h.distance);
      }
    }
    const bowlAt = T.clone().addScaledVector(side, Math.min(0.8, out + 0.27)).addScaledVector(along, 0.24).setY(low);

    // your other hand: under the bowl's rim, or (when a Kohen receives) keeping the animal's head still
    const left = add(ownHand(-1, 'open'));
    const holds = (h: Object3D, s: 1 | -1) => {
      const from = onRight.clone().multiplyScalar(0.75 * s).addScaledVector(side, 0.65).normalize();
      palmAt(h, bowl.position.clone().add(s === 1 ? vessel.position : ORIGIN).addScaledVector(from, 0.17).addScaledVector(UP, 0.03), from.clone().negate().addScaledVector(UP, -0.25), from.clone().multiplyScalar(-0.75).addScaledVector(UP, 0.65));
    };
    const who = o.receiver?.who;
    const keepHead = () => {
      // on its head, or on its shoulder when the head is at your right (there the knife is)
      const h = T.clone().addScaledVector(along, along.dot(onRight) > 0 ? -0.42 : 0.34).addScaledVector(side, 0.02);
      ray.set(h.clone().addScaledVector(UP, 2), UP.clone().negate());
      const top = ray.intersectObjects(meshes, false)[0]?.point ?? h.addScaledVector(UP, 0.15);
      palmAt(left, top.addScaledVector(UP, 0.03), side.clone().negate().addScaledVector(onRight, 0.25).addScaledVector(UP, -0.2), UP.clone().negate());
    };
    if (who) keepHead();
    else left.carries = vessel; // the bowl is never away from the hand that brings it
    knife.position.copy(away);

    // the Kohen at the animal's head bends down with the bowl in both hands
    const stand = T.clone().addScaledVector(along, 1.3).addScaledVector(side, Math.min(0.8, out + 0.27) * 0.9).setY(o.floor);
    const chest = new Vector3();
    let bent = 0;
    if (who) {
      const at = { x: stand.x, z: stand.z };
      who.looksAtYou = false;
      who.speed = 3;
      let here = false;
      void who.walkTo(at.x, at.z).then(() => (here = true));
      await c.until(() => here);
      who.faceTowards(bowlAt.x, bowlAt.z);
      who.heldBoth = null;
      vessel.removeFromParent();
      life.scene.add(vessel);
    } else {
      vessel.position.set(0, 0, 0);
      bowl.add(vessel);
    }
    const inHands = () => {
      if (!who) return;
      who.root.position.y = o.floor - KNEEL * bent;
      const yaw = who.root.rotation.y;
      chest.copy(stand).add(new Vector3(Math.cos(yaw) * 0.9, 2.05, -Math.sin(yaw) * 0.9));
      bowl.position.lerpVectors(chest, bowlAt, bent);
      vessel.position.copy(bowl.position);
      holdBowl(who, bowl.position, bent);
    };
    if (who) {
      who.play('Idle_Loop', 0.3);
      const stop = life.addUpdatable({ update: inHands });
      c.onEnd(() => {
        stop();
        letGo(who);
        who.root.position.y = o.floor;
      });
      await tween(700, (k) => (bent = 0.85 * ease(k)));
    }

    // ---------- the view: down on your knees beside it, and back ----------
    const cam0 = { p: new Vector3(), q: new Quaternion() };
    const kneel = T.clone().addScaledVector(side, 0.88).addScaledVector(onRight, -0.05);
    // bent well down over it: both hands reach the neck, the bowl and the floor (an arm is about 1.2 long)
    kneel.y = Math.min(T.y + 1.12, o.floor + 1.88);
    const look = T.clone().addScaledVector(side, 0.4).addScaledVector(onRight, -0.06).addScaledVector(UP, -0.1);
    const up = bowlAt.clone();
    const kneelQ = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(kneel, look, UP));
    let view = 0;
    let started = false;
    // what your hands hold is placed from where you are, so it comes down and up with you
    const near = (out: Vector3, x: number, y: number, z: number) => out.copy(lens.p).add(new Vector3(x, y, z).applyQuaternion(lens.flat));
    const lens = { p: eye0.clone(), flat: new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(side, new Vector3(), UP)) };
    void cinema.play(
      (_, cam) => {
        if (!started) {
          started = true;
          cam0.p.copy(cam.position);
          cam0.q.copy(cam.quaternion);
        }
        const k = ease(view);
        cam.position.lerpVectors(cam0.p, kneel, k);
        cam.quaternion.slerpQuaternions(cam0.q, kneelQ, k);
        lens.p.copy(cam.position);
      },
      Infinity,
      true,
    );
    const p0 = new Vector3();
    const p1 = new Vector3();
    /** How far each has come from your chest to its place at the neck. */
    const ready = (k: number) => {
      knife.position.lerpVectors(near(p0, 0.32, -0.75, -0.65), away, ease(k));
      if (who) return;
      bowl.position.lerpVectors(near(p1, -0.2, -0.85, -0.65), bowlAt, ease(k));
      holds(left, -1);
    };
    await tween(1100, (k) => {
      view = k;
      ready(k);
    });
    if (who) await tween(350, (k) => (bent = 0.85 + 0.15 * ease(k)));
    await tween(750, (k) => knife.position.lerpVectors(away, over0, ease(k)));
    await c.sleep(300);

    // the whole length of the blade forward and back, without a pause and without pressing (Chullin 1:2, 2:3)
    c.chime(0.08, 'whoosh', false);
    const STROKE = 0.33;
    await tween(1700, (k) => {
      const s = 0.5 - 0.5 * Math.cos(k * Math.PI * 2); // 0 .. 1 .. 0
      knife.position.copy(over0).addScaledVector(point, s * STROKE).addScaledVector(edge, 0.08 * Math.min(1, k * 1.4));
    });

    // the blood runs into the mizrak, and it fills; the knife is laid down
    const from = skin.clone().addScaledVector(side, 0.08).addScaledVector(UP, -0.03);
    const stream = Math.max(0.02, Math.min(0.03, bowlAt.distanceTo(skin) * 0.03));
    const inBowl = bowlAt.clone().addScaledVector(UP, 0.12);
    const k1 = knife.position.clone();
    const q1 = knife.quaternion.clone();
    const flat = new Quaternion().setFromAxisAngle(side, Math.PI / 2).multiply(q1);
    void (async () => {
      await tween(800, (k) => {
        knife.position.lerpVectors(k1, aside, ease(k)).addScaledVector(UP, Math.sin(k * Math.PI) * 0.2);
        knife.quaternion.slerpQuaternions(q1, flat, ease(k) * 0.9);
      });
      // only now the fingers open, and leave it lying there
      right.carries = null;
      right.round = false;
      life.scene.attach(right);
      if (right.real.at.lengthSq()) {
        // just as it lies on the handle now
        right.position.copy(right.real.at);
        right.quaternion.copy(right.real.turn);
      }
      things.push(right);
      right.pose = 'relaxed';
      const h0 = right.position.clone();
      const hq = right.quaternion.clone();
      const rest = new Object3D(); // where it will lie
      if (who) {
        // back to your knee
        await tween(500, (k) => right.position.copy(h0).addScaledVector(UP, 0.35 * ease(k)).addScaledVector(side, 0.35 * ease(k)));
        right.visible = false;
        return;
      }
      // and the same hand comes to the bowl too
      await tween(650, (k) => {
        if (k > 0.5) right.pose = 'open';
        holds(rest, 1);
        right.position.lerpVectors(h0, rest.position, ease(k)).addScaledVector(UP, Math.sin(k * Math.PI) * 0.12);
        right.quaternion.slerpQuaternions(hq, rest.quaternion, ease(k));
      });
    })().catch(() => undefined);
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

    // up again, with the full mizrak in your hands (or the Kohen with it in his)
    const to = new Vector3();
    if (who) left.visible = false;
    await tween(1300, (k) => {
      view = 1 - k;
      if (who) {
        bent = 1 - ease(k);
        return;
      }
      life.tools.hands.localToWorld(to.set(0.1, -0.45, -0.75));
      bowl.position.lerpVectors(up, to, ease(k));
      holds(left, -1);
      holds(right, 1);
    });
    if (!who) vessel.removeFromParent();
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
