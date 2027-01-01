import { Box3, Object3D, Quaternion, Vector3 } from 'three';

export interface DoorOptions {
  /** Which vertical edge of the door (in its own space) is the hinge. */
  hinge?: 'left' | 'right';
  /**
   * Where the hinge pin stands, if not on the edge itself: how far in from the edge, and how far
   * out of the leaf's middle toward its +Z side. A leaf that folds back flat against the wall
   * (180°) needs its pin at the face of the wall.
   */
  pin?: { in: number; out: number };
  /** Opening angle in degrees; positive swings toward the door's +Z side. */
  angle?: number;
  /** Seconds to open fully. The great gates of the Azarah were slow and heavy. */
  duration?: number;
  open?: boolean;
}

const _box = new Box3();
const _v = new Vector3();
const _q = new Quaternion();
const _up = new Vector3(0, 1, 0);

function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/**
 * A door leaf that swings on a hinge. The door mesh is moved under a pivot
 * placed on its hinge edge, so any door model works without special setup.
 * The leaf is marked dynamic so its collider follows it.
 */
export class HingedDoor {
  readonly pivot = new Object3D();
  private readonly base = new Quaternion();
  /** Leaves with the same pair name move together. */
  pair?: string;
  /** It stands open in the model (the gates people come through all day). */
  readonly standsOpen: boolean;
  private t: number;
  private target: number;
  private angle: number;
  private duration: number;
  /** Called when the door starts moving (true = opening). */
  onMove?: (opening: boolean, door: HingedDoor) => void;

  constructor(readonly leaf: Object3D, o: DoorOptions = {}) {
    this.angle = ((o.angle ?? 90) * Math.PI) / 180;
    this.duration = o.duration ?? 2.5;
    this.standsOpen = !!o.open;
    this.t = this.target = o.open ? 1 : 0;

    const parent = leaf.parent;
    if (!parent) throw new Error('HingedDoor: the door must already be in the scene graph');
    // Hinge on the left (min X) or right (max X) edge of the leaf's own bounding box.
    leaf.updateWorldMatrix(true, true);
    _box.makeEmpty();
    leaf.traverse((c) => {
      const g = (c as { geometry?: { boundingBox: Box3 | null; computeBoundingBox(): void } }).geometry;
      if (!g) return;
      if (!g.boundingBox) g.computeBoundingBox();
      // bounds of each child in leaf space
      const m = c.matrixWorld.clone().premultiply(leaf.matrixWorld.clone().invert());
      _box.union(g.boundingBox!.clone().applyMatrix4(m));
    });
    const pin = o.pin ?? { in: 0, out: 0 };
    const hingeX = (o.hinge ?? 'left') === 'left' ? _box.min.x + pin.in : _box.max.x - pin.in;
    const hingeLocal = _v.set(hingeX, 0, (_box.min.z + _box.max.z) / 2 + pin.out);
    const hingeInParent = leaf.localToWorld(hingeLocal.clone());
    parent.worldToLocal(hingeInParent);

    this.pivot.position.copy(hingeInParent);
    this.pivot.quaternion.copy(leaf.quaternion);
    this.base.copy(leaf.quaternion); // the leaf's own turn; opening swings on top of it
    this.pivot.name = `${leaf.name || 'door'}-hinge`;
    parent.add(this.pivot);
    this.pivot.updateMatrixWorld(true);
    this.pivot.attach(leaf); // keeps the leaf exactly where it was
    if ((o.hinge ?? 'left') === 'right') this.angle = -this.angle;
    leaf.traverse((c) => (c.userData.dynamic = true));
    this.apply();
  }

  get isOpen(): boolean {
    return this.target === 1;
  }

  get moving(): boolean {
    return this.t !== this.target;
  }

  /** 0 = shut, 1 = wide open. */
  get openness(): number {
    return this.t;
  }

  open(): void {
    this.set(true);
  }

  close(): void {
    this.set(false);
  }

  toggle(): void {
    this.set(!this.isOpen);
  }

  set(open: boolean): void {
    const target = open ? 1 : 0;
    if (target === this.target) return;
    this.target = target;
    this.onMove?.(open, this);
  }

  update(dt: number): void {
    if (this.t === this.target) return;
    const step = dt / this.duration;
    this.t = this.target > this.t ? Math.min(this.target, this.t + step) : Math.max(this.target, this.t - step);
    this.apply();
  }

  private apply(): void {
    // Swing about the leaf's own vertical axis, keeping the leaf's base rotation.
    this.pivot.quaternion.copy(this.base).multiply(_q.setFromAxisAngle(_up, ease(this.t) * this.angle));
  }
}
