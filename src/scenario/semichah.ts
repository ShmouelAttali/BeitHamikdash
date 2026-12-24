import { Vector3, type Bone, type Object3D, type SkinnedMesh } from 'three';
import { SEMICHAH_LAMB, SEMICHAH_PAR, SEMICHAH_SEIR, type Person } from '../world/people';

/**
 * How one stands at semichah (Yoma 36a; Rambam, Ma'aseh HaKorbanot 3:13–14): the animal stands
 * with its face to the west, and he who leans stands to the east of it, his own face to the
 * west too, and puts both hands on its head between the horns: not on the neck, not on the sides.
 * So he is behind a lamb, bent over its back; a ram or a goat is too long to reach over, so he stands at its
 * side, still to the east of its head. The Kohen Gadol's par on Yom Kippur stands across, its
 * head to the south and turned to face west, and he stands to the east of its head (Yoma 35b–36a).
 * ASSUMPTIONS: that he looks down at its head (only the way his face is turned is told); that
 * shelamim, whose place is anywhere in the Azara (3:15), stand the same way; and so the goat sent away.
 */
export const WEST = 180;

/** The top of an animal's head, between the horns, in the world. The model faces +X in its own space. */
export function crownOf(animal: Object3D): Vector3 {
  let head: Bone | null = null;
  const skins: SkinnedMesh[] = [];
  animal.updateMatrixWorld(true);
  animal.traverse((o) => {
    if ((o as Bone).isBone && o.name === 'head') head = o as Bone;
    if ((o as SkinnedMesh).isSkinnedMesh) skins.push(o as SkinnedMesh);
  });
  if (!head || !skins.length) return animal.localToWorld(new Vector3(0.6, 1.15, 0)); // the lamb built from shapes
  const at = (head as Bone).getWorldPosition(new Vector3());
  const crown = at.clone();
  const v = new Vector3();
  for (const m of skins) {
    m.skeleton.update();
    const n = m.geometry.getAttribute('position').count;
    for (let i = 0; i < n; i++) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      if (v.y > crown.y && Math.hypot(v.x - at.x, v.z - at.z) < 0.1) crown.y = v.y;
    }
  }
  return crown;
}

/** Which animal: how far to the east of its head he stands, how far to the side (south), and how he bends. */
const STANDS = {
  lamb: { east: 1.25, side: 0, bend: SEMICHAH_LAMB },
  ayil: { east: 0.7, side: 0.85, bend: SEMICHAH_SEIR },
  seir: { east: 0.9, side: 0.62, bend: SEMICHAH_SEIR },
  par: { east: 1.15, side: 0, bend: SEMICHAH_PAR },
};
export type Leaned = keyof typeof STANDS;

/** Where he stands for semichah on this head. */
export function semichahStand(crown: Vector3, kind: Leaned): { x: number; z: number } {
  return { x: crown.x + STANDS[kind].east, z: crown.z + STANDS[kind].side };
}

/** He stands at `semichahStand` already: he turns to the west and presses both hands on its head. */
export function leanOn(p: Person, crown: Vector3, kind: Leaned): void {
  p.face(WEST);
  p.semichah(true, STANDS[kind].bend, crown);
}
