import { Mesh, Object3D, Vector3, type Camera, type Material } from 'three';
import { model, walkCycle } from '../world/models';

/** How far behind the eye the body stands, so looking down shows the robe and the bare feet. */
const BACK = 0.4;

/**
 * The player's own body: the generated Kohen in his white garments (public/models/kohen.glb),
 * seen when looking down, walking in step with the player and casting a shadow.
 * The head bone is folded away because the camera is inside it.
 * Does nothing if the model isn't there.
 */
export class PlayerBody {
  readonly root = new Object3D();
  private walk: { set(speed: number): void } | null = null;
  private last = new Vector3();
  private dir = new Vector3();
  private started = false;
  private head: Object3D[] = [];

  constructor() {
    this.root.name = 'player-body';
    const m = model('kohen');
    if (!m) {
      this.root.visible = false;
      return;
    }
    // The camera sits where the head is: fold the head bone away so it doesn't fill the view
    // (the mesh stays whole, so there is no cut edge to see when looking down). The shadow
    // loses its head too; a small price.
    m.traverse((o) => {
      if ((o as { isBone?: boolean }).isBone && /^(head|neck)$/i.test(o.name)) this.head.push(o);
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.material = (mesh.material as Material).clone();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // it's always right under the camera
    });
    this.root.add(m);
    this.walk = walkCycle('kohen', m, 2.4, { alwaysOn: true });
  }

  get available(): boolean {
    return this.root.children.length > 0;
  }

  /** `feet`: the player's position on the ground. */
  update(dt: number, feet: Vector3, camera: Camera): void {
    if (!this.available) return;
    camera.getWorldDirection(this.dir);
    this.dir.y = 0;
    if (this.dir.lengthSq() < 1e-6) this.dir.set(1, 0, 0);
    this.dir.normalize();
    // the model faces +X
    this.root.rotation.y = Math.atan2(-this.dir.z, this.dir.x);
    const speed = this.started ? Math.hypot(feet.x - this.last.x, feet.z - this.last.z) / Math.max(dt, 1e-3) : 0;
    this.started = true;
    this.last.copy(feet);
    this.root.position.set(feet.x - this.dir.x * BACK, feet.y, feet.z - this.dir.z * BACK);
    this.walk?.set(speed > 8 ? 0 : speed); // a jump (teleport, rescue) isn't walking
  }

  /** After the animations have run this frame (they may set the head's scale). */
  afterAnimation(): void {
    for (const b of this.head) b.scale.setScalar(0.001);
  }
}
