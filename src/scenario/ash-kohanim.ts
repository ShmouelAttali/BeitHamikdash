import { CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, BoxGeometry, Object3D, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import type { Experience } from '../engine/experience';
import { addPerson, Person, type Look } from '../world/people';
import { ashBed, ashHeap, ashPuff } from './ash';
import { fistAt, fistPlace, ownHand } from './hands';
import type { Helpers } from './helpers';
import { ease, ownScene } from './own-scene';
import type { Ctx } from './runner';

/**
 * The other Kohanim at the ash of the Mizbeach. "His brothers saw that he had come down, and they came
 * running... they took the magrefot and the hooks and went up", and brought the ash up onto the tapuach
 * (Tamid 2:1-2). When the tapuach has grown so big that there is no room for the ma'arachah, the ash is
 * taken out of the city (Vayikra 6:4 and Rashi there): it is brought down from the Mizbeach in the
 * psachter, a big copper vessel with two chains, "one by which he pulls it and goes down, and one by
 * which he holds it from above, so that it does not roll" (Tamid 5:5).
 * ASSUMPTIONS: how many of them there are, where they stand, and how the psachter is filled.
 */

const UP = new Vector3(0, 1, 0);
const smooth = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

/** How long a magrefah is, from the end of its handle (its origin) to its blade, along +Y. */
const LONG = 3.3;

/** A magrefah for the ash: a long handle with a broad toothed blade. (Gold, like the vessel in vessels.ts: Rambam, Beit HaBechirah 1:19.) */
export function ashRake(long = LONG): Group {
  const g = new Group();
  const gold = new MeshPhysicalMaterial({ color: 0xe2b04e, metalness: 1, roughness: 0.32 });
  const handle = new Mesh(new CylinderGeometry(0.04, 0.045, long, 12), gold);
  handle.position.y = long / 2;
  // the blade stands across the floor when the handle comes down to it aslant
  const end = new Group();
  end.position.y = long;
  end.rotation.x = -0.78;
  const blade = new Mesh(new BoxGeometry(0.8, 0.26, 0.04), gold);
  end.add(blade);
  // rounded at its end, which comes up near your eyes
  const knob = new Mesh(new SphereGeometry(0.052, 14, 10), gold);
  g.add(handle, knob, end);
  for (let i = 0; i < 7; i++) {
    const tooth = new Mesh(new BoxGeometry(0.045, 0.12, 0.035), gold);
    tooth.position.set(-0.36 + i * 0.12, 0.18, 0);
    end.add(tooth);
  }
  g.traverse((o) => {
    o.castShadow = true;
    o.userData.collision = 'none';
  });
  g.userData.grip = 1.4;
  return g;
}

/** The psachter: a big copper pot, wide enough to hold a letech (Tamid 5:5). Its ash is `ash`. */
function psachter(): { root: Group; ash: Mesh; height: number } {
  const root = new Group();
  root.name = 'psachter';
  const copper = new MeshStandardMaterial({ color: 0xb8693c, metalness: 1, roughness: 0.38, envMapIntensity: 1.6, side: DoubleSide });
  const wall = [[0, 0], [0.5, 0], [0.62, 0.08], [0.7, 0.45], [0.66, 0.95], [0.72, 1.05], [0.67, 1.05], [0.61, 0.95], [0.64, 0.45], [0.57, 0.12], [0, 0.06]];
  root.add(new Mesh(new LatheGeometry(wall.map(([r, h]) => new Vector2(r, h)), 40), copper));
  for (const s of [1, -1]) {
    const lug = new Mesh(new TorusGeometry(0.1, 0.025, 8, 18), copper);
    lug.rotation.y = Math.PI / 2;
    lug.position.set(0, 0.88, 0.74 * s);
    lug.rotation.x = Math.PI / 2;
    root.add(lug);
  }
  const ash = ashHeap(0.6, 0.2);
  ash.visible = false;
  root.add(ash);
  root.traverse((o) => {
    o.castShadow = true;
    o.userData.collision = 'none';
  });
  return { root, ash, height: 1.05 };
}

/** A chain hanging between two points. */
class Chain {
  readonly mesh = new InstancedMesh(new TorusGeometry(0.05, 0.014, 6, 12).scale(1, 1.5, 1), new MeshStandardMaterial({ color: 0xb8693c, metalness: 1, roughness: 0.4, envMapIntensity: 1.6 }), 26);
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.userData.collision = 'none';
  }
  set(a: Vector3, b: Vector3, sag = 0.12): void {
    const n = this.mesh.count;
    const at = (k: number) => a.clone().lerp(b, k).addScaledVector(UP, -sag * 4 * k * (1 - k));
    const m = new Matrix4();
    const one = new Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const along = at((i + 1) / n).sub(at(i / n)).normalize();
      // every other link is turned across the one before
      const q = new Quaternion().setFromUnitVectors(UP, along).multiply(new Quaternion().setFromAxisAngle(UP, i % 2 ? Math.PI / 2 : 0));
      this.mesh.setMatrixAt(i, m.compose(at((i + 0.5) / n), q, one));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export interface AshPlaces {
  /** The middle of the tapuach, on the top of the Mizbeach. */
  heap: Vector3;
  /** The top and the foot of the kevesh, in its middle. */
  head: Vector3;
  foot: Vector3;
  /** Before the gate they go out by with the ash. */
  gate: Vector3;
}

/** The ash that gathers before the blade of a magrefah. */
function ridge(): Mesh {
  const m = ashHeap(1, 1);
  m.visible = false;
  return m;
}
/**
 * The ridge before a blade at `blade`, pushed along `to` by `k` (0..1): it gathers from nothing, goes up onto
 * the edge of the heap at the end, and is lost in it.
 */
function gather(m: Mesh, blade: Vector3, to: Vector3, k: number): void {
  const full = Math.min(1, k * 1.8);
  const into = smooth((k - 0.8) / 0.2);
  m.visible = k > 0.03 && into < 0.98;
  m.position.copy(blade).addScaledVector(to, 0.2 + 0.25 * into).setY(blade.y - 0.2 + 0.3 * into);
  m.rotation.y = Math.atan2(to.x, to.z);
  m.scale.set(0.5 * (0.6 + 0.4 * full), (0.08 + 0.26 * full) * (1 - 0.7 * into), 0.32 * (0.5 + 0.5 * full));
}

/** A magrefah with its blade at `blade` and its handle going up through `top`. Returns the way it points. */
function layRake(rake: Object3D, top: Vector3, blade: Vector3, long = LONG): Vector3 {
  const along = blade.clone().sub(top).normalize();
  const across = new Vector3().crossVectors(along, UP).normalize();
  rake.position.copy(blade).addScaledVector(along, -long);
  rake.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(across, along, across.clone().cross(along)));
  return along;
}

interface Worker {
  p: Person;
  rake: Group;
  ridge: Mesh;
  /** From the heap to where he stands. */
  from: Vector3;
  there: boolean;
  phase: number;
}

export class AshKohanim {
  private men: Worker[] = [];
  private t = 0;
  /** The two who take the ash out: the one who goes before the psachter, and the one who holds it from above. */
  private out: { front: Person; back: Person; shovel: Group; load: Mesh; pot: ReturnType<typeof psachter>; chains: [Chain, Chain]; stage: 'wait' | 'fill' | 'ready' | 'down' | 'gone'; t: number; scoop: number; s: number; way: Vector3[]; done: () => void; less: (k: number) => void } | null = null;
  private round = 0;

  constructor(private life: Experience, private helpers: Helpers, private ground: (x: number, z: number) => number, private at: AshPlaces) {}

  private floor(x: number, z: number, or: number): number {
    const y = this.ground(x, z);
    return Number.isNaN(y) ? or : y;
  }

  /** They come up the kevesh with their magrefot; `big`: two more, in lesser garments, will take the ash out. */
  come(big: boolean): void {
    this.clear();
    const round = ++this.round;
    const { heap, head, foot } = this.at;
    const places = [new Vector3(-3.3, 0, 3.6), new Vector3(-3.3, 0, -3.6), new Vector3(0.6, 0, -4.9)];
    this.men = places.map((from, i) => {
      const p = this.helpers.kohen(foot.x - 2.5 + i * 1.9, foot.z + 1.5 + (i % 2) * 1.6, 90, 660 + i, true);
      p.speed = 6.5; // "they ran and came"
      const rake = ashRake();
      this.helpers.inHand(p, rake);
      p.holdUp();
      const heaped = ridge();
      this.life.scene.add(heaped);
      return { p, rake, ridge: heaped, from, there: false, phase: i * 0.37 };
    });
    for (const w of this.men) {
      void (async () => {
        await w.p.walkTo(w.p.root.position.x, head.z + 0.8);
        if (round !== this.round) return;
        // round the west side of the heap, away from the fire
        if (w.from.z < 0) await w.p.walkTo(heap.x - 6.2, heap.z + 1);
        if (round !== this.round) return;
        if (w.from.x > 0) await w.p.walkTo(heap.x - 3.6, heap.z - 5);
        if (round !== this.round) return;
        await w.p.walkTo(heap.x + w.from.x, heap.z + w.from.z);
        if (round !== this.round) return;
        w.p.faceTowards(heap.x, heap.z);
        w.p.held = null;
        w.there = true;
      })();
    }
    if (big) this.bringPsachter();
  }

  /** You are up already (taken there at once): whoever is still on his way is at the top of the kevesh. */
  hurry(): void {
    for (const w of this.men) {
      const r = w.p.root.position;
      if (!w.there && r.z > this.at.head.z + 6) r.set(r.x, this.floor(r.x, this.at.head.z + 5, r.y), this.at.head.z + 5);
    }
  }

  get ready(): boolean {
    return this.men.every((w) => w.there);
  }

  /** The ash is on the tapuach: they go down again. */
  leave(): void {
    const round = this.round;
    const { heap, head, foot } = this.at;
    for (const [i, w] of this.men.entries()) {
      if (!w.there) continue;
      w.there = false;
      w.ridge.visible = false;
      w.p.put(1, null);
      w.p.put(-1, null);
      this.helpers.inHand(w.p, w.rake);
      w.p.holdUp();
      w.p.speed = 4;
      void (async () => {
        // round the heap, not over its edge, and behind you where you stand on its west
        if (w.from.x > 0) await w.p.walkTo(heap.x - 3.6, heap.z - 5.4);
        if (round !== this.round) return;
        if (w.from.z < 0) await w.p.walkTo(heap.x - 7.4, heap.z - 1 + i);
        if (round !== this.round) return;
        await w.p.walkTo(heap.x - 3 + i, head.z);
        if (round !== this.round) return;
        await w.p.walkTo(foot.x + 1 + i * 1.7, foot.z + 3);
        if (round !== this.round) return;
        w.p.remove();
        w.ridge.removeFromParent();
        this.men = this.men.filter((o) => o !== w);
      })();
    }
  }

  private bringPsachter(): void {
    const { heap, head, foot, gate } = this.at;
    const pot = psachter();
    // on the south of the heap, on the way to the kevesh
    const at = heap.clone().add(new Vector3(-0.6, 0.01, 5.6));
    pot.root.position.copy(at);
    this.life.scene.add(pot.root);
    // (the young Kohen for both: the texture of the others can't be given another colour)
  // "he takes off his garments and puts on other garments": lesser ones, not white (Vayikra 6:4, Rashi)
    const man = (x: number, z: number, seed: number, size: number, look: Look) => {
      const p = addPerson(new Person('kohen', seed, true, look, { cloth: 0xb9a98c, sash: 0x8d7f69, size }));
      p.ground = this.ground;
      p.place(x, this.floor(x, z, heap.y), z, 90);
      p.speed = 3;
      this.life.scene.add(p.root);
      return p;
    };
    const front = man(at.x + 1.9, at.z - 1.1, 671, 1, 'kohen-young');
    const back = man(at.x - 1.7, at.z + 0.5, 672, 1.05, 'kohen-young');
    front.faceTowards(heap.x, heap.z);
    back.faceTowards(at.x, at.z);
    const shovel = ashRake();
    const load = ashHeap(0.34, 0.16);
    load.visible = false;
    this.life.scene.add(shovel, load);
    const chains: [Chain, Chain] = [new Chain(), new Chain()];
    for (const c of chains) {
      c.mesh.visible = false;
      this.life.scene.add(c.mesh);
    }
    this.out = {
      front, back, shovel, load, pot, chains, stage: 'wait', t: 0, scoop: 0, s: 0,
      way: [at, new Vector3(foot.x - 4.5, 0, head.z), new Vector3(foot.x - 4.5, 0, foot.z + 2), gate],
      done: () => undefined, less: () => undefined,
    };
    this.update(0);
  }

  /** The psachter is filled from the tapuach (`less` tells how much of it is gone, 0..1), and they take it down and away. */
  takeOut(less: (k: number) => void, done: () => void): void {
    if (!this.out) return;
    Object.assign(this.out, { stage: 'fill', t: 0, scoop: 0, less, done });
  }

  /** A man working with a magrefah, its blade at `blade`. */
  private wield(p: Person, rake: Object3D, blade: Vector3, lean: number): void {
    const y = p.root.rotation.y;
    const ahead = new Vector3(Math.cos(y), 0, -Math.sin(y));
    const right = new Vector3().crossVectors(ahead, UP);
    const top = p.root.position.clone().addScaledVector(ahead, 0.4 + 0.25 * lean).addScaledVector(UP, 2.15 - 0.1 * lean);
    const along = layRake(rake, top, blade);
    p.gesture([['Spine', 0.08 + 0.09 * lean], ['Spine01', 0.08 + 0.09 * lean], ['Spine02', 0.06 + 0.07 * lean]]);
    const thumb = along.clone().negate();
    p.put(-1, { ...fistPlace(-1, top, thumb, right), round: thumb });
    p.put(1, { ...fistPlace(1, top.clone().addScaledVector(along, 0.75), thumb, right.clone().negate()), round: thumb });
  }

  update(dt: number): void {
    this.t += dt;
    const { heap } = this.at;
    for (const w of this.men) {
      if (!w.there) continue;
      const to = heap.clone().sub(w.p.root.position).setY(0).normalize();
      // pushed slowly toward the heap, and drawn back quickly, a little lifted
      const c = (this.t / 1.7 + w.phase) % 1;
      const push = c < 0.65 ? smooth(c / 0.65) : 1 - smooth((c - 0.65) / 0.35);
      const lift = c < 0.65 ? 0 : 0.28 * Math.sin(((c - 0.65) / 0.35) * Math.PI);
      const blade = w.p.root.position.clone().addScaledVector(to, 1.35 + 0.95 * push);
      this.wield(w.p, w.rake, blade.setY(heap.y + 0.2 + lift), push);
      if (c < 0.65) gather(w.ridge, blade, to, push);
      else w.ridge.visible = false;
      if (c < 0.6 && c + dt / 1.7 >= 0.6) ashPuff(this.life, blade.clone().setY(heap.y + 0.15), 0.7, 1000);
    }
    this.carryOut(dt);
  }

  private carryOut(dt: number): void {
    const o = this.out;
    if (!o) return;
    const { heap } = this.at;
    o.t += dt;
    const pot = o.pot.root;
    if (o.stage === 'wait' || o.stage === 'fill') {
      // from the edge of the heap into the psachter, again and again
      const SCOOPS = 5;
      const ONE = 1.9;
      const c = o.stage === 'wait' ? 0 : o.t / ONE - o.scoop;
      const over = smooth((c - 0.3) / 0.35) * (1 - smooth((c - 0.78) / 0.22));
      const edge = heap.clone().add(new Vector3(0.3, 0.22, 2.9));
      const into = pot.position.clone().addScaledVector(UP, o.pot.height + 0.25);
      const blade = edge.lerp(into, over);
      blade.y += 0.35 * Math.sin(over * Math.PI) - 0.1 * Math.sin(smooth(c / 0.3) * Math.PI);
      const mid = heap.clone().lerp(pot.position, 0.5);
      o.front.faceTowards(mid.x, mid.z);
      this.wield(o.front, o.shovel, blade, 0.4);
      o.load.visible = c > 0.2 && c < 0.7;
      o.load.position.copy(blade).addScaledVector(UP, 0.04);
      if (o.stage === 'wait') return;
      if (c < 0.7 && c + dt / ONE >= 0.7) ashPuff(this.life, into, 0.6, 1100);
      const full = Math.min(1, (o.scoop + smooth((c - 0.6) / 0.2)) / SCOOPS);
      o.less(Math.min(1, (o.scoop + smooth(c / 0.35)) / SCOOPS));
      o.pot.ash.visible = full > 0;
      o.pot.ash.position.y = 0.12 + 0.78 * full;
      if (c >= 1) o.scoop++;
      if (o.scoop < SCOOPS) return;
      // the magrefah is laid down, and each goes to his chain
      o.less(1);
      o.stage = 'ready';
      o.load.visible = false;
      o.shovel.position.copy(heap).add(new Vector3(3.2, 0.05, 5.4));
      o.shovel.rotation.set(Math.PI / 2, 0, 1.2);
      o.front.put(1, null);
      o.front.put(-1, null);
      o.front.gesture(null);
      o.front.speed = 3;
      const f = this.along(2.4);
      const b = this.along(-2.1);
      void Promise.all([o.front.walkTo(f.x, f.z), o.back.walkTo(b.x, b.z)]).then(() => {
        if (this.out !== o) return;
        o.stage = 'down';
        o.t = 0;
      });
      return;
    }
    if (o.stage === 'down') {
      const end = this.length() - 2.4;
      o.s = Math.min(end, o.s + dt * 2.5 * smooth(o.t / 1.2));
      const p = this.along(o.s);
      const next = this.along(o.s + 0.5);
      const prev = this.along(o.s - 0.5);
      pot.position.copy(p);
      // it slides on its base down the slope
      const way = next.clone().sub(prev).normalize();
      const side = new Vector3().crossVectors(UP, way).normalize();
      pot.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(side, way.clone().cross(side), way));
      for (const [man, s] of [[o.front, 2.4], [o.back, -2.1]] as const) {
        const at = this.along(o.s + s);
        const on = this.along(o.s + s + 0.6);
        man.glide(at);
        man.face((Math.atan2(-(on.z - at.z), on.x - at.x) * 180) / Math.PI);
      }
      pot.updateMatrixWorld(true);
      // one pulls it behind him, the other holds it back
      const tie = (s: 1 | -1) => pot.localToWorld(new Vector3(0, 0.9, 0.8 * s));
      const y = o.front.root.rotation.y;
      const ahead = new Vector3(Math.cos(y), 0, -Math.sin(y));
      const right = new Vector3().crossVectors(ahead, UP);
      const hf = o.front.root.position.clone().addScaledVector(ahead, 0.1).addScaledVector(right, 0.62).addScaledVector(UP, 1.75);
      const tf = tie(1).sub(hf).normalize();
      o.front.put(1, { ...fistPlace(1, hf, tf.clone().negate(), new Vector3(0, -1, 0)), round: tf });
      const yb = o.back.root.rotation.y;
      const aheadB = new Vector3(Math.cos(yb), 0, -Math.sin(yb));
      const rightB = new Vector3().crossVectors(aheadB, UP);
      const hb = o.back.root.position.clone().addScaledVector(aheadB, 0.75).addScaledVector(UP, 1.9);
      const tb = tie(-1).sub(hb).normalize();
      o.back.gesture([['Spine', -0.06], ['Spine01', -0.06]]);
      o.back.put(1, { ...fistPlace(1, hb, tb.clone().negate(), rightB.clone().negate()), round: tb });
      o.back.put(-1, { ...fistPlace(-1, hb.clone().addScaledVector(tb, -0.24), tb.clone().negate(), rightB), round: tb });
      o.chains[0].set(tie(1), hf);
      o.chains[1].set(tie(-1), hb);
      for (const c of o.chains) c.mesh.visible = true;
      if (o.s >= end) {
        o.stage = 'gone';
        letGoOf(o.front);
        letGoOf(o.back);
      }
      return;
    }
    // at the gate: they go on out of the city once you are far off
    if (o.stage === 'gone' && this.life.eye.distanceTo(pot.position) > 45) this.sendOut();
  }

  private length(): number {
    const w = this.out!.way;
    let d = 0;
    for (let i = 1; i < w.length; i++) d += Math.hypot(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z);
    return d;
  }

  /** A place on their way, `s` amot from where the psachter stood, on the floor. */
  private along(s: number): Vector3 {
    const w = this.out!.way;
    let left = s;
    for (let i = 1; i < w.length; i++) {
      const d = Math.hypot(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z);
      if (left <= d || i === w.length - 1) {
        const p = w[i - 1].clone().lerp(w[i], left / d);
        return p.setY(this.floor(p.x, p.z, this.at.heap.y) + 0.01);
      }
      left -= d;
    }
    return w[0].clone();
  }

  private sendOut(): void {
    const o = this.out;
    if (!o) return;
    this.out = null;
    o.front.remove();
    o.back.remove();
    for (const x of [o.shovel, o.load, o.pot.root, o.chains[0].mesh, o.chains[1].mesh]) x.removeFromParent();
    o.done();
  }

  /** All of them are gone, and the ash with them. */
  clear(): void {
    this.round++;
    for (const w of this.men) {
      w.p.remove();
      w.rake.removeFromParent();
      w.ridge.removeFromParent();
    }
    this.men = [];
    this.sendOut();
  }
}

const letGoOf = (p: Person) => {
  p.put(1, null);
  p.put(-1, null);
  p.gesture(null);
};

/** Your own magrefah, in both your hands (to be carried before the camera). */
export function ownRake(): Group {
  const root = new Group();
  const rake = ashRake();
  const from = new Vector3(0.27, -0.6, -0.8);
  const along = new Vector3(-0.14, -0.44, -0.88).normalize();
  const across = new Vector3().crossVectors(along, UP).normalize();
  rake.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(across, along, across.clone().cross(along)));
  rake.position.copy(from).addScaledVector(along, -0.15);
  const hands = ([[-1, 0], [1, 0.55]] as const).map(([side, s]) => {
    const h = ownHand(side, 'grip');
    fistAt(h, side, from.clone().addScaledVector(along, s), along.clone().negate(), new Vector3(-side, 0, 0));
    h.round = true;
    return h;
  });
  root.add(rake, ...hands);
  return root;
}

/** Where you stand to rake: west of the heap, facing it. How far ahead of you its edge is. */
const EDGE = 2.5;
/** Three strokes, one beside the other: how far each is turned from straight ahead. */
const STROKES = [0.3, -0.02, -0.34];

/** The ash that lies before you, waiting to be raked (one bed to a stroke). `radius`: how wide the heap is. */
export function looseAsh(heap: Vector3, radius: number): Group {
  const g = new Group();
  for (const a of STROKES) {
    const bed = ashBed(0.62, 0.62, 0.1);
    const ahead = 1.9;
    bed.position.set(heap.x - radius - EDGE + Math.cos(a) * ahead, heap.y + 0.015, heap.z - Math.sin(a) * ahead);
    g.add(bed);
  }
  return g;
}

/**
 * You rake, seen from your own eyes: bent over the magrefah, three long pushes that gather the ash of the floor
 * and bring it up onto the tapuach. `grown` tells how much of it is there (0..1); `stroke` is each push begun.
 */
export async function rakeScene(life: Experience, c: Ctx, heap: Vector3, radius: number, loose: Group, grown: (k: number) => void, stroke: () => void): Promise<void> {
  const feet = heap.clone().add(new Vector3(-radius - EDGE, 0, 0));
  const eye = feet.clone().add(new Vector3(-0.12, 3.05, 0));
  const LENGTH = 2.52; // (a shorter handle, that its end doesn't come up before your eyes)
  const rake = ashRake(LENGTH);
  const before = ridge();
  const hands = [ownHand(-1, 'grip'), ownHand(1, 'grip')] as const;
  for (const h of hands) h.round = true;
  const all = new Group();
  all.add(rake, before, ...hands);
  life.scene.add(all);
  c.onEnd(() => all.removeFromParent());
  /** The blade `ahead` of your feet, turned by `a`, `up` above the floor; `lean`: how far you lean after it. */
  const hold = (a: number, ahead: number, up: number, lean: number) => {
    const to = new Vector3(Math.cos(a), 0, -Math.sin(a));
    const blade = feet.clone().addScaledVector(to, ahead).setY(heap.y + 0.2 + up);
    const top = feet.clone().add(new Vector3(0.3 + 0.6 * lean, 2.2 - 0.12 * lean, 0.24));
    // your whole body leans after it
    eye.x = feet.x - 0.12 + 0.6 * lean;
    const along = layRake(rake, top, blade, LENGTH);
    const thumb = along.clone().negate();
    // at your right side: the right hand at the top, the left one lower down the handle
    fistAt(hands[1], 1, top, thumb, new Vector3(0, 0, -1));
    fistAt(hands[0], -1, top.clone().addScaledVector(along, 0.38), thumb, new Vector3(0, 0, 1));
    return { to, blade };
  };
  const NEAR = 1.45;
  const FAR = EDGE + 0.25;
  hold(STROKES[0], NEAR, 0.3, 0);
  const look = feet.clone().add(new Vector3(2.4, 0.75, 0));
  await ownScene(life, c, eye, look, async (tween) => {
    for (const [i, a] of STROKES.entries()) {
      await tween(200, (k) => hold(a, NEAR, 0.3 * (1 - ease(k)), 0));
      stroke();
      const bed = loose.children[i];
      let puffed = false;
      await tween(1150, (k) => {
        const push = ease(k);
        // at the end the blade goes up with the ash, onto the edge of the heap
        const { to, blade } = hold(a, NEAR + (FAR - NEAR) * push, 0.22 * smooth((push - 0.8) / 0.2), push);
        gather(before, blade, to, push);
        if (bed) {
          const left = 1 - smooth((push - 0.1) / 0.55);
          bed.visible = left > 0.02;
          bed.scale.set(Math.max(0.02, left), Math.max(0.02, left), 1 - 0.35 * (1 - left));
          bed.position.x = feet.x + Math.cos(a) * (1.9 + 0.4 * (1 - left));
        }
        if (push > 0.8) grown((i + smooth((push - 0.8) / 0.2)) / STROKES.length);
        if (push > 0.85 && !puffed) {
          puffed = true;
          ashPuff(life, blade.clone().addScaledVector(to, 0.3), 0.6, 1100);
        }
      });
      before.visible = false;
      const next = STROKES[i + 1] ?? a;
      await tween(520, (k) => {
        const back = ease(k);
        hold(a + (next - a) * back, FAR + (NEAR - FAR) * back, 0.22 * (1 - back) + 0.3 * back + 0.25 * Math.sin(k * Math.PI), 1 - back);
      });
    }
  });
  all.removeFromParent();
}
