import { InstancedMesh, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import { model } from './models';

/**
 * Olive groves on the hills around Har HaBayit, thickest on Har HaZeitim to the east.
 * Uses the generated olive tree (public/models/olive.glb); without it, no trees are added.
 * Each part of the tree becomes one InstancedMesh, so the whole grove is a few draw calls.
 */
export function plantOlives(parent: Object3D, height: (x: number, z: number) => number, half: number, keep: (x: number, z: number) => boolean = () => true): void {
  const tree = model('olive');
  if (!tree) return;
  tree.updateMatrixWorld(true);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spots: Matrix4[] = [];
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  for (let tries = 0; spots.length < 160 && tries < 8000; tries++) {
    // two thirds on the eastern slope (Har HaZeitim), the rest in a ring around; denser near
    const east = rand() < 0.66;
    const r = rand() * rand(); // more trees close in
    const x = east ? half + 40 + r * 700 : (rand() * 2 - 1) * (half + 40 + r * 500);
    const z = east ? (rand() * 2 - 1) * 450 : (rand() * 2 - 1) * (half + 40 + r * 500);
    if (Math.abs(x) < half + 35 && Math.abs(z) < half + 35) continue; // keep clear of the walls
    if (!keep(x, z)) continue; // and out of the city
    const s = 1 + rand() * 0.6;
    q.setFromAxisAngle(up, rand() * Math.PI * 2);
    spots.push(new Matrix4().compose(new Vector3(x, height(x, z) - 0.2, z), q, new Vector3(s, s, s)));
  }
  const holder = new Object3D();
  holder.name = 'olive-groves';
  tree.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const inst = new InstancedMesh(m.geometry, m.material, spots.length);
    spots.forEach((s, i) => inst.setMatrixAt(i, new Matrix4().multiplyMatrices(s, m.matrixWorld)));
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    holder.add(inst);
  });
  parent.add(holder);
}
