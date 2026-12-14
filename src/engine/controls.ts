import { Box3, Camera, Euler, Vector3 } from 'three';

/** World units are amot (1 amah ≈ 48 cm). */
export const EYE_HEIGHT = 2.8; // a child's eye level, ~1.35 m
const WALK_SPEED = 4; // amot per second (~2 m/s)
const RUN_SPEED = 9;
const PLAYER_RADIUS = 0.6;
const LOOK_SPEED_MOUSE = 0.0022;
const LOOK_SPEED_TOUCH = 0.005;
const MAX_STEP_UP = 1.2; // can climb stairs up to this rise per step

export type GroundFn = (x: number, z: number) => number;

/**
 * First-person walking for keyboard+mouse (pointer lock) and touch
 * (left half = virtual joystick, right half = look).
 */
export class PlayerController {
  readonly position = new Vector3(0, 0, 0);
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private moveTouch: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private lookTouch: { id: number; x: number; y: number } | null = null;
  private euler = new Euler(0, 0, 0, 'YXZ');
  colliders: Box3[] = [];
  ground: GroundFn = () => 0;
  enabled = false;
  onJoystick?: (active: boolean, ox: number, oy: number, dx: number, dy: number) => void;

  constructor(private camera: Camera, private dom: HTMLElement) {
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

  setPose(x: number, z: number, yawDeg: number): void {
    this.position.set(x, this.ground(x, z), z);
    this.yaw = (yawDeg * Math.PI) / 180;
    this.pitch = 0;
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
      const len = Math.hypot(fwd, side);
      if (len > 0) {
        const s = (speed * dt) / Math.max(1, len);
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const mx = (-sin * fwd + cos * side) * s;
        const mz = (-cos * fwd - sin * side) * s;
        this.tryMove(mx, 0);
        this.tryMove(0, mz);
      }
    }
    // Smoothly follow the ground (stairs, ramps).
    const gy = this.ground(this.position.x, this.position.z);
    this.position.y += (gy - this.position.y) * Math.min(1, dt * 12);

    this.camera.position.set(this.position.x, this.position.y + EYE_HEIGHT, this.position.z);
    this.euler.set(this.pitch, this.yaw, 0);
    this.camera.quaternion.setFromEuler(this.euler);
  }

  private tryMove(dx: number, dz: number): void {
    const nx = this.position.x + dx;
    const nz = this.position.z + dz;
    const footY = this.position.y;
    if (this.ground(nx, nz) - footY > MAX_STEP_UP) return;
    for (const b of this.colliders) {
      if (b.max.y < footY + MAX_STEP_UP * 0.5 || b.min.y > footY + EYE_HEIGHT) continue;
      if (nx + PLAYER_RADIUS > b.min.x && nx - PLAYER_RADIUS < b.max.x && nz + PLAYER_RADIUS > b.min.z && nz - PLAYER_RADIUS < b.max.z) {
        return;
      }
    }
    this.position.x = nx;
    this.position.z = nz;
  }

  forward(out = new Vector3()): Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
}
