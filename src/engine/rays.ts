import { Matrix4, Mesh, Sphere, type InstancedMesh, type Intersection, type Object3D, type Raycaster } from 'three';

const _s = new Sphere();
const _m = new Matrix4();
const _one = new Mesh();

/**
 * As `ray.intersectObjects(roots, true)`, but a mesh that the ray passes far from is left at once, by the ball round it.
 * (The fast ray tests of three-mesh-bvh first turn the ray into the space of each mesh, and the Temple has thousands.)
 */
export function castNear(ray: Raycaster, roots: Object3D[]): Intersection[] {
  const hits: Intersection[] = [];
  for (const r of roots) visit(ray, r, hits);
  return hits.sort((a, b) => a.distance - b.distance);
}

function visit(ray: Raycaster, o: Object3D, hits: Intersection[]): void {
  if (o.layers.test(ray.layers)) {
    if ((o as InstancedMesh).isInstancedMesh) many(ray, o as InstancedMesh, hits);
    else if (near(ray, o)) o.raycast(ray, hits);
  }
  for (const c of o.children) visit(ray, c, hits);
}

/** The same for many copies of one shape (the posts of the soreg): only those near the ray are looked at. */
function many(ray: Raycaster, o: InstancedMesh, hits: Intersection[]): void {
  const g = o.geometry;
  if (o.raycast !== Object.getPrototypeOf(o).raycast || !g.boundsTree || o.morphTexture) {
    o.raycast(ray, hits); // (it has its own way, or none)
    return;
  }
  if (!g.boundingSphere) g.computeBoundingSphere();
  _one.geometry = g;
  _one.material = o.material;
  for (let i = 0; i < o.count; i++) {
    o.getMatrixAt(i, _m);
    _one.matrixWorld.multiplyMatrices(o.matrixWorld, _m);
    if (!passes(ray, g.boundingSphere!, _one.matrixWorld)) continue;
    const from = hits.length;
    _one.raycast(ray, hits);
    for (let k = from; k < hits.length; k++) {
      hits[k].object = o;
      hits[k].instanceId = i;
    }
  }
}

function near(ray: Raycaster, o: Object3D): boolean {
  const m = o as Mesh & { isSkinnedMesh?: boolean; isBatchedMesh?: boolean };
  if (!m.isMesh || m.isSkinnedMesh || m.isBatchedMesh || m.morphTargetInfluences?.length) return true;
  const g = m.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  return passes(ray, g.boundingSphere!, m.matrixWorld);
}

function passes(ray: Raycaster, ball: Sphere, at: Matrix4): boolean {
  _s.copy(ball).applyMatrix4(at);
  if (!(_s.radius >= 0)) return true;
  _s.radius += 0.01;
  return ray.ray.origin.distanceTo(_s.center) - _s.radius <= ray.far && ray.ray.intersectsSphere(_s);
}
