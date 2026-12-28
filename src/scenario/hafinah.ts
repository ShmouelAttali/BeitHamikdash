import { DataTexture, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Object3D, RepeatWrapping, SphereGeometry, SRGBColorSpace, Vector2, Vector3 } from 'three';
import type { Experience } from '../engine/experience';
import { kafModel } from '../engine/tool-models';
import type { Person } from '../world/people';
import { letGo } from './blood-row';
import { fistPlace, ownHand, palmAt } from './hands';
import { ease, ownScene } from './own-scene';
import type { Ctx } from './runner';

/**
 * The hafinah: "they bring him the kaf and a vessel full of the finest ketoret, and he takes of it his two
 * handfuls, not levelled and not heaped but rounded, the big man by his size and the small by his, and puts it
 * in the kaf" (Yoma 5:1; Rambam, Avodat Yom HaKippurim 4:1). A Kohen holds out the two vessels; your own two
 * hands go down into the one, come up full, and empty themselves into the other.
 */
const UP = new Vector3(0, 1, 0);
const SPICE = 0x6e4226;
const GRAINS = 90;
/** Finely ground: grains of a few browns, not one smooth skin. */
export function groundSpice(repeat: number): MeshStandardMaterial {
  const n = 96;
  const d = new Uint8Array(n * n * 4);
  const [r, g, b] = [(SPICE >> 16) & 255, (SPICE >> 8) & 255, SPICE & 255];
  for (let i = 0; i < n * n; i++) {
    const v = Math.sin(i * 12.9898) * 43758.5453;
    const k = 0.62 + 0.75 * (v - Math.floor(v));
    d.set([r * k, g * k, b * k, 255], i * 4);
  }
  const map = new DataTexture(d, n, n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(repeat * 2, repeat);
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, roughness: 1 });
}
/** The vessel's rim over its bottom. */
const RIM = 0.24;
/** How far to each side of him the vessel (his right) and the kaf (his left) are, how far ahead and how high. */
const ASIDE = 0.34;
const AHEAD = 0.95;
const HIGH = 1.95;

export class KetoretBringer {
  private readonly vessel = new Group();
  private readonly inVessel: Mesh;
  private readonly kaf = kafModel(-1);
  private readonly inKaf: Object3D;
  private readonly stop: () => void;

  constructor(private life: Experience, private p: Person) {
    const gold = new MeshStandardMaterial({ color: 0xe0b040, metalness: 1, roughness: 0.28, side: 2 });
    const bowl = new Mesh(new LatheGeometry([[0, 0], [0.2, 0], [0.31, 0.1], [0.36, RIM], [0.34, RIM], [0.29, 0.11], [0.18, 0.02], [0, 0.02]].map(([r, h]) => new Vector2(r, h)), 40), gold);
    this.inVessel = new Mesh(new SphereGeometry(0.335, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), groundSpice(1.4));
    this.inVessel.scale.y = 0.3;
    this.inVessel.position.y = RIM - 0.05;
    this.vessel.add(bowl, this.inVessel);
    this.inKaf = this.kaf.getObjectByName('ketoret')!;
    this.inKaf.visible = false;
    (this.inKaf as Mesh).material = groundSpice(0.8);
    for (const o of [this.vessel, this.kaf]) {
      o.traverse((x) => (x.userData.collision = 'none'));
      life.scene.add(o);
    }
    p.holdUp();
    this.stop = life.addUpdatable({ update: () => this.hold() });
    this.hold();
  }

  /** Both are in his hands all the time, also as he walks: the vessel on his right palm, the kaf by its handle. */
  private hold(): void {
    const yaw = this.p.root.rotation.y;
    const f = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const r = f.clone().cross(UP);
    const at = this.p.root.position;
    this.vessel.position.copy(at).addScaledVector(f, AHEAD).addScaledVector(r, ASIDE).setY(at.y + HIGH);
    this.kaf.position.copy(at).addScaledVector(f, AHEAD + 0.02).addScaledVector(r, -ASIDE).setY(at.y + HIGH + 0.08);
    this.kaf.rotation.y = yaw + Math.PI; // its handle toward him
    this.p.put(1, { at: this.vessel.position.clone().addScaledVector(f, -0.13).addScaledVector(UP, -0.07), fingers: f.clone().addScaledVector(r, -0.35).addScaledVector(UP, -0.12), palm: UP.clone(), pose: 'open' });
    this.p.put(-1, fistPlace(-1, this.kaf.position.clone().addScaledVector(f, -0.46).addScaledVector(UP, 0.08), f.clone(), new Vector3(0, 0.5, 0).addScaledVector(r, 0.85)));
  }

  /** You bend over the vessel, fill your two hands, and put it in the kaf. */
  async fill(c: Ctx): Promise<void> {
    const { life } = this;
    const from = this.vessel.position.clone();
    const to = this.kaf.position.clone();
    const mid = from.clone().lerp(to, 0.5);
    // ahead: from you to him
    const ahead = this.p.root.position.clone().sub(mid).setY(0).normalize();
    const right = ahead.clone().cross(UP);
    const g = new Group();
    const hands = ([1, -1] as const).map((s) => ({ s, h: ownHand(s, 'relaxed') }));
    const heap = new Mesh(new SphereGeometry(1, 24, 14), groundSpice(0.8));
    heap.visible = false;
    g.add(heap, ...hands.map((x) => x.h));
    const grains = new InstancedMesh(new SphereGeometry(0.011, 5, 4), new MeshStandardMaterial({ color: SPICE, roughness: 1 }), GRAINS);
    grains.frustumCulled = false;
    grains.visible = false;
    g.add(grains);
    g.traverse((o) => (o.userData.collision = 'none'));
    life.scene.add(g);
    c.onEnd(() => g.removeFromParent());

    /**
     * The two hands round `at`. `cup` 0: reaching down into the ketoret, palms toward each other; 1: joined under
     * what they hold, palms up. `open` 0..1: they part over the kaf, and it runs down between them.
     */
    const pose = (at: Vector3, cup: number, open: number) => {
      for (const { s, h } of hands) {
        const side = right.clone().multiplyScalar(s);
        const fingers = ahead.clone().multiplyScalar(0.45 + 0.5 * cup).addScaledVector(UP, -0.85 + 0.9 * cup - 0.35 * open).addScaledVector(side, -0.1 - 0.3 * cup);
        const palm = side.clone().multiplyScalar(-1 + 0.5 * cup - 0.45 * open).addScaledVector(UP, 0.15 + 0.75 * cup - 0.6 * open);
        palmAt(h, at.clone().addScaledVector(side, 0.19 - 0.105 * cup + 0.035 * open), fingers, palm);
      }
    };
    const fill = (at: Vector3, k: number) => {
      heap.visible = k > 0.02;
      heap.position.copy(at).addScaledVector(UP, 0.035).addScaledVector(ahead, 0.02);
      heap.scale.set(0.135, 0.06, 0.125).multiplyScalar(Math.cbrt(Math.max(0.001, k)));
    };

    const above = from.clone().addScaledVector(UP, RIM + 0.3).addScaledVector(ahead, -0.08);
    const inside = from.clone().addScaledVector(UP, RIM + 0.02);
    const full = from.clone().addScaledVector(UP, RIM + 0.36);
    const over = to.clone().addScaledVector(UP, 0.36);
    const rest = above.clone().addScaledVector(ahead, -0.4).addScaledVector(UP, -0.1);
    pose(rest, 0.3, 0);
    const eye = mid.clone().addScaledVector(ahead, -0.8).addScaledVector(UP, 1.3);
    await ownScene(life, c, eye, mid.clone().addScaledVector(UP, 0.15), async (tween) => {
      const at = new Vector3();
      await tween(500, (k) => pose(at.lerpVectors(rest, above, ease(k)), 0.3 * (1 - k), 0));
      // down into it
      await tween(650, (k) => pose(at.lerpVectors(above, inside, ease(k)), 0, 0));
      c.chime(0.2, 'ash');
      // the hands close under it
      await tween(800, (k) => {
        pose(at.copy(inside).addScaledVector(UP, 0.05 * k), ease(k), 0);
        fill(at, k);
      });
      await tween(900, (k) => {
        pose(at.lerpVectors(inside.clone().addScaledVector(UP, 0.05), full, ease(k)), 1, 0);
        fill(at, 1);
        this.inVessel.position.y = RIM - 0.05 - 0.05 * k;
      });
      await tween(700, () => undefined); // the two handfuls, rounded
      await tween(900, (k) => {
        pose(at.lerpVectors(full, over, ease(k)), 1, 0);
        fill(at, 1);
      });
      // and into the kaf
      const size = this.inKaf.scale.clone();
      this.inKaf.visible = grains.visible = true;
      const m = new Matrix4();
      const spread = Array.from({ length: GRAINS }, (_, i) => ({ t: (i / GRAINS) * 0.8, x: Math.sin(i * 12.9898) * 0.05, z: Math.sin(i * 78.233) * 0.08 }));
      c.chime(0.25, 'pour');
      await tween(1700, (k) => {
        pose(over, 1, ease(Math.min(1, k * 1.8)));
        fill(over, Math.max(0, 1 - k * 1.3));
        this.inKaf.scale.copy(size).multiplyScalar(Math.max(0.05, Math.min(1, Math.cbrt(k * 1.1))));
        spread.forEach((d, i) => {
          const fall = (k - d.t) / 0.2;
          if (fall < 0 || fall > 1) m.makeScale(0, 0, 0);
          else m.makeTranslation(over.x + right.x * d.x + ahead.x * d.z, over.y - 0.02 - 0.27 * fall * fall, over.z + right.z * d.x + ahead.z * d.z);
          grains.setMatrixAt(i, m);
        });
        grains.instanceMatrix.needsUpdate = true;
      });
      this.inKaf.scale.copy(size);
      grains.visible = heap.visible = false;
      await tween(500, (k) => pose(at.lerpVectors(over, rest, ease(k)), 1 - 0.7 * k, 1 - k));
    });
    g.removeFromParent();
  }

  /** The kaf is in your hand now. */
  giveKaf(): void {
    this.kaf.visible = false;
  }

  end(): void {
    this.stop();
    letGo(this.p);
    for (const o of [this.vessel, this.kaf]) o.removeFromParent();
  }
}
