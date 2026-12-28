import {
  Box3,
  BufferGeometry,
  DoubleSide,
  FrontSide,
  InstancedMesh,
  Line3,
  Matrix4,
  Mesh,
  Object3D,
  Ray,
  Vector3,
} from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { inherited, type CollisionKind, type Surface } from './tags';

/**
 * Character physics for walking around the Temple.
 *
 * The player is a vertical capsule. Solid things push it back (so it slides
 * along walls instead of sticking), walkable things are stood on (stairs,
 * ramps, the Kevesh, the top of the Mizbeach), and an optional ledge guard
 * stops a child from walking off a high edge.
 *
 * World units are amot. +Y is up.
 */

export type GroundFn = (x: number, z: number) => number;

export interface CharacterOptions {
  radius: number;
  height: number;
  /** Highest rise that can be stepped onto without a ramp. */
  maxStep: number;
  /** Refuse to walk off an edge higher than this (null = allow falling). */
  maxDrop: number | null;
}

export interface CharacterState {
  /** Foot position. */
  position: Vector3;
  vy: number;
  grounded: boolean;
  surface: Surface;
}

interface Entry {
  kind: 'box' | 'mesh' | 'walkable';
  object: Object3D;
  instance: number; // -1 when not instanced
  geometry: BufferGeometry;
  local: Box3; // geometry bounds in local space
  mat: Matrix4; // local -> world
  inv: Matrix4;
  scale: number;
  world: Box3;
  dynamic: boolean;
  surface: Surface;
  bvh?: MeshBVH;
  stamp: number;
}

const CELL = 8;
const GRAVITY = 20; // amot/s² (≈ 9.6 m/s²)

const _v = new Vector3();
const _v2 = new Vector3();
const _p = new Vector3();
const _tri = new Vector3();
const _cap = new Vector3();
const _n = new Vector3();
const _seg = new Line3();
const _box = new Box3();
const _ray = new Ray();
const _m = new Matrix4();
const _push = new Vector3();
const _trapPos = new Vector3();

function bvhFor(geometry: BufferGeometry): MeshBVH {
  const g = geometry as BufferGeometry & { boundsTree?: MeshBVH };
  if (!g.boundsTree) g.boundsTree = new MeshBVH(geometry);
  return g.boundsTree;
}

export class PhysicsWorld {
  /** Height of the open ground (terrain / courtyard paving) where no mesh is walkable. */
  baseGround: GroundFn = () => 0;
  baseSurface: Surface = 'stone';
  private grid = new Map<string, Entry[]>();
  private dynamic: Entry[] = [];
  private entries = new Set<Entry>();
  private byObject = new Map<Object3D, Entry[]>();
  private legacy: Entry[] = [];
  private stamp = 0;
  private bounds: [number, number][][] = [];

  // ---------- registration ----------

  /**
   * Walk an object tree and register everything tagged with userData.collision.
   * Safe to call again after adding more objects (already-registered meshes are skipped).
   */
  scan(root: Object3D): void {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || this.byObject.has(mesh)) return;
      const kind = inherited<CollisionKind>(mesh, 'collision') ?? 'none';
      if (kind === 'none') return;
      const surface = inherited<Surface>(mesh, 'surface') ?? this.baseSurface;
      const dynamic = !!inherited<boolean>(mesh, 'dynamic');
      this.addMesh(mesh, kind, surface, dynamic);
    });
  }

  addMesh(mesh: Mesh, kind: Exclude<CollisionKind, 'none'>, surface: Surface = 'stone', dynamic = false): void {
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const count = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh).count : 0;
    const list: Entry[] = [];
    for (let i = count ? 0 : -1; i < Math.max(count, 0); i++) {
      const e: Entry = {
        kind: kind === 'solid' ? 'box' : kind,
        object: mesh,
        instance: i,
        geometry,
        local: geometry.boundingBox!.clone(),
        mat: new Matrix4(),
        inv: new Matrix4(),
        scale: 1,
        world: new Box3(),
        dynamic,
        surface,
        bvh: kind === 'solid' ? undefined : bvhFor(geometry),
        stamp: 0,
      };
      this.refresh(e);
      list.push(e);
      this.insert(e);
    }
    this.byObject.set(mesh, list);
  }

  /** Remove an object (and its children) from the physics world. */
  remove(root: Object3D): void {
    root.traverse((o) => {
      const list = this.byObject.get(o);
      if (!list) return;
      for (const e of list) this.removeEntry(e);
      this.byObject.delete(o);
    });
  }

  /** Plain world-space boxes (used by the original site code). Replaces earlier legacy boxes. */
  setBoxes(boxes: Box3[]): void {
    for (const e of this.legacy) this.removeEntry(e);
    this.legacy = boxes.map((b) => this.addBox(b));
  }

  private groups = new Map<string, Entry[]>();
  /** Boxes that come and go together (people who stand somewhere for a while). */
  setGroup(name: string, boxes: Box3[]): void {
    for (const e of this.groups.get(name) ?? []) this.removeEntry(e);
    this.groups.set(name, boxes.map((b) => this.addBox(b)));
  }

  /** One plain world-space box that blocks walking and stays, whatever setBoxes replaces. */
  addBox(b: Box3): Entry {
    const e: Entry = {
      kind: 'box', object: new Object3D(), instance: -1, geometry: new BufferGeometry(),
      local: b.clone(), mat: new Matrix4(), inv: new Matrix4(), scale: 1, world: b.clone(),
      dynamic: false, surface: this.baseSurface, stamp: 0,
    };
    this.insert(e);
    return e;
  }

  /**
   * Areas the player may stand in, as polygons of [x, z] points (or rectangles
   * [minX, minZ, maxX, maxZ]). The player can be anywhere inside any of them.
   * An empty list removes the limit.
   */
  setBounds(areas: Array<[number, number][] | [number, number, number, number]>): void {
    this.bounds = areas.map((a) =>
      typeof a[0] === 'number'
        ? (() => {
            const [x0, z0, x1, z1] = a as [number, number, number, number];
            return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as [number, number][];
          })()
        : (a as [number, number][]),
    );
  }

  inBounds(x: number, z: number): boolean {
    if (!this.bounds.length) return true;
    for (const poly of this.bounds) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i];
        const [xj, zj] = poly[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      if (inside) return true;
    }
    return false;
  }

  private refresh(e: Entry): void {
    if (e.instance >= 0) {
      (e.object as InstancedMesh).getMatrixAt(e.instance, _m);
      e.mat.multiplyMatrices(e.object.matrixWorld, _m);
    } else {
      e.mat.copy(e.object.matrixWorld);
    }
    e.inv.copy(e.mat).invert();
    e.scale = Math.max(1e-6, e.mat.getMaxScaleOnAxis());
    e.world.copy(e.local).applyMatrix4(e.mat);
  }

  private insert(e: Entry): void {
    this.entries.add(e);
    if (e.dynamic) {
      this.dynamic.push(e);
      return;
    }
    const w = e.world;
    for (let cx = Math.floor(w.min.x / CELL); cx <= Math.floor(w.max.x / CELL); cx++) {
      for (let cz = Math.floor(w.min.z / CELL); cz <= Math.floor(w.max.z / CELL); cz++) {
        const key = `${cx},${cz}`;
        let cell = this.grid.get(key);
        if (!cell) this.grid.set(key, (cell = []));
        cell.push(e);
      }
    }
  }

  private removeEntry(e: Entry): void {
    this.entries.delete(e);
    if (e.dynamic) {
      this.dynamic.splice(this.dynamic.indexOf(e), 1);
      return;
    }
    for (const cell of this.grid.values()) {
      const i = cell.indexOf(e);
      if (i >= 0) cell.splice(i, 1);
    }
  }

  /** Gather entries whose world bounds overlap the given XZ rectangle. */
  private query(x0: number, z0: number, x1: number, z1: number, out: Entry[]): Entry[] {
    out.length = 0;
    const s = ++this.stamp;
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const cell = this.grid.get(`${cx},${cz}`);
        if (!cell) continue;
        for (const e of cell) {
          if (e.stamp === s) continue;
          e.stamp = s;
          if (e.world.max.x >= x0 && e.world.min.x <= x1 && e.world.max.z >= z0 && e.world.min.z <= z1) out.push(e);
        }
      }
    }
    for (const e of this.dynamic) {
      if (e.world.max.x >= x0 && e.world.min.x <= x1 && e.world.max.z >= z0 && e.world.min.z <= z1) out.push(e);
    }
    return out;
  }

  /** Call once per frame before moving characters, so moving doors are up to date. */
  update(): void {
    for (const e of this.dynamic) {
      e.object.updateWorldMatrix(true, false);
      this.refresh(e);
    }
  }

  // ---------- queries ----------

  private near: Entry[] = [];

  /**
   * Height of the highest standable surface at (x, z) that is no higher than
   * `maxY`. Returns -Infinity if there is nothing (outside the world).
   */
  groundAt(x: number, z: number, maxY: number, out?: { surface: Surface; blocked?: boolean }, probeTop = maxY): number {
    let best = this.baseGround(x, z);
    if (out) out.blocked = best > maxY;
    if (best > maxY) best = -Infinity;
    let surface = this.baseSurface;
    const list = this.query(x, z, x, z, this.near);
    for (const e of list) {
      if (e.world.min.y > maxY) continue;
      if (e.kind === 'box') {
        // A low solid box can be stepped onto.
        if (e.world.max.y > maxY || e.world.max.y <= best) continue;
        _p.set(x, e.world.max.y - 0.001, z).applyMatrix4(e.inv);
        if (_p.x >= e.local.min.x && _p.x <= e.local.max.x && _p.z >= e.local.min.z && _p.z <= e.local.max.z) {
          best = e.world.max.y;
          surface = e.surface;
        }
      } else if (e.kind === 'walkable') {
        // Probe from head height so a surface that is too high to step onto is noticed.
        _ray.origin.set(x, Math.max(maxY, probeTop) + 0.001, z);
        _ray.direction.set(0, -1, 0);
        _ray.applyMatrix4(e.inv);
        let hit = e.bvh!.raycastFirst(_ray, FrontSide);
        if (!hit) continue;
        let y = _v.copy(hit.point).applyMatrix4(e.mat).y;
        if (y > maxY + 0.002) {
          if (out) out.blocked = true;
          // Look again below the step height, in case it's an overhang.
          _ray.origin.set(x, maxY + 0.001, z);
          _ray.direction.set(0, -1, 0);
          _ray.applyMatrix4(e.inv);
          hit = e.bvh!.raycastFirst(_ray, FrontSide);
          if (!hit) continue;
          y = _v.copy(hit.point).applyMatrix4(e.mat).y;
        }
        if (y > best && y <= maxY + 0.002) {
          best = y;
          surface = e.surface;
        }
      }
    }
    if (out) out.surface = surface;
    return best;
  }

  /** Is something solid within `reach` of `from`, straight along `dir` (level, of length 1)? */
  wallAhead(from: Vector3, dir: Vector3, reach: number): boolean {
    const tx = from.x + dir.x * reach;
    const tz = from.z + dir.z * reach;
    for (const e of this.query(Math.min(from.x, tx), Math.min(from.z, tz), Math.max(from.x, tx), Math.max(from.z, tz), this.near)) {
      if (e.world.max.y < from.y || e.world.min.y > from.y) continue;
      _ray.origin.copy(from);
      _ray.direction.copy(dir);
      _ray.applyMatrix4(e.inv);
      const at = e.kind === 'box' ? _ray.intersectBox(e.local, _v) : e.bvh!.raycastFirst(_ray, DoubleSide)?.point;
      if (at && _v.copy(at).applyMatrix4(e.mat).distanceTo(from) <= reach) return true;
    }
    return false;
  }

  /**
   * Push a capsule (circle of `radius` from y0 to y1) out of everything solid.
   * Adds the horizontal correction into `push`. Returns true if anything was hit.
   */
  private collide(x: number, z: number, y0: number, y1: number, radius: number, stepTop: number, push: Vector3): boolean {
    push.set(0, 0, 0);
    let hit = false;
    const list = this.query(x - radius, z - radius, x + radius, z + radius, this.near);
    for (const e of list) {
      if (e.world.max.y <= y0 || e.world.min.y >= y1) continue;
      if (e.kind === 'box') {
        if (e.world.max.y <= stepTop) continue; // low enough to step onto
        hit = this.pushBox(e, x + push.x, z + push.z, (y0 + y1) / 2, radius, push) || hit;
      } else {
        // Walkable meshes only block above step height; solid meshes block from the step height up.
        const start = Math.max(y0, stepTop) + radius;
        if (start >= y1) continue;
        hit = this.pushMesh(e, x + push.x, z + push.z, start, y1, radius, push) || hit;
      }
    }
    return hit;
  }

  private pushBox(e: Entry, x: number, z: number, y: number, radius: number, push: Vector3): boolean {
    const p = _p.set(x, y, z).applyMatrix4(e.inv);
    const r = radius / e.scale;
    const b = e.local;
    const cx = Math.min(Math.max(p.x, b.min.x), b.max.x);
    const cz = Math.min(Math.max(p.z, b.min.z), b.max.z);
    let dx = p.x - cx;
    let dz = p.z - cz;
    const d = Math.hypot(dx, dz);
    if (d >= r) return false;
    if (d > 1e-6) {
      const k = (r - d) / d;
      dx *= k;
      dz *= k;
    } else {
      // Centre is inside the box: leave through the nearest side.
      const opts = [
        [b.min.x - r - p.x, 0], [b.max.x + r - p.x, 0], [0, b.min.z - r - p.z], [0, b.max.z + r - p.z],
      ];
      opts.sort((a, c) => Math.hypot(a[0], a[1]) - Math.hypot(c[0], c[1]));
      [dx, dz] = opts[0];
    }
    _v.copy(p).applyMatrix4(e.mat);
    _v2.set(p.x + dx, p.y, p.z + dz).applyMatrix4(e.mat);
    push.x += _v2.x - _v.x;
    push.z += _v2.z - _v.z;
    return true;
  }

  private pushMesh(e: Entry, x: number, z: number, y0: number, y1: number, radius: number, push: Vector3): boolean {
    const r = radius / e.scale;
    _seg.start.set(x, y0, z).applyMatrix4(e.inv);
    _seg.end.set(x, y1, z).applyMatrix4(e.inv);
    _v.copy(_seg.start);
    _box.makeEmpty().expandByPoint(_seg.start).expandByPoint(_seg.end).expandByScalar(r);
    let hit = false;
    e.bvh!.shapecast({
      intersectsBounds: (bounds) => bounds.intersectsBox(_box),
      intersectsTriangle: (tri) => {
        const d = tri.closestPointToSegment(_seg, _tri, _cap);
        if (d >= r) return false;
        if (d > 1e-6) _n.subVectors(_cap, _tri).divideScalar(d);
        else tri.getNormal(_n);
        const depth = r - d;
        _seg.start.addScaledVector(_n, depth);
        _seg.end.addScaledVector(_n, depth);
        hit = true;
        return false;
      },
    });
    if (!hit) return false;
    const before = _v.applyMatrix4(e.mat);
    const after = _v2.copy(_seg.start).applyMatrix4(e.mat);
    push.x += after.x - before.x;
    push.z += after.z - before.z;
    return true;
  }

  // ---------- character movement ----------

  private groundInfo: { surface: Surface; blocked?: boolean } = { surface: 'stone' };

  /** Can a character with feet at `footY` stand at (x, z)? Returns the ground height or null. */
  private standable(x: number, z: number, footY: number, opt: CharacterOptions): number | null {
    if (!this.inBounds(x, z)) return null;
    const g = this.groundAt(x, z, footY + opt.maxStep, this.groundInfo, footY + opt.height);
    if (g === -Infinity || this.groundInfo.blocked) return null;
    if (opt.maxDrop !== null && footY - g > opt.maxDrop) return null;
    return g;
  }

  /**
   * True if a ledge too high to climb (a raised floor, a platform's side) lies within the
   * character's radius in the direction it is moving. `standable` only looks under the centre,
   * so without this the body (and the camera at its centre) could walk right up to such a
   * face and see through it. Moving away from or along a ledge is always allowed.
   */
  private ledgeAhead(x: number, z: number, mx: number, mz: number, footY: number, opt: CharacterOptions): boolean {
    const m = Math.hypot(mx, mz);
    if (m < 1e-9) return false;
    const r = opt.radius;
    const surface = this.groundInfo.surface;
    let hit = false;
    for (let i = 0; i < 8 && !hit; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      if ((cx * mx + cz * mz) / m < 0.2) continue; // not ahead of us
      this.groundAt(x + cx * r, z + cz * r, footY + opt.maxStep, this.groundInfo, footY + opt.height);
      hit = !!this.groundInfo.blocked;
    }
    this.groundInfo.surface = surface;
    return hit;
  }

  /**
   * Move a character horizontally by (dx, dz), sliding along walls, climbing
   * steps and ramps, then apply gravity / ground snapping.
   */
  move(state: CharacterState, dx: number, dz: number, dt: number, opt: CharacterOptions): void {
    const pos = state.position;
    const dist = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(dist / (opt.radius * 0.5)));
    const sx = dx / n;
    const sz = dz / n;
    for (let i = 0; i < n; i++) this.step(pos, sx, sz, opt);
    // If something moved into us (a door), get out of it.
    if (dist === 0) this.step(pos, 0, 0, opt);

    const g = this.groundAt(pos.x, pos.z, pos.y + (state.grounded ? opt.maxStep : 0.05), this.groundInfo);
    state.surface = this.groundInfo.surface;
    const snap = state.grounded ? opt.maxStep : 0.05;
    if (g !== -Infinity && pos.y - g <= snap) {
      pos.y = g;
      state.vy = 0;
      state.grounded = true;
    } else {
      state.vy -= GRAVITY * dt;
      pos.y += state.vy * dt;
      state.grounded = false;
      if (g !== -Infinity && pos.y <= g) {
        pos.y = g;
        state.vy = 0;
        state.grounded = true;
      }
    }
  }

  /**
   * True if a character at `pos` can't move at least a little in any of 8
   * directions: walled in, or in a gap it can't climb out of.
   */
  isTrapped(pos: Vector3, opt: CharacterOptions): boolean {
    const p = _trapPos;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      p.copy(pos);
      this.step(p, Math.cos(a) * 0.8, Math.sin(a) * 0.8, opt);
      if (Math.hypot(p.x - pos.x, p.z - pos.z) > 0.3) return false;
    }
    return true;
  }

  private step(pos: Vector3, sx: number, sz: number, opt: CharacterOptions): void {
    const tryAt = (x: number, z: number): boolean => {
      // Resolve penetrations a few times so corners settle.
      for (let k = 0; k < 3; k++) {
        if (!this.collide(x, z, pos.y, pos.y + opt.height, opt.radius, pos.y + opt.maxStep, _push)) break;
        x += _push.x;
        z += _push.z;
      }
      const g = this.standable(x, z, pos.y, opt);
      if (g === null) return false;
      if (this.ledgeAhead(x, z, x - pos.x, z - pos.z, pos.y, opt)) return false;
      // Don't let a push shove us much further than we asked to move (avoids popping through thin walls).
      if (Math.hypot(x - pos.x, z - pos.z) > Math.hypot(sx, sz) + opt.radius) return false;
      pos.x = x;
      pos.z = z;
      if (g > pos.y || pos.y - g <= opt.maxStep) pos.y = g; // follow steps so the next sub-step tests from the new height
      return true;
    };
    if (tryAt(pos.x + sx, pos.z + sz)) return;
    // Blocked by a ledge, a too-high step or the bounds: slide along one axis.
    // Close along a ledge (round the corners of the sovev, an amah wide) that is blocked too: go on a
    // little away from it. Only then the short axis, which may be next to no movement at all.
    if (Math.abs(sx) >= Math.abs(sz)) {
      if (!tryAt(pos.x + sx, pos.z) && !tryAt(pos.x + sx, pos.z + sx) && !tryAt(pos.x + sx, pos.z - sx)) tryAt(pos.x, pos.z + sz);
    } else if (!tryAt(pos.x, pos.z + sz) && !tryAt(pos.x + sz, pos.z + sz) && !tryAt(pos.x - sz, pos.z + sz)) tryAt(pos.x + sx, pos.z);
  }
}
