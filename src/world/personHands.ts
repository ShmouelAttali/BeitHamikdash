import { Bone, BufferGeometry, Color, Float32BufferAttribute, Group, type Material, Matrix4, Mesh, MeshStandardMaterial, type Object3D, Quaternion, SkinnedMesh, type Texture, Vector3, Vector4 } from 'three';
import { handGeometry, type HandPose } from '../scenario/hands';
import type { ModelName } from './models';

/**
 * Hands with fingers for the people near you.
 *
 * The generated people's rigs have no finger bones and their hands are one piece, so a hand laid
 * on a korban's head (semichah) or raised for Birkat Kohanim looked like a mitten. On the full
 * models (the ones you see up close) the model's own hand is shrunk away into the wrist, and a
 * hand made in Blender (scripts/hands.py) rides on the hand bone instead, in the colour of that
 * person's skin. Its pose changes with what the person does: relaxed, open and flat (semichah),
 * the blessing (Sotah 7:6), or closed round what he holds.
 *
 * The light copies far off keep their own hands: at that distance fingers aren't seen. Only one
 * whose hands are closed round something (a trumpet) has these there too: a mitten can't hold it.
 */

const HIDE = 0.05; // the model's own hand, shrunk to this into the wrist

/** The skin on the back of each model's own hands, measured from its picture. */
const SKIN: Partial<Record<ModelName, number>> = {
  kohen: 0x9b6052,
  'kohen-elder': 0x9b5e47,
  'kohen-mid': 0x8c5744,
  'kohen-young': 0x84513d,
  'yisrael-man': 0xa88777,
  'yisrael-young': 0x7f4730,
  'yisrael-old': 0x835f48,
  'yisrael-woman': 0xc39284,
  'yisrael-boy': 0x8e5a42,
};
const skins = new Map<number, MeshStandardMaterial>();
/** The colour of a model's hands, for the made ones (their own shading is 0.86 on the back). */
export const skinColor = (name: ModelName): Color => new Color(SKIN[name.replace(/-lod$/, '') as ModelName] ?? 0x9a6a50).multiplyScalar(1 / 0.86);
function skinOf(name: ModelName): MeshStandardMaterial {
  const hex = SKIN[name.replace(/-lod$/, '') as ModelName] ?? 0x9a6a50;
  let m = skins.get(hex);
  if (!m) {
    m = new MeshStandardMaterial({ color: skinColor(name), roughness: 0.6, vertexColors: true });
    m.envMapIntensity = 0.8; // as the people's own
    skins.set(hex, m);
  }
  return m;
}

/**
 * The made hand goes on past the wrist, up into the sleeve, all in one piece: with the wrist bent that end came
 * out through the cloth. So it bends at the wrist, and what is beyond it always lies along the forearm (the cuff).
 * Each hand has its own copy of its skin, that knows how its wrist is bent now; the shader is one for all.
 */
const wrists = new WeakMap<Material, Vector4>();
function bendingSkin(name: ModelName, tint?: Color): MeshStandardMaterial {
  const m = skinOf(name).clone();
  if (tint) m.color.multiply(tint);
  const wrist = { value: new Vector4(1, 0, 0, 0) }; // the axis, in the hand's own frame, and the angle
  wrists.set(m, wrist.value);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.wrist = wrist;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 wrist;
        vec3 atWrist(vec3 v, float z) {
          float a = wrist.w * smoothstep(-0.02, 0.045, z);
          return v * cos(a) + cross(wrist.xyz, v) * sin(a) + wrist.xyz * dot(wrist.xyz, v) * (1.0 - cos(a));
        }`,
      )
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = atWrist(objectNormal, position.z);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = atWrist(transformed, position.z);');
  };
  m.customProgramCacheKey = () => 'hand-wrist';
  return m;
}
/** How the wrist is bent now: from the way the hand goes on, to the way of the forearm. */
function bendWrist(mesh: Mesh, sleeve: Object3D): void {
  const wrist = wrists.get(mesh.material as Material);
  if (!wrist) return;
  _w.set(0, 0, 1).applyQuaternion(sleeve.getWorldQuaternion(_wq)).applyQuaternion(mesh.getWorldQuaternion(_wq).invert());
  const angle = Math.acos(Math.max(-1, Math.min(1, _w.z)));
  const across = Math.hypot(_w.x, _w.y);
  if (across < 1e-4) wrist.set(1, 0, 0, 0);
  else wrist.set(-_w.y / across, _w.x / across, 0, angle); // z × the forearm's way
}
const _w = new Vector3();
const _wq = new Quaternion();

/**
 * One such hand, for the loading screen to draw once: people get theirs only when they come near,
 * and the first one would stop the game while its shader is made.
 */
export function sampleHand(): Mesh | null {
  const geo = handGeometry(1, 'relaxed');
  if (!geo) return null;
  const mesh = new Mesh(geo, bendingSkin('kohen'));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/**
 * The end of a Kohen's sleeve, over the ragged edge where the model's own hand was drawn in. It goes on from the
 * model's sleeve: it has its width there, all round, and its cloth (the same picture, as if folded over at the seam),
 * falls in soft folds to the wrist, and is turned in at the hem. In the made hand's frame, the wrist at 0, the
 * forearm along +Z. null when the model has no sleeve there.
 */
function sleeveEnd(body: SkinnedMesh, hand: number, fore: number, toHand: Matrix4): BufferGeometry | null {
  const { index, attributes } = body.geometry;
  const { position, uv, skinIndex, skinWeight } = attributes;
  if (!index || !uv) return null;
  // the sleeve as the model was made, before the hand is drawn in
  const m = toHand.clone().multiply(body.bindMatrix);
  const at: Vector3[] = [];
  const on: boolean[] = [];
  for (let i = 0; i < position.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) {
      const b = skinIndex.getComponent(i, k);
      if (b === hand || b === fore) w += skinWeight.getComponent(i, k);
    }
    on.push(w > 0.5);
    at.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(m));
  }
  const tris: [number, number, number][] = [];
  for (let i = 0; i < index.count; i += 3) {
    const t: [number, number, number] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (t.every((v) => on[v]) && t.some((v) => at[v].z > 0.08) && t.some((v) => at[v].z < 0.45)) tris.push(t);
  }
  const e1 = new Vector3();
  const e2 = new Vector3();
  const p = new Vector3();
  const o = new Vector3();
  const d = new Vector3();
  /** Where a ray across the sleeve meets the plane of a triangle: how far, and where in the triangle. */
  const meet = (x: number, y: number, z: number, a: number, [i, j, k]: [number, number, number]): [number, number, number] | null => {
    d.set(Math.cos(a), Math.sin(a), 0);
    e1.subVectors(at[j], at[i]);
    e2.subVectors(at[k], at[i]);
    p.crossVectors(d, e2);
    const det = e1.dot(p);
    if (Math.abs(det) < 1e-9) return null;
    o.set(x, y, z).sub(at[i]);
    const u = o.dot(p) / det;
    o.cross(e1);
    return [e2.dot(o) / det, u, d.dot(o) / det];
  };
  /** The cloth's outer side at this height and angle. */
  const outer = (x: number, y: number, z: number, a: number): { r: number; tri: [number, number, number] } | null => {
    let best: { r: number; tri: [number, number, number] } | null = null;
    for (const tri of tris) {
      const h = meet(x, y, z, a, tri);
      if (h && h[1] >= 0 && h[2] >= 0 && h[1] + h[2] <= 1 && h[0] > 0.02 && h[0] < 0.3 && (!best || h[0] > best.r)) best = { r: h[0], tri };
    }
    return best;
  };
  const N = 28;
  const angle = (i: number) => (i / N) * Math.PI * 2;
  /** The sleeve cut across at `z`: its middle, and its radius all round. */
  const cut = (z: number): { x: number; y: number; r: number[] } | null => {
    let [x, y] = [0, 0];
    let r: number[] = [];
    for (let n = 0; n < 3; n++) {
      const hits = Array.from({ length: N }, (_, i) => outer(x, y, z, angle(i))?.r ?? 0);
      if (hits.filter((h) => h > 0).length < N * 0.6) return null;
      // (a hole in the cloth: as beside it)
      r = hits.map((h, i) => {
        for (let k = 1; !h && k < N; k++) h = hits[(i + k) % N] || hits[(i - k + N) % N];
        return h;
      });
      if (n === 2) break;
      let [ax, ay] = [Math.max(...r.map((h, i) => h * Math.cos(angle(i)))), Math.max(...r.map((h, i) => h * Math.sin(angle(i))))];
      ax += Math.min(...r.map((h, i) => h * Math.cos(angle(i))));
      ay += Math.min(...r.map((h, i) => h * Math.sin(angle(i))));
      x += ax / 2;
      y += ay / 2;
    }
    return { x, y, r };
  };
  const SEAM = 0.19;
  const seam = cut(SEAM);
  const low = cut(0.13);
  if (!seam || !low) return null;
  const soft = (r: number[]) => r.map((h, i) => (r[(i + N - 1) % N] + 2 * h + r[(i + 1) % N]) / 4);
  const wide = soft(seam.r);
  const end = soft(soft(low.r));
  // the rows, from under the sleeve's cloth to the hem and in: how far along, and how much wider or narrower
  const rows: [number, number][] = [[0.25, -0.012], [0.215, -0.003], [SEAM, 0.001], [0.16, 0.004], [0.13, 0.005], [0.1, 0.005], [0.07, 0.005], [0.04, 0.005], [0.015, 0.005], [0, 0.003], [-0.004, -0.002], [0.002, -0.008], [0.03, -0.012]];
  const pos: number[] = [];
  const of = (row: number, i: number) => row * N + (i % N);
  for (const [z, more] of rows) {
    const k = Math.max(0, Math.min(1, (SEAM - z) / SEAM)); // 0 at the seam .. 1 at the hem
    const near = Math.min(1, Math.max(0, (SEAM - z) / 0.06));
    const mid = [seam.x + (low.x - seam.x) * near, seam.y + (low.y - seam.y) * near].map((v) => v * (1 - k * k));
    for (let i = 0; i < N; i++) {
      const a = angle(i);
      const least = 1 / Math.hypot(Math.cos(a) / 0.092, Math.sin(a) / 0.078); // room for the wrist
      const fold = 0.035 * Math.sin(3 * a + 1) + 0.025 * Math.sin(5 * a + 2.3 - z * 9);
      const r = Math.max(least, (wide[i] + (end[i] - wide[i]) * near) * (1 - 0.1 * k)) * (1 + fold * k) + more;
      pos.push(mid[0] + r * Math.cos(a), mid[1] + r * Math.sin(a), z + 0.005 * k * Math.sin(2 * a + 0.7));
    }
  }
  const quads: [number, number][] = [];
  const idx: number[] = [];
  for (let row = 0; row + 1 < rows.length; row++)
    for (let i = 0; i < N; i++) {
      quads.push([row, i]);
      idx.push(of(row, i), of(row, i + 1), of(row + 1, i), of(row, i + 1), of(row + 1, i + 1), of(row + 1, i));
    }
  const round = new BufferGeometry();
  round.setAttribute('position', new Float32BufferAttribute(pos, 3));
  round.setIndex(idx);
  round.computeVertexNormals();
  // where it comes out from under the sleeve's cloth it is lit as the sleeve is, so that no edge is seen
  const nor = round.attributes.normal;
  for (let i = 0; i < 3 * N; i++) nor.setXYZ(i, nor.getX(3 * N + (i % N)), nor.getY(3 * N + (i % N)), nor.getZ(3 * N + (i % N)));
  const geo = round.toNonIndexed();
  // its cloth: each piece shows what the sleeve has as far above the seam
  const uvs: number[] = [];
  let last: [number, number, number] | null = null;
  for (const [row, i] of quads) {
    const [z0, z1] = [row, row + 1].map((q) => SEAM + Math.abs(SEAM - rows[q][0]));
    const [a0, a1] = [angle(i), angle(i + 1)];
    const tri = (outer(seam.x, seam.y, (z0 + z1) / 2, (a0 + a1) / 2)?.tri ?? last) as [number, number, number] | null;
    last = tri;
    const show = (z: number, a: number): [number, number] => {
      const h = tri && meet(seam.x, seam.y, z, a, tri);
      if (!tri || !h) return tri ? [uv.getX(tri[0]), uv.getY(tri[0])] : [0, 0];
      // kept well inside the triangle: past its edge the picture may show something else
      const w = [1 - h[1] - h[2], h[1], h[2]].map((q) => Math.max(0, q));
      const [u, v] = [w[1], w[2]].map((q) => 1 / 3 + (q / (w[0] + w[1] + w[2]) - 1 / 3) * 0.75);
      const mix = (g: (n: number) => number) => g(tri[0]) * (1 - u - v) + g(tri[1]) * u + g(tri[2]) * v;
      return [mix((n) => uv.getX(n)), mix((n) => uv.getY(n))];
    };
    const [A, B, C, D] = [show(z0, a0), show(z0, a1), show(z1, a0), show(z1, a1)];
    uvs.push(...A, ...B, ...C, ...B, ...D, ...C);
  }
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return geo;
}
/** The sleeve ends made so far, one for each model and side; and the cloth of each model's picture. */
const sleeveEnds = new Map<string, BufferGeometry | null>();
const cloths = new WeakMap<Texture, MeshStandardMaterial>();
function clothOf(body: SkinnedMesh): MeshStandardMaterial {
  const own = body.material as MeshStandardMaterial;
  let m = own.map ? cloths.get(own.map) : undefined;
  if (!m) {
    m = own.clone(); // (without what is done to the mouth and the waist)
    m.side = 2;
    if (own.map) cloths.set(own.map, m);
  }
  return m;
}

// in the made hand's frame: the middle of what the closed fingers hold, and the hollow of the palm
const FIST = new Vector3(0, -0.066, -0.155);
const PALM = new Vector3(0, -0.045, -0.13);
export type PalmTurn = 'in' | 'up' | 'down';
interface Fitted {
  bone: Bone;
  side: 1 | -1;
  mesh: Mesh;
  pose: HandPose;
  turned: PalmTurn | null;
}

/**
 * The hands of one body. `fit` once when the body is built, `pose` when what he does changes,
 * and `update` after the animation each frame.
 */
export class PersonHands {
  private hands: Fitted[] = [];

  /** `tint`: his own skin, as a part of the model's (personFace.ts skinTint). */
  constructor(body: SkinnedMesh, private name: ModelName, tint?: Color) {
    const sk = body.skeleton;
    for (const [boneName, side] of [['LeftHand', -1], ['RightHand', 1]] as const) {
      const i = sk.bones.findIndex((b) => b.name === boneName);
      const geo = handGeometry(side, 'relaxed');
      if (i < 0 || !geo) continue; // (without the file he keeps his own hands)
      const bone = sk.bones[i];
      // the hand's length in the bone's own space, from the model's vertices that follow it
      const len = handLength(body, i);
      if (!len) continue;
      const holder = new Group();
      holder.name = `fingers:${boneName}`;
      // the made hand's fingers point to -Z, its palm down (-Y); the bone runs along +Y
      const inner = new Group();
      // with the arms down at the sides the palms face the body: turn the palm (-Y, then -Z
      // after the first turn) toward the hips, as the bone sees them in the bind pose
      const n = toHips(body, i);
      inner.quaternion
        .setFromAxisAngle(_y, Math.atan2(-n.x, -n.z))
        .multiply(new Quaternion().setFromAxisAngle(_x, Math.PI / 2));
      const k = (len * 0.9) / 0.36; // our hand, wrist to fingertip, is about 0.36 amah (theirs runs into the wrist)
      inner.scale.setScalar(k);
      inner.position.y = len * 0.04;
      const mesh = new Mesh(geo, bendingSkin(name, tint));
      mesh.userData.hand = true;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.collision = 'none';
      inner.add(mesh);
      holder.add(inner);
      // what is at the end of the forearm goes with it, not with the hand: the sleeve, and the wrist in it
      const f = sk.bones.findIndex((b) => b.name === boneName.replace('Hand', 'ForeArm'));
      const sleeve = new Group();
      inner.updateMatrix();
      if (f >= 0) {
        sleeve.applyMatrix4(sk.boneInverses[f].clone().multiply(sk.boneInverses[i].clone().invert()).multiply(inner.matrix));
        sk.bones[f].add(sleeve);
      } else inner.add(sleeve);
      if (name.startsWith('kohen') && f >= 0) {
        const key = `${name}:${side}`;
        if (!sleeveEnds.has(key)) sleeveEnds.set(key, sleeveEnd(body, i, f, inner.matrix.clone().invert().multiply(sk.boneInverses[i])));
        const end = sleeveEnds.get(key);
        if (end) {
          const cuff = new Mesh(end, clothOf(body));
          cuff.receiveShadow = true; // (the sleeve inside it casts the shadow)
          cuff.userData.collision = 'none';
          sleeve.add(cuff);
        }
      }
      mesh.onBeforeRender = () => bendWrist(mesh, sleeve);
      holder.scale.setScalar(1 / HIDE);
      bone.add(holder);
      bone.scale.setScalar(HIDE);
      this.hands.push({ bone, side, mesh, pose: 'relaxed', turned: 'in' });
    }
  }

  /** Another man's skin (as in the constructor). */
  tint(his: Color): void {
    for (const h of this.hands) (h.mesh.material as MeshStandardMaterial).color.copy(skinOf(this.name).color).multiply(his);
  }

  get ok(): boolean {
    return this.hands.length > 0;
  }

  setPose(right: HandPose, left = right): void {
    for (const h of this.hands) {
      const pose = h.side === 1 ? right : left;
      if (pose === h.pose) continue;
      h.pose = pose;
      h.mesh.geometry = handGeometry(h.side, pose) ?? h.mesh.geometry;
    }
  }

  /** Turn a palm: 'up' (carrying on it), 'down' (pressed on a table, the wrist bent back), or 'in' toward the body. */
  turn(right: PalmTurn, left: PalmTurn = 'in'): void {
    for (const h of this.hands) {
      const t = h.side === 1 ? right : left;
      if (t === h.turned) continue;
      h.turned = t;
      h.mesh.rotation.set(t === 'down' ? 0.95 : 0, 0, t === 'in' ? 0 : (t === 'up' ? -h.side : h.side) * Math.PI / 2, 'ZXY');
    }
  }

  /**
   * Lay a hand some exact way in the world for this frame: the way its fingers point and the way
   * its palm faces (at right angles). `turn` takes it back when this stops being called.
   */
  aim(side: 1 | -1, fingers: Vector3, palm: Vector3): void {
    const h = this.hands.find((x) => x.side === side);
    if (!h) return;
    // the made hand's fingers point to -Z, its palm to -Y
    _z.copy(fingers).negate();
    _up.copy(palm).negate();
    _q.setFromRotationMatrix(_m.makeBasis(_v.crossVectors(_up, _z), _up, _z));
    h.mesh.quaternion.copy(h.mesh.parent!.getWorldQuaternion(_pq).invert().multiply(_q));
    h.mesh.updateMatrixWorld(true);
    h.turned = null;
  }

  /** Where the right hand holds a stick in its closed fingers, or a thing on its palm, in the world. */
  holds(out: Vector3, what: 'fist' | 'palm', side: 1 | -1 = 1): Vector3 | null {
    const h = this.hands.find((x) => x.side === side);
    return h ? h.mesh.localToWorld(out.copy(what === 'fist' ? FIST : PALM)) : null;
  }

  /** Which way a hand is turned now, in the world. */
  turnOf(side: 1 | -1, out: Quaternion): Quaternion | null {
    return this.hands.find((x) => x.side === side)?.mesh.getWorldQuaternion(out) ?? null;
  }

  /** The clips may write the hand bones' scale: shrink the model's own hands again. */
  update(): void {
    for (const h of this.hands) h.bone.scale.setScalar(HIDE);
  }
}

const _v = new Vector3();
const _x = new Vector3(1, 0, 0);
const _y = new Vector3(0, 1, 0);
const _z = new Vector3();
const _up = new Vector3();
const _q = new Quaternion();
const _pq = new Quaternion();
const _m = new Matrix4();

/** From the hand toward the hips, in the hand bone's own space, across the bone (unit). */
function toHips(body: SkinnedMesh, boneIndex: number): Vector3 {
  const sk = body.skeleton;
  const hips = sk.bones.findIndex((b) => b.name === 'Hips');
  const n = new Vector3();
  if (hips >= 0) {
    // the hips' place in the bind pose, in the hand bone's own space
    n.setFromMatrixPosition(sk.boneInverses[hips].clone().invert()).applyMatrix4(sk.boneInverses[boneIndex]);
  }
  n.y = 0;
  return n.lengthSq() > 1e-8 ? n.normalize() : n.set(0, 0, -1);
}
/** How far the model's hand reaches past the wrist, in the hand bone's own units. */
function handLength(body: SkinnedMesh, boneIndex: number): number {
  const g = body.geometry;
  const pos = g.attributes.position;
  const si = g.attributes.skinIndex;
  const sw = g.attributes.skinWeight;
  const toBone = body.skeleton.boneInverses[boneIndex].clone().multiply(body.bindMatrix);
  let max = 0;
  for (let i = 0; i < pos.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === boneIndex) w += sw.getComponent(i, k);
    if (w < 0.5) continue;
    _v.fromBufferAttribute(pos, i).applyMatrix4(toBone);
    max = Math.max(max, _v.y);
  }
  return max;
}
