import { Group, Object3D, Quaternion, Vector3, type Camera } from 'three';
import type { Interactable, Interactions, Label } from './interact';

/**
 * Take and use: tools the player picks up, carries in their hands, uses on
 * something in the world (or on its own, like a trumpet), and puts back.
 *
 *   const machta = tools.add({ id: 'machta', name: {...}, model, home });
 *   tools.target(mizbeachFire, { tool: 'machta', label: {...}, use: () => ... });
 *
 * The player holds one tool at a time. Q (or the ✖ on the held-item badge)
 * puts it back where it came from.
 */
export interface ToolSpec {
  id: string;
  name: Label;
  /** The tool's model. It sits at `home` until taken. */
  model: Object3D;
  /** Where it rests (an object in the world; the model is placed at its origin). */
  home: Object3D;
  /** How it sits in the hands: position relative to the camera and a rotation. */
  hold?: { position?: Vector3; rotation?: [number, number, number]; scale?: number };
  /** Something to do with the tool when not looking at anything (e.g. blow the trumpet). */
  useSelf?: { label: Label | (() => Label); use: () => void; enabled?: () => boolean };
  onTake?: () => void;
  onPutBack?: () => void;
}

export interface Tool extends ToolSpec {
  /** Free state for activities (e.g. whether the machta has coals). */
  state: Record<string, unknown>;
}

const T = {
  take: { he: 'לקחת', en: 'Take' },
  putBack: { he: 'להחזיר', en: 'Put back' },
};

/** Is it seen: itself and everything it stands on? */
function shown(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

export class Tools {
  readonly hands = new Group();
  held: Tool | null = null;
  private tools = new Map<string, Tool>();
  private selfIt: Interactable | null = null;
  private listeners = new Set<(held: Tool | null) => void>();
  /**
   * Asked before a tool is taken. Return false to keep it where it is (the
   * quests use this so a tool only works in the step of the avodah that uses it).
   */
  canTake?: (tool: Tool) => boolean;
  /** A tool was taken in hand / put back (for their sounds). */
  onTaken?: (tool: Tool) => void;
  onReturned?: (tool: Tool) => void;

  /** Be told whenever the held tool changes. */
  subscribe(fn: (held: Tool | null) => void): void {
    this.listeners.add(fn);
  }

  private changed(): void {
    for (const fn of this.listeners) fn(this.held);
  }

  constructor(private interactions: Interactions, private camera: Camera) {
    this.hands.name = 'hands';
    this.hands.userData.collision = 'none';
    interactions.fallback = () => {
      const h = this.held;
      if (!h?.useSelf || h.useSelf.enabled?.() === false) return null;
      if (this.selfIt?.object !== h.model) {
        const u = h.useSelf;
        this.selfIt = { object: h.model, label: u.label, use: u.use };
      }
      return this.selfIt;
    };
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyQ') this.putBack();
    });
  }

  get(id: string): Tool | undefined {
    return this.tools.get(id);
  }

  add(spec: ToolSpec): Tool {
    const tool: Tool = { ...spec, state: {} };
    this.tools.set(spec.id, tool);
    tool.model.userData.collision = 'none';
    tool.model.traverse((o) => (o.userData.collision = 'none'));
    this.rest(tool);
    this.interactions.register({
      object: tool.model,
      range: 6,
      label: () => ({ he: `${T.take.he} ${tool.name.he}`, en: `${T.take.en} ${tool.name.en.replace(/^The /, 'the ')}` }),
      enabled: () => this.held !== tool && shown(tool.model), // (put away out of sight, it can't be taken)
      use: () => this.take(tool),
    });
    return tool;
  }

  /** An action on a world object that needs a tool in hand. */
  target(object: Object3D, o: { tool: string; label: Label | (() => Label); use: (tool: Tool) => void; enabled?: (tool: Tool) => boolean; range?: number }): void {
    this.interactions.register({
      object,
      range: o.range ?? 8,
      label: o.label,
      enabled: () => this.held?.id === o.tool && (o.enabled?.(this.held) ?? true),
      use: () => this.held && o.use(this.held),
    });
  }

  take(tool: Tool): void {
    if (this.held === tool) return;
    if (this.canTake && !this.canTake(tool)) return;
    if (this.held) this.putBack();
    this.held = tool;
    const h = tool.hold ?? {};
    tool.model.removeFromParent();
    tool.model.position.copy(h.position ?? new Vector3(0.32, -0.42, -0.9));
    tool.model.rotation.set(...(h.rotation ?? [0, 0, 0]));
    tool.model.scale.setScalar(h.scale ?? 1);
    this.hands.add(tool.model);
    tool.onTake?.();
    this.onTaken?.(tool);
    this.changed();
  }

  /** Put the held tool back where it came from. */
  putBack(): void {
    const tool = this.held;
    if (!tool) return;
    this.held = null;
    this.rest(tool);
    tool.onPutBack?.();
    this.onReturned?.(tool);
    this.changed();
  }

  private rest(tool: Tool): void {
    tool.model.removeFromParent();
    tool.model.position.set(0, 0, 0);
    tool.model.rotation.set(0, 0, 0);
    tool.model.scale.setScalar(1);
    tool.home.add(tool.model);
  }

  private q = new Quaternion();
  private t = 0;
  private v = new Vector3();
  private s = new Vector3();
  /** In VR: the controller the held tool sits in (instead of in front of the camera). */
  anchor: Object3D | null = null;

  /** Keep the hands in front of the camera, with a little sway. */
  update(dt: number): void {
    this.t += dt;
    if (this.anchor) {
      // The tool's hold offset is from the eye; in VR the hand is the controller itself, so
      // shift the group so the tool sits a little in front of the fist.
      this.anchor.matrixWorld.decompose(this.v, this.hands.quaternion, this.s);
      const m = this.held?.model.position;
      this.hands.position.copy(this.v);
      if (m) this.hands.position.sub(this.s.set(m.x, m.y, m.z + 0.25).applyQuaternion(this.hands.quaternion));
      return;
    }
    this.camera.getWorldPosition(this.hands.position);
    this.camera.getWorldQuaternion(this.q);
    this.hands.quaternion.slerp(this.q, 1 - Math.exp(-dt * 18)); // a slight lag feels like holding something
    this.hands.position.y += Math.sin(this.t * 1.7) * 0.006;
  }
}
