import { castNear } from './rays';
import { Raycaster, Vector2, type Camera, type Object3D, type Ray } from 'three';

/** The centre of the screen, then a few points around it, so small things are easy to aim at. */
const AIM: [number, number][] = [[0, 0], [0, -0.06], [0.05, 0], [-0.05, 0], [0, 0.06]];

export interface Label {
  he: string;
  en: string;
}

export interface Interactable {
  object: Object3D;
  /** What pressing E / tapping does, e.g. "Open the gate". May change with state. */
  label: Label | (() => Label);
  /** How close the player must be, amot. */
  range?: number;
  use: () => void;
  /** Return false to hide it for now. */
  enabled?: () => boolean;
}

/**
 * "Look at it and press E (or tap)" for anything in the world: doors,
 * vessels with info cards, the Levi'im, and later the steps of the service.
 */
export class Interactions {
  private items = new Map<Object3D, Interactable[]>();
  private ray = Object.assign(new Raycaster(), { firstHitOnly: true });
  private center = new Vector2(0, 0);
  private targets: Object3D[] = [];
  current: Interactable | null = null;
  /** Things that hide interactables behind them (walls). Usually the whole world group. */
  occluders: Object3D[] = [];
  /** Called when the thing being looked at changes. */
  onChange?: (it: Interactable | null) => void;
  /** Called after something is used. */
  onUse?: (it: Interactable) => void;

  /**
   * Aim with something other than the centre of the screen (the VR controller's pointer):
   * fill in the ray and return true, or return false to aim at nothing.
   */
  aim: ((ray: Ray) => boolean) | null = null;
  /** How far away the thing being aimed at is (amot), or Infinity. */
  hitDistance = Infinity;

  /** When nothing usable is in view: something to do anyway (e.g. blow the trumpet you hold). */
  fallback?: () => Interactable | null;

  /** Register an action on an object. An object can have several; the first enabled one is offered. */
  register(it: Interactable): Interactable {
    const list = this.items.get(it.object) ?? [];
    list.push(it);
    this.items.set(it.object, list);
    this.targets = [...this.items.keys()];
    return it;
  }

  unregister(object: Object3D, it?: Interactable): void {
    const list = (this.items.get(object) ?? []).filter((x) => it && x !== it);
    if (list.length) this.items.set(object, list);
    else this.items.delete(object);
    this.targets = [...this.items.keys()];
    if (this.current?.object === object) this.set(null);
  }

  label(it: Interactable): Label {
    return typeof it.label === 'function' ? it.label() : it.label;
  }

  /** Find what the centre of the screen points at. */
  /** Find what the centre of the screen points at (with a little forgiveness for small things). */
  update(camera: Camera): void {
    camera.updateMatrixWorld(); // the player may have just moved it
    let found: Interactable | null = null;
    this.hitDistance = Infinity;
    if (this.aim) {
      if (this.aim(this.ray.ray)) found = this.pickRay();
    } else {
      for (const [x, y] of AIM) {
        this.center.set(x, y);
        this.ray.setFromCamera(this.center, camera);
        found = this.pickRay();
        if (found) break;
      }
    }
    this.set(found ?? this.fallback?.() ?? null);
  }

  private pickRay(): Interactable | null {
    this.ray.far = 12;
    const hits = castNear(this.ray, this.targets);
    for (const h of hits) {
      let it: Interactable | undefined;
      for (let o: Object3D | null = h.object; o && !it; o = o.parent) {
        it = this.items.get(o)?.find((x) => h.distance <= (x.range ?? 8) && (x.enabled?.() ?? true));
      }
      if (!it) continue;
      // Don't reach through a wall.
      if (this.occluders.length) {
        this.ray.far = h.distance;
        const block = castNear(this.ray, this.occluders).find((b) => b.object.visible && !isInside(b.object, it!.object) && b.distance < h.distance - 0.05);
        if (block) return null;
      }
      this.hitDistance = h.distance;
      return it;
    }
    return null;
  }

  private set(it: Interactable | null): void {
    if (it === this.current) return;
    this.current = it;
    this.onChange?.(it);
  }

  /** Use whatever is being looked at. Returns true if something happened. */
  use(): boolean {
    const it = this.current;
    if (!it) return false;
    it.use();
    this.onUse?.(it);
    this.onChange?.(it); // its label may have changed (open ↔ close)
    return true;
  }
}

function isInside(o: Object3D, root: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}
