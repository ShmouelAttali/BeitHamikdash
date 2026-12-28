import { Group, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, DoubleSide, Quaternion, Vector3, type Camera } from 'three';
import type { Experience } from '../engine/experience';
import type { Person } from '../world/people';
import { holdBowl, letGo } from './blood-row';
import { liquid } from './blood';
import { fistAt, fistPlace, ownHand, palmAt, type OwnHand } from './hands';
import { jugModel } from './models';
import { ease, ownScene, tweens, type Tween } from './own-scene';
import type { Ctx } from './runner';

/**
 * The wine of the nesachim: the jug is always in somebody's hand. Its handle is toward -X, its spout toward +X
 * (models.ts); here it is a little smaller than the one drawn there.
 */
const SIZE = 0.7;
const UP = new Vector3(0, 1, 0);
/** In the jug's own frame, in amot: the back of the handle, the lip of the spout, and the side of the belly. */
const HANDLE = new Vector3(-0.26, 0.27, 0).multiplyScalar(SIZE);
const SPOUT = new Vector3(0.17, 0.47, 0).multiplyScalar(SIZE);
const BELLY = new Vector3(0.13, 0.1, -0.12).multiplyScalar(SIZE);
/** The fist round the handle: the thumb up, the forearm coming from behind and from the right. */
const FINGERS = new Vector3(0.75, 0.1, -0.65);
/** The same fist when the jug pours to the left: the forearm still comes from you. */
const FINGERS_POUR = new Vector3(0.12, 0.05, 1);
/** How far it is tipped to pour. */
const TIP = -1.2;
const HELD = new Vector3(0.34, -0.66, -0.92);
const HELD_TURN = new Quaternion().setFromAxisAngle(UP, Math.PI / 2); // the spout ahead, the handle to you

/** The jug in your two hands: the right one round its handle, the left steadying it. */
export class HeldJug extends Group {
  readonly jug = jugModel();
  readonly right: OwnHand = ownHand(1, 'grip');
  readonly left: OwnHand = ownHand(-1, 'open');
  constructor() {
    super();
    this.jug.scale.setScalar(SIZE);
    fistAt(this.right, 1, HANDLE, UP, FINGERS);
    this.right.carries = this.jug;
    palmAt(this.left, BELLY, new Vector3(0.95, 0, 0.3), new Vector3(0, 0.55, 0.85));
    this.add(this.jug, this.right, this.left);
    this.traverse((o) => (o.userData.collision = 'none'));
  }
}

/** Carry it before you; `from`: where it is now (in someone else's hands), and it comes to yours from there. */
export async function carryJug(life: Experience, c: Ctx, from?: Object3D): Promise<HeldJug> {
  const held = new HeldJug();
  const view = life.tools.hands;
  view.updateWorldMatrix(true, false);
  const p0 = from ? view.worldToLocal(from.getWorldPosition(new Vector3())) : HELD.clone();
  const q0 = from ? view.getWorldQuaternion(new Quaternion()).invert().multiply(from.getWorldQuaternion(new Quaternion())) : HELD_TURN.clone();
  c.carry(held, { position: p0 });
  held.quaternion.copy(q0);
  if (from)
    await tweens(life, c)(650, (k) => {
      held.position.lerpVectors(p0, HELD, ease(k));
      held.quaternion.slerpQuaternions(q0, HELD_TURN, ease(k));
    });
  else held.quaternion.copy(HELD_TURN);
  return held;
}

/** Where the jug stands to pour into a cup whose rim is at `cup`, for one who stands toward `toMe` from it. */
const over = (cup: Vector3, toMe: Vector3) => cup.clone().addScaledVector(toMe, 0.27).setY(cup.y + 0.24);
const facing = (toMe: Vector3, tip: number) =>
  new Quaternion().setFromAxisAngle(UP, Math.atan2(toMe.z, -toMe.x)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), tip));

/** It is tipped over the spout and the wine runs down into the cup; then it stands straight again, empty. */
async function tipIt(life: Experience, tween: Tween, jug: Object3D, cup: Vector3, turn: (tip: number) => void): Promise<void> {
  await tween(900, (k) => turn(TIP * ease(k)));
  jug.updateWorldMatrix(true, false);
  const lip = jug.localToWorld(SPOUT.clone().divideScalar(SIZE));
  await liquid(life, lip, cup.clone().setY(cup.y - 0.2), { color: 0x4a0b1c, ms: 220, arc: 0.02, width: 0.016, hold: 2100, drops: 4, splash: 6, normal: UP.clone(), opacity: 0.92 });
  jug.getObjectByName('wine')!.visible = false;
  await tween(700, (k) => turn(TIP * (1 - ease(k))));
}

/**
 * You bend down to the silver cup with the holes in its bottom, and pour from the jug in your hand: a short
 * scene from your own eyes (own-scene.ts). `cup`: the middle of its rim.
 */
export async function pourYourself(life: Experience, c: Ctx, held: HeldJug, cup: Vector3): Promise<void> {
  const toMe = new Vector3(life.eye.x - cup.x, 0, life.eye.z - cup.z).normalize();
  // the jug comes from your right and pours to the left, so that you see the spout, the wine and the cup
  const from = new Vector3().crossVectors(UP, toMe).multiplyScalar(0.95).addScaledVector(toMe, 0.25).normalize();
  const eye = cup.clone().addScaledVector(toMe, 0.8).addScaledVector(from, -0.22).setY(cup.y + 1.25);
  const goal = over(cup, from);
  const grip = (k: number) => {
    fistAt(held.right, 1, HANDLE, UP, FINGERS.clone().lerp(FINGERS_POUR, k));
    held.left.visible = k < 0.25;
  };
  const view = life.tools.hands;
  const [p, q] = [new Vector3(), new Quaternion()];
  life.scene.attach(held);
  let pouring = false;
  const bending = (k: number, _cam: Camera) => {
    if (pouring) return;
    // as it is held before you, and from there to over the cup
    view.updateWorldMatrix(true, false);
    p.copy(HELD).applyMatrix4(view.matrixWorld);
    view.getWorldQuaternion(q).multiply(HELD_TURN);
    const out = ease(Math.max(0, Math.min(1, (k - 0.35) / 0.65)));
    held.position.lerpVectors(p, goal, out);
    held.quaternion.slerpQuaternions(q, facing(from, 0), out);
    grip(out);
  };
  bending(0, null!);
  await ownScene(
    life, c, eye, cup.clone().setY(cup.y - 0.05),
    async (tween) => {
      pouring = true;
      c.chime(0.25, 'pour');
      await tipIt(life, tween, held.jug, cup, (tip) => held.quaternion.copy(facing(from, tip)));
      pouring = false;
    },
    bending,
  );
  view.add(held);
  grip(0);
  held.position.copy(HELD);
  held.quaternion.copy(HELD_TURN);
}

/** One of the others with a jug: he carries it in both hands, hands it over, or pours it himself. */
export class JugOf {
  readonly jug = jugModel();
  private mode: 'none' | 'carry' | 'give' | 'pour' = 'none';
  private give = 0;
  private stop: () => void;
  constructor(private life: Experience, private p: Person) {
    this.jug.scale.setScalar(SIZE);
    this.jug.traverse((o) => (o.userData.collision = 'none'));
    this.stop = life.addUpdatable({ update: (dt) => this.update(dt) });
  }
  /** He has it in his hands (`give`: he holds it out). */
  hold(give = false): void {
    if (this.mode === 'none') this.life.scene.add(this.jug);
    this.mode = give ? 'give' : 'carry';
    this.update(0);
  }
  private update(dt: number): void {
    if (this.mode !== 'carry' && this.mode !== 'give') return;
    this.give += ((this.mode === 'give' ? 1 : 0) - this.give) * Math.min(1, dt * 4);
    const yaw = this.p.root.rotation.y;
    const to = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    this.jug.position.copy(this.p.root.position).addScaledVector(to, 0.62 + 0.3 * this.give).add(new Vector3(0, 2.0 + 0.1 * this.give, 0));
    this.jug.rotation.set(0, yaw + Math.PI / 2, 0);
    this.jug.visible = this.p.root.visible;
    holdBowl(this.p, this.jug.position);
  }
  /** He stands before the cup and pours: the right hand round the handle. */
  async pour(c: Ctx, cup: Vector3): Promise<void> {
    const tween = tweens(this.life, c);
    const toMe = this.p.root.position.clone().sub(cup).setY(0).normalize();
    const goal = over(cup, toMe);
    goal.y += 0.5; // (he stands upright)
    const p0 = this.jug.position.clone();
    const q0 = this.jug.quaternion.clone();
    this.mode = 'pour';
    letGo(this.p);
    const hand = () => {
      const q = this.jug.quaternion;
      this.p.put(1, fistPlace(1, HANDLE.clone().applyQuaternion(q).add(this.jug.position), UP.clone().applyQuaternion(q), FINGERS.clone().applyQuaternion(q)));
    };
    await tween(900, (k) => {
      this.jug.position.lerpVectors(p0, goal, ease(k));
      this.jug.quaternion.slerpQuaternions(q0, facing(toMe, 0), ease(k));
      hand();
    });
    await tipIt(this.life, tween, this.jug, cup, (tip) => {
      this.jug.quaternion.copy(facing(toMe, tip));
      hand();
    });
    this.p.put(1, null);
    this.hold();
  }
  /** It isn't in his hands any more. */
  away(): void {
    if (this.mode !== 'none') letGo(this.p);
    this.mode = 'none';
    this.jug.removeFromParent();
  }
  end(): void {
    this.away();
    this.stop();
  }
}

/** The cloth the segan waves at the corner when the wine is poured, a sign for the Levi'im to sing (Tamid 7:3). */
export function sudar(): Mesh {
  const g = new PlaneGeometry(0.75, 0.95, 6, 8);
  g.translate(0, -0.42, 0);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 9) * 0.05 * (0.4 - at.getY(i)));
  g.computeVertexNormals();
  const rest = at.clone();
  const m = new Mesh(g, new MeshStandardMaterial({ color: 0xf3efe4, roughness: 0.95, side: DoubleSide }));
  m.castShadow = true;
  m.userData.collision = 'none';
  // it is waved: the lower it hangs from the hand, the further it swings
  m.onBeforeRender = () => {
    const t = performance.now() / 1000;
    for (let i = 0; i < at.count; i++) {
      const down = Math.max(0, 0.05 - rest.getY(i));
      at.setZ(i, rest.getZ(i) + Math.sin(t * 5 - down * 4 + rest.getX(i) * 3) * 0.28 * down);
      at.setX(i, rest.getX(i) * (1 - 0.25 * down) + Math.sin(t * 2.5 - down * 2) * 0.22 * down);
    }
    at.needsUpdate = true;
  };
  return m;
}
