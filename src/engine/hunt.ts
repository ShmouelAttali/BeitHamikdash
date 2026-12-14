import { Box3, Quaternion, Vector3, type Camera, type Object3D } from 'three';
import type { Label } from './interact';

export interface HuntTarget {
  id: string;
  name: Label;
  object: Object3D;
}

const KEY = 'hunt-found';

/**
 * Treasure hunt: find each vessel (and the 13 shofarot collection chests, if
 * the model has them). Walk up to it and look at it to collect its stamp.
 * Progress is saved in the browser.
 */
export class TreasureHunt {
  readonly targets: HuntTarget[] = [];
  readonly found = new Set<string>(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]);
  private centers = new Map<string, { c: Vector3; r: number }>();
  private timer = 0;
  /** The hunt only counts finds once it has been started. */
  active = localStorage.getItem('hunt-on') === '1';
  onFound?: (t: HuntTarget, count: number, total: number) => void;
  onChange?: () => void;

  add(t: HuntTarget): void {
    this.targets.push(t);
    const box = new Box3().setFromObject(t.object);
    const c = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    // look at the middle of it, but not above a child's eye line for tall things
    c.y = Math.min(c.y, box.min.y + 3);
    this.centers.set(t.id, { c, r: Math.max(size.x, size.z) / 2 });
    this.onChange?.();
  }

  get total(): number {
    return this.targets.length;
  }

  get count(): number {
    return this.targets.filter((t) => this.found.has(t.id)).length;
  }

  start(): void {
    this.active = true;
    localStorage.setItem('hunt-on', '1');
    this.onChange?.();
  }

  reset(): void {
    this.found.clear();
    localStorage.setItem(KEY, '[]');
    this.onChange?.();
  }

  update(dt: number, camera: Camera): void {
    if (!this.active) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.25;
    const eye = camera.getWorldPosition(new Vector3());
    const fwd = new Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new Quaternion()));
    for (const t of this.targets) {
      if (this.found.has(t.id)) continue;
      const { c, r } = this.centers.get(t.id)!;
      const to = c.clone().sub(eye);
      const flat = Math.hypot(to.x, to.z) - r;
      if (flat > 8 || Math.abs(to.y) > 10) continue;
      if (to.normalize().dot(fwd) < 0.75) continue;
      this.found.add(t.id);
      localStorage.setItem(KEY, JSON.stringify([...this.found]));
      this.onFound?.(t, this.count, this.total);
      this.onChange?.();
    }
  }
}
