import { Bone, Color, CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SkinnedMesh, Vector3 } from 'three';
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
function skinOf(name: ModelName): MeshStandardMaterial {
  const hex = SKIN[name.replace(/-lod$/, '') as ModelName] ?? 0x9a6a50;
  let m = skins.get(hex);
  if (!m) {
    m = new MeshStandardMaterial({ color: new Color(hex).multiplyScalar(1 / 0.86), roughness: 0.6, vertexColors: true }); // (the hand's own shading is 0.86 on its back)
    m.envMapIntensity = 0.8; // as the people's own
    skins.set(hex, m);
  }
  return m;
}

/**
 * One such hand, for the loading screen to draw once: people get theirs only when they come near,
 * and the first one would stop the game while its shader is made.
 */
export function sampleHand(): Mesh | null {
  const geo = handGeometry(1, 'relaxed');
  if (!geo) return null;
  const mesh = new Mesh(geo, skinOf('kohen'));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** The end of a Kohen's sleeve: it covers the ragged edge where the model's own hand was drawn in. */
const cuffGeo = new CylinderGeometry(0.085, 0.106, 0.15, 20, 1, true).rotateX(Math.PI / 2).scale(1, 0.84, 1).translate(0, 0, 0.075);
const linen = new MeshStandardMaterial({ color: 0xebe7de, roughness: 0.95, side: 2 });
linen.envMapIntensity = 0.8;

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

  constructor(body: SkinnedMesh, name: ModelName) {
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
      const mesh = new Mesh(geo, skinOf(name));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.collision = 'none';
      inner.add(mesh);
      if (name.startsWith('kohen')) {
        const cuff = new Mesh(cuffGeo, linen);
        cuff.receiveShadow = true; // (the sleeve inside it casts the shadow)
        cuff.userData.collision = 'none';
        inner.add(cuff);
      }
      holder.add(inner);
      holder.scale.setScalar(1 / HIDE);
      bone.add(holder);
      bone.scale.setScalar(HIDE);
      this.hands.push({ bone, side, mesh, pose: 'relaxed', turned: 'in' });
    }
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
