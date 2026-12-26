import { Vector3 } from 'three';
import type { CharacterState, PhysicsWorld } from './physics/world';

/**
 * A way for someone to walk from one place to another as the player himself could: through the gates
 * and up the steps, not through a wall, the Mizbeach or a table. A search over a grid of one amah (A*),
 * each step tried with the player's own physics, and then the needless corners taken out.
 *
 * It is worked out a little in every frame, so the game doesn't stop for it.
 */
type XZ = { x: number; z: number };
const BODY = { radius: 0.7, height: 3.6, maxStep: 1.2, maxDrop: 1.3 };
/** Milliseconds of each frame it may take, and how many places it looks at before giving up. */
const SLICE = 4;
const MOST = 45000;
/** Up or down more than this at one stride (the Mizbeach's yesod, the high step of the Duchan) only where there is no other way. */
const HIGH = 0.6;
const HIGH_COSTS = 25;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

interface Node extends XZ {
  y: number;
  g: number;
  f: number;
  from: Node | null;
  done: boolean;
}

export async function findWay(world: PhysicsWorld, from: { x: number; y: number; z: number }, to: XZ): Promise<XZ[] | null> {
  const st: CharacterState = { position: new Vector3(), vy: 0, grounded: true, surface: 'stone' };
  const p = st.position;
  let began = performance.now();
  const breathe = async () => {
    if (performance.now() - began < SLICE) return;
    await new Promise((r) => requestAnimationFrame(r));
    began = performance.now();
  };
  /** One stride from (x, y, z); false if something is in the way. */
  const stride = (x: number, y: number, z: number, dx: number, dz: number): boolean => {
    p.set(x, y, z);
    st.vy = 0;
    st.grounded = true;
    world.move(st, dx, dz, 0.05, BODY);
    return st.grounded && Math.hypot(p.x - x - dx, p.z - z - dz) < 0.12;
  };
  /** Straight from a to b, with nothing in the way? */
  const straight = (a: { x: number; y: number; z: number }, b: XZ): boolean => {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.6));
    let y = a.y;
    for (let i = 0; i < n; i++) {
      if (!stride(a.x + ((b.x - a.x) * i) / n, y, a.z + ((b.z - a.z) * i) / n, (b.x - a.x) / n, (b.z - a.z) / n) || Math.abs(p.y - y) > HIGH) return false;
      y = p.y;
    }
    return true;
  };
  if (straight(from, to)) return [to];

  // the places are named by how many amot they are from the goal, so the goal is one of them
  const key = (i: number, j: number) => (i + 2000) * 4001 + (j + 2000);
  const nodes = new Map<number, Node>();
  const heap: Node[] = [];
  const push = (n: Node) => {
    let i = heap.push(n) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up].f <= n.f) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = n;
  };
  const pop = (): Node => {
    const top = heap[0];
    const last = heap.pop()!;
    if (!heap.length) return top;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= heap.length) break;
      if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
      if (heap[c].f >= last.f) break;
      heap[i] = heap[c];
      i = c;
    }
    heap[i] = last;
    return top;
  };
  const left = (x: number, z: number) => Math.hypot(x - to.x, z - to.z);
  const begin: Node = { x: from.x, y: from.y, z: from.z, g: 0, f: left(from.x, from.z), from: null, done: false };
  push(begin);
  let end: Node | null = null;
  // the nearest place reached: the goal itself may be where nobody can stand (against a table)
  let near = begin;
  for (let seen = 0; heap.length && seen < MOST; seen++) {
    const n = pop();
    if (n.done) continue;
    n.done = true;
    if (left(n.x, n.z) < left(near.x, near.z)) near = n;
    if (left(n.x, n.z) < 0.75) {
      end = n;
      break;
    }
    await breathe();
    const i0 = Math.round(n.x - to.x);
    const j0 = Math.round(n.z - to.z);
    for (const [di, dj] of DIRS) {
      const i = i0 + di;
      const j = j0 + dj;
      const k = key(i, j);
      const known = nodes.get(k);
      if (known?.done) continue;
      const x = to.x + i;
      const z = to.z + j;
      const g = n.g + Math.hypot(x - n.x, z - n.z);
      if (known && known.g <= g) continue;
      if (!stride(n.x, n.y, n.z, x - n.x, z - n.z)) continue;
      const cost = g + (Math.abs(p.y - n.y) > HIGH ? HIGH_COSTS : 0);
      if (known && known.g <= cost) continue;
      const m: Node = { x, y: p.y, z, g: cost, f: cost + left(x, z) * 1.15, from: n, done: false };
      nodes.set(k, m);
      push(m);
    }
  }
  end ??= left(near.x, near.z) < 3 ? near : null;
  if (!end) return null;
  const all: Node[] = [];
  for (let n: Node | null = end; n; n = n.from) all.unshift(n);
  // from each corner as far on as one can go straight
  const out: XZ[] = [];
  for (let i = 0; i < all.length - 1; ) {
    let j = all.length - 1;
    while (j > i + 1 && !straight(all[i], all[j])) {
      j = i + Math.max(1, Math.floor((j - i) * 0.7));
      await breathe();
    }
    out.push({ x: all[j].x, z: all[j].z });
    i = j;
  }
  if (left(end.x, end.z) > 0.05) out.push({ x: to.x, z: to.z });
  return out;
}
