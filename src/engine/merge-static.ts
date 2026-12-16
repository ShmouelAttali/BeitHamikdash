import { BufferAttribute, BufferGeometry, Material, Matrix4, Mesh, Object3D, Vector3, type InterleavedBufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Objects whose plain child meshes are animated after the build (cloth), so they are never merged. */
const KEEP = new Set(['item:parochet']);

/**
 * Cut draw calls by merging plain, static meshes after the world is built.
 *
 * The world is made of hundreds of small boxes (each wall segment, step, lintel and door stud is
 * a mesh), each costing a draw call in the main pass and another in the shadow pass.
 *
 * Every named object or object with userData (items, anchors, gates, door leaves, `coals`, ...)
 * is a boundary. Inside each boundary, the plain meshes below it (no name, no userData on the
 * way down) that share a material are joined into one mesh, added to that boundary in its own
 * space, one per area of `cell` amot so far-away areas are still culled. So an item, door leaf
 * or lamb keeps moving, hiding and being picked as a whole, and code that finds things by name
 * still finds them. Run it before Experience.attachWorld / physics.scan (doors tag their
 * meshes then).
 */
export function mergeStatic(root: Object3D, cell = 40): { before: number; after: number } {
  root.updateMatrixWorld(true);
  const before = countMeshes(root);
  const boundaries: Object3D[] = [root];
  root.traverse((o) => {
    if (o !== root && !plain(o)) boundaries.push(o);
  });
  for (const b of boundaries) if (!KEEP.has(b.name)) mergeUnder(b, cell);
  root.updateMatrixWorld(true);
  return { before, after: countMeshes(root) };
}

const plain = (o: Object3D) => o.name === '' && Object.keys(o.userData).length === 0;

function countMeshes(root: Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if ((o as Mesh).isMesh) n++;
  });
  return n;
}

function mergeUnder(boundary: Object3D, cell: number): void {
  const inv = new Matrix4().copy(boundary.matrixWorld).invert();
  const groups = new Map<string, { material: Material; cast: boolean; receive: boolean; meshes: Mesh[] }>();
  const matIds = new Map<Material, number>();
  const centre = new Vector3();
  const local = new Matrix4();
  const visit = (o: Object3D) => {
    for (const child of o.children) {
      if (!plain(child) || !child.visible) continue; // another boundary (merged on its own) or hidden
      const m = child as Mesh;
      local.multiplyMatrices(inv, m.matrixWorld);
      if (mergeable(m, local)) {
        const g = m.geometry;
        const sig = Object.keys(g.attributes).sort().map((k) => `${k}${g.attributes[k].itemSize}`).join(',') + (g.index ? 'i' : 'n');
        const mat = m.material as Material;
        if (!matIds.has(mat)) matIds.set(mat, matIds.size);
        if (!g.boundingBox) g.computeBoundingBox();
        g.boundingBox!.getCenter(centre).applyMatrix4(m.matrixWorld);
        const key = `${matIds.get(mat)}|${sig}|${+m.castShadow}${+m.receiveShadow}|${Math.floor(centre.x / cell)},${Math.floor(centre.z / cell)}`;
        let grp = groups.get(key);
        if (!grp) groups.set(key, (grp = { material: mat, cast: m.castShadow, receive: m.receiveShadow, meshes: [] }));
        grp.meshes.push(m);
      }
      visit(child);
    }
  };
  visit(boundary);

  for (const grp of groups.values()) {
    if (grp.meshes.length < 2) continue;
    const geos: BufferGeometry[] = grp.meshes.map((m) => {
      const g = floatAttributes(m.geometry.clone());
      g.applyMatrix4(local.multiplyMatrices(inv, m.matrixWorld));
      g.clearGroups(); // one material, so BoxGeometry's per-face groups aren't needed
      return g;
    });
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue; // incompatible attributes: leave these meshes alone
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const out = new Mesh(merged, grp.material);
    out.castShadow = grp.cast;
    out.receiveShadow = grp.receive;
    boundary.add(out);
    for (const m of grp.meshes) m.removeFromParent();
  }
}

/**
 * Plain float copies of quantized or interleaved attributes. Compressed .glb models store
 * positions as normalized 16-bit numbers in -1..1 (the node's scale makes them full size);
 * moving them into world space would clamp every vertex to that range.
 */
function floatAttributes(g: BufferGeometry): BufferGeometry {
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name] as BufferAttribute | InterleavedBufferAttribute;
    const plain = !(a as InterleavedBufferAttribute).isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array;
    if (plain) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new BufferAttribute(out, a.itemSize));
  }
  return g;
}

function mergeable(m: Mesh, local: Matrix4): boolean {
  if (!m.isMesh) return false;
  const any = m as Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
  if (any.isInstancedMesh || any.isSkinnedMesh) return false;
  if (Array.isArray(m.material) || m.children.length > 0) return false;
  if (Object.keys(m.geometry.morphAttributes).length) return false;
  if ((m.geometry as { isInstancedBufferGeometry?: boolean }).isInstancedBufferGeometry) return false;
  if (!m.frustumCulled || m.renderOrder !== 0 || m.layers.mask !== 1) return false;
  if (m.onBeforeRender !== Mesh.prototype.onBeforeRender) return false;
  // a mirrored transform flips triangle winding, which merging cannot keep
  if (local.determinant() < 0) return false;
  return true;
}
