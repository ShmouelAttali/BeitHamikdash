import { Box3, Camera, Euler, Vector3 } from 'three';
import { PhysicsWorld, type CharacterOptions, type CharacterState, type GroundFn } from './physics/world';
import type { Surface } from './physics/tags';

/** World units are amot (1 amah ≈ 48 cm). */
export const EYE_HEIGHT = 2.8; // a child's eye level, ~1.35 m
const WALK_SPEED = 4; // amot per second (~2 m/s)
const RUN_SPEED = 9;
const PLAYER_RADIUS = 0.6;
const PLAYER_HEIGHT = 3.2;
const LOOK_SPEED_MOUSE = 0.0022;
const LOOK_SPEED_TOUCH = 0.005;
const MAX_STEP_UP = 1.2; // can climb stairs up to this rise per step
const MAX_DROP = 1.3; // won't walk off a higher edge (keeps kids on the Mizbeach and the steps)
const STRIDE_WALK = 1.5; // amot between footsteps
const STRIDE_RUN = 2.3;

export type { GroundFn };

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
  /** Gentle head bob while walking (0 turns it off). */
  bobAmount = 0.05;
  enabled = false;
  onJoystick?: (active: boolean, ox: number, oy: number, dx: number, dy: number) => void;

  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private moveTouch: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private lookTouch: { id: number; x: number; y: number } | null = null;
  private euler = new Euler(0, 0, 0, 'YXZ');
  private eyeY = 0;
  private strideAcc = 0;
  private bobPhase = 0;
  private running = false;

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
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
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

  lockPointer(): void {
    this.dom.requestPointerLock?.();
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
  }

  get yawRadians(): number {
    return this.yaw;
  }

  private look(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy));
  }

  private touchStart(e: TouchEvent): void {
    if (!this.enabled) return;
    e.preventDefault();
    for (const tch of Array.from(e.changedTouches)) {
      const leftHalf = tch.clientX < innerWidth / 2;
      if (leftHalf && !this.moveTouch) {
        this.moveTouch = { id: tch.identifier, ox: tch.clientX, oy: tch.clientY, x: tch.clientX, y: tch.clientY };
        this.onJoystick?.(true, tch.clientX, tch.clientY, 0, 0);
      } else if (!leftHalf && !this.lookTouch) {
        this.lookTouch = { id: tch.identifier, x: tch.clientX, y: tch.clientY };
      }
    }
  }

  private touchMove(e: TouchEvent): void {
    if (!this.enabled) return;
    e.preventDefault();
    for (const tch of Array.from(e.changedTouches)) {
      if (this.moveTouch && tch.identifier === this.moveTouch.id) {
        this.moveTouch.x = tch.clientX;
        this.moveTouch.y = tch.clientY;
        const m = this.moveTouch;
        this.onJoystick?.(true, m.ox, m.oy, m.x - m.ox, m.y - m.oy);
      } else if (this.lookTouch && tch.identifier === this.lookTouch.id) {
        this.look((tch.clientX - this.lookTouch.x) * LOOK_SPEED_TOUCH, (tch.clientY - this.lookTouch.y) * LOOK_SPEED_TOUCH);
        this.lookTouch.x = tch.clientX;
        this.lookTouch.y = tch.clientY;
      }
    }
  }

  private touchEnd(e: TouchEvent): void {
    for (const tch of Array.from(e.changedTouches)) {
      if (this.moveTouch && tch.identifier === this.moveTouch.id) {
        this.moveTouch = null;
        this.onJoystick?.(false, 0, 0, 0, 0);
      }
      if (this.lookTouch && tch.identifier === this.lookTouch.id) this.lookTouch = null;
    }
  }

  update(dt: number): void {
    dt = Math.min(dt, 0.1);
    let mx = 0;
    let mz = 0;
    if (this.enabled) {
      let fwd = 0;
      let side = 0;
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) fwd += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) fwd -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) side += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) side -= 1;
      let speed = k.has('ShiftLeft') || k.has('ShiftRight') ? RUN_SPEED : WALK_SPEED;
      if (this.moveTouch) {
        const m = this.moveTouch;
        const dx = (m.x - m.ox) / 60;
        const dy = (m.y - m.oy) / 60;
        const mag = Math.min(1.6, Math.hypot(dx, dy));
        if (mag > 0.1) {
          side = dx / Math.max(1, Math.hypot(dx, dy));
          fwd = -dy / Math.max(1, Math.hypot(dx, dy));
          speed = mag > 1.2 ? RUN_SPEED : WALK_SPEED;
        }
      }
      this.running = speed === RUN_SPEED;
      const len = Math.hypot(fwd, side);
      if (len > 0) {
        const s = (speed * dt) / Math.max(1, len);
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        mx = (-sin * fwd + cos * side) * s;
        mz = (-cos * fwd - sin * side) * s;
      }
    }
    this.physics.update();
    const bx = this.position.x;
    const bz = this.position.z;
    this.physics.move(this.character, mx, mz, dt, this.options);
    const moved = Math.hypot(this.position.x - bx, this.position.z - bz);

    // Footsteps and head bob follow the distance actually walked (not pushing into a wall).
    if (moved > 0.001 && this.character.grounded) {
      const stride = this.running ? STRIDE_RUN : STRIDE_WALK;
      this.strideAcc += moved;
      this.bobPhase += (moved / stride) * Math.PI;
      if (this.strideAcc >= stride) {
        this.strideAcc -= stride;
        this.onStep?.(this.character.surface, this.running);
      }
    } else {
      this.strideAcc = Math.min(this.strideAcc, STRIDE_WALK * 0.6);
      this.bobPhase *= 0.9;
    }

    // The eye follows the feet smoothly, so stairs feel like stairs and not a lift.
    const targetEye = this.position.y + EYE_HEIGHT;
    this.eyeY += (targetEye - this.eyeY) * (1 - Math.exp(-dt * 14));
    if (Math.abs(targetEye - this.eyeY) > 3) this.eyeY = targetEye;
    const bob = Math.abs(Math.sin(this.bobPhase)) * this.bobAmount * (this.running ? 1.6 : 1);

    this.camera.position.set(this.position.x, this.eyeY + bob, this.position.z);
    this.euler.set(this.pitch, this.yaw, 0);
    this.camera.quaternion.setFromEuler(this.euler);
  }

  forward(out = new Vector3()): Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
}
