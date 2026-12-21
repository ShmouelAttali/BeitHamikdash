import { Bone, BufferGeometry, Group, Material, Mesh, MeshStandardMaterial, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { handModel, type HandPose } from '../scenario/hands';

/**
 * Hands with fingers for the people near you.
 *
 * The generated people's rigs have no finger bones and their hands are one piece, so a hand laid
 * on a korban's head (semichah) or raised for Birkat Kohanim looked like a mitten. On the full
 * models (the ones you see up close) the model's own hand is shrunk away into the wrist, and a
 * hand built in code, with jointed fingers, rides on the hand bone instead. Its pose changes with
 * what the person does: relaxed, open and flat (semichah), or the blessing (Sotah 7:6).
 *
 * The light copies far off keep their own hands: at that distance fingers aren't seen.
 */

const HIDE = 0.05; // the model's own hand, shrunk to this into the wrist
const SKIN = new MeshStandardMaterial({ color: 0x9a6a50, roughness: 0.62 });
const NAIL = new MeshStandardMaterial({ color: 0xd9b2a0, roughness: 0.35 });

/** One hand, merged to two meshes (skin and nails), cached by side and pose. */
const cache = new Map<string, { skin: BufferGeometry; nail: BufferGeometry }>();
function handGeometry(side: 1 | -1, pose: HandPose): { skin: BufferGeometry; nail: BufferGeometry } {
  const key = `${side}:${pose}`;
  let g = cache.get(key);
  if (!g) {
    const h = handModel(side, pose, 0.01);
    h.updateMatrixWorld(true);
    const skin: BufferGeometry[] = [];
    const nail: BufferGeometry[] = [];
    h.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const mat = m.material as MeshStandardMaterial;
      if (mat.side === 2) return; // the sleeve: the model's own sleeve is there
      let geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
      if (geo.index) geo = geo.toNonIndexed();
      for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
      (mat.roughness < 0.4 ? nail : skin).push(geo);
    });
    g = { skin: mergeGeometries(skin)!, nail: mergeGeometries(nail)! };
    cache.set(key, g);
  }
  return g;
}

interface Fitted {
  bone: Bone;
  side: 1 | -1;
  holder: Group;
  skin: Mesh;
  nail: Mesh;
}

/**
 * The hands of one body. `fit` once when the body is built, `pose` when what he does changes,
 * and `update` after the animation each frame.
 */
export class PersonHands {
  private hands: Fitted[] = [];
  private pose: HandPose = 'relaxed';

  constructor(body: SkinnedMesh) {
    const sk = body.skeleton;
    for (const [name, side] of [['LeftHand', -1], ['RightHand', 1]] as const) {
      const i = sk.bones.findIndex((b) => b.name === name);
      if (i < 0) continue;
      const bone = sk.bones[i];
      // the hand's length in the bone's own space, from the model's vertices that follow it
      const len = handLength(body, i);
      if (!len) continue;
      const holder = new Group();
      holder.name = `fingers:${name}`;
      // the code hand's fingers point to -Z, its palm down (-Y); the bone runs along +Y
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
      const g = handGeometry(side, this.pose);
      const skin = new Mesh(g.skin, SKIN as Material);
      const nail = new Mesh(g.nail, NAIL as Material);
      for (const m of [skin, nail]) {
        m.castShadow = true;
        m.userData.collision = 'none';
        inner.add(m);
      }
      holder.add(inner);
      holder.scale.setScalar(1 / HIDE);
      bone.add(holder);
      bone.scale.setScalar(HIDE);
      this.hands.push({ bone, side, holder, skin, nail });
    }
  }

  get ok(): boolean {
    return this.hands.length > 0;
  }

  setPose(pose: HandPose): void {
    if (pose === this.pose) return;
    this.pose = pose;
    for (const h of this.hands) {
      const g = handGeometry(h.side, pose);
      h.skin.geometry = g.skin;
      h.nail.geometry = g.nail;
    }
  }

  /** The clips may write the hand bones' scale: shrink the model's own hands again. */
  update(): void {
    for (const h of this.hands) h.bone.scale.setScalar(HIDE);
  }
}

const _v = new Vector3();
const _x = new Vector3(1, 0, 0);
const _y = new Vector3(0, 1, 0);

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
