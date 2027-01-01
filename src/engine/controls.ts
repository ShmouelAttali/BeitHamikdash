import { Box3, Camera, Euler, Vector2, Vector3 } from 'three';
import { PhysicsWorld, type CharacterOptions, type CharacterState, type GroundFn } from './physics/world';
import type { Surface } from './physics/tags';

/** World units are amot (1 amah ≈ 48 cm). */
export const EYE_HEIGHT = 3.35; // the eyes of a man of 3.66 amot, like the Kohanim round him (~1.6 m)
const WALK_SPEED = 4; // amot per second (~2 m/s)
const RUN_SPEED = 18; // Shift: fast, so crossing Har HaBayit isn't a wait
const XR_RUN_SPEED = 9; // in VR, fast motion you don't make yourself is hard on the stomach
const PLAYER_RADIUS = 0.6;
const PLAYER_HEIGHT = 3.75; // head clears the eye level
const LOOK_SPEED_MOUSE = 0.0022;
const LOOK_SPEED_TOUCH = 0.004;
const ACCEL = 16; // how quickly walking reaches full speed (1/s)
const DECEL = 14;
const MAX_STEP_UP = 1.2; // can climb stairs up to this rise per step
const MAX_DROP = 1.3; // won't walk off a higher edge (keeps kids on the Mizbeach and the steps)
const STRIDE_WALK = 1.5; // amot between footsteps
const RUN_CADENCE = 3; // footsteps per second at a run: going faster makes each step longer, not quicker

const STICK_RADIUS = 60; // px
const LOOK_STICK_RATE = 1.9; // radians per second at full tilt

export type { GroundFn };
export interface StickState {
  active: boolean;
  ox: number;
  oy: number;
  dx: number;
  dy: number;
}

/**
 * First-person walking for keyboard+mouse (pointer lock) and touch
 * (left half = virtual joystick, right half = look).
 * Movement itself is done by the PhysicsWorld (walls, steps, ramps, ledges, bounds).
 */
export class PlayerController {
  readonly position = new Vector3(0, 0, 0);
  readonly physics: PhysicsWorld;
  readonly character: CharacterState;
  readonly options: CharacterOptions = {
    radius: PLAYER_RADIUS, height: PLAYER_HEIGHT, maxStep: MAX_STEP_UP, maxDrop: MAX_DROP,
  };
  /** Called on each footfall, with the surface under the player. */
  onStep?: (surface: Surface, running: boolean) => void;
  /** Called when the player was moved back to a safe spot ('fall', 'trapped' or 'button'). */
  onRescue?: (reason: 'fall' | 'trapped' | 'button') => void;
  /** Where "back to start" goes. */
  home = { x: 0, z: 0, yaw: 0 };
  /** Gentle head bob while walking (0 turns it off). */
  bobAmount = 0.018;
  enabled = false;
  /** Stand where you are, still free to look round (while you do something with someone who stands before you). */
  standing = false;
  /** No jumping from place to place by the map or "Back to start" (the contest: one goes on foot). */
  onFoot = false;
  /** Touch sticks changed (for drawing them). */
  onSticks?: (s: { move: StickState; look: StickState }) => void;

  private yaw = 0;
  /** Which way he is turned, in radians (0 north, + to the west). */
  get turned(): number {
    return this.yaw;
  }
  private pitch = 0;
  /** Caps Lock is on: run without holding Shift. */
  autoRun = false;
  private keys = new Set<string>();
  private moveTouch: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private lookTouch: { id: number; x: number; y: number } | null = null;
  private lookStick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private euler = new Euler(0, 0, 0, 'YXZ');
  private eyeY = 0;
  /** How far down he is bent now, to reach a thing that stands low (a scene sets it; not in VR). */
  stoop = 0;
  /** How far his head and shoulders are over a thing he reaches to, his feet staying where they are (level; not in VR). */
  readonly over = new Vector3();
  private strideAcc = 0; // how much of the current step is done, 0..1
  private bobPhase = 0;
  private running = false;
  private vel = new Vector2();
  private turn = new Vector2();
  private bobWeight = 0;
  // Recent safe places to stand, newest last, for rescuing a stuck player.
  private crumbs: { x: number; y: number; z: number; yaw: number }[] = [];
  private fallStartY: number | null = null;
  private stuckTime = 0;
  private trapCheck = 0;

  /** Plain world-space boxes that block walking (kept for the site builder). */
  set colliders(boxes: Box3[]) {
    this.physics.setBoxes(boxes);
  }

  /** Height of the open ground at (x, z). */
  set ground(fn: GroundFn) {
    this.physics.baseGround = fn;
  }

  get ground(): GroundFn {
    return this.physics.baseGround;
  }

  constructor(private camera: Camera, private dom: HTMLElement, physics?: PhysicsWorld) {
    this.physics = physics ?? new PhysicsWorld();
    this.character = { position: this.position, vy: 0, grounded: true, surface: 'stone' };
    // Caps Lock on = always run (Shift then walks). Read from every key event,
    // since the lock can change while the page isn't focused.
    const caps = (e: KeyboardEvent | MouseEvent) => {
      if (typeof e.getModifierState === 'function') this.autoRun = e.getModifierState('CapsLock');
    };
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      caps(e);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      caps(e);
    });
    document.addEventListener('mousedown', caps);
    addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.dom) return;
      this.look(e.movementX * LOOK_SPEED_MOUSE, e.movementY * LOOK_SPEED_MOUSE);
    });
    dom.addEventListener('touchstart', (e) => this.touchStart(e), { passive: false });
    dom.addEventListener('touchmove', (e) => this.touchMove(e), { passive: false });
    dom.addEventListener('touchend', (e) => this.touchEnd(e));
    dom.addEventListener('touchcancel', (e) => this.touchEnd(e));
  }

  /** Never capture the mouse (a headset's own browser: its pointer must stay free for the 🥽 button). */
  noPointerLock = false;

  lockPointer(): void {
    if (this.noPointerLock) return;
    // the browser may refuse for a moment after Esc; "click to look around" shows then
    void Promise.resolve(this.dom.requestPointerLock?.()).catch(() => {});
  }

  /**
   * Place the player at (x, z), standing on the floor there. Pass `y` to start
   * on something higher, such as the top of the Mizbeach.
   */
  setPose(x: number, z: number, yawDeg: number, y?: number): void {
    const from = y ?? this.physics.baseGround(x, z);
    const g = this.physics.groundAt(x, z, from + MAX_STEP_UP);
    this.position.set(x, g === -Infinity ? from : g, z);
    this.eyeY = this.position.y + EYE_HEIGHT;
    this.character.vy = 0;
    this.character.grounded = true;
    this.yaw = (yawDeg * Math.PI) / 180;
    this.pitch = 0;
    this.fallStartY = null;
    this.stuckTime = 0;
    this.vel.set(0, 0);
    this.poseJump = true;
  }

  /** The camera is where the eyes are already in this frame (after setPose while a scene leads the player). */
  seeFromHere(): void {
    this.camera.position.x = this.position.x;
    this.camera.position.z = this.position.z;
    this.camera.updateMatrixWorld();
  }

  /** Go back to the starting point. */
  goHome(): void {
    this.crumbs = [];
    this.setPose(this.home.x, this.home.z, this.home.yaw);
    this.onRescue?.('button');
  }

  /** Move back to the most recent safe spot (or home if there is none). */
  rescue(reason: 'fall' | 'trapped'): void {
    const here = this.position;
    let c = this.crumbs.pop();
    // Skip spots right where we are stuck now.
    while (c && Math.hypot(c.x - here.x, c.z - here.z) < 2 && Math.abs(c.y - here.y) < 1) c = this.crumbs.pop();
    if (c) this.setPose(c.x, c.z, (c.yaw * 180) / Math.PI, c.y);
    else this.setPose(this.home.x, this.home.z, this.home.yaw);
    if (this.physics.isTrapped(this.position, this.options)) this.setPose(this.home.x, this.home.z, this.home.yaw);
    this.onRescue?.(reason);
  }

  private keepSafe(dt: number, moved: number, wanted: number): void {
    const st = this.character;
    // A real fall only happens if something went wrong (the ledge guard prevents it): undo it.
    if (!st.grounded) {
      this.fallStartY ??= this.position.y;
      if (this.fallStartY - this.position.y > 6) this.rescue('fall'); // falling far: don't wait to land
      return;
    }
    if (this.fallStartY !== null) {
      const drop = this.fallStartY - this.position.y;
      this.fallStartY = null;
      if (drop > (this.options.maxDrop ?? 1.3) + 0.5) {
        this.rescue('fall');
        return;
      }
    }
    // Trying to walk but not moving: check whether we're boxed in.
    if (wanted > 0 && moved < wanted * 0.1) {
      this.stuckTime += dt;
      this.trapCheck -= dt;
      if (this.stuckTime > 0.6 && this.trapCheck <= 0) {
        this.trapCheck = 0.5;
        if (this.physics.isTrapped(this.position, this.options)) {
          this.rescue('trapped');
          return;
        }
      }
    } else {
      this.stuckTime = 0;
    }
    // Remember where we've safely been.
    const last = this.crumbs[this.crumbs.length - 1];
    if (moved > 0 && (!last || Math.hypot(last.x - this.position.x, last.z - this.position.z) > 3)) {
      this.crumbs.push({ x: this.position.x, y: this.position.y, z: this.position.z, yaw: this.yaw });
      if (this.crumbs.length > 30) this.crumbs.shift();
    }
  }

  get yawRadians(): number {
    return this.yaw;
  }

  private look(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy));
  }

  /** Screen positions of the two on-screen sticks (bottom corners). */
  stickCenters(): { move: [number, number]; look: [number, number] } {
    const m = Math.min(110, Math.max(80, innerWidth * 0.12));
    return { move: [m, innerHeight - m], look: [innerWidth - m, innerHeight - m] };
  }

  private emitSticks(): void {
    const c = this.stickCenters();
    const mv = this.moveTouch;
    const lk = this.lookStick;
    this.onSticks?.({
      move: mv ? { active: true, ox: mv.ox, oy: mv.oy, dx: mv.x - mv.ox, dy: mv.y - mv.oy } : { active: false, ox: c.move[0], oy: c.move[1], dx: 0, dy: 0 },
      look: lk ? { active: true, ox: lk.ox, oy: lk.oy, dx: lk.x - lk.ox, dy: lk.y - lk.oy } : { active: false, ox: c.look[0], oy: c.look[1], dx: 0, dy: 0 },
    });
  }

  private touchStart(e: TouchEvent): void {
    if (!this.enabled) return;
    e.preventDefault();
    const c = this.stickCenters();
    const grab = STICK_RADIUS * 1.8;
    for (const tch of Array.from(e.changedTouches)) {
      const x = tch.clientX;
      const y = tch.clientY;
      const leftHalf = x < innerWidth / 2;
      if (leftHalf && !this.moveTouch) {
        // Left side walks. Near the stick it uses the stick's centre; elsewhere the stick follows your thumb.
        const near = Math.hypot(x - c.move[0], y - c.move[1]) < grab;
        const [ox, oy] = near ? c.move : [x, y];
        this.moveTouch = { id: tch.identifier, ox, oy, x, y };
      } else if (!leftHalf && !this.lookStick && Math.hypot(x - c.look[0], y - c.look[1]) < grab) {
        // Right stick: hold it to the side to keep turning.
        this.lookStick = { id: tch.identifier, ox: c.look[0], oy: c.look[1], x, y };
      } else if (!leftHalf && !this.lookTouch) {
        // Anywhere else on the right: swipe to look.
        this.lookTouch = { id: tch.identifier, x, y };
      }
    }
    this.emitSticks();
  }

  private touchMove(e: TouchEvent): void {
    if (!this.enabled) return;
    e.preventDefault();
    for (const tch of Array.from(e.changedTouches)) {
      if (this.moveTouch && tch.identifier === this.moveTouch.id) {
        this.moveTouch.x = tch.clientX;
        this.moveTouch.y = tch.clientY;
      } else if (this.lookStick && tch.identifier === this.lookStick.id) {
        this.lookStick.x = tch.clientX;
        this.lookStick.y = tch.clientY;
      } else if (this.lookTouch && tch.identifier === this.lookTouch.id) {
        this.look((tch.clientX - this.lookTouch.x) * LOOK_SPEED_TOUCH, (tch.clientY - this.lookTouch.y) * LOOK_SPEED_TOUCH);
        this.lookTouch.x = tch.clientX;
        this.lookTouch.y = tch.clientY;
      }
    }
    this.emitSticks();
  }

  private touchEnd(e: TouchEvent): void {
    for (const tch of Array.from(e.changedTouches)) {
      if (this.moveTouch && tch.identifier === this.moveTouch.id) this.moveTouch = null;
      if (this.lookStick && tch.identifier === this.lookStick.id) this.lookStick = null;
      if (this.lookTouch && tch.identifier === this.lookTouch.id) this.lookTouch = null;
    }
    this.emitSticks();
  }

  /**
   * Walk the player along a path on their own (e.g. between the two
   * Parochot), ignoring walls, then stand them at the last point.
   * Points are foot positions.
   */
  /** Walk along `points`; `backward` keeps the face turned the other way (out of the Kodesh HaKodashim). */
  autoWalk(points: Vector3[], onDone?: () => void, speed = 3, backward = false): void {
    if (points.length < 2) return;
    this.auto = { pts: points.map((p) => p.clone()), seg: 0, d: 0, speed, onDone, back: backward };
    this.vel.set(0, 0);
    this.position.copy(points[0]);
  }

  get autoWalking(): boolean {
    return !!this.auto;
  }

  private auto: { pts: Vector3[]; seg: number; d: number; speed: number; onDone?: () => void; back?: boolean } | null = null;

  private stepAuto(dt: number): void {
    const a = this.auto!;
    const from = a.pts[a.seg];
    const to = a.pts[a.seg + 1];
    const len = from.distanceTo(to);
    a.d += a.speed * dt;
    if (a.d >= len) {
      a.d -= len;
      a.seg++;
      if (a.seg >= a.pts.length - 1) {
        const end = a.pts[a.pts.length - 1];
        const prev = a.pts[a.pts.length - 2];
        this.auto = null;
        this.setPose(end.x, end.z, (Math.atan2(-(end.x - prev.x), -(end.z - prev.z)) * 180) / Math.PI + (a.back ? 180 : 0), end.y);
        a.onDone?.();
        return;
      }
    }
    const f = a.pts[a.seg];
    const t2 = a.pts[a.seg + 1];
    const k = Math.min(1, a.d / Math.max(1e-6, f.distanceTo(t2)));
    this.position.lerpVectors(f, t2, k);
    // turn smoothly to face where we're going
    const want = Math.atan2(-(t2.x - f.x), -(t2.z - f.z)) + (a.back ? Math.PI : 0);
    let dy = want - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * (1 - Math.exp(-dt * 4));
    this.pitch *= 1 - Math.min(1, dt * 3);
  }

  update(dt: number): void {
    dt = Math.min(dt, 0.1);
    if (this.auto) {
      this.stepAuto(dt);
      this.eyeY += (this.position.y + EYE_HEIGHT - this.eyeY) * (1 - Math.exp(-dt * 9));
      this.camera.position.set(this.position.x, this.eyeY - this.stoop, this.position.z).add(this.over);
      this.euler.set(this.pitch, this.yaw, 0);
      this.camera.quaternion.setFromEuler(this.euler);
      return;
    }
    // Desired velocity (world XZ, amot/s) and turn rate from the inputs.
    let wantX = 0;
    let wantZ = 0;
    let turnX = 0;
    let turnY = 0;
    if (this.enabled) {
      let fwd = 0;
      let side = 0;
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) fwd += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) fwd -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) side += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) side -= 1;
      const shift = k.has('ShiftLeft') || k.has('ShiftRight');
      let speed = shift !== this.autoRun ? RUN_SPEED : WALK_SPEED;
      const len = Math.hypot(fwd, side);
      if (len > 0) {
        fwd /= len;
        side /= len;
      }
      if (this.moveTouch) {
        // The stick is analog: a small push walks slowly, a full push walks, pushing past the edge runs.
        const m = this.moveTouch;
        const dx = (m.x - m.ox) / STICK_RADIUS;
        const dy = (m.y - m.oy) / STICK_RADIUS;
        const mag = Math.hypot(dx, dy);
        if (mag > 0.15) {
          side = dx / mag;
          fwd = -dy / mag;
          // Full walking speed from about half a push; only a tiny nudge walks slower.
          const t = Math.min(1, (mag - 0.15) / 0.4);
          speed = mag > 1.2 ? RUN_SPEED : WALK_SPEED * (0.6 + 0.4 * t);
        }
      }
      if (this.lookStick) {
        const l = this.lookStick;
        const lx = Math.max(-1, Math.min(1, (l.x - l.ox) / STICK_RADIUS));
        const ly = Math.max(-1, Math.min(1, (l.y - l.oy) / STICK_RADIUS));
        // dead zone and a gentle curve, so small tilts turn slowly
        const curve = (v: number) => (Math.abs(v) < 0.15 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.15) / 0.85) ** 1.8);
        turnX = curve(lx) * LOOK_STICK_RATE;
        turnY = curve(ly) * LOOK_STICK_RATE * 0.5;
      }
      this.running = speed > WALK_SPEED;
      if ((fwd || side) && !this.standing) {
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        wantX = (-sin * fwd + cos * side) * speed;
        wantZ = (-cos * fwd - sin * side) * speed;
      }
    }
    const ta = 1 - Math.exp(-dt * 8);
    this.turn.x += (turnX - this.turn.x) * ta;
    this.turn.y += (turnY - this.turn.y) * ta;
    if (this.turn.x || this.turn.y) this.look(this.turn.x * dt, this.turn.y * dt);
    const bob = this.advance(dt, wantX, wantZ, 0, 0);

    this.camera.position.set(this.position.x, this.eyeY + bob - this.stoop, this.position.z).add(this.over);
    this.euler.set(this.pitch, this.yaw, 0);
    this.camera.quaternion.setFromEuler(this.euler);
  }

  /**
   * Walk with velocity (wantX, wantZ) eased in and out, plus (extraX, extraZ) moved at once
   * (the player's real steps in the room, in VR); then footsteps, safety and the eye height.
   * Returns the head bob offset.
   */
  private advance(dt: number, wantX: number, wantZ: number, extraX: number, extraZ: number): number {
    // Ease into and out of walking, instead of starting and stopping at once.
    const accel = 1 - Math.exp(-dt * (wantX || wantZ ? ACCEL : DECEL));
    this.vel.x += (wantX - this.vel.x) * accel;
    this.vel.y += (wantZ - this.vel.y) * accel;
    if (Math.hypot(this.vel.x, this.vel.y) < 0.02 && !wantX && !wantZ) this.vel.set(0, 0);

    const mx = this.vel.x * dt + extraX;
    const mz = this.vel.y * dt + extraZ;
    this.physics.update();
    const bx = this.position.x;
    const bz = this.position.z;
    this.physics.move(this.character, mx, mz, dt, this.options);
    const moved = Math.hypot(this.position.x - bx, this.position.z - bz);
    // Sliding along a wall shouldn't keep the full speed pointed into the wall.
    if (dt > 0 && !extraX && !extraZ && moved < Math.hypot(mx, mz) * 0.95) {
      this.vel.set((this.position.x - bx) / dt, (this.position.z - bz) / dt).lerp(this.vel, 0.5);
    }
    this.keepSafe(dt, moved, Math.hypot(wantX, wantZ) * dt);

    // Footsteps and head bob follow the distance actually walked (not pushing into a wall).
    const speed = moved / Math.max(1e-4, dt);
    const pace = Math.min(1.5, speed / WALK_SPEED); // 1 = normal walk
    if (moved > 0.001 && this.character.grounded) {
      const step = moved / Math.max(STRIDE_WALK, speed / RUN_CADENCE);
      this.strideAcc += step;
      this.bobPhase += step * Math.PI;
      if (this.strideAcc >= 1) {
        this.strideAcc -= 1;
        this.onStep?.(this.character.surface, this.running);
      }
    } else {
      this.strideAcc = Math.min(this.strideAcc, 0.6);
    }
    this.bobWeight += (pace - this.bobWeight) * (1 - Math.exp(-dt * 5));

    // The eye follows the feet smoothly, so stairs feel like a gentle climb.
    const targetEye = this.position.y + EYE_HEIGHT;
    this.eyeY += (targetEye - this.eyeY) * (1 - Math.exp(-dt * 9));
    if (Math.abs(targetEye - this.eyeY) > 3) this.eyeY = targetEye;
    // A soft, round bob (no sharp bounce at each step), fading in and out with speed.
    return (1 - Math.cos(this.bobPhase * 2)) * 0.5 * this.bobAmount * this.bobWeight;
  }

  /**
   * One frame in VR. The headset turns the head, so only walking happens here: the left stick
   * (`fwd`, `side`, relative to where the head faces, `yaw`) and the player's real steps in the
   * room (`roomX`, `roomZ`, amot), both through the same walls, steps and ledges.
   * The camera is left to the VR rig (src/engine/xr.ts), which reads `position` and `eyeHeight`.
   */
  updateXR(dt: number, inp: { fwd: number; side: number; run: boolean; yaw: number; roomX: number; roomZ: number }): void {
    dt = Math.min(dt, 0.1);
    if (this.auto) {
      this.stepAuto(dt);
      this.eyeY += (this.position.y + EYE_HEIGHT - this.eyeY) * (1 - Math.exp(-dt * 9));
      return;
    }
    this.yaw = inp.yaw;
    this.pitch = 0;
    let wantX = 0;
    let wantZ = 0;
    let roomX = 0;
    let roomZ = 0;
    if (this.enabled) {
      const len = Math.hypot(inp.fwd, inp.side);
      // the stick is analog: a small push walks slowly
      const speed = inp.run ? XR_RUN_SPEED : WALK_SPEED * Math.min(1, len);
      this.running = inp.run;
      if (len > 0.01 && !this.standing) {
        const fwd = inp.fwd / len;
        const side = inp.side / len;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        wantX = (-sin * fwd + cos * side) * speed;
        wantZ = (-cos * fwd - sin * side) * speed;
      }
      // a big jump is the headset re-centring, not a step: don't walk it
      if (Math.hypot(inp.roomX, inp.roomZ) < 1.5) {
        roomX = inp.roomX;
        roomZ = inp.roomZ;
      }
    }
    this.advance(dt, wantX, wantZ, roomX, roomZ);
  }

  /** Where the eyes are now (feet plus eye level, smoothed on stairs). */
  get eyeHeight(): number {
    return this.eyeY;
  }

  /** Set by setPose (a jump to another place): VR turns the view to the new facing once. */
  poseJump = false;

  /** Turn the eyes gently toward a point (a frame of it); the player can still look away. In VR the head decides. */
  turnToward(at: Vector3, dt: number): void {
    const dx = at.x - this.position.x;
    const dz = at.z - this.position.z;
    const yaw = Math.atan2(-dx, -dz) - this.yaw;
    const pitch = Math.atan2(at.y - this.eyeY, Math.hypot(dx, dz));
    const k = 1 - Math.exp(-dt * 4);
    this.yaw += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * k;
    this.pitch += (pitch - this.pitch) * k;
  }

  forward(out = new Vector3()): Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
}
