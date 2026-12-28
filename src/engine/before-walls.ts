import { Mesh, type Object3D, Vector3, type WebGLRenderer } from 'three';
import type { PhysicsWorld } from './physics/world';

/**
 * What you hold reaches farther ahead than you can come to a wall. When a wall is that near, it and your own body
 * are drawn before the wall, not inside it: they take only the front part of the depth, and stay in order between
 * themselves.
 */
export class BeforeWalls {
  private on = false;
  private done = new WeakSet<Object3D>();
  private dir = new Vector3();
  constructor(private physics: PhysicsWorld) {}

  update(eye: Vector3, facing: Vector3, carrying: boolean, own: Object3D[]): void {
    this.on = carrying && this.near(eye, facing);
    if (this.on) for (const o of own) o.traverse((m) => this.watch(m));
  }

  /** At the height of the eyes (over a table the body is still to be behind it), ahead and a little to both sides. */
  private near(eye: Vector3, facing: Vector3): boolean {
    for (const turn of [0, 0.4, -0.4]) {
      this.dir.copy(facing).setY(0);
      if (this.dir.lengthSq() < 1e-6) return false;
      this.dir.normalize().applyAxisAngle(UP, turn);
      if (this.physics.wallAhead(eye, this.dir, REACH)) return true;
    }
    return false;
  }

  private watch(o: Object3D): void {
    if (!(o as Mesh).isMesh || this.done.has(o)) return;
    this.done.add(o);
    const before = o.onBeforeRender;
    const after = o.onAfterRender;
    const range = (r: WebGLRenderer, far: number) => {
      const gl = r.getContext();
      gl.depthRange(0, far);
    };
    o.onBeforeRender = (...a) => {
      before.apply(o, a);
      if (this.on) range(a[0] as WebGLRenderer, FRONT);
    };
    o.onAfterRender = (...a) => {
      after.apply(o, a);
      if (this.on) range(a[0] as WebGLRenderer, 1);
    };
  }
}

const UP = new Vector3(0, 1, 0);
const REACH = 2.1;
const FRONT = 0.4;
