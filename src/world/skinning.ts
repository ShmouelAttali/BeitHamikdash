import { Matrix4, type SkinnedMesh } from 'three';

/**
 * The same result as three's getVertexPosition for every vertex and its normal, but fast: the
 * crowds bake hundreds of frames while the game loads, and vertex by vertex through three that
 * was the longest part of loading on a phone.
 */
export interface SkinSource {
  count: number;
  pos: Float32Array;
  nor: Float32Array;
  /** Four bones a vertex, and how much each one pulls. */
  bone: Uint16Array;
  weight: Float32Array;
}

/** Read a mesh's vertices once, out of their packed form. */
export function skinSource(mesh: SkinnedMesh): SkinSource {
  const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
  const count = position.count;
  const s: SkinSource = { count, pos: new Float32Array(count * 3), nor: new Float32Array(count * 3), bone: new Uint16Array(count * 4), weight: new Float32Array(count * 4) };
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      s.pos[i * 3 + k] = position.getComponent(i, k);
      s.nor[i * 3 + k] = normal.getComponent(i, k);
    }
    for (let k = 0; k < 4; k++) {
      s.bone[i * 4 + k] = skinIndex.getComponent(i, k);
      s.weight[i * 4 + k] = skinWeight.getComponent(i, k);
    }
  }
  return s;
}

const m = new Matrix4();

/** The vertices as the skeleton stands now (its world matrices up to date), moved by `to` after the mesh's own space. */
export function skinned(mesh: SkinnedMesh, s: SkinSource, to: Matrix4): { pos: Float32Array; nor: Float32Array } {
  const { bones, boneInverses } = mesh.skeleton;
  // each bone's whole way, from the vertex as it is in the file to where it goes
  const mats = new Float64Array(bones.length * 16);
  bones.forEach((b, i) => {
    m.multiplyMatrices(to, mesh.bindMatrixInverse).multiply(b.matrixWorld).multiply(boneInverses[i]).multiply(mesh.bindMatrix);
    mats.set(m.elements, i * 16);
  });
  const pos = new Float32Array(s.count * 3);
  const nor = new Float32Array(s.count * 3);
  for (let i = 0; i < s.count; i++) {
    const o = i * 3;
    const x = s.pos[o];
    const y = s.pos[o + 1];
    const z = s.pos[o + 2];
    const u = s.nor[o];
    const v = s.nor[o + 1];
    const w = s.nor[o + 2];
    let px = 0;
    let py = 0;
    let pz = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const f = s.weight[k];
      if (f === 0) continue;
      const b = s.bone[k] * 16;
      px += f * (mats[b] * x + mats[b + 4] * y + mats[b + 8] * z + mats[b + 12]);
      py += f * (mats[b + 1] * x + mats[b + 5] * y + mats[b + 9] * z + mats[b + 13]);
      pz += f * (mats[b + 2] * x + mats[b + 6] * y + mats[b + 10] * z + mats[b + 14]);
      nx += f * (mats[b] * u + mats[b + 4] * v + mats[b + 8] * w);
      ny += f * (mats[b + 1] * u + mats[b + 5] * v + mats[b + 9] * w);
      nz += f * (mats[b + 2] * u + mats[b + 6] * v + mats[b + 10] * w);
    }
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    pos[o] = px;
    pos[o + 1] = py;
    pos[o + 2] = pz;
    nor[o] = nx / len;
    nor[o + 1] = ny / len;
    nor[o + 2] = nz / len;
  }
  return { pos, nor };
}
