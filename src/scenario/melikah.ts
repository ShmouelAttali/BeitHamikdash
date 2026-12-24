import { CanvasTexture, Euler, Group, Matrix4, Mesh, MeshPhysicalMaterial, type Object3D, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { cinema } from '../engine/cinema';
import type { Experience } from '../engine/experience';
import { PosableDove, type NeckPose } from '../world/dove';
import { bloodMark, liquid } from './blood';
import { handModel } from './hands';
import type { Ctx } from './runner';

/**
 * The bird korbanot, in your own hands: the bird is carried to the Mizbeach, its melikah is done with the
 * thumbnail from the back of the neck, and its blood is given on the wall from the bird itself, with no
 * vessel (Zevachim 6:4–6, 64b–65a; Rambam, Ma'aseh HaKorbanot 6:20–23, 7:6–9).
 *
 * Kept restrained, for children. ASSUMPTION: the Gemara has one hand hold the feet and the wings between
 * its fingers and do the melikah too (Zevachim 64b, "a hard avodah"); here the left hand holds the body,
 * so that what is done can be seen.
 */

const UP = new Vector3(0, 1, 0);
const BLOOD = 0x7a0b0d;
const ease = (k: number) => k * k * (3 - 2 * k);

type V3 = [number, number, number];
/** One way of holding: where the bird is before the eyes, how it is turned, its neck, and the right hand by the neck. */
interface Hold {
  at: V3;
  turn: V3;
  neck: NeckPose;
  /** The right hand, from the middle of the neck, in the hands' own frame. */
  right: V3;
  rightTurn: V3;
  /** Where the parted head is, from the middle of the neck (an olah). */
  head?: V3;
  /** How far round it is turned there, so that its end is away from the eyes. */
  headTurn?: number;
}

/** From the right, the fingers round the throat and the thumb along the back of the neck. */
const RIGHT_ON_NECK: V3 = [0.065, -0.025, 0.135];
const THUMB_UP: V3 = [0.03, 0.52, -1.62];
const CARRY: Hold = { at: [-0.03, -0.37, -0.82], turn: [0.1, 0.55, 0], neck: { bend: 0, turn: 0, stretch: 0 }, right: [0.14, -0.14, 0.13], rightTurn: [0.3, 0.7, Math.PI - 0.9] };
const READY: Hold = { at: [-0.12, -0.2, -0.72], turn: [0.25, 0, 0], neck: { bend: -0.75, turn: 0, stretch: 0.03 }, right: RIGHT_ON_NECK, rightTurn: THUMB_UP };
/** The thumb presses on the back of the neck, and the head goes down. */
const PRESSED: Hold = { ...READY, at: [-0.12, -0.215, -0.72], neck: { bend: -1.35, turn: 0, stretch: 0.02 }, rightTurn: [-0.3, 0.52, -1.75] };
/** After the melikah: a chatat's head stays joined and hangs. */
const HANGS: Hold = { ...CARRY, right: [0.2, -0.16, 0.16], at: [-0.04, -0.38, -0.8], turn: [0.1, 0.35, 0], neck: { bend: -1.75, turn: 0, stretch: 0 } };
/** An olah's head is in the right hand. */
const PARTED: Hold = { ...CARRY, at: [-0.14, -0.36, -0.8], turn: [0.1, 0.35, 0], neck: { bend: -0.75, turn: 0, stretch: 0 }, right: [0.27, -0.03, 0.15], rightTurn: THUMB_UP, head: [0.21, 0, 0.02], headTurn: -0.6 };

export class BirdInHands {
  /** Give this to `c.carry` (at the eyes' own place). */
  readonly root = new Group();
  readonly dove = new PosableDove();
  private left = handModel(-1, 'relaxed', 1.6);
  private rightOpen = handModel(1, 'relaxed', 1.6);
  private rightGrip = handModel(1, 'grip', 1.6);
  private right = new Group();
  private now: Hold = CARRY;
  private t = 0;
  /** How much it still moves by itself (alive in the hands). */
  private alive = 1;
  private stop: (() => void) | null = null;

  constructor(private life: Experience) {
    this.right.add(this.rightOpen, this.rightGrip);
    this.left.rotation.order = this.right.rotation.order = 'YXZ';
    this.root.add(this.dove.root, this.left, this.right);
    this.root.name = 'bird-in-hands';
    this.grip(false);
    this.show(CARRY);
  }

  /** Take it in the hands: they come up with it into sight. */
  take(c: Ctx): void {
    c.carry(this.root, { position: new Vector3() });
    let k = 0;
    this.stop?.();
    this.stop = this.life.addUpdatable({
      update: (dt: number) => {
        this.t += dt;
        if (k < 1) {
          k = Math.min(1, k + dt / 0.6);
          this.root.position.y = -0.45 * (1 - ease(k));
        }
        if (this.alive) this.show(this.now);
      },
    });
    c.onEnd(() => this.stop?.());
  }

  /** Every part where a hold (or one between two) has it. */
  private show(h: Hold): void {
    const { dove } = this;
    const t = this.t;
    const a = this.alive;
    dove.root.position.set(...h.at);
    dove.root.rotation.set(...h.turn);
    // it looks about, a quick turn and then still, and breathes
    const look = Math.sin(Math.floor(t * 0.7) * 2.4) * 0.6;
    const last = Math.sin((Math.floor(t * 0.7) - 1) * 2.4) * 0.6;
    const f = Math.min(1, ((t * 0.7) % 1) * 7);
    dove.pose({ bend: h.neck.bend + a * 0.04 * Math.sin(t * 2.1), turn: h.neck.turn + a * (last + (look - last) * ease(f)), stretch: h.neck.stretch });
    dove.root.scale.setScalar(1 + a * 0.008 * Math.sin(t * 7));
    dove.root.updateMatrix();
    // the left hand under its body, the arm from the lower left
    const palm = new Vector3(-0.015, -0.085, 0).applyMatrix4(dove.root.matrix);
    const yaw = -0.55 + h.turn[1] * 0.5;
    this.left.rotation.set(0.25, yaw, Math.PI);
    this.left.position.copy(palm).add(new Vector3(0, -0.03, 0.12).applyEuler(new Euler(0.25, yaw, 0, 'YXZ')));
    const neck = dove.neckAt().applyMatrix4(dove.root.matrix);
    this.right.position.copy(neck).add(new Vector3(...h.right));
    this.right.rotation.set(...h.rightTurn);
    if (h.head) {
      // turned about its own end of the neck
      const n = dove.neckAt();
      dove.head.rotation.y = h.headTurn ?? 0;
      dove.head.position.set(...h.head).applyQuaternion(dove.root.quaternion.clone().invert());
      dove.head.position.add(n).sub(n.applyQuaternion(dove.head.quaternion));
    }
  }

  private mix(a: Hold, b: Hold, k: number): Hold {
    const l = (x: number, y: number) => x + (y - x) * k;
    const v = (x: V3, y: V3): V3 => [l(x[0], y[0]), l(x[1], y[1]), l(x[2], y[2])];
    return {
      at: v(a.at, b.at),
      turn: v(a.turn, b.turn),
      neck: { bend: l(a.neck.bend, b.neck.bend), turn: l(a.neck.turn, b.neck.turn), stretch: l(a.neck.stretch, b.neck.stretch) },
      right: v(a.right, b.right),
      rightTurn: v(a.rightTurn, b.rightTurn),
      head: a.head || b.head ? v(a.head ?? [0, 0, 0], b.head ?? [0, 0, 0]) : undefined,
      headTurn: l(a.headTurn ?? 0, b.headTurn ?? 0),
    };
  }

  /** Go from the present hold to another over `ms`. */
  async to(c: Ctx, h: Hold, ms: number): Promise<void> {
    const from = this.now;
    await tween(this.life, c, ms, (k) => {
      this.now = this.mix(from, h, ease(k));
      this.show(this.now);
    });
  }

  private grip(on: boolean): void {
    this.rightGrip.visible = on;
    this.rightOpen.visible = !on;
  }

  /** The melikah: the thumbnail on the back of the neck. An olah's head comes off, a chatat's does not (Zevachim 6:4–5). */
  async melikah(c: Ctx, olah: boolean, view: View): Promise<void> {
    const back = await lookFrom(this.life, c, view);
    const quiet = this.alive;
    await Promise.all([
      this.to(c, READY, 1100),
      tween(this.life, c, 1100, (k) => {
        this.alive = quiet * (1 - k);
        if (k > 0.6) this.grip(true);
      }),
    ]);
    await c.sleep(350);
    c.chime(0.05, 'place', false);
    await this.to(c, PRESSED, 650);
    const neck = this.neckInWorld();
    void liquid(this.life, neck, neck.clone().addScaledVector(UP, -0.5), { color: BLOOD, ms: 260, arc: 0, width: 0.006, hold: 250, drops: 3, splash: 0 });
    await c.sleep(300);
    if (olah) this.dove.part();
    await this.to(c, olah ? PARTED : HANGS, 900);
    if (!olah) this.grip(false);
    await back();
  }

  neckInWorld(): Vector3 {
    this.dove.root.updateWorldMatrix(true, false);
    return this.dove.root.localToWorld(this.dove.neckAt());
  }

  /** A hold like `h` but with the neck (or the parted head's end) at a point of the world. */
  private touching(h: Hold, at: Vector3, byHead = false): Hold {
    const { hands } = this.life.tools;
    hands.updateWorldMatrix(true, false);
    const p = hands.worldToLocal(at.clone());
    const keep = this.now;
    this.show(h);
    const n = this.dove.neckAt().applyMatrix4(this.dove.root.matrix);
    if (byHead && h.head) n.add(new Vector3(...h.head));
    this.show(keep);
    const d = p.sub(n);
    return { ...h, at: [h.at[0] + d.x, h.at[1] + d.y, h.at[2] + d.z] };
  }

  /** Haza'ah: the bird itself is swung toward the wall, and its blood is sprinkled there (Zevachim 64b). */
  async sprinkle(c: Ctx, wall: WallBlood, view: View): Promise<void> {
    const back = await lookFrom(this.life, c, view);
    const h = this.now;
    const drawn: Hold = { ...h, at: [0.12, -0.36, -0.55], turn: [0.1, 0.9, 0.25] };
    const flung: Hold = { ...h, at: [-0.02, -0.2, -0.95], turn: [0.1, 1.35, -0.35] };
    await this.to(c, drawn, 550);
    c.chime(0.2, 'blood');
    c.feel('fling');
    const swing = this.to(c, flung, 260);
    await c.sleep(150);
    const from = this.neckInWorld();
    const fly = [0, 1, 2].map((i) =>
      liquid(this.life, from, wall.splash.clone().add(new Vector3((i - 1) * 0.1, (i % 2) * 0.12, (i - 1) * 0.16)), {
        color: BLOOD, ms: 240 + i * 50, arc: 0.12, width: 0.018, drops: 8, splash: 8, normal: wall.normal,
      }));
    await swing;
    await c.sleep(120);
    wall.sprinkled();
    await this.to(c, h, 600);
    await Promise.all(fly);
    await back();
  }

  /** Mitzui: the neck is pressed to the wall, and the blood drains down it. An olah's head first, then its body. */
  async squeeze(c: Ctx, wall: WallBlood, view: View): Promise<void> {
    const back = await lookFrom(this.life, c, view);
    const h = this.now;
    for (const byHead of this.dove.parted ? [true, false] : [false]) {
      const run = wall.runs[byHead ? 1 : 0];
      // the body turned to the wall, so that its neck comes to the stone
      const pose: Hold = byHead ? h : { ...h, turn: [0.1, 1.25, 0], neck: { ...h.neck, bend: this.dove.parted ? -0.75 : -1.9 } };
      const on = this.touching(pose, run.top.clone().addScaledVector(wall.normal, 0.05), byHead);
      await this.to(c, on, 800);
      c.chime(0.08, 'pour');
      void run.flow(this.life, 2200);
      // pressed, a little, twice
      for (let i = 0; i < 2; i++) {
        await this.to(c, { ...on, at: [on.at[0], on.at[1] - 0.025, on.at[2] - 0.015] }, 320);
        await this.to(c, on, 320);
      }
      await c.sleep(byHead ? 200 : 700);
      await this.to(c, h, 650);
    }
    wall.pool?.show(700);
    await c.sleep(700);
    await back();
  }

  /** The crop with its feathers, thrown down to the place of the ashes (Vayikra 1:16). */
  async throwCrop(c: Ctx, crop: Object3D, to: Vector3): Promise<void> {
    const from = this.neckInWorld();
    crop.position.copy(from);
    this.life.scene.add(crop);
    c.onEnd(() => crop.removeFromParent());
    c.chime(0.12, 'whoosh');
    await tween(this.life, c, 1100, (k) => {
      crop.position.lerpVectors(from, to, k);
      crop.position.y += 1.6 * 4 * k * (1 - k);
      crop.rotation.set(k * 9, k * 5, 0);
    });
    c.chime(0.1, 'place', false);
  }

  /** What is thrown on the fire: the head, then the body, with its wings and feathers (Zevachim 6:5; Vayikra 1:17). */
  forFire(): Group {
    const g = new Group();
    this.dove.root.updateWorldMatrix(true, true);
    this.dove.root.matrixWorld.decompose(g.position, g.quaternion, g.scale);
    for (const part of [this.dove.head, this.dove.body]) {
      const p = part.clone();
      // its middle at its own origin, so that it turns and lands about itself
      const mid = part === this.dove.head ? this.dove.neckAt() : new Vector3();
      for (const ch of p.children) ch.position.sub(mid);
      p.position.add(mid);
      g.add(p);
    }
    g.userData.pieces = true;
    return g;
  }

  /** The hands go down with it, out of sight. */
  async lower(c: Ctx): Promise<void> {
    await tween(this.life, c, 700, (k) => (this.root.position.y = -0.7 * ease(k)));
    c.drop();
  }
}

/** Run `f` with 0 .. 1 over `ms`, on the game's clock. */
async function tween(life: Experience, c: Ctx, ms: number, f: (k: number) => void): Promise<void> {
  let t = 0;
  const stop = life.addUpdatable({
    update: (dt: number) => {
      if (t >= ms) return;
      t += dt * 1000;
      f(Math.min(1, t / ms));
    },
  });
  try {
    await c.until(() => t >= ms);
  } finally {
    stop();
  }
}

/** Where the eyes are for a while, and what they look at. */
export interface View {
  eye: Vector3;
  look: Vector3;
}

/** The eyes go to a view; the function it gives brings them back (and so does the end of the step). */
async function lookFrom(life: Experience, c: Ctx, v: View): Promise<() => Promise<void>> {
  const from = { p: new Vector3(), q: new Quaternion() };
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(v.eye, v.look, UP));
  let k = 0;
  let started = false;
  void cinema.play((_, cam) => {
    if (!started) {
      started = true;
      from.p.copy(cam.position);
      from.q.copy(cam.quaternion);
    }
    cam.position.lerpVectors(from.p, v.eye, ease(k));
    cam.quaternion.slerpQuaternions(from.q, q, ease(k));
  }, Infinity);
  c.onEnd(() => cinema.stop());
  await tween(life, c, 700, (x) => (k = x));
  return async () => {
    await tween(life, c, 600, (x) => (k = 1 - x));
    cinema.stop();
  };
}

let dripsTex: CanvasTexture | null = null;
/** Thin runs of blood of different lengths, from the top of the picture down. */
function drips(): CanvasTexture {
  if (dripsTex) return dripsTex;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 512;
  const g = cv.getContext('2d')!;
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineCap = 'round';
  // the smear where the neck was pressed
  for (const [x, y, rx, ry, a] of [[62, 30, 26, 15, -0.2], [74, 40, 20, 13, 0.4], [50, 44, 16, 11, 0.1], [66, 56, 13, 14, 0], [92, 26, 5, 4, 0], [34, 28, 4, 5, 0]]) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    g.fill();
  }
  for (const [x, len, w] of [[63, 485, 10], [51, 300, 7], [78, 390, 8], [42, 140, 5], [88, 190, 5]]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, 40);
    g.bezierCurveTo(x + 5, len * 0.35, x - 5, len * 0.65, x + 2, len);
    g.stroke();
    g.beginPath();
    g.arc(x + 2, len, w * 0.75, 0, Math.PI * 2);
    g.fill();
  }
  return (dripsTex = new CanvasTexture(cv));
}

/** Blood that runs down a wall from `top`, `long` amot. */
class Run {
  readonly mesh: Mesh;
  private shown = { value: 0 };

  constructor(readonly top: Vector3, normal: Vector3, long: number, wide: number) {
    const mat = new MeshPhysicalMaterial({
      color: BLOOD, alphaMap: drips(), transparent: true, depthWrite: false, roughness: 0.45,
      specularIntensity: 0.5, envMapIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -3,
    });
    mat.onBeforeCompile = (s) => {
      s.uniforms.shown = this.shown;
      s.fragmentShader = `uniform float shown;\n${s.fragmentShader}`.replace(
        '#include <alphamap_fragment>',
        `#include <alphamap_fragment>
        if (1.0 - vAlphaMapUv.y > shown * (0.86 + 0.14 * sin(vAlphaMapUv.x * 31.0))) discard;`,
      );
    };
    this.mesh = new Mesh(new PlaneGeometry(wide, long).translate(0, -long / 2, 0), mat);
    // (as far from the wall as bloodMark is: boxes are drawn a little larger than they are)
    this.mesh.position.copy(top).addScaledVector(normal, 0.062);
    this.mesh.lookAt(this.mesh.position.clone().add(normal));
    this.mesh.renderOrder = 3;
    this.mesh.userData.collision = 'none';
    this.mesh.visible = false;
  }

  set(k: number): void {
    this.shown.value = k * 1.4;
    this.mesh.visible = k > 0;
  }

  flow(life: Experience, ms: number): void {
    let t = 0;
    const stop = life.addUpdatable({
      update: (dt: number) => {
        t += dt * 1000;
        const k = Math.min(1, t / ms);
        this.set(Math.max(0.01, 1 - (1 - k) ** 2));
        if (k >= 1) stop();
      },
    });
  }
}

/** A bird's blood on the wall of the Mizbeach: what was sprinkled (a chatat), and what drained down. */
export class WallBlood {
  readonly group = new Group();
  readonly splash: Vector3;
  readonly runs: Run[];
  readonly pool: ReturnType<typeof bloodMark> | null = null;
  private mark: ReturnType<typeof bloodMark> | null = null;

  /** `drain`: where the neck is pressed; `floor`: the height the blood runs down to, with a pool there on the yesod. */
  constructor(readonly normal: Vector3, o: { drain: Vector3[]; long: number; splash?: Vector3; pool?: Vector3 }) {
    this.splash = o.splash ?? o.drain[0];
    this.runs = o.drain.map((p) => new Run(p, normal, o.long, 0.3));
    this.group.add(...this.runs.map((r) => r.mesh));
    if (o.splash) this.group.add((this.mark = bloodMark(o.splash, normal, 0.75, 9)));
    if (o.pool) this.group.add((this.pool = bloodMark(o.pool, UP, 0.6, 3)));
  }

  sprinkled(): void {
    this.mark?.show(200);
  }

  hide(): void {
    this.runs.forEach((r) => r.set(0));
    this.mark?.hide();
    this.pool?.hide();
  }

  /** All of it, at once (the step was skipped, or watched). */
  show(): void {
    this.runs.forEach((r) => r.set(1));
    this.mark?.show(1);
    this.pool?.show(1);
  }
}
